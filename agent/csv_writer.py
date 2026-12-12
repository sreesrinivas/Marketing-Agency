from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

from agent.schemas import CampaignPlan

OUTPUT_COLUMNS = [
    "case_id",
    "allocations_json",
    "unallocated_budget_usd",
    "decision_metrics_json",
    "creative_recommendations_json",
    "comparisons_json",
    "evidence_refs_json",
    "rationale",
]


def _compact_json(items: list[dict[str, Any]]) -> str:
    return json.dumps(items, ensure_ascii=False, separators=(",", ":"))


def _format_number(val: float) -> int | float:
    if abs(val - round(val)) < 1e-9:
        return int(round(val))
    return round(val, 2)


def plan_to_csv_row(plan: CampaignPlan) -> dict[str, Any]:
    alloc_dicts = [
        {
            "ad_variant_id": a.ad_variant_id,
            "scope": {"scope_id": a.scope.scope_id},
            "allocation_usd": _format_number(a.allocation_usd),
        }
        for a in plan.allocations
    ]
    dm_dicts = [d.model_dump(exclude_none=False) for d in plan.decision_metrics]
    # Keep secondary numerator/denominator only when present, and preserve null values for pending metrics
    cleaned_dm = []
    for d in dm_dicts:
        sec = d["secondary"]
        if sec.get("numerator") is None:
            sec.pop("numerator", None)
        if sec.get("denominator") is None:
            sec.pop("denominator", None)
        if d.get("spend_usd") is None:
            d.pop("spend_usd", None)
        if d.get("qualifying_outcomes") is None:
            d.pop("qualifying_outcomes", None)
        cleaned_dm.append(d)

    cr_dicts = [c.model_dump(exclude_none=True) for c in plan.creative_recommendations]
    # Note: ad_variant_id can intentionally be null for new creative ideas per output_json.md
    for c, orig in zip(cr_dicts, plan.creative_recommendations):
        if orig.ad_variant_id is None:
            c["ad_variant_id"] = None

    cp_dicts = []
    for cp in plan.comparisons:
        d = cp.model_dump(exclude_none=True)
        d["comparison_id"] = cp.comparison_id  # preserve explicit null for proposed tests
        cp_dicts.append(d)

    ev_dicts = [e.model_dump() for e in plan.evidence_refs]

    return {
        "case_id": plan.case_id,
        "allocations_json": _compact_json(alloc_dicts),
        "unallocated_budget_usd": _format_number(plan.unallocated_budget_usd),
        "decision_metrics_json": _compact_json(cleaned_dm),
        "creative_recommendations_json": _compact_json(cr_dicts),
        "comparisons_json": _compact_json(cp_dicts),
        "evidence_refs_json": _compact_json(ev_dicts),
        "rationale": " ".join(plan.rationale.split()),
    }


def write_output_csv(plans: list[CampaignPlan], output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8", newline="\n") as f:
        writer = csv.DictWriter(f, fieldnames=OUTPUT_COLUMNS, lineterminator="\n")
        writer.writeheader()
        for plan in plans:
            writer.writerow(plan_to_csv_row(plan))
