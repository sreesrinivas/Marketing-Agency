# Orchestrate December 2026 — AI Marketing Budget Allocation Agent

Evidence-driven multi-agent system, automated evaluator, FastAPI service, and **CampaignOS** light-theme marketing analytics dashboard for HackerRank Orchestrate (*"Are the Campaigns Working?"*).

## Architecture Overview

1. **Read-Only Data Layer (`agent/datastore.py`)**: Reads the 30 markdown `campaign_briefs/`, CSV request files, and all 8 SQLite databases while enforcing `as_of` cutoff filtering (`delivery_date <= as_of`, `reported_on <= as_of`, `effective_on <= as_of`).
2. **Deterministic Tool & Constraint Layer (`agent/tools.py`)**: Aggregates multi-delivery cohorts, enforces scope/ad/shared caps, handles indivisible block bookings, checks secondary metric limits (`<=`, `>=`, `<`, `>`), computes `cost_per_outcome` / `max_confirmed_outcomes` / `net_value`, pools multi-delivery A/B arms, and preserves unsupported spend in `unallocated_budget_usd`.
3. **Multimodal Media Inspector (`agent/media_inspector.py`)**: Inspects `.jpg` stills, carousel image lists, and `.mp4` videos (aligned to `video_segment_metrics` timestamps) using Pillow, OpenCV, and VLM reasoning with thread-safe caching.
4. **Multi-Agent Orchestrator (`agent/orchestrator.py`)**: Pairs deterministic calculations and validation gates with multi-provider LLM/VLM reasoning (`gemini` via `v1beta` `X-goog-api-key` cycling `gemini-3.5-flash-lite` -> `gemini-3.8-flash` -> `gemini-3.6-flash`, or `openai` / `anthropic` / `openrouter`).
5. **Automated Evaluator (`evaluation/main.py`)**: Audits Evidence, Reasoning, Decision, and Output Contract across every scored request, generating `evaluation/evaluation.md`, `evaluation/usage_report.md`, and per-case JSON traces under `evaluation/traces/`.
6. **Single-Port Web App & API (`api/server.py` + `ui/`)**: FastAPI serves `/api/*` and automatically serves the built **CampaignOS** React + TypeScript + Tailwind CSS + TanStack Table v9 + Recharts dashboard (`Overview`, `Clients & Ads`, `Budget Plan`, `Analytics & Tests`, `QA & Reports`, `Settings & Guide`) from `code/ui/dist/` when built.

## Cross-Platform Setup (Windows, macOS, Linux)

### Option A: Docker (Zero Local Python/Node Setup)
Requires Docker Desktop / Docker Engine + Compose v2.
1. Copy `code/.env.example` to `.env` at the repository root and set your API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENROUTER_API_KEY`).
2. Run the 500-case agent + evaluator in a container (writes `output.csv` and `code/evaluation/` to the host):
   ```bash
   docker compose --profile batch run --rm agent
   ```
3. Launch the interactive CampaignOS dashboard + API on `http://localhost:8000`:
   ```bash
   docker compose up --build
   ```

### Option B: Native Setup
* **Windows PowerShell:**
  ```powershell
  .\code\scripts\setup.ps1
  ```
* **macOS / Linux:**
  ```bash
  bash code/scripts/setup.sh
  ```

## One-Command Reproduction of `output.csv` and Evaluation Reports

From the repository root:
* **Windows:** `code\.venv\Scripts\python.exe code\main.py`
* **macOS / Linux:** `code/.venv/bin/python code/main.py`

This writes `output.csv` at the repository root, stores per-case traces under `code/evaluation/traces/`, and writes `code/evaluation/evaluation.md` and `code/evaluation/usage_report.md`.

### Useful Commands
* Sample 37-case benchmark: `python code/main.py --sample`
* Deterministic offline mode (no API calls): `python code/main.py --no-llm`
* Re-run evaluator only: `python code/evaluation/main.py`
* Run test suite: `pytest code/tests -v`
* Package clean `code.zip` on any OS: `python code/scripts/package_submission.py`
* Package sanitized `agent-trace.zip` + `chat_transcript.zip`: `python code/scripts/package_transcript.py`

## Running the Dashboard Natively
* **Production single-port mode** (after `npm --prefix code/ui run build`):
  `uvicorn api.server:app --app-dir code --port 8000` -> open `http://localhost:8000`
* **Development hot-reload mode**:
  Run FastAPI on `:8000` and `npm --prefix code/ui run dev` on `:5173`.

## Comparisons, Cost, and Nondeterminism Notes
- **A/B Comparisons**: Completed comparisons from `ab_tests.sqlite` (`reported_on <= as_of`) pool multi-delivery arms and report varied vs. held-fixed controls and arm metrics. Proposed tests compute `estimated_cost_usd`, `available_for_test_usd`, `fits_budget`, and `fits_deadline` deterministically.
- **Nondeterminism & Cost**: Metric math, constraint checks, and budget allocations are computed deterministically (`temperature=0.0`–`0.1` for LLM/VLM calls). Per-model calls, tokens, and estimated USD costs are logged in `evaluation/usage_report.md`.
