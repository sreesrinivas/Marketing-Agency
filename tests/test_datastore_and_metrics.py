from __future__ import annotations

import csv
import json
from pathlib import Path

import pytest

from agent.config import get_settings
from agent.datastore import DataStore
from agent.schemas import AllocationItem, CampaignPlan, ScopeRef
from agent.tools import (
    allocate_budget_deterministic,
    compute_case_metrics,
    validate_constraints,
)


@pytest.fixture(scope="module")
def store() -> DataStore:
    settings = get_settings()
    return DataStore(settings.dataset_dir)


def test_datastore_loads_500_scored_and_37_sample_requests(store: DataStore) -> None:
    assert len(store.load_scored_requests()) == 500
    assert len(store.load_sample_requests()) == 37
    assert len(store.list_campaigns()) == 30


def test_as_of_cutoff_blocks_future_reports_and_limits(store: DataStore) -> None:
    # case_59 has as_of=2026-07-24; future outcome-report_1669 (2026-07-25) and ad-limit_738 (2026-07-25) must be excluded
    req = store.get_sample_or_scored_request("case_59")
    assert req is not None
    scopes = store.get_case_scopes("case_59")
    scope_ids = [s["scope_id"] for s in scopes]
    limits = store.get_ad_limits(scope_ids, as_of=req.as_of)
    limit_ids = {l["limit_id"] for l in limits}
    assert "ad-limit_737" in limit_ids
    assert "ad-limit_738" not in limit_ids

    deliveries = store.get_deliveries(scope_ids, as_of=req.as_of)
    del_ids = [d["delivery_id"] for d in deliveries]
    outcomes = store.get_outcome_reports(del_ids, as_of=req.as_of)
    report_ids = {o["report_id"] for o in outcomes}
    assert "outcome-report_1666" in report_ids
    assert "outcome-report_1669" not in report_ids


def test_sample_case_01_metrics_and_budget_reconciliation(store: DataStore) -> None:
    req = store.get_sample_or_scored_request("case_01")
    assert req is not None
    metrics = compute_case_metrics(store, req)
    # In case_01, ad_12 in scope_110 has cost_per_outcome=9.0 and 4.0% uninstall rate (meets <=10%)
    by_key = {(m.ad_variant_id, m.scope.scope_id): m for m in metrics}
    assert by_key[("ad_12", "scope_110")].primary.value == pytest.approx(9.0, abs=0.05)
    assert by_key[("ad_12", "scope_110")].secondary.meets_limit is True
    assert by_key[("ad_13", "scope_110")].secondary.meets_limit is False
    assert by_key[("ad_12", "scope_29")].secondary.status == "pending"
    assert by_key[("ad_12", "scope_29")].secondary.meets_limit is None

    allocs, unalloc = allocate_budget_deterministic(store, req, metrics)
    assert sum(a.allocation_usd for a in allocs) + unalloc == pytest.approx(req.budget_usd)
    alloc_map = {(a.ad_variant_id, a.scope.scope_id): a.allocation_usd for a in allocs}
    assert alloc_map == {("ad_12", "scope_110"): 55.0, ("ad_13", "scope_29"): 110.0}
    assert unalloc == pytest.approx(15.0)


def test_sample_case_12_net_value_calculation(store: DataStore) -> None:
    req = store.get_sample_or_scored_request("case_12")
    assert req is not None
    metrics = compute_case_metrics(store, req)
    by_key = {(m.ad_variant_id, m.scope.scope_id): m for m in metrics}
    assert by_key[("ad_51", "scope_46")].primary.name == "net_value"
    assert by_key[("ad_51", "scope_46")].primary.value == pytest.approx(436.0)


def test_validate_constraints_rejects_ineligible_and_limit_violations(store: DataStore) -> None:
    req = store.get_sample_or_scored_request("case_01")
    assert req is not None
    # Try funding ad_13 in scope_110 (which fails secondary limit) and exceeding budget
    bad_allocs = [AllocationItem(ad_variant_id="ad_13", scope=ScopeRef(scope_id="scope_110"), allocation_usd=500.0)]
    metrics = compute_case_metrics(store, req)
    violations = validate_constraints(store, req, bad_allocs, metrics)
    assert len(violations) >= 2
    assert any("budget" in v.lower() for v in violations)
    assert any("secondary" in v.lower() or "limit" in v.lower() for v in violations)


def test_deterministic_allocator_matches_all_37_sample_allocations(store: DataStore) -> None:
    settings = get_settings()
    with open(settings.dataset_dir / "sample_output.csv", encoding="utf-8") as f:
        expected_rows = {r["case_id"]: r for r in csv.DictReader(f)}

    mismatches: list[str] = []
    for req in store.load_sample_requests():
        metrics = compute_case_metrics(store, req)
        allocs, unalloc = allocate_budget_deterministic(store, req, metrics)
        got_map = {(a.ad_variant_id, a.scope.scope_id): round(a.allocation_usd, 2) for a in allocs}
        exp_allocs = json.loads(expected_rows[req.case_id]["allocations_json"])
        exp_map = {(a["ad_variant_id"], a["scope"]["scope_id"]): round(float(a["allocation_usd"]), 2) for a in exp_allocs}
        exp_unalloc = round(float(expected_rows[req.case_id]["unallocated_budget_usd"]), 2)
        if got_map != exp_map or round(unalloc, 2) != exp_unalloc:
            mismatches.append(f"{req.case_id}: got={got_map} unalloc={unalloc} vs exp={exp_map} unalloc={exp_unalloc}")
    assert not mismatches, "Allocation mismatches:\n" + "\n".join(mismatches)
