from __future__ import annotations

import argparse
import logging
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

CODE_DIR = Path(__file__).resolve().parent
if str(CODE_DIR) not in sys.path:
    sys.path.insert(0, str(CODE_DIR))

from agent.config import get_settings
from agent.csv_writer import write_output_csv
from agent.datastore import DataStore
from agent.orchestrator import MarketingOrchestrator
from agent.schemas import AgentTrace, CampaignPlan
from evaluation.main import generate_evaluation_reports

logger = logging.getLogger("orchestrate.main")


def run_pipeline(
    use_sample: bool = False,
    limit: int | None = None,
    no_llm: bool = False,
    concurrency: int | None = None,
    output_path: Path | None = None,
) -> tuple[list[AgentTrace], Path]:
    settings = get_settings()
    store = DataStore(settings.dataset_dir)
    requests = store.load_sample_requests() if use_sample else store.load_scored_requests()
    if limit is not None:
        requests = requests[:limit]

    orchestrator = MarketingOrchestrator(settings, force_no_llm=no_llm)
    workers = concurrency or settings.agent_max_concurrency
    if no_llm or not orchestrator.llm_client or not orchestrator.llm_client.is_available():
        workers = 1

    traces_by_id: dict[str, AgentTrace] = {}
    if workers <= 1:
        for req in requests:
            tr = orchestrator.run_case(req, inspect_media_files=not no_llm)
            orchestrator.save_trace(tr)
            traces_by_id[req.case_id] = tr
    else:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futs = {
                pool.submit(orchestrator.run_case, req, True): req.case_id for req in requests
            }
            for fut in as_completed(futs):
                cid = futs[fut]
                try:
                    tr = fut.result()
                except Exception as exc:
                    logger.warning("Worker failed for %s (%s); retrying offline fallback", cid, exc)
                    req_obj = next(r for r in requests if r.case_id == cid)
                    fallback_orch = MarketingOrchestrator(settings, force_no_llm=True)
                    tr = fallback_orch.run_case(req_obj, inspect_media_files=False)
                    tr.warnings.append(f"Worker fallback after error: {exc}")
                orchestrator.save_trace(tr)
                traces_by_id[tr.case_id] = tr

    ordered_traces = [traces_by_id[r.case_id] for r in requests]
    ordered_plans: list[CampaignPlan] = [t.plan for t in ordered_traces]
    target_csv = output_path or settings.output_csv_path
    write_output_csv(ordered_plans, target_csv)
    generate_evaluation_reports(settings, requests)
    return ordered_traces, target_csv


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Orchestrate Marketing Budget Allocation Agent.")
    parser.add_argument("--sample", action="store_true", help="Run on the 37 sample requests instead of 500 scored requests.")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of requests to process.")
    parser.add_argument("--no-llm", action="store_true", help="Run deterministic offline pipeline without external LLM/VLM API calls.")
    parser.add_argument("--concurrency", type=int, default=None, help="Worker threads for parallel case execution.")
    parser.add_argument("--output", type=Path, default=None, help="Custom output CSV path.")
    args = parser.parse_args()

    traces, csv_path = run_pipeline(
        use_sample=args.sample,
        limit=args.limit,
        no_llm=args.no_llm,
        concurrency=args.concurrency,
        output_path=args.output,
    )
    print(f"Completed {len(traces)} cases -> {csv_path}")


if __name__ == "__main__":
    main()
