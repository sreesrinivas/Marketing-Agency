from __future__ import annotations

import datetime as dt
import json
import math
import re
from typing import Any, Optional

from agent.config import Settings
from agent.datastore import DataStore
from agent.llm_client import LLMClient
from agent.media_inspector import MediaInspector
from agent.schemas import (
    AgentTrace,
    AllocationItem,
    CampaignPlan,
    CaseRequest,
    ComparisonItem,
    CreativeRecommendationItem,
    DecisionMetricItem,
    ToolCallTrace,
    UsageEvent,
)
from agent.tools import (
    allocate_budget_deterministic,
    build_comparisons_deterministic,
    check_secondary_limit,
    collect_evidence_refs,
    compute_case_metrics,
    get_effective_ad_limits,
    validate_constraints,
)


def _needs_media_inspection(req: CaseRequest, has_video_segments: bool, has_ab_tests: bool) -> bool:
    q = req.question.lower()
    keywords = (
        "image",
        "still",
        "render",
        "photo",
        "video",
        "timestamp",
        "opening",
        "shot",
        "frame",
        "framing",
        "creative",
        "copy",
        "peer",
        "cup",
        "color",
        "finish",
    )
    return has_video_segments or has_ab_tests or any(kw in q for kw in keywords)


def _parse_month_day_date(text: str, default_year: int) -> Optional[dt.date]:
    months = {
        "january": 1, "jan": 1, "february": 2, "feb": 2, "march": 3, "mar": 3,
        "april": 4, "apr": 4, "may": 5, "june": 6, "jun": 6, "july": 7, "jul": 7,
        "august": 8, "aug": 8, "september": 9, "sep": 9, "october": 10, "oct": 10,
        "november": 11, "nov": 11, "december": 12, "dec": 12,
    }
    m_iso = re.search(r"(\d{4}-\d{2}-\d{2})", text)
    if m_iso:
        return dt.date.fromisoformat(m_iso.group(1))
    m_named = re.search(
        r"\b(" + "|".join(months.keys()) + r")\s+(\d{1,2})\b",
        text,
        re.IGNORECASE,
    )
    if m_named:
        return dt.date(default_year, months[m_named.group(1).lower()], int(m_named.group(2)))
    return None


def _extract_test_cost_and_deadline(
    req: CaseRequest, limits: dict[tuple[str, str], dict[str, Any]]
) -> tuple[Optional[float], Optional[bool]]:
    """Parse test media cost + setup fee and evaluate deadline feasibility from question and active ad_limits."""
    combined_texts = [req.question] + [str(l.get("reason") or "") for l in limits.values()]
    combined = "\n".join(combined_texts)

    per_arm = None
    m_arm = re.search(
        r"\$([0-9]+(?:\.[0-9]+)?)\s*(?:of\s+media\s+)?(?:per|for\s+each)\s+arm|\$([0-9]+(?:\.[0-9]+)?)-per-arm",
        combined,
        re.IGNORECASE,
    )
    if m_arm:
        per_arm = float(m_arm.group(1) or m_arm.group(2))

    setup_fee = 0.0
    m_fee = re.search(
        r"(?:one-time\s+)?\$([0-9]+(?:\.[0-9]+)?)\s*(?:setup\s+)?fee|readout\s+setup\s+is\s+\$([0-9]+(?:\.[0-9]+)?)",
        combined,
        re.IGNORECASE,
    )
    if m_fee:
        setup_fee = float(m_fee.group(1) or m_fee.group(2))

    est_cost = round(2 * per_arm + setup_fee, 2) if per_arm is not None else None

    # Compute deadline feasibility if a test start slot and delivery/review cadence are given
    fits_deadline: Optional[bool] = None
    year = int(req.as_of[:4])
    m_target = re.search(r"(?:report|settle|result)\s+by\s+([A-Za-z]+\s+\d{1,2}|\d{4}-\d{2}-\d{2})", req.question, re.IGNORECASE)
    target_date = _parse_month_day_date(m_target.group(1), year) if m_target else None

    m_slot = re.search(r"test slot is\s+([A-Za-z]+\s+\d{1,2}|\d{4}-\d{2}-\d{2})", combined, re.IGNORECASE)
    start_date = _parse_month_day_date(m_slot.group(1), year) if m_slot else dt.date.fromisoformat(req.as_of)

    m_need = re.search(r"must book\s+(\d+)\s+.*?(\d+)\s+assigned per arm per day", combined, re.IGNORECASE)
    m_review = re.search(r"Allow\s+(one|two|three|four|five|\d+)\s+days?\s+after delivery", combined, re.IGNORECASE)
    word_num = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5}
    if target_date is not None and m_need:
        need = int(m_need.group(1))
        per_day = max(int(m_need.group(2)), 1)
        delivery_days = math.ceil(need / per_day)
        review_days = (
            word_num.get(m_review.group(1).lower(), int(m_review.group(1)) if m_review.group(1).isdigit() else 0)
            if m_review
            else 0
        )
        settle_date = start_date + dt.timedelta(days=delivery_days + review_days)
        fits_deadline = settle_date <= target_date

    return est_cost, fits_deadline


def _apply_offline_cohort_adjustments(
    req: CaseRequest,
    metrics: list[DecisionMetricItem],
    ads: list[dict[str, Any]],
    limits: dict[tuple[str, str], dict[str, Any]],
) -> tuple[list[DecisionMetricItem], set[tuple[str, str]]]:
    """Handle deterministic question-level rules (unresolved cohort bounds, strict operators, copy requirements)."""
    q = req.question
    q_lower = q.lower()
    blocked_pairs: set[tuple[str, str]] = set()
    ad_map = {a["ad_id"]: a for a in ads}

    # 1. Strict boundary operator ("treating a result exactly at the quality floor as a rejection")
    sec_op_override = None
    if "exactly at the quality floor as a rejection" in q_lower or "strictly below" in q_lower:
        sec_op_override = ">" if req.secondary_operator == ">=" else "<"

    updated_metrics = list(metrics)
    if sec_op_override:
        for m in updated_metrics:
            if m.secondary.value is not None:
                m.secondary.operator = sec_op_override  # type: ignore[assignment]
                m.secondary.meets_limit = check_secondary_limit(
                    m.secondary.value, sec_op_override, m.secondary.limit
                )

    # 2. Unresolved checkout/cohort worst-case check (e.g., case_642 / case_643)
    m_adj = re.search(
        r"fixed\s+(\d+)[-\w\s]*cohort:\s+(\d+)\s+have been adjudicated and\s+(?:(\d+|one|two|three|four|five))\s+are unresolved.*?"
        r"records\s+(\d+)\s+misroutes?\s+among",
        q_lower,
    )
    if m_adj:
        word_map = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5}
        denom = int(m_adj.group(1))
        unres_raw = m_adj.group(3)
        unres = word_map.get(unres_raw, int(unres_raw) if unres_raw.isdigit() else 0)
        obs_mis = int(m_adj.group(4))
        worst_pct = round(100.0 * (obs_mis + unres) / max(denom, 1), 2)
        op = sec_op_override or req.secondary_operator
        worst_passes = check_secondary_limit(worst_pct, op, float(req.secondary_limit_pct))
        for m in updated_metrics:
            if m.secondary.status == "pending" and m.secondary.value is None:
                m.secondary.value = worst_pct
                m.secondary.status = "projected"
                m.secondary.meets_limit = worst_passes

    # 3. Copy approval check (e.g., "Placement approval requires the shipped creative to use ...")
    m_req_copy = re.search(
        r"placement approval requires the shipped creative to use\s+(.+?)\s+message",
        q_lower,
    )
    if m_req_copy:
        required_phrase = m_req_copy.group(1).strip().strip("'\"").lower()
        tokens = [t for t in re.findall(r"[a-z0-9]+", required_phrase) if t not in {"and", "the", "a", "an"}]
        if tokens:
            for m in updated_metrics:
                ad = ad_map.get(m.ad_variant_id)
                if ad:
                    copy_low = f"{ad.get('ad_copy', '')} {ad.get('cta', '')}".lower()
                    if not all(tok in copy_low for tok in tokens):
                        blocked_pairs.add((m.ad_variant_id, m.scope.scope_id))

    # 4. Explicit zero-capacity / mismatched-market ad_limits reasons
    for (sid, aid), lim in limits.items():
        reason = (lim.get("reason") or "").lower()
        if "other market" in reason or "not approved for this reservation" in reason:
            if lim.get("max_spend_usd") is not None and float(lim["max_spend_usd"]) <= 0:
                blocked_pairs.add((aid, sid))

    return updated_metrics, blocked_pairs


class MarketingOrchestrator:
    """Multi-stage AI Marketing Budget Allocation Agent with deterministic validation."""

    def __init__(self, settings: Settings, force_no_llm: bool = False) -> None:
        self.settings = settings
        self.store = DataStore(settings.dataset_dir)
        self.llm_client = None if force_no_llm else LLMClient(settings)
        self.media_inspector = MediaInspector(
            dataset_dir=settings.dataset_dir,
            cache_dir=settings.cache_dir,
            llm_client=self.llm_client,
            enable_cache=settings.agent_cache_media,
        )

    def _run_llm_semantic_agent(
        self,
        req: CaseRequest,
        brief: Optional[dict[str, Any]],
        scopes: list[dict[str, Any]],
        limits: dict[tuple[str, str], dict[str, Any]],
        metrics: list[DecisionMetricItem],
        ads: list[dict[str, Any]],
        media_observations: dict[str, Any],
        ab_tests: list[dict[str, Any]],
        video_segments: list[dict[str, Any]],
        deterministic_allocs: list[AllocationItem],
        deterministic_unalloc: float,
    ) -> tuple[dict[str, Any], Optional[UsageEvent]]:
        if not self.llm_client or not self.llm_client.is_available():
            return {}, None

        system_prompt = (
            "You are the Lead Decision & Creative Strategy Agent for an evidence-driven marketing agency. "
            "You MUST ground every claim strictly in the provided data as of `as_of` and NEVER invent metrics. "
            "Follow these strict rules:\n"
            "1. CRITICAL VISUAL, SEGMENT & COPY COMPLIANCE GATE: Compare every ad's `visual_observation` "
            "(scene_summary, colors_and_finishes, framing_and_angle, item_counts, on_screen_text, timeline_observations), "
            "`played_segments`, and `ad_copy`/`cta` against EVERY clause in `question` and `active_ad_limits[].reason`. "
            "Verify BOTH visual content AND required on-screen text/captions (if a limit requires 'with the training caption' or on-screen text, "
            "an ad with `on_screen_text: []` fails!). If an ad fails ANY required visual detail, finish/color, framing, on-screen caption, "
            "segment window, market/parlour name, or copy rule, you MUST add {\"ad_variant_id\": ..., \"scope_id\": ..., \"reason\": ...} "
            "to `blocked_pairs` EVEN IF that ad has a lower historical cost_per_outcome.\n"
            "2. Identify any per-ad unit values, minimum confirmed outcome requirements, or strict '<' / '>' operator rules stated in the question.\n"
            "3. Only recommend creative edits or new creatives when supported by the request, A/B tests, video segment timestamps, "
            "peer ads, or visual media observations. Cite exact timestamps (e.g. '00:03-00:04'), image details, or copy lines. "
            "When the request asks to propose a follow-up test or creative edit, always populate `creative_recommendations` and `proposed_comparison`.\n"
            "4. For completed A/B comparisons, summarize what varied, what was held fixed, and exact numeric findings per arm.\n"
            "5. For proposed A/B tests, specify arms, varied, held_fixed (non-empty list of controls), and decision_rule referencing both primary and secondary metrics.\n"
            "6. Write a concise 2-4 sentence rationale explaining funded placements, excluded/blocked/pending options, unallocated budget, and what evidence would change the plan.\n"
            "Return valid JSON only."
        )

        seg_windows_by_ad: dict[str, list[dict[str, Any]]] = {}
        del_to_ad = {d["delivery_id"]: d["ad_id"] for d in self.store.get_deliveries([s["scope_id"] for s in scopes], as_of=req.as_of)}
        for seg in video_segments:
            aid = del_to_ad.get(seg["delivery_id"])
            if aid:
                seg_windows_by_ad.setdefault(aid, []).append(
                    {
                        "delivery_id": seg["delivery_id"],
                        "segment_start_ms": seg["segment_start_ms"],
                        "segment_end_ms": seg["segment_end_ms"],
                        "playbacks_at_start": seg["playbacks_at_start"],
                        "cta_clicks": seg["cta_clicks"],
                    }
                )

        context_payload = {
            "request": req.model_dump(),
            "campaign_brief": {
                "title": brief.get("title") if brief else None,
                "primary_metric_desc": brief.get("primary_metric_desc") if brief else None,
                "qualifying_outcome_desc": brief.get("qualifying_outcome_desc") if brief else None,
            },
            "scopes": scopes,
            "active_ad_limits": list(limits.values()),
            "computed_metrics": [m.model_dump() for m in metrics],
            "deterministic_baseline_allocation": {
                "allocations": [a.model_dump() for a in deterministic_allocs],
                "unallocated_budget_usd": deterministic_unalloc,
            },
            "ads": [
                {
                    "ad_id": a["ad_id"],
                    "ad_source": a["ad_source"],
                    "brand": a["brand"],
                    "ad_copy": a["ad_copy"],
                    "cta": a["cta"],
                    "media_path": a["media_path"],
                    "played_segments": seg_windows_by_ad.get(a["ad_id"], []),
                    "visual_observation": media_observations.get(a["ad_id"]),
                }
                for a in ads
            ],
            "ab_tests": ab_tests,
            "video_segment_metrics": video_segments,
        }

        user_prompt = (
            "Analyze this marketing decision request and return JSON with these exact keys:\n"
            "{\n"
            '  "blocked_pairs": [{"ad_variant_id": "...", "scope_id": "...", "reason": "..."}],\n'
            '  "secondary_operator_override": null or "<" or ">" or "<=" or ">=",\n'
            '  "min_confirmed_outcomes": null or integer,\n'
            '  "creative_recommendations": [{"ad_variant_id": "ad_..." or null, "element": "...", "proposed_change": "...", "reference": "...", "reason": "...", "source_id": "..."}],\n'
            '  "analyzed_comparison_updates": [{"comparison_id": "...", "varied": ["..."], "held_fixed": ["..."], "finding": "..."}],\n'
            '  "proposed_comparison": null or {"arms": ["...","..."], "varied": ["..."], "held_fixed": ["..."], "decision_rule": "...", "estimated_cost_usd": number_or_null, "fits_deadline": bool_or_null},\n'
            '  "rationale": "2-4 concise evidence-grounded sentences"\n'
            "}\n\n"
            f"DATA:\n{json.dumps(context_payload, ensure_ascii=False)}"
        )

        return self.llm_client.generate_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            stage="strategic_reasoning",
            temperature=0.1,
        )

    def _build_offline_creative_and_test(
        self,
        req: CaseRequest,
        metrics: list[DecisionMetricItem],
        deliveries: list[dict[str, Any]],
        limits: dict[tuple[str, str], dict[str, Any]],
        video_segments: list[dict[str, Any]],
        allocations: list[AllocationItem],
        unalloc: float,
    ) -> tuple[list[CreativeRecommendationItem], list[ComparisonItem], str]:
        """Structured deterministic synthesis selecting target ads strictly from delivered case ads."""
        creative_recs: list[CreativeRecommendationItem] = []
        extra_comparisons: list[ComparisonItem] = []
        q_lower = req.question.lower()

        delivered_ad_ids = [d["ad_id"] for d in deliveries]
        funded_ad_ids = [a.ad_variant_id for a in allocations]
        target_ad = (
            funded_ad_ids[0]
            if funded_ad_ids
            else (delivered_ad_ids[0] if delivered_ad_ids else None)
        )

        if video_segments and any(k in q_lower for k in ("timestamp", "opening", "video", "shot", "cut")):
            best_seg = max(
                video_segments,
                key=lambda s: (s["cta_clicks"] / max(s["playbacks_at_start"], 1)),
            )
            start_s = best_seg["segment_start_ms"] / 1000.0
            end_s = best_seg["segment_end_ms"] / 1000.0
            ts_str = f"00:{start_s:05.2f}–00:{end_s:05.2f}".replace(".00", "")
            deliv = self.store.get_delivery_by_id(best_seg["delivery_id"])
            seg_ad_id = deliv["ad_id"] if deliv else target_ad
            creative_recs.append(
                CreativeRecommendationItem(
                    ad_variant_id=seg_ad_id,
                    element="video opening",
                    reference=ts_str,
                    proposed_change=f"Test leading with the high-engagement segment at {ts_str} while keeping the offer and audience fixed.",
                    reason=f"Segment drew {best_seg['cta_clicks']} CTA clicks from {best_seg['playbacks_at_start']} playbacks at start.",
                    source_id=best_seg["segment_report_id"],
                )
            )
        elif target_ad and any(k in q_lower for k in ("propose", "test", "creative edit", "follow-up", "idea")):
            creative_recs.append(
                CreativeRecommendationItem(
                    ad_variant_id=target_ad,
                    element="primary copy",
                    proposed_change="Test a clearer qualifying-action instruction in the opening copy while holding audience, placement, and CTA fixed.",
                    reason="Isolates copy clarity impact on qualifying outcomes without confounding placement changes.",
                    source_id=target_ad,
                )
            )

        est_cost, fits_deadline = _extract_test_cost_and_deadline(req, limits)
        if any(k in q_lower for k in ("propose", "test", "follow-up", "a/b", "experiment")):
            comp = ComparisonItem(
                status="proposed",
                comparison_id=None,
                arms=["Control (current rollout creative)", "Treatment (proposed single-element edit)"],
                varied=["Single isolated creative element"],
                held_fixed=["Eligible audience", "Placement", "Offer", "CTA", "Arm spend"],
                decision_rule=(
                    f"Switch only if {req.objective} improves and {req.secondary_metric} stays "
                    f"{req.secondary_operator} {req.secondary_limit_pct}% after both arms settle."
                ),
            )
            if est_cost is not None:
                comp.estimated_cost_usd = est_cost
                comp.available_for_test_usd = round(unalloc, 2)
                comp.fits_budget = round(unalloc, 2) >= est_cost
            if fits_deadline is not None:
                comp.fits_deadline = fits_deadline
            extra_comparisons.append(comp)

        passing = [m for m in metrics if m.secondary.meets_limit is True]
        failing = [m for m in metrics if m.secondary.meets_limit is False]
        pending = [m for m in metrics if m.secondary.meets_limit is None]
        rationale = (
            f"Evaluated {len(metrics)} ad-placement cohorts as of {req.as_of}: "
            f"{len(passing)} passed {req.secondary_metric} {req.secondary_operator} {req.secondary_limit_pct}%, "
            f"{len(failing)} failed the secondary constraint, and {len(pending)} remain pending/unavailable. "
            f"Allocated ${round(req.budget_usd - unalloc, 2)} to the strongest qualifying placements within caps and held ${round(unalloc, 2)} unallocated."
        )
        return creative_recs, extra_comparisons, rationale

    def run_case(self, req: CaseRequest, inspect_media_files: bool = True) -> AgentTrace:
        tool_calls: list[ToolCallTrace] = []
        llm_events: list[UsageEvent] = []
        warnings: list[str] = []
        step = 0

        def log_tool(name: str, args: dict[str, Any], summary: str, src_ids: list[str]) -> None:
            nonlocal step
            step += 1
            tool_calls.append(
                ToolCallTrace(step=step, tool_name=name, arguments=args, summary=summary, source_ids=src_ids[:15])
            )

        brief = self.store.get_client_brief(req.campaign_id)
        log_tool("get_client_brief", {"campaign_id": req.campaign_id}, f"Loaded brief for {req.campaign_id}", [req.campaign_id])

        scopes = self.store.get_case_scopes(req.case_id)
        scope_ids = [s["scope_id"] for s in scopes]
        log_tool("get_case_scopes", {"case_id": req.case_id}, f"Retrieved {len(scopes)} scopes", scope_ids)

        limits = get_effective_ad_limits(self.store, scope_ids, as_of=req.as_of)
        log_tool(
            "get_ad_limits",
            {"as_of": req.as_of},
            f"Retrieved {len(limits)} active ad limits at cutoff",
            [l["limit_id"] for l in limits.values()],
        )

        deliveries = self.store.get_deliveries(scope_ids, as_of=req.as_of)
        del_ids = [d["delivery_id"] for d in deliveries]
        ab_tests = self.store.get_ab_tests(del_ids, as_of=req.as_of)
        video_segments = self.store.get_video_segments(del_ids, as_of=req.as_of)
        log_tool(
            "get_ad_performance",
            {"as_of": req.as_of},
            f"Retrieved {len(deliveries)} deliveries, {len(ab_tests)} A/B rows, {len(video_segments)} video segments",
            del_ids,
        )

        raw_metrics = compute_case_metrics(self.store, req)
        ads = self.store.get_campaign_ads(req.campaign_id, include_peer=True)
        metrics, offline_blocked = _apply_offline_cohort_adjustments(req, raw_metrics, ads, limits)
        log_tool("calculate_metrics", {"objective": req.objective}, f"Computed {len(metrics)} metric rows", [])

        relevant_ad_ids = {d["ad_id"] for d in deliveries}
        if "peer" in req.question.lower():
            relevant_ad_ids.update(a["ad_id"] for a in ads if a["ad_source"] == "peer")
        media_obs: dict[str, Any] = {}
        if inspect_media_files and _needs_media_inspection(req, bool(video_segments), bool(ab_tests)):
            seg_by_ad: dict[str, list[int]] = {}
            del_map = {d["delivery_id"]: d for d in deliveries}
            for seg in video_segments:
                d = del_map.get(seg["delivery_id"])
                if d:
                    seg_by_ad.setdefault(d["ad_id"], []).append(
                        (int(seg["segment_start_ms"]) + int(seg["segment_end_ms"])) // 2
                    )
            for ad in ads:
                if ad["ad_id"] in relevant_ad_ids and ad.get("media_path"):
                    try:
                        obs, usage = self.media_inspector.inspect_ad_media(
                            ad, segment_timestamps_ms=seg_by_ad.get(ad["ad_id"])
                        )
                        media_obs[ad["ad_id"]] = obs
                        if usage:
                            llm_events.append(usage)
                    except Exception as exc:
                        warnings.append(f"Media inspection fallback for {ad['ad_id']}: {exc}")
            log_tool(
                "inspect_media",
                {"ad_ids": sorted(media_obs.keys())},
                f"Inspected {len(media_obs)} local image/video creatives",
                sorted(media_obs.keys()),
            )

        base_allocs, base_unalloc = allocate_budget_deterministic(
            self.store, req, metrics, blocked_pairs=offline_blocked
        )

        llm_out: dict[str, Any] = {}
        llm_active = bool(self.llm_client and self.llm_client.is_available())
        if llm_active:
            try:
                llm_out, llm_usage = self._run_llm_semantic_agent(
                    req=req,
                    brief=brief,
                    scopes=scopes,
                    limits=limits,
                    metrics=metrics,
                    ads=ads,
                    media_observations=media_obs,
                    ab_tests=ab_tests,
                    video_segments=video_segments,
                    deterministic_allocs=base_allocs,
                    deterministic_unalloc=base_unalloc,
                )
                if llm_usage:
                    llm_events.append(llm_usage)
            except Exception as exc:
                warnings.append(f"LLM semantic pass failed, using deterministic fallback: {exc}")
                llm_out = {}

        mode = f"llm:{self.llm_client.provider}" if (llm_active and llm_out) else "deterministic-offline"

        blocked_pairs = set(offline_blocked)
        for bp in llm_out.get("blocked_pairs") or []:
            if isinstance(bp, dict) and bp.get("ad_variant_id") and bp.get("scope_id"):
                blocked_pairs.add((str(bp["ad_variant_id"]), str(bp["scope_id"])))

        sec_op_override = llm_out.get("secondary_operator_override")
        if sec_op_override in {"<", "<=", ">", ">="}:
            metrics = compute_case_metrics(self.store, req, secondary_operator_override=sec_op_override)
            metrics, more_blocked = _apply_offline_cohort_adjustments(req, metrics, ads, limits)
            blocked_pairs.update(more_blocked)

        min_out = llm_out.get("min_confirmed_outcomes")
        min_out_int = int(min_out) if isinstance(min_out, int) and min_out >= 1 else 1

        final_allocs, final_unalloc = allocate_budget_deterministic(
            self.store,
            req,
            metrics,
            blocked_pairs=blocked_pairs,
            min_confirmed_outcomes=min_out_int,
        )

        violations = validate_constraints(self.store, req, final_allocs, metrics)
        if violations:
            warnings.extend(violations)
            base_post_allocs, base_post_unalloc = allocate_budget_deterministic(
                self.store, req, metrics, blocked_pairs=offline_blocked
            )
            violations2 = validate_constraints(self.store, req, base_post_allocs, metrics)
            if not violations2:
                final_allocs, final_unalloc = base_post_allocs, base_post_unalloc
            else:
                warnings.extend(violations2)
                final_allocs = []
                final_unalloc = round(float(req.budget_usd), 2)

        log_tool(
            "validate_constraints",
            {"allocations_count": len(final_allocs)},
            f"Validated {len(final_allocs)} allocations, unallocated=${final_unalloc}",
            [a.scope.scope_id for a in final_allocs],
        )

        comparisons = build_comparisons_deterministic(self.store, req, metrics)

        creative_recs: list[CreativeRecommendationItem] = []
        if llm_out:
            for item in llm_out.get("creative_recommendations") or []:
                if isinstance(item, dict) and item.get("element") and item.get("proposed_change"):
                    ad_id_val = item.get("ad_variant_id")
                    if ad_id_val and ad_id_val not in {a["ad_id"] for a in ads}:
                        ad_id_val = None
                    creative_recs.append(
                        CreativeRecommendationItem(
                            ad_variant_id=ad_id_val,
                            element=str(item["element"]),
                            proposed_change=str(item["proposed_change"]),
                            reference=item.get("reference"),
                            reason=item.get("reason"),
                            source_id=item.get("source_id"),
                        )
                    )
            updates_by_id = {
                u["comparison_id"]: u
                for u in (llm_out.get("analyzed_comparison_updates") or [])
                if isinstance(u, dict) and u.get("comparison_id")
            }
            for cp in comparisons:
                if cp.comparison_id and cp.comparison_id in updates_by_id:
                    u = updates_by_id[cp.comparison_id]
                    if u.get("finding"):
                        cp.finding = str(u["finding"])
                    if isinstance(u.get("varied"), list) and u["varied"]:
                        cp.varied = [str(x) for x in u["varied"]]
                    if isinstance(u.get("held_fixed"), list) and u["held_fixed"]:
                        cp.held_fixed = [str(x) for x in u["held_fixed"]]

            prop = llm_out.get("proposed_comparison")
            if isinstance(prop, dict) and prop.get("decision_rule"):
                est_cost, det_fits_deadline = _extract_test_cost_and_deadline(req, limits)
                if est_cost is None and prop.get("estimated_cost_usd") is not None:
                    est_cost = float(prop["estimated_cost_usd"])
                p_comp = ComparisonItem(
                    status="proposed",
                    comparison_id=None,
                    arms=[str(x) for x in (prop.get("arms") or ["Control", "Treatment"])],
                    varied=[str(x) for x in (prop.get("varied") or ["Single creative change"])],
                    held_fixed=[str(x) for x in (prop.get("held_fixed") or ["Eligible audience", "Placement", "Offer", "CTA"])],
                    decision_rule=str(prop["decision_rule"]),
                )
                if est_cost is not None:
                    p_comp.estimated_cost_usd = round(est_cost, 2)
                    p_comp.available_for_test_usd = round(final_unalloc, 2)
                    p_comp.fits_budget = round(final_unalloc, 2) >= round(est_cost, 2)
                if det_fits_deadline is not None:
                    p_comp.fits_deadline = det_fits_deadline
                elif prop.get("fits_deadline") is not None:
                    p_comp.fits_deadline = bool(prop["fits_deadline"])
                comparisons.append(p_comp)

            rationale = str(llm_out.get("rationale") or "").strip()
            if not rationale:
                _, _, rationale = self._build_offline_creative_and_test(
                    req, metrics, deliveries, limits, video_segments, final_allocs, final_unalloc
                )
        else:
            creative_recs, extra_comps, rationale = self._build_offline_creative_and_test(
                req, metrics, deliveries, limits, video_segments, final_allocs, final_unalloc
            )
            comparisons.extend(extra_comps)

        evidence_refs = collect_evidence_refs(self.store, req, metrics)

        plan = CampaignPlan(
            case_id=req.case_id,
            allocations=final_allocs,
            unallocated_budget_usd=final_unalloc,
            decision_metrics=metrics,
            creative_recommendations=creative_recs,
            comparisons=comparisons,
            evidence_refs=evidence_refs,
            rationale=rationale,
        )

        return AgentTrace(
            case_id=req.case_id,
            campaign_id=req.campaign_id,
            as_of=req.as_of,
            mode=mode,
            tool_calls=tool_calls,
            llm_calls=llm_events,
            warnings=warnings,
            plan=plan,
        )

    def save_trace(self, trace: AgentTrace) -> Path:
        self.settings.traces_dir.mkdir(parents=True, exist_ok=True)
        out = self.settings.traces_dir / f"{trace.case_id}.json"
        out.write_text(trace.model_dump_json(indent=2), encoding="utf-8")
        return out
