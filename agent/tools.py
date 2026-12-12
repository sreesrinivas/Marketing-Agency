from __future__ import annotations

import math
import re
from collections import defaultdict
from typing import Any, Optional

from agent.datastore import DataStore
from agent.schemas import (
    AllocationItem,
    CaseRequest,
    ComparisonItem,
    DecisionMetricItem,
    EvidenceRefItem,
    PrimaryMetric,
    ScopeRef,
    SecondaryMetric,
)


def _latest_reports_by_delivery(
    reports: list[dict[str, Any]], key_field: str
) -> dict[tuple[str, str], dict[str, Any]]:
    latest: dict[tuple[str, str], dict[str, Any]] = {}
    for row in reports:
        key = (row["delivery_id"], row[key_field])
        prev = latest.get(key)
        if prev is None or (row["reported_on"], row["report_id"]) > (
            prev["reported_on"],
            prev["report_id"],
        ):
            latest[key] = row
    return latest


def _latest_secondary_by_delivery(
    reports: list[dict[str, Any]], preferred_metric: str
) -> dict[str, dict[str, Any]]:
    """Select the latest secondary report matching preferred_metric.

    Never substitutes an unrelated secondary metric if any delivery in the case
    reports preferred_metric. Only falls back to a uniform alias when zero rows
    across the case match preferred_metric and all rows share one metric name.
    """
    by_del: dict[str, list[dict[str, Any]]] = defaultdict(list)
    has_preferred = any(r["metric"] == preferred_metric for r in reports)
    distinct_metrics = {r["metric"] for r in reports if r.get("metric")}
    single_alias = len(distinct_metrics) == 1

    for row in reports:
        by_del[row["delivery_id"]].append(row)

    selected: dict[str, dict[str, Any]] = {}
    for del_id, rows in by_del.items():
        matching = [r for r in rows if r["metric"] == preferred_metric]
        if matching:
            matching.sort(key=lambda r: (r["reported_on"], r["report_id"]))
            selected[del_id] = matching[-1]
        elif not has_preferred and single_alias:
            rows.sort(key=lambda r: (r["reported_on"], r["report_id"]))
            selected[del_id] = rows[-1]
    return selected


def get_effective_ad_limits(
    store: DataStore, scope_ids: list[str], as_of: str
) -> dict[tuple[str, str], dict[str, Any]]:
    """Return the latest active ad_limit per (scope_id, ad_id) as of cutoff."""
    rows = store.get_ad_limits(scope_ids, as_of=as_of)
    latest: dict[tuple[str, str], dict[str, Any]] = {}
    for row in rows:
        key = (row["scope_id"], row["ad_id"])
        if key not in latest:
            latest[key] = row
    return latest


def check_secondary_limit(
    value: Optional[float], operator: str, limit: float
) -> Optional[bool]:
    if value is None:
        return None
    if operator == "<=":
        return value <= limit
    if operator == "<":
        return value < limit
    if operator == ">=":
        return value >= limit
    if operator == ">":
        return value > limit
    return None


def extract_signed_contribution_per_ad(
    req: CaseRequest, limits: dict[tuple[str, str], dict[str, Any]]
) -> dict[str, float]:
    """Extract per-ad signed contribution values from request text or active ad_limits."""
    per_ad: dict[str, float] = {}
    for m in re.finditer(
        r"\$([0-9]+(?:\.[0-9]+)?)\s*(?:per\s+[\w\s-]+?)?\s+for\s+(ad_\d+)",
        req.question,
        re.IGNORECASE,
    ):
        per_ad[m.group(2)] = float(m.group(1))
    for m in re.finditer(
        r"(ad_\d+)\s*(?:has|at|is|:)?\s*\$([0-9]+(?:\.[0-9]+)?)",
        req.question,
        re.IGNORECASE,
    ):
        per_ad.setdefault(m.group(1), float(m.group(2)))

    for (_, ad_id), lim in limits.items():
        reason = lim.get("reason") or ""
        m = re.search(
            r"Contribution\s+is\s+\$([0-9]+(?:\.[0-9]+)?)\s+per\s+qualifying",
            reason,
            re.IGNORECASE,
        )
        if m:
            per_ad[ad_id] = float(m.group(1))
    return per_ad


def extract_shared_caps(req: CaseRequest) -> list[tuple[set[str], float]]:
    """Extract active shared multi-ad caps as of req.as_of from the request text."""
    q = req.question
    covered_ads: set[str] = set()
    m_cov = re.search(r"shared cap covers\s+([^\.]+)", q, re.IGNORECASE)
    if m_cov:
        covered_ads.update(re.findall(r"ad_\d+", m_cov.group(1)))
    if not covered_ads:
        return []

    dated_caps: list[tuple[str, float]] = []
    for m in re.finditer(
        r"shared cap published and effective on\s+(\d{4}-\d{2}-\d{2})\s+(?:was|is)\s+\$([0-9]+(?:\.[0-9]+)?)",
        q,
        re.IGNORECASE,
    ):
        eff_date, cap_val = m.group(1), float(m.group(2))
        if eff_date <= req.as_of:
            dated_caps.append((eff_date, cap_val))

    if dated_caps:
        dated_caps.sort(key=lambda x: x[0])
        return [(covered_ads, dated_caps[-1][1])]

    m_plain = re.search(r"shared cap\s+(?:is|of)\s+\$([0-9]+(?:\.[0-9]+)?)", q, re.IGNORECASE)
    if m_plain:
        return [(covered_ads, float(m_plain.group(1)))]
    return []


def is_indivisible_booking(
    req: CaseRequest, limits: dict[tuple[str, str], dict[str, Any]]
) -> bool:
    q_lower = req.question.lower()
    if any(
        phrase in q_lower
        for phrase in (
            "full-budget alternatives",
            "use at most one",
            "book at most one complete block",
            "no partial blocks",
            "no partial placement",
        )
    ):
        return True
    for lim in limits.values():
        reason = (lim.get("reason") or "").lower()
        if "indivisible booking" in reason or "no partial placement" in reason or "full block price" in reason:
            return True
    return False


def compute_case_metrics(
    store: DataStore,
    req: CaseRequest,
    ad_unit_value_overrides: Optional[dict[str, float]] = None,
    secondary_operator_override: Optional[str] = None,
) -> list[DecisionMetricItem]:
    """Deterministically compute primary and secondary metrics per (ad_id, scope_id) as of req.as_of."""
    scopes = store.get_case_scopes(req.case_id)
    scope_ids = [s["scope_id"] for s in scopes]
    deliveries = store.get_deliveries(scope_ids, as_of=req.as_of)
    del_ids = [d["delivery_id"] for d in deliveries]

    outcome_rows = store.get_outcome_reports(del_ids, as_of=req.as_of)
    latest_outcomes = _latest_reports_by_delivery(outcome_rows, "event")

    sec_rows = store.get_secondary_reports(del_ids, as_of=req.as_of)
    latest_sec = _latest_secondary_by_delivery(sec_rows, req.secondary_metric)

    limits = get_effective_ad_limits(store, scope_ids, as_of=req.as_of)
    per_ad_values = extract_signed_contribution_per_ad(req, limits)
    if ad_unit_value_overrides:
        per_ad_values.update(ad_unit_value_overrides)

    grouped: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for d in deliveries:
        grouped[(d["ad_id"], d["scope_id"])].append(d)

    op = secondary_operator_override or req.secondary_operator
    results: list[DecisionMetricItem] = []

    for (ad_id, scope_id), group_dels in grouped.items():
        total_spend = round(sum(float(d["spend_usd"] or 0.0) for d in group_dels), 2)

        outcomes_missing = False
        outcomes_pending = False
        total_outcomes = 0
        for d in group_dels:
            rep = latest_outcomes.get((d["delivery_id"], req.success_event))
            if rep is None:
                outcomes_missing = True
            elif rep["count"] is None:
                outcomes_pending = True
            else:
                total_outcomes += int(rep["count"])

        if outcomes_pending:
            prim_status = "pending"
            qual_outcomes: Optional[int] = None
        elif outcomes_missing:
            prim_status = "unavailable"
            qual_outcomes = None
        else:
            prim_status = "confirmed"
            qual_outcomes = total_outcomes

        if req.objective == "cost_per_outcome":
            unit = "USD"
            if qual_outcomes is not None and qual_outcomes > 0:
                prim_val: Optional[float] = round(total_spend / qual_outcomes, 2)
            else:
                prim_val = None
                if prim_status == "confirmed":
                    prim_status = "unavailable"
        elif req.objective == "max_confirmed_outcomes":
            unit = "count"
            prim_val = float(qual_outcomes) if qual_outcomes is not None else None
        else:
            unit = "USD"
            unit_val = per_ad_values.get(ad_id, req.outcome_value_usd)
            inc = float(req.incentive_cost_usd or 0.0)
            if qual_outcomes is not None and unit_val is not None:
                prim_val = round(qual_outcomes * (unit_val - inc) - total_spend, 2)
            else:
                prim_val = None
                if prim_status == "confirmed":
                    prim_status = "unavailable"

        sec_num = 0
        sec_den = 0
        sec_pending = False
        sec_missing = False
        sec_name = req.secondary_metric

        for d in group_dels:
            srep = latest_sec.get(d["delivery_id"])
            if srep is None:
                sec_missing = True
            else:
                sec_name = srep["metric"] or req.secondary_metric
                if srep["numerator"] is None or srep["denominator"] is None or int(srep["denominator"]) == 0:
                    sec_pending = True
                else:
                    sec_num += int(srep["numerator"])
                    sec_den += int(srep["denominator"])

        if sec_pending:
            sec_status = "pending"
            sec_val: Optional[float] = None
            meets: Optional[bool] = None
        elif sec_missing or sec_den == 0:
            sec_status = "unavailable"
            sec_val = None
            meets = None
        else:
            sec_status = "confirmed"
            sec_val = round(100.0 * sec_num / sec_den, 2)
            meets = check_secondary_limit(sec_val, op, float(req.secondary_limit_pct))

        results.append(
            DecisionMetricItem(
                ad_variant_id=ad_id,
                scope=ScopeRef(scope_id=scope_id),
                spend_usd=total_spend,
                qualifying_outcomes=qual_outcomes,
                primary=PrimaryMetric(
                    name=req.objective,
                    value=prim_val,
                    unit=unit,
                    status=prim_status,  # type: ignore[arg-type]
                ),
                secondary=SecondaryMetric(
                    name=sec_name,
                    value=sec_val,
                    unit="percent",
                    status=sec_status,  # type: ignore[arg-type]
                    operator=op,  # type: ignore[arg-type]
                    limit=float(req.secondary_limit_pct),
                    meets_limit=meets,
                    numerator=sec_num if sec_status == "confirmed" else None,
                    denominator=sec_den if sec_status == "confirmed" else None,
                ),
            )
        )

    return results


def _block_price_for_candidate(
    req: CaseRequest,
    scope: dict[str, Any],
    lim: Optional[dict[str, Any]],
) -> float:
    sc_cap = float(scope["max_spend_usd"]) if scope.get("max_spend_usd") is not None else float(req.budget_usd)
    ad_cap = float(lim["max_spend_usd"]) if (lim and lim.get("max_spend_usd") is not None) else sc_cap
    return round(min(float(req.budget_usd), sc_cap, ad_cap), 2)


def _score_candidate(
    req: CaseRequest,
    metric: DecisionMetricItem,
    per_ad_values: dict[str, float],
    scope: dict[str, Any],
    lim: Optional[dict[str, Any]],
    indivisible: bool,
) -> tuple[float, float]:
    spend = metric.spend_usd or 1.0
    qo = float(metric.qualifying_outcomes or 0)

    if indivisible:
        block_price = _block_price_for_candidate(req, scope, lim)
        proj_outcomes = math.floor((block_price / spend) * qo) if spend > 0 else 0
        if req.objective == "net_value":
            unit_val = per_ad_values.get(metric.ad_variant_id, req.outcome_value_usd) or 0.0
            inc = float(req.incentive_cost_usd or 0.0)
            return (proj_outcomes * (unit_val - inc) - block_price, float(proj_outcomes))
        return (float(proj_outcomes), qo / spend if spend > 0 else 0.0)

    if req.objective == "cost_per_outcome":
        cpo = metric.primary.value if metric.primary.value is not None else 1e9
        return (-cpo, qo)
    if req.objective == "max_confirmed_outcomes":
        return (qo / spend if spend > 0 else 0.0, qo)
    unit_val = per_ad_values.get(metric.ad_variant_id, req.outcome_value_usd)
    inc = float(req.incentive_cost_usd or 0.0)
    if unit_val is not None and spend > 0:
        return (((qo * (unit_val - inc)) - spend) / spend, float(metric.primary.value or 0.0))
    return (float(metric.primary.value or -1e9), qo)


def allocate_budget_deterministic(
    store: DataStore,
    req: CaseRequest,
    metrics: list[DecisionMetricItem],
    blocked_pairs: Optional[set[tuple[str, str]]] = None,
    min_confirmed_outcomes: int = 1,
    exclusive_full_budget: bool = False,
) -> tuple[list[AllocationItem], float]:
    """Deterministically allocate budget up to eligible scope, ad, and shared caps without violating secondary limits."""
    if req.budget_usd <= 0:
        return [], 0.0

    scopes = {s["scope_id"]: s for s in store.get_case_scopes(req.case_id)}
    scope_ids = list(scopes.keys())
    limits = get_effective_ad_limits(store, scope_ids, as_of=req.as_of)
    per_ad_values = extract_signed_contribution_per_ad(req, limits)
    shared_caps = extract_shared_caps(req)
    indivisible = exclusive_full_budget or is_indivisible_booking(req, limits)
    blocked = blocked_pairs or set()

    q_lower = req.question.lower()
    m_min = re.search(r"at least\s+(\d+)\s+confirmed\s+outcomes", q_lower)
    if m_min:
        min_confirmed_outcomes = max(min_confirmed_outcomes, int(m_min.group(1)))

    candidates: list[DecisionMetricItem] = []
    for m in metrics:
        sid = m.scope.scope_id
        aid = m.ad_variant_id
        sc = scopes.get(sid)
        if not sc or int(sc.get("eligible") or 0) != 1:
            continue
        if sc.get("max_spend_usd") is not None and float(sc["max_spend_usd"]) <= 0:
            continue
        if (aid, sid) in blocked:
            continue
        if m.secondary.meets_limit is not True:
            continue
        if m.primary.status != "confirmed" or m.primary.value is None:
            continue
        if (m.qualifying_outcomes or 0) < min_confirmed_outcomes:
            continue
        lim = limits.get((sid, aid))
        if lim is not None:
            if lim.get("max_spend_usd") is not None and float(lim["max_spend_usd"]) <= 0:
                continue
            if lim.get("remaining_capacity") is not None and int(lim["remaining_capacity"]) <= 0:
                continue
        if indivisible:
            bp = _block_price_for_candidate(req, sc, lim)
            if bp <= 0 or bp > float(req.budget_usd) + 1e-6:
                continue
            if sc.get("max_spend_usd") is not None and bp > float(sc["max_spend_usd"]) + 1e-6:
                continue
            # Also check shared cap for indivisible block
            if any(aid in ad_set and bp > cap + 1e-6 for ad_set, cap in shared_caps):
                continue
        if req.objective == "net_value":
            unit_val = per_ad_values.get(aid, req.outcome_value_usd)
            inc = float(req.incentive_cost_usd or 0.0)
            if unit_val is None or (m.spend_usd or 0) <= 0:
                continue
            rate = (m.qualifying_outcomes or 0) / float(m.spend_usd or 1.0)
            res_price = _block_price_for_candidate(req, sc, lim)
            proj_outcomes = math.floor(res_price * rate)
            proj_net = proj_outcomes * (unit_val - inc) - res_price
            if proj_net <= 0:
                continue
        candidates.append(m)

    if not candidates:
        return [], round(float(req.budget_usd), 2)

    candidates.sort(
        key=lambda m: _score_candidate(
            req,
            m,
            per_ad_values,
            scopes[m.scope.scope_id],
            limits.get((m.scope.scope_id, m.ad_variant_id)),
            indivisible,
        ),
        reverse=True,
    )

    if indivisible:
        best = candidates[0]
        sid = best.scope.scope_id
        aid = best.ad_variant_id
        amt = _block_price_for_candidate(req, scopes[sid], limits.get((sid, aid)))
        unalloc = round(float(req.budget_usd) - amt, 2)
        return [AllocationItem(ad_variant_id=aid, scope=ScopeRef(scope_id=sid), allocation_usd=amt)], unalloc

    remaining_budget = float(req.budget_usd)
    scope_remaining: dict[str, float] = {
        sid: float(sc["max_spend_usd"]) if sc.get("max_spend_usd") is not None else float(req.budget_usd)
        for sid, sc in scopes.items()
    }
    shared_remaining: list[tuple[set[str], float]] = [(s, c) for s, c in shared_caps]

    def _apply_shared_cap(ad_id: str, desired: float) -> float:
        allowed = desired
        for ad_set, rem in shared_remaining:
            if ad_id in ad_set:
                allowed = min(allowed, rem)
        return round(max(0.0, allowed), 2)

    def _consume_shared_cap(ad_id: str, spent: float) -> None:
        for idx, (ad_set, rem) in enumerate(shared_remaining):
            if ad_id in ad_set:
                shared_remaining[idx] = (ad_set, round(max(0.0, rem - spent), 2))

    allocations: list[AllocationItem] = []
    funded_scopes: set[str] = set()

    for m in candidates:
        if remaining_budget <= 1e-6:
            break
        sid = m.scope.scope_id
        aid = m.ad_variant_id
        if sid in funded_scopes:
            continue
        sc_rem = scope_remaining.get(sid, 0.0)
        if sc_rem <= 1e-6:
            continue
        lim = limits.get((sid, aid))
        ad_cap = float(lim["max_spend_usd"]) if (lim and lim.get("max_spend_usd") is not None) else sc_rem
        amt = _apply_shared_cap(aid, round(min(remaining_budget, sc_rem, ad_cap), 2))
        if amt > 0:
            allocations.append(AllocationItem(ad_variant_id=aid, scope=ScopeRef(scope_id=sid), allocation_usd=amt))
            remaining_budget = round(remaining_budget - amt, 2)
            scope_remaining[sid] = round(sc_rem - amt, 2)
            _consume_shared_cap(aid, amt)
            funded_scopes.add(sid)

    if remaining_budget > 1e-6:
        used_pairs = {(a.ad_variant_id, a.scope.scope_id) for a in allocations}
        for m in candidates:
            if remaining_budget <= 1e-6:
                break
            sid = m.scope.scope_id
            aid = m.ad_variant_id
            if (aid, sid) in used_pairs:
                continue
            sc_rem = scope_remaining.get(sid, 0.0)
            if sc_rem <= 1e-6:
                continue
            lim = limits.get((sid, aid))
            ad_cap = float(lim["max_spend_usd"]) if (lim and lim.get("max_spend_usd") is not None) else sc_rem
            amt = _apply_shared_cap(aid, round(min(remaining_budget, sc_rem, ad_cap), 2))
            if amt > 0:
                allocations.append(AllocationItem(ad_variant_id=aid, scope=ScopeRef(scope_id=sid), allocation_usd=amt))
                remaining_budget = round(remaining_budget - amt, 2)
                scope_remaining[sid] = round(sc_rem - amt, 2)
                _consume_shared_cap(aid, amt)
                used_pairs.add((aid, sid))

    return allocations, round(max(0.0, remaining_budget), 2)


def validate_constraints(
    store: DataStore,
    req: CaseRequest,
    allocations: list[AllocationItem],
    metrics: list[DecisionMetricItem],
) -> list[str]:
    """Return list of constraint violations (empty list means valid)."""
    violations: list[str] = []
    scopes = {s["scope_id"]: s for s in store.get_case_scopes(req.case_id)}
    limits = get_effective_ad_limits(store, list(scopes.keys()), as_of=req.as_of)
    shared_caps = extract_shared_caps(req)
    indivisible = is_indivisible_booking(req, limits)
    metrics_map = {(m.ad_variant_id, m.scope.scope_id): m for m in metrics}

    total_alloc = sum(float(a.allocation_usd) for a in allocations)
    if total_alloc > float(req.budget_usd) + 1e-6:
        violations.append(
            f"Total allocated budget (${total_alloc:.2f}) exceeds request budget (${req.budget_usd:.2f})."
        )

    if indivisible and len(allocations) > 1:
        violations.append(
            f"Indivisible single-block request allows at most 1 allocation, found {len(allocations)}."
        )

    scope_totals: dict[str, float] = defaultdict(float)
    ad_totals: dict[str, float] = defaultdict(float)

    for a in allocations:
        sid = a.scope.scope_id
        aid = a.ad_variant_id
        amt = float(a.allocation_usd)
        if amt < 0:
            violations.append(f"Negative allocation {amt} for ({aid}, {sid}).")
        sc = scopes.get(sid)
        if not sc:
            violations.append(f"Unknown scope {sid} for case {req.case_id}.")
            continue
        if int(sc.get("eligible") or 0) != 1:
            violations.append(f"Scope {sid} is ineligible for allocation.")
        scope_totals[sid] += amt
        ad_totals[aid] += amt

        lim = limits.get((sid, aid))
        if lim and lim.get("max_spend_usd") is not None and amt > float(lim["max_spend_usd"]) + 1e-6:
            violations.append(
                f"Allocation ${amt:.2f} for ({aid}, {sid}) exceeds ad limit ${lim['max_spend_usd']:.2f}."
            )
        if indivisible and amt > 0:
            bp = _block_price_for_candidate(req, sc, lim)
            if abs(amt - bp) > 1e-6:
                violations.append(
                    f"Indivisible booking ({aid}, {sid}) allocated ${amt:.2f} instead of block price ${bp:.2f}."
                )

        m = metrics_map.get((aid, sid))
        if not m:
            violations.append(f"No delivery evidence found for funded pair ({aid}, {sid}).")
        else:
            if m.secondary.meets_limit is False:
                violations.append(
                    f"Funded pair ({aid}, {sid}) violates secondary limit ({m.secondary.name}={m.secondary.value} {m.secondary.operator} {m.secondary.limit})."
                )
            elif m.secondary.meets_limit is None:
                violations.append(
                    f"Funded pair ({aid}, {sid}) has unresolved secondary metric ({m.secondary.status})."
                )

    for sid, stot in scope_totals.items():
        sc = scopes.get(sid)
        if sc and sc.get("max_spend_usd") is not None and stot > float(sc["max_spend_usd"]) + 1e-6:
            violations.append(
                f"Scope {sid} total allocation ${stot:.2f} exceeds scope cap ${sc['max_spend_usd']:.2f}."
            )

    for ad_set, cap in shared_caps:
        joint = sum(ad_totals.get(aid, 0.0) for aid in ad_set)
        if joint > cap + 1e-6:
            violations.append(
                f"Shared cap across {sorted(ad_set)} exceeded: ${joint:.2f} > ${cap:.2f}."
            )

    return violations


def build_comparisons_deterministic(
    store: DataStore,
    req: CaseRequest,
    metrics: list[DecisionMetricItem],
) -> list[ComparisonItem]:
    """Build analyzed comparisons from completed A/B tests visible as of req.as_of, pooling multi-delivery arms."""
    scopes = store.get_case_scopes(req.case_id)
    scope_ids = [s["scope_id"] for s in scopes]
    deliveries = {d["delivery_id"]: d for d in store.get_deliveries(scope_ids, as_of=req.as_of)}
    ab_rows = store.get_ab_tests(list(deliveries.keys()), as_of=req.as_of)
    if not ab_rows:
        return []

    by_comp: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in ab_rows:
        by_comp[row["comparison_id"]].append(row)

    del_ids = list(deliveries.keys())
    latest_outcomes = _latest_reports_by_delivery(store.get_outcome_reports(del_ids, as_of=req.as_of), "event")
    latest_sec = _latest_secondary_by_delivery(store.get_secondary_reports(del_ids, as_of=req.as_of), req.secondary_metric)
    sec_op = metrics[0].secondary.operator if metrics else req.secondary_operator

    comparisons: list[ComparisonItem] = []

    for comp_id, rows in by_comp.items():
        by_arm: dict[str, list[dict[str, Any]]] = defaultdict(list)
        varied: list[str] = []
        held_fixed: list[str] = []

        for r in rows:
            by_arm[r["arm_id"]].append(r)
            if r.get("changed_element"):
                varied.append(r["changed_element"])
            if r.get("held_fixed"):
                held_fixed.append(r["held_fixed"])

        arms = sorted(by_arm.keys())
        findings: list[str] = []

        for arm_id in arms:
            arm_dels = [deliveries[r["delivery_id"]] for r in by_arm[arm_id] if r["delivery_id"] in deliveries]
            if not arm_dels:
                continue
            arm_del_ids = [d["delivery_id"] for d in arm_dels]
            ad_ids = sorted({d["ad_id"] for d in arm_dels})
            spend = round(sum(float(d["spend_usd"] or 0.0) for d in arm_dels), 2)

            out_ok = True
            total_out = 0
            for d in arm_dels:
                rep = latest_outcomes.get((d["delivery_id"], req.success_event))
                if rep is None or rep["count"] is None:
                    out_ok = False
                else:
                    total_out += int(rep["count"])

            sec_num = 0
            sec_den = 0
            sec_ok = True
            for d in arm_dels:
                srep = latest_sec.get(d["delivery_id"])
                if srep is None or srep["numerator"] is None or not srep["denominator"]:
                    sec_ok = False
                else:
                    sec_num += int(srep["numerator"])
                    sec_den += int(srep["denominator"])

            prim_str = (
                f"${round(spend / total_out, 2)}/outcome"
                if (out_ok and total_out > 0 and req.objective == "cost_per_outcome")
                else f"{total_out if out_ok else 'pending'} outcomes"
            )
            if sec_ok and sec_den > 0:
                sec_pct = round(100.0 * sec_num / sec_den, 2)
                passed = check_secondary_limit(sec_pct, sec_op, float(req.secondary_limit_pct))
                sec_str = f"{sec_pct}% ({sec_num}/{sec_den}, {'passes' if passed else 'fails'} {sec_op}{req.secondary_limit_pct}%)"
            else:
                sec_str = "pending/unavailable"

            del_note = f"[{', '.join(arm_del_ids)}]" if len(arm_del_ids) > 1 else arm_del_ids[0]
            findings.append(
                f"{arm_id} ({'/'.join(ad_ids)}, {del_note}): spend=${spend}, outcomes={total_out if out_ok else 'pending'}, {prim_str}, {req.secondary_metric}={sec_str}"
            )

        comparisons.append(
            ComparisonItem(
                status="analyzed",
                comparison_id=comp_id,
                arms=arms,
                varied=list(dict.fromkeys(varied))[:3],
                held_fixed=list(dict.fromkeys(held_fixed))[:3],
                finding="; ".join(findings),
            )
        )

    return comparisons


def collect_evidence_refs(
    store: DataStore, req: CaseRequest, metrics: list[DecisionMetricItem]
) -> list[EvidenceRefItem]:
    """Collect traceable source_id references across request, scopes, deliveries, outcomes, secondary reports, limits, ab_tests, video_segments."""
    refs: list[EvidenceRefItem] = [
        EvidenceRefItem(
            source_id=req.case_id,
            detail=f"Objective {req.objective} ({req.success_event}); budget ${req.budget_usd:.0f}; cutoff {req.as_of}; secondary {req.secondary_metric} {req.secondary_operator} {req.secondary_limit_pct}%.",
        )
    ]
    scopes = store.get_case_scopes(req.case_id)
    for sc in scopes:
        cap_txt = f"cap ${sc['max_spend_usd']:.0f}" if sc.get("max_spend_usd") is not None else "no cap"
        elig_txt = "Eligible" if int(sc.get("eligible") or 0) == 1 else "Ineligible"
        refs.append(
            EvidenceRefItem(
                source_id=sc["scope_id"],
                detail=f"{elig_txt} placement in {sc['region']} ({sc['platform']}/{sc['channel']}, {sc['os']}). {cap_txt}.",
            )
        )

    scope_ids = [s["scope_id"] for s in scopes]
    deliveries = store.get_deliveries(scope_ids, as_of=req.as_of)
    del_ids = [d["delivery_id"] for d in deliveries]

    for d in deliveries:
        refs.append(
            EvidenceRefItem(
                source_id=d["delivery_id"],
                detail=f"{d['ad_id']} ran in {d['scope_id']} on {d['delivery_date']}; spend ${d['spend_usd']}, {d['impressions']} impressions, {d['clicks']} clicks.",
            )
        )

    latest_outcomes = _latest_reports_by_delivery(
        store.get_outcome_reports(del_ids, as_of=req.as_of), "event"
    )
    for (did, ev_name), orep in latest_outcomes.items():
        if ev_name == req.success_event:
            refs.append(
                EvidenceRefItem(
                    source_id=orep["report_id"],
                    detail=f"Qualifying outcome {ev_name}={orep['count']} for {did} (reported {orep['reported_on']}).",
                )
            )

    latest_sec = _latest_secondary_by_delivery(
        store.get_secondary_reports(del_ids, as_of=req.as_of), req.secondary_metric
    )
    for did, srep in latest_sec.items():
        if srep["numerator"] is None:
            detail = f"{srep['metric']} pending for {did} (expected {srep.get('settles_on')})."
        else:
            detail = f"{srep['metric']} was {srep['numerator']} of {srep['denominator']} over {srep.get('window_days')} days for {did}."
        refs.append(EvidenceRefItem(source_id=srep["report_id"], detail=detail))

    for lim in get_effective_ad_limits(store, scope_ids, as_of=req.as_of).values():
        refs.append(
            EvidenceRefItem(
                source_id=lim["limit_id"],
                detail=f"{lim['ad_id']} in {lim['scope_id']}: max_spend=${lim.get('max_spend_usd')}, {lim.get('reason')}",
            )
        )

    seen_comp: set[str] = set()
    for ab in store.get_ab_tests(del_ids, as_of=req.as_of):
        if ab["comparison_id"] not in seen_comp:
            seen_comp.add(ab["comparison_id"])
            refs.append(
                EvidenceRefItem(
                    source_id=ab["comparison_id"],
                    detail=f"Completed A/B comparison reported {ab['reported_on']}: {ab.get('changed_element')}",
                )
            )

    for vsm in store.get_video_segments(del_ids, as_of=req.as_of):
        refs.append(
            EvidenceRefItem(
                source_id=vsm["segment_report_id"],
                detail=f"{vsm['delivery_id']} segment {vsm['segment_start_ms']}-{vsm['segment_end_ms']}ms: {vsm['playbacks_at_start']}->{vsm['playbacks_at_end']} playbacks, {vsm['cta_clicks']} CTA clicks.",
            )
        )

    dedup: list[EvidenceRefItem] = []
    seen_ids: set[str] = set()
    for ref in refs:
        if ref.source_id not in seen_ids:
            seen_ids.add(ref.source_id)
            dedup.append(ref)
    return dedup
