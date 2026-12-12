from __future__ import annotations

import csv
import json
import logging
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

CODE_DIR = Path(__file__).resolve().parent.parent
if str(CODE_DIR) not in sys.path:
    sys.path.insert(0, str(CODE_DIR))

from agent.config import get_settings
from agent.datastore import DataStore
from agent.media_inspector import split_media_paths
from agent.orchestrator import MarketingOrchestrator
from agent.schemas import AgentTrace, EvalVerdict
from agent.tools import compute_case_metrics, get_effective_ad_limits
from evaluation.main import evaluate_case

logger = logging.getLogger("orchestrate.api")

app = FastAPI(
    title="Orchestrate Marketing Budget Allocation API",
    version="1.0.0",
    description="Decision Intelligence & Evaluation API for HackerRank Orchestrate December 2026",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class RunCaseBody(BaseModel):
    no_llm: bool = False


# Mtime-keyed cache so overview/clients/cases/evaluation avoid re-evaluating 500 traces redundantly
_TRACE_EVAL_CACHE: dict[str, tuple[float, AgentTrace, EvalVerdict]] = {}


def _load_trace(case_id: str) -> Optional[AgentTrace]:
    settings = get_settings()
    p = settings.traces_dir / f"{case_id}.json"
    if not p.exists():
        return None
    try:
        return AgentTrace.model_validate_json(p.read_text(encoding="utf-8"))
    except Exception as exc:
        logger.warning("Failed to parse trace %s: %s", p, exc)
        return None


def _get_trace_and_verdict(store: DataStore, req: Any) -> tuple[Optional[AgentTrace], Optional[EvalVerdict]]:
    settings = get_settings()
    p = settings.traces_dir / f"{req.case_id}.json"
    if not p.exists():
        _TRACE_EVAL_CACHE.pop(req.case_id, None)
        return None, None
    mtime = p.stat().st_mtime
    cached = _TRACE_EVAL_CACHE.get(req.case_id)
    if cached and cached[0] == mtime:
        return cached[1], cached[2]
    trace = _load_trace(req.case_id)
    if trace is None:
        return None, None
    verdict = evaluate_case(store, req, trace.plan, trace)
    _TRACE_EVAL_CACHE[req.case_id] = (mtime, trace, verdict)
    return trace, verdict


def _load_output_csv_map() -> dict[str, dict[str, Any]]:
    settings = get_settings()
    if not settings.output_csv_path.exists():
        return {}
    out: dict[str, dict[str, Any]] = {}
    with open(settings.output_csv_path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            out[row["case_id"]] = row
    return out


@app.get("/api/health")
def health() -> dict[str, Any]:
    settings = get_settings()
    store = DataStore(settings.dataset_dir)
    return {
        "status": "ok",
        "active_provider": settings.active_provider() or "deterministic-offline",
        "scored_requests": len(store.load_scored_requests()),
        "sample_requests": len(store.load_sample_requests()),
        "campaigns": len(store.list_campaigns()),
        "output_csv_exists": settings.output_csv_path.exists(),
        "evaluation_exists": (settings.evaluation_dir / "evaluation.md").exists(),
    }


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    settings = get_settings()
    store = DataStore(settings.dataset_dir)
    reqs = store.load_scored_requests()
    briefs = store.list_campaigns()
    out_map = _load_output_csv_map()

    total_budget = 0.0
    total_allocated = 0.0
    total_unallocated = 0.0
    objective_counts: dict[str, int] = defaultdict(int)
    verdict_counts: dict[str, int] = {"PASS": 0, "WARN": 0, "FAIL": 0, "PENDING": 0}
    attention_cases: list[dict[str, Any]] = []
    campaign_budget_rollups: dict[str, dict[str, float]] = defaultdict(
        lambda: {"budget": 0.0, "allocated": 0.0, "unallocated": 0.0, "cases": 0}
    )

    total_tokens = 0
    total_cost_usd = 0.0
    total_llm_calls = 0

    for req in reqs:
        total_budget += float(req.budget_usd)
        objective_counts[req.objective] += 1
        cb = campaign_budget_rollups[req.campaign_id]
        cb["budget"] += float(req.budget_usd)
        cb["cases"] += 1

        trace, v = _get_trace_and_verdict(store, req)
        if trace is not None and v is not None:
            alloc_sum = sum(a.allocation_usd for a in trace.plan.allocations)
            unalloc = trace.plan.unallocated_budget_usd
            total_allocated += alloc_sum
            total_unallocated += unalloc
            cb["allocated"] += alloc_sum
            cb["unallocated"] += unalloc
            for ev in trace.llm_calls:
                total_llm_calls += 1
                total_tokens += ev.input_tokens + ev.output_tokens
                total_cost_usd += ev.estimated_cost_usd

            verdict_counts[v.verdict] += 1
            if unalloc > 0 or v.verdict != "PASS":
                attention_cases.append(
                    {
                        "case_id": req.case_id,
                        "campaign_id": req.campaign_id,
                        "brand": briefs.get(req.campaign_id, {}).get("brand", req.campaign_id),
                        "budget_usd": req.budget_usd,
                        "allocated_usd": round(alloc_sum, 2),
                        "unallocated_budget_usd": round(unalloc, 2),
                        "verdict": v.verdict,
                        "reason": trace.plan.rationale,
                    }
                )
        elif req.case_id in out_map:
            row = out_map[req.case_id]
            allocs = json.loads(row["allocations_json"])
            alloc_sum = sum(float(a["allocation_usd"]) for a in allocs)
            unalloc = float(row["unallocated_budget_usd"])
            total_allocated += alloc_sum
            total_unallocated += unalloc
            cb["allocated"] += alloc_sum
            cb["unallocated"] += unalloc
            verdict_counts["PASS"] += 1
        else:
            verdict_counts["PENDING"] += 1

    chart_campaigns = [
        {
            "campaign_id": cid,
            "brand": briefs.get(cid, {}).get("brand", cid),
            "allocated": round(vals["allocated"], 2),
            "unallocated": round(vals["unallocated"], 2),
            "cases": int(vals["cases"]),
        }
        for cid, vals in sorted(campaign_budget_rollups.items())
    ]

    return {
        "total_clients": len(briefs),
        "total_requests": len(reqs),
        "total_budget_usd": round(total_budget, 2),
        "recommended_spend_usd": round(total_allocated, 2),
        "unallocated_budget_usd": round(total_unallocated, 2),
        "allocation_rate_pct": round(100.0 * total_allocated / max(total_budget, 1.0), 1),
        "objective_counts": dict(objective_counts),
        "verdict_counts": verdict_counts,
        "token_usage": {
            "total_calls": total_llm_calls,
            "total_tokens": total_tokens,
            "estimated_cost_usd": round(total_cost_usd, 6),
        },
        "campaign_rollups": chart_campaigns,
        "attention_cases": attention_cases[:15],
    }


@app.get("/api/clients")
def list_clients() -> dict[str, Any]:
    settings = get_settings()
    store = DataStore(settings.dataset_dir)
    briefs = store.list_campaigns()
    reqs = store.load_scored_requests()
    by_camp: dict[str, list[Any]] = defaultdict(list)
    for r in reqs:
        by_camp[r.campaign_id].append(r)

    clients = []
    for cid, b in sorted(briefs.items()):
        creqs = by_camp.get(cid, [])
        budget_sum = sum(r.budget_usd for r in creqs)
        alloc_sum = 0.0
        unalloc_sum = 0.0
        pass_cnt = 0
        for r in creqs:
            tr, v = _get_trace_and_verdict(store, r)
            if tr and v:
                alloc_sum += sum(a.allocation_usd for a in tr.plan.allocations)
                unalloc_sum += tr.plan.unallocated_budget_usd
                if v.verdict == "PASS":
                    pass_cnt += 1
        ads = store.get_campaign_ads(cid, include_peer=True)
        clients.append(
            {
                "campaign_id": cid,
                "brand": b["brand"],
                "title": b["title"],
                "brief_budget_usd": b["total_budget_usd"],
                "testing_allowance_usd": b["testing_allowance_usd"],
                "primary_metric_desc": b["primary_metric_desc"],
                "qualifying_outcome_desc": b["qualifying_outcome_desc"],
                "scored_case_count": len(creqs),
                "total_request_budget_usd": round(budget_sum, 2),
                "allocated_usd": round(alloc_sum, 2),
                "unallocated_usd": round(unalloc_sum, 2),
                "passed_cases": pass_cnt,
                "campaign_ads_count": sum(1 for a in ads if a["ad_source"] == "campaign"),
                "peer_ads_count": sum(1 for a in ads if a["ad_source"] == "peer"),
            }
        )
    return {"clients": clients}


@app.get("/api/cases")
def list_cases(
    dataset: str = Query("scored", pattern="^(scored|sample)$"),
    campaign_id: Optional[str] = None,
    objective: Optional[str] = None,
    q: Optional[str] = None,
    offset: int = 0,
    limit: int = 50,
) -> dict[str, Any]:
    settings = get_settings()
    store = DataStore(settings.dataset_dir)
    briefs = store.list_campaigns()
    reqs = store.load_sample_requests() if dataset == "sample" else store.load_scored_requests()

    filtered = []
    for r in reqs:
        if campaign_id and r.campaign_id != campaign_id:
            continue
        if objective and r.objective != objective:
            continue
        if q:
            ql = q.lower()
            brand = briefs.get(r.campaign_id, {}).get("brand", "").lower()
            if ql not in r.case_id.lower() and ql not in r.question.lower() and ql not in brand:
                continue
        filtered.append(r)

    total = len(filtered)
    page = filtered[offset : offset + limit]
    items = []
    for r in page:
        tr, v = _get_trace_and_verdict(store, r)
        alloc_sum = sum(a.allocation_usd for a in tr.plan.allocations) if tr else 0.0
        unalloc = tr.plan.unallocated_budget_usd if tr else r.budget_usd
        verdict = v.verdict if v else "PENDING"
        items.append(
            {
                "case_id": r.case_id,
                "campaign_id": r.campaign_id,
                "brand": briefs.get(r.campaign_id, {}).get("brand", r.campaign_id),
                "as_of": r.as_of,
                "decision_deadline": r.decision_deadline,
                "budget_usd": r.budget_usd,
                "allocated_usd": round(alloc_sum, 2),
                "unallocated_budget_usd": round(unalloc, 2),
                "objective": r.objective,
                "secondary_metric": r.secondary_metric,
                "secondary_operator": r.secondary_operator,
                "secondary_limit_pct": r.secondary_limit_pct,
                "question": r.question,
                "verdict": verdict,
                "mode": tr.mode if tr else "not-run",
            }
        )
    return {"total": total, "offset": offset, "limit": limit, "items": items}


@app.get("/api/cases/{case_id}")
def get_case_detail(case_id: str) -> dict[str, Any]:
    settings = get_settings()
    store = DataStore(settings.dataset_dir)
    req = store.get_sample_or_scored_request(case_id)
    if req is None:
        raise HTTPException(status_code=404, detail=f"Case {case_id} not found")

    brief = store.get_client_brief(req.campaign_id)
    scopes = store.get_case_scopes(req.case_id)
    scope_ids = [s["scope_id"] for s in scopes]
    limits = list(get_effective_ad_limits(store, scope_ids, as_of=req.as_of).values())
    deliveries = store.get_deliveries(scope_ids, as_of=req.as_of)
    del_ids = [d["delivery_id"] for d in deliveries]
    ab_tests = store.get_ab_tests(del_ids, as_of=req.as_of)
    video_segments = store.get_video_segments(del_ids, as_of=req.as_of)
    ads = store.get_campaign_ads(req.campaign_id, include_peer=True)
    for a in ads:
        paths = split_media_paths(a.get("media_path"))
        a["media_urls"] = [f"/api/media/{p}" for p in paths]
        a["media_url"] = a["media_urls"][0] if a["media_urls"] else None

    trace, verdict_obj = _get_trace_and_verdict(store, req)
    if trace is not None and verdict_obj is not None:
        verdict = verdict_obj.model_dump()
        plan = trace.plan.model_dump()
        trace_info = {
            "mode": trace.mode,
            "tool_calls": [t.model_dump() for t in trace.tool_calls],
            "llm_calls": [l.model_dump() for l in trace.llm_calls],
            "warnings": trace.warnings,
        }
    else:
        metrics = compute_case_metrics(store, req)
        plan = {
            "case_id": req.case_id,
            "allocations": [],
            "unallocated_budget_usd": req.budget_usd,
            "decision_metrics": [m.model_dump() for m in metrics],
            "creative_recommendations": [],
            "comparisons": [],
            "evidence_refs": [],
            "rationale": "Run agent on this case to generate a validated allocation plan.",
        }
        verdict = None
        trace_info = None

    return {
        "request": req.model_dump(),
        "brief": brief,
        "scopes": scopes,
        "ad_limits": limits,
        "deliveries": deliveries,
        "ab_tests": ab_tests,
        "video_segments": video_segments,
        "ads": ads,
        "plan": plan,
        "verdict": verdict,
        "trace": trace_info,
    }


@app.post("/api/cases/{case_id}/run")
def run_single_case(case_id: str, body: RunCaseBody) -> dict[str, Any]:
    settings = get_settings()
    store = DataStore(settings.dataset_dir)
    req = store.get_sample_or_scored_request(case_id)
    if req is None:
        raise HTTPException(status_code=404, detail=f"Case {case_id} not found")

    try:
        orch = MarketingOrchestrator(settings, force_no_llm=body.no_llm)
        trace = orch.run_case(req, inspect_media_files=True)
        orch.save_trace(trace)
        _TRACE_EVAL_CACHE.pop(case_id, None)
        verdict = evaluate_case(store, req, trace.plan, trace)
    except Exception as exc:
        logger.exception("Failed running case %s", case_id)
        raise HTTPException(status_code=502, detail=f"Agent execution failed: {exc}") from exc

    return {
        "case_id": case_id,
        "mode": trace.mode,
        "plan": trace.plan.model_dump(),
        "verdict": verdict.model_dump(),
        "trace": {
            "tool_calls": [t.model_dump() for t in trace.tool_calls],
            "llm_calls": [l.model_dump() for l in trace.llm_calls],
            "warnings": trace.warnings,
        },
    }


@app.get("/api/evaluation")
def get_evaluation_summary() -> dict[str, Any]:
    settings = get_settings()
    store = DataStore(settings.dataset_dir)
    reqs = store.load_scored_requests()
    verdicts = []
    for r in reqs:
        _, v = _get_trace_and_verdict(store, r)
        if v is not None:
            verdicts.append(v.model_dump())
    pass_cnt = sum(1 for v in verdicts if v["verdict"] == "PASS")
    warn_cnt = sum(1 for v in verdicts if v["verdict"] == "WARN")
    fail_cnt = sum(1 for v in verdicts if v["verdict"] == "FAIL")
    return {
        "evaluated_count": len(verdicts),
        "total_scored": len(reqs),
        "pass_count": pass_cnt,
        "warn_count": warn_cnt,
        "fail_count": fail_cnt,
        "pass_rate_pct": round(100.0 * pass_cnt / max(len(verdicts), 1), 1),
        "verdicts": verdicts,
    }


@app.get("/api/media/{media_path:path}")
def serve_media(media_path: str) -> FileResponse:
    settings = get_settings()
    media_root = (settings.dataset_dir / "media").resolve()
    rel = media_path.lstrip("/")
    if rel.startswith("media/"):
        rel = rel[len("media/") :]
    target = (media_root / rel).resolve()
    if not target.is_relative_to(media_root) or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found")
    return FileResponse(target)


# Serve built React dashboard when available (Docker / production single-port mode)
_UI_DIST = CODE_DIR / "ui" / "dist"
if (_UI_DIST / "index.html").exists():
    _ASSETS_DIR = _UI_DIST / "assets"
    if _ASSETS_DIR.exists():
        app.mount("/assets", StaticFiles(directory=_ASSETS_DIR), name="ui-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = (_UI_DIST / full_path).resolve()
        if full_path and candidate.is_relative_to(_UI_DIST.resolve()) and candidate.is_file():
            return FileResponse(candidate)
        if "." in Path(full_path).name:
            raise HTTPException(status_code=404, detail="File not found")
        return FileResponse(_UI_DIST / "index.html")
