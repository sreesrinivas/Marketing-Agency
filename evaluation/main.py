from __future__ import annotations

import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

CODE_DIR = Path(__file__).resolve().parent.parent
if str(CODE_DIR) not in sys.path:
    sys.path.insert(0, str(CODE_DIR))

from agent.config import Settings, get_settings
from agent.datastore import DataStore
from agent.orchestrator import _apply_offline_cohort_adjustments, _extract_test_cost_and_deadline
from agent.schemas import AgentTrace, CampaignPlan, CaseRequest, EvalCheckDetail, EvalVerdict
from agent.tools import compute_case_metrics, get_effective_ad_limits, validate_constraints


def evaluate_case(
    store: DataStore,
    req: CaseRequest,
    plan: CampaignPlan,
    trace: AgentTrace | None = None,
) -> EvalVerdict:
    """Evaluate a single campaign plan across Evidence, Reasoning, Decision, and Output Contract."""
    checks: list[EvalCheckDetail] = []

    budget_sum = round(sum(a.allocation_usd for a in plan.allocations) + plan.unallocated_budget_usd, 2)
    checks.append(
        EvalCheckDetail(
            category="output",
            check_name="case_id_and_rationale",
            passed=(plan.case_id == req.case_id and bool(plan.rationale.strip())),
            detail=f"case_id={plan.case_id}, rationale_len={len(plan.rationale.strip())}",
        )
    )

    scopes = store.get_case_scopes(req.case_id)
    scope_ids = [s["scope_id"] for s in scopes]
    deliveries = store.get_deliveries(scope_ids, as_of=req.as_of)
    del_ids = [d["delivery_id"] for d in deliveries]
    delivered_ads = {d["ad_id"] for d in deliveries}
    limits = get_effective_ad_limits(store, scope_ids, as_of=req.as_of)
    ads = store.get_campaign_ads(req.campaign_id, include_peer=True)
    campaign_ad_ids = {a["ad_id"] for a in ads}

    valid_source_ids: set[str] = {req.case_id, req.campaign_id}
    valid_source_ids.update(scope_ids)
    valid_source_ids.update(del_ids)
    valid_source_ids.update(o["report_id"] for o in store.get_outcome_reports(del_ids, as_of=req.as_of))
    valid_source_ids.update(s["report_id"] for s in store.get_secondary_reports(del_ids, as_of=req.as_of))
    valid_source_ids.update(l["limit_id"] for l in limits.values())
    valid_source_ids.update(a["comparison_id"] for a in store.get_ab_tests(del_ids, as_of=req.as_of))
    valid_source_ids.update(v["segment_report_id"] for v in store.get_video_segments(del_ids, as_of=req.as_of))
    valid_source_ids.update(delivered_ads)

    cited_ids = [e.source_id for e in plan.evidence_refs]
    unknown_cites = [cid for cid in cited_ids if cid not in valid_source_ids]
    bad_creative_targets = [
        cr.ad_variant_id
        for cr in plan.creative_recommendations
        if cr.ad_variant_id is not None and cr.ad_variant_id not in campaign_ad_ids
    ]
    checks.append(
        EvalCheckDetail(
            category="evidence",
            check_name="as_of_cutoff_and_valid_citations",
            passed=(len(cited_ids) > 0 and len(unknown_cites) == 0 and len(bad_creative_targets) == 0),
            detail=f"cited={len(cited_ids)}, invalid_cites={unknown_cites}, undelivered_creative_targets={bad_creative_targets}",
        )
    )

    if trace is not None:
        tools_used = {t.tool_name for t in trace.tool_calls}
        required_tools = {"get_client_brief", "get_case_scopes", "get_ad_performance", "calculate_metrics", "validate_constraints"}
        missing_tools = sorted(required_tools - tools_used)
        checks.append(
            EvalCheckDetail(
                category="evidence",
                check_name="required_tool_retrieval",
                passed=(len(missing_tools) == 0),
                detail=f"missing_tools={missing_tools}" if missing_tools else "All core retrieval and validation tools invoked",
            )
        )

    raw_expected = compute_case_metrics(store, req)
    expected_metrics, _ = _apply_offline_cohort_adjustments(req, raw_expected, ads, limits)
    exp_map = {(m.ad_variant_id, m.scope.scope_id): m for m in expected_metrics}
    got_map = {(m.ad_variant_id, m.scope.scope_id): m for m in plan.decision_metrics}

    metric_mismatches: list[str] = []
    missing_cohorts = sorted(set(exp_map.keys()) - set(got_map.keys()))
    if missing_cohorts:
        metric_mismatches.append(f"missing_cohorts={missing_cohorts[:3]}")

    for key, dm in got_map.items():
        em = exp_map.get(key)
        if not em:
            continue
        if em.primary.value is not None and dm.primary.value is not None:
            if abs(em.primary.value - dm.primary.value) > 0.05:
                metric_mismatches.append(f"{key} primary {dm.primary.value} vs {em.primary.value}")
        if dm.secondary.name != em.secondary.name and em.secondary.status != "unavailable":
            metric_mismatches.append(f"{key} sec_name {dm.secondary.name} vs {em.secondary.name}")
        if em.secondary.value is not None and dm.secondary.value is not None:
            if abs(em.secondary.value - dm.secondary.value) > 0.05:
                metric_mismatches.append(f"{key} sec_val {dm.secondary.value} vs {em.secondary.value}")
        if dm.secondary.meets_limit != em.secondary.meets_limit and em.secondary.status != "projected":
            metric_mismatches.append(f"{key} meets_limit {dm.secondary.meets_limit} vs {em.secondary.meets_limit}")

    checks.append(
        EvalCheckDetail(
            category="reasoning",
            check_name="metric_math_consistency",
            passed=(len(metric_mismatches) == 0),
            detail="All cohort metrics match ground truth" if not metric_mismatches else "; ".join(metric_mismatches[:4]),
        )
    )

    comp_ok = True
    comp_detail = "No comparisons required/present"
    if plan.comparisons:
        bad_comps: list[str] = []
        _, exp_fits_deadline = _extract_test_cost_and_deadline(req, limits)
        for cp in plan.comparisons:
            if len(cp.arms) != len(set(cp.arms)):
                bad_comps.append(f"duplicate arms {cp.arms}")
            if cp.status == "proposed":
                if not cp.arms or not cp.varied or not cp.held_fixed or not cp.decision_rule:
                    bad_comps.append("proposed test missing arms/varied/held_fixed/decision_rule")
                if cp.estimated_cost_usd is not None and cp.available_for_test_usd is not None:
                    expected_fits = round(cp.available_for_test_usd, 2) >= round(cp.estimated_cost_usd, 2)
                    if cp.fits_budget != expected_fits:
                        bad_comps.append("fits_budget mismatch")
                if exp_fits_deadline is not None and cp.fits_deadline != exp_fits_deadline:
                    bad_comps.append(f"fits_deadline {cp.fits_deadline} vs {exp_fits_deadline}")
            elif cp.status == "analyzed":
                if not cp.comparison_id or not cp.finding:
                    bad_comps.append("analyzed test missing comparison_id or finding")
        comp_ok = len(bad_comps) == 0
        comp_detail = "; ".join(bad_comps) if bad_comps else f"{len(plan.comparisons)} comparison(s) well-formed"
    checks.append(
        EvalCheckDetail(
            category="reasoning",
            check_name="comparison_and_test_validity",
            passed=comp_ok,
            detail=comp_detail,
        )
    )

    reconciles = abs(budget_sum - round(float(req.budget_usd), 2)) <= 0.02
    checks.append(
        EvalCheckDetail(
            category="decision",
            check_name="budget_reconciliation",
            passed=reconciles,
            detail=f"allocated+unallocated=${budget_sum} vs budget=${req.budget_usd}",
        )
    )

    violations = validate_constraints(store, req, plan.allocations, plan.decision_metrics)
    checks.append(
        EvalCheckDetail(
            category="decision",
            check_name="hard_constraints_and_limits",
            passed=(len(violations) == 0),
            detail="All eligibility, cap, shared-cap, block, and secondary constraints satisfied" if not violations else "; ".join(violations),
        )
    )

    passed_cnt = sum(1 for c in checks if c.passed)
    score = round(100.0 * passed_cnt / len(checks), 1)
    hard_fail = any(not c.passed and c.category in {"decision", "output"} for c in checks)
    if hard_fail:
        verdict = "FAIL"
    elif passed_cnt < len(checks):
        verdict = "WARN"
    else:
        verdict = "PASS"

    failed_names = [c.check_name for c in checks if not c.passed]
    summary = "All checks passed." if not failed_names else f"Issues in: {', '.join(failed_names)}"
    return EvalVerdict(
        case_id=req.case_id,
        campaign_id=req.campaign_id,
        verdict=verdict,  # type: ignore[arg-type]
        score=score,
        checks=checks,
        summary=summary,
    )


def generate_evaluation_reports(settings: Settings, requests: list[CaseRequest]) -> tuple[list[EvalVerdict], Path, Path]:
    """Run evaluator across all requests using saved traces and write evaluation.md & usage_report.md."""
    store = DataStore(settings.dataset_dir)
    verdicts: list[EvalVerdict] = []
    traces: list[AgentTrace] = []

    for req in requests:
        trace_path = settings.traces_dir / f"{req.case_id}.json"
        if not trace_path.exists():
            verdicts.append(
                EvalVerdict(
                    case_id=req.case_id,
                    campaign_id=req.campaign_id,
                    verdict="FAIL",
                    score=0.0,
                    checks=[
                        EvalCheckDetail(
                            category="output",
                            check_name="trace_exists",
                            passed=False,
                            detail=f"Missing trace file {trace_path}",
                        )
                    ],
                    summary="Missing agent trace",
                )
            )
            continue
        trace = AgentTrace.model_validate_json(trace_path.read_text(encoding="utf-8"))
        traces.append(trace)
        verdicts.append(evaluate_case(store, req, trace.plan, trace))

    settings.evaluation_dir.mkdir(parents=True, exist_ok=True)
    eval_md_path = settings.evaluation_dir / "evaluation.md"
    usage_md_path = settings.evaluation_dir / "usage_report.md"

    pass_cnt = sum(1 for v in verdicts if v.verdict == "PASS")
    warn_cnt = sum(1 for v in verdicts if v.verdict == "WARN")
    fail_cnt = sum(1 for v in verdicts if v.verdict == "FAIL")
    avg_score = round(sum(v.score for v in verdicts) / max(len(verdicts), 1), 2)

    lines = [
        "# Automated Agent Evaluation Report",
        "",
        f"- **Total Scored Requests Evaluated:** {len(verdicts)}",
        f"- **PASS:** {pass_cnt} | **WARN:** {warn_cnt} | **FAIL:** {fail_cnt}",
        f"- **Average Score:** {avg_score}%",
        "",
        "## Per-Case Verdicts",
        "",
        "| Case ID | Campaign ID | Verdict | Score | Summary |",
        "| --- | --- | --- | ---: | --- |",
    ]
    for v in verdicts:
        lines.append(f"| {v.case_id} | {v.campaign_id} | {v.verdict} | {v.score:.1f}% | {v.summary} |")

    eval_md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    by_model: dict[tuple[str, str], dict[str, Any]] = defaultdict(
        lambda: {"calls": 0, "in_tokens": 0, "out_tokens": 0, "cost_usd": 0.0}
    )
    for t in traces:
        for ev in t.llm_calls:
            entry = by_model[(ev.provider, ev.model)]
            entry["calls"] += 1
            entry["in_tokens"] += ev.input_tokens
            entry["out_tokens"] += ev.output_tokens
            entry["cost_usd"] += ev.estimated_cost_usd

    n_req = max(len(requests), 1)
    total_calls = sum(v["calls"] for v in by_model.values())
    total_in = sum(v["in_tokens"] for v in by_model.values())
    total_out = sum(v["out_tokens"] for v in by_model.values())
    total_tok = total_in + total_out
    total_cost = sum(v["cost_usd"] for v in by_model.values())

    ulines = [
        "# Token Usage and Cost Analysis",
        "",
        f"- **Requests in Run:** {len(requests)}",
        f"- **Total Model Calls:** {total_calls}",
        f"- **Total Input Tokens:** {total_in:,}",
        f"- **Total Output Tokens:** {total_out:,}",
        f"- **Total Tokens:** {total_tok:,}",
        f"- **Average Tokens per Request:** {total_tok / n_req:,.2f}",
        f"- **Estimated Total Cost (USD):** ${total_cost:.6f}",
        f"- **Estimated Cost per Request (USD):** ${total_cost / n_req:.6f}",
        "",
        "## Per-Model Breakdown",
        "",
        "| Provider | Model | Model Calls | Input Tokens | Output Tokens | Total Tokens | Estimated Cost (USD) |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    if by_model:
        for (prov, mod), stats in sorted(by_model.items()):
            tot = stats["in_tokens"] + stats["out_tokens"]
            ulines.append(
                f"| {prov} | {mod} | {stats['calls']} | {stats['in_tokens']:,} | {stats['out_tokens']:,} | {tot:,} | ${stats['cost_usd']:.6f} |"
            )
    else:
        ulines.append("| deterministic-local | none (offline run) | 0 | 0 | 0 | 0 | $0.000000 |")

    usage_md_path.write_text("\n".join(ulines) + "\n", encoding="utf-8")
    return verdicts, eval_md_path, usage_md_path


if __name__ == "__main__":
    cfg = get_settings()
    ds = DataStore(cfg.dataset_dir)
    reqs = ds.load_scored_requests()
    verdicts, ep, up = generate_evaluation_reports(cfg, reqs)
    print(f"Evaluated {len(verdicts)} cases -> {ep} & {up}")
