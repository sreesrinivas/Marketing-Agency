from __future__ import annotations

import csv
import json
from pathlib import Path

import pytest

from agent.config import get_settings
from agent.csv_writer import OUTPUT_COLUMNS, write_output_csv
from agent.datastore import DataStore
from agent.media_inspector import MediaInspector
from agent.orchestrator import MarketingOrchestrator
from evaluation.main import evaluate_case


@pytest.fixture(scope="module")
def settings():
    return get_settings()


@pytest.fixture(scope="module")
def store(settings):
    return DataStore(settings.dataset_dir)


def test_media_inspector_reads_local_jpg_and_mp4(settings, store) -> None:
    inspector = MediaInspector(settings.dataset_dir, settings.cache_dir, llm_client=None, enable_cache=False)
    ads = store.get_campaign_ads("campaign_03", include_peer=False)
    video_ads = [a for a in ads if (a.get("media_path") or "").endswith(".mp4")]
    assert video_ads, "Expected Starbucks video ad in campaign_03"
    meta = inspector.extract_technical_metadata(video_ads[0]["media_path"])
    assert meta["exists"] is True
    assert meta["media_type"] == "video"
    assert meta["duration_ms"] > 0
    frames = inspector.sample_frames_as_jpeg(video_ads[0]["media_path"], timestamps_ms=[1000, 3500])
    assert len(frames) == 2

    img_ads = store.get_campaign_ads("campaign_06", include_peer=False)
    jpg_ads = [a for a in img_ads if (a.get("media_path") or "").endswith(".jpg")]
    assert jpg_ads
    img_meta = inspector.extract_technical_metadata(jpg_ads[0]["media_path"])
    assert img_meta["exists"] is True
    assert img_meta["media_type"] == "image"
    assert img_meta["width"] > 0 and img_meta["height"] > 0


def test_orchestrator_end_to_end_sample_cases_and_evaluator(settings, store, tmp_path: Path) -> None:
    orch = MarketingOrchestrator(settings, force_no_llm=True)
    # Cover key PRD scenarios: case_01 (A/B + video timestamp + pending), case_03 (max_outcomes),
    # case_12 (net_value), case_13 (0 alloc / all unallocated), case_636 & case_637 (test budget feasibility)
    sample_ids = ["case_01", "case_03", "case_12", "case_13", "case_636", "case_637"]
    plans = []
    for cid in sample_ids:
        req = store.get_sample_or_scored_request(cid)
        assert req is not None
        trace = orch.run_case(req, inspect_media_files=True)
        verdict = evaluate_case(store, req, trace.plan, trace)
        assert verdict.verdict == "PASS", f"{cid} failed eval: {verdict}"
        plans.append(trace.plan)

    # Verify case_13 keeps entire $200 unallocated
    p13 = next(p for p in plans if p.case_id == "case_13")
    assert p13.allocations == []
    assert p13.unallocated_budget_usd == pytest.approx(200.0)

    # Verify case_636 fits budget ($60 >= $50) and case_637 does not ($30 < $50)
    p636 = next(p for p in plans if p.case_id == "case_636")
    p637 = next(p for p in plans if p.case_id == "case_637")
    assert any(c.status == "proposed" and c.fits_budget is True for c in p636.comparisons)
    assert any(c.status == "proposed" and c.fits_budget is False for c in p637.comparisons)

    # Write CSV and check exact contract
    out_csv = tmp_path / "test_output.csv"
    write_output_csv(plans, out_csv)
    raw = out_csv.read_text(encoding="utf-8")
    assert "\r\n" not in raw
    with open(out_csv, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        assert reader.fieldnames == OUTPUT_COLUMNS
        rows = list(reader)
        assert len(rows) == len(sample_ids)
        for row in rows:
            for col in OUTPUT_COLUMNS:
                if col.endswith("_json"):
                    parsed = json.loads(row[col])
                    assert isinstance(parsed, list)
