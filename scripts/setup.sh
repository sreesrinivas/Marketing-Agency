#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

echo "[1/3] Setting up Python environment in code/.venv..."
if command -v uv >/dev/null 2>&1; then
  uv sync --project code
else
  python3 -m venv code/.venv
  code/.venv/bin/pip install --upgrade pip
  code/.venv/bin/pip install -r code/requirements.txt
fi

echo "[2/3] Setting up UI dependencies and building production bundle..."
if command -v npm >/dev/null 2>&1; then
  npm --prefix code/ui install
  npm --prefix code/ui run build
else
  echo "Warning: npm not found; skipping UI build."
fi

echo "[3/3] Checking .env..."
if [ ! -f .env ]; then
  cp code/.env.example .env
  echo "Created .env from code/.env.example — add your API key before running live LLM mode."
fi

echo "Setup complete. Run 'code/.venv/bin/python code/main.py' to generate output.csv."
