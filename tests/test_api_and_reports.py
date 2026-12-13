from __future__ import annotations

from pathlib import Path
from fastapi.testclient import TestClient

from agent.config import Settings
from agent.datastore import DataStore
from agent.llm_client import LLMClient, _extract_json_block, estimate_cost_usd
from agent.media_inspector import MediaInspector
from agent.orchestrator import MarketingOrchestrator
from api.server import app
from evaluation.main import generate_evaluation_reports


def test_llm_client_helpers_and_provider_selection() -> None:
    s = Settings(agent_use_llm=True, llm_provider="gemini", gemini_api_key="test-key")
    assert s.active_provider() == "gemini"
    client = LLMClient(s)
    assert client.is_available() is True
    assert client.active_model_name() == s.gemini_model

    s_off = Settings(agent_use_llm=False, gemini_api_key="test-key")
    assert s_off.active_provider() is None
    assert LLMClient(s_off).is_available() is False
    assert LLMClient(s_off).active_model_name() == "deterministic-local"

    parsed = _extract_json_block('```json\n{"ok": true, "n": 2}\n```')
    assert parsed == {"ok": True, "n": 2}
    assert estimate_cost_usd("gemini-2.5-flash", 1000, 500) > 0


def test_media_inspector_cache_and_mocked_vlm(tmp_path: Path) -> None:
    settings = Settings()
    store = DataStore(settings.dataset_dir)
    ads = store.get_campaign_ads("campaign_06", include_peer=False)
    jpg_ad = next(a for a in ads if (a.get("media_path") or "").endswith(".jpg"))

    class FakeLLM:
        def is_available(self) -> bool:
            return True

        def generate_json(self, system_prompt, user_prompt, stage, images_jpeg_bytes=None, temperature=0.0):
            assert images_jpeg_bytes and len(images_jpeg_bytes) == 1
            return {"scene_summary": "Four phones shown", "colors_and_finishes": ["dark"]}, None

    inspector = MediaInspector(settings.dataset_dir, tmp_path / "cache", llm_client=FakeLLM(), enable_cache=True)  # type: ignore[arg-type]
    res1, _ = inspector.inspect_ad_media(jpg_ad)
    assert res1["vlm_used"] is True
    assert res1["visual_summary"]["scene_summary"] == "Four phones shown"

    # Second call should read from cache
    inspector2 = MediaInspector(settings.dataset_dir, tmp_path / "cache", llm_client=None, enable_cache=True)
    res2, _ = inspector2.inspect_ad_media(jpg_ad)
    assert res2["vlm_used"] is True
    assert res2["visual_summary"]["scene_summary"] == "Four phones shown"


def test_evaluation_report_generation(tmp_path: Path) -> None:
    settings = Settings(
        evaluation_dir=tmp_path / "eval",
        traces_dir=tmp_path / "eval" / "traces",
    )
    store = DataStore(settings.dataset_dir)
    reqs = store.load_sample_requests()[:3]
    orch = MarketingOrchestrator(settings, force_no_llm=True)
    for r in reqs:
        tr = orch.run_case(r, inspect_media_files=False)
        orch.save_trace(tr)

    verdicts, eval_md, usage_md = generate_evaluation_reports(settings, reqs)
    assert len(verdicts) == 3
    assert eval_md.exists() and "case_01" in eval_md.read_text(encoding="utf-8")
    assert usage_md.exists() and "Token Usage" in usage_md.read_text(encoding="utf-8")


def test_fastapi_endpoints() -> None:
    client = TestClient(app)
    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    assert r_health.json()["campaigns"] == 30

    r_clients = client.get("/api/clients")
    assert r_clients.status_code == 200
    assert len(r_clients.json()["clients"]) == 30

    r_cases = client.get("/api/cases?dataset=sample&limit=5")
    assert r_cases.status_code == 200
    assert len(r_cases.json()["items"]) == 5

    r_detail = client.get("/api/cases/case_01")
    assert r_detail.status_code == 200
    data = r_detail.json()
    assert data["request"]["case_id"] == "case_01"
    assert len(data["ads"]) >= 2

    # Path traversal check on media endpoint (URL-encoded .. and normalized)
    r_bad_media = client.get("/api/media/%2e%2e/%2e%2e/AGENTS.md")
    assert r_bad_media.status_code == 404
    assert client.get("/api/media/../../AGENTS.md").status_code == 404
    assert client.get("/").status_code == 200

    r_ov = client.get("/api/overview")
    assert r_ov.status_code == 200 and r_ov.json()["total_clients"] == 30

    r_ev = client.get("/api/evaluation")
    assert r_ev.status_code == 200 and "pass_count" in r_ev.json()

    r_run = client.post("/api/cases/case_01/run", json={"no_llm": True})
    assert r_run.status_code == 200 and r_run.json()["verdict"]["verdict"] == "PASS"
    sample_trace = Settings().traces_dir / "case_01.json"
    if sample_trace.exists():
        sample_trace.unlink()


def test_review_edge_cases_regression() -> None:
    settings = Settings()
    store = DataStore(settings.dataset_dir)
    orch = MarketingOrchestrator(settings, force_no_llm=True)

    # 1. case_54: indivisible $150 single block booking (no partial $71+$89 split)
    tr54 = orch.run_case(store.get_sample_or_scored_request("case_54"), inspect_media_files=False)  # type: ignore[arg-type]
    assert len(tr54.plan.allocations) == 1
    assert tr54.plan.allocations[0].ad_variant_id == "ad_41"
    assert tr54.plan.allocations[0].allocation_usd == 150.0
    assert tr54.plan.unallocated_budget_usd == 10.0

    # 2. case_523: shared cap $105 effective 2026-11-16 across ad_85 and ad_86
    tr523 = orch.run_case(store.get_sample_or_scored_request("case_523"), inspect_media_files=False)  # type: ignore[arg-type]
    assert sum(a.allocation_usd for a in tr523.plan.allocations) <= 105.0
    assert tr523.plan.unallocated_budget_usd >= 15.0

    # 3. case_52: pooled multi-delivery A/B arm has no duplicate arm IDs
    tr52 = orch.run_case(store.get_sample_or_scored_request("case_52"), inspect_media_files=False)  # type: ignore[arg-type]
    for cp in tr52.plan.comparisons:
        assert len(cp.arms) == len(set(cp.arms))

    # 4. case_642 passes worst-case 2/100 <= 2% (picks ad_191 at $4.03), case_643 fails 3/100 > 2% (falls back to ad_107 at $8.05)
    tr642 = orch.run_case(store.get_sample_or_scored_request("case_642"), inspect_media_files=False)  # type: ignore[arg-type]
    tr643 = orch.run_case(store.get_sample_or_scored_request("case_643"), inspect_media_files=False)  # type: ignore[arg-type]
    assert tr642.plan.allocations[0].ad_variant_id == "ad_191"
    assert tr643.plan.allocations[0].ad_variant_id == "ad_107"

    # 5. case_50: test result settles Jan 31 <= Jan 31 (fits_deadline=True)
    tr50 = orch.run_case(store.get_sample_or_scored_request("case_50"), inspect_media_files=False)  # type: ignore[arg-type]
    prop50 = [c for c in tr50.plan.comparisons if c.status == "proposed"]
    assert prop50 and prop50[0].estimated_cost_usd == 50.0 and prop50[0].fits_deadline is True

    # 6. Multiline carousel media path splits cleanly
    ad33 = store.get_ad("ad_33")
    assert ad33 is not None
    inspector = MediaInspector(settings.dataset_dir, settings.cache_dir, llm_client=None, enable_cache=False)
    meta33 = inspector.extract_technical_metadata(ad33["media_path"])
    assert meta33["media_type"] == "carousel" and meta33["exists"] is True


def test_submission_packagers_redaction_and_scored_ids() -> None:
    from scripts.package_submission import _load_scored_case_ids
    from scripts.package_transcript import _sanitize_line

    scored = _load_scored_case_ids()
    assert len(scored) == 500

    dummy_gemini_key = "AQ" + ".DummyTestTokenValue1234"
    raw_sample = (
        f'{{"msg": "Hello Alice, key {dummy_gemini_key} '
        'path C:/Users/DemoUser/.gemini/config.json '
        'email demo@gmail.com \\"SELLER_PASSWORD\\": \\"SecretVal\\" "}'
    )
    cleaned = _sanitize_line(raw_sample)
    assert dummy_gemini_key not in cleaned
    assert "DemoUser" not in cleaned
    assert "demo@gmail.com" not in cleaned
    assert "SecretVal" not in cleaned
    assert "[REDACTED_GEMINI_API_KEY]" in cleaned
    assert "%USERPROFILE%" in cleaned


