"""Cross-platform submission packager for HackerRank Orchestrate December 2026.

Stages clean code/ files (excluding virtualenvs, node_modules, build artifacts,
incremental TS cache, .env, and dataset/) and writes code.zip at repository root.
"""
from __future__ import annotations

import csv
import os
import re
import shutil
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
CODE_DIR = REPO_ROOT / "code"
DATASET_DIR = REPO_ROOT / "dataset"
STAGE_DIR = REPO_ROOT / "submission-stage"
CODE_ZIP = REPO_ROOT / "code.zip"

MAX_UPLOAD_BYTES = 50 * 1024 * 1024

EXCLUDE_DIRS = {
    ".venv",
    "venv",
    "node_modules",
    "dist",
    "__pycache__",
    ".pytest_cache",
    ".cache",
    ".git",
    ".vite",
    "htmlcov",
    "test-results",
    "submission-stage",
    "agent-trace",
}
EXCLUDE_FILES = {".env", ".env.local", ".DS_Store", "Thumbs.db", ".coverage"}
EXCLUDE_SUFFIXES = (".pyc", ".pyo", ".tsbuildinfo")
SECRET_PATTERNS = [
    re.compile(r"AQ\.[A-Za-z0-9_\-]{12,}"),
    re.compile(r"21st_sk_[A-Za-z0-9]{12,}"),
    re.compile(r"ghp_[A-Za-z0-9]{12,}"),
    re.compile(r"github_pat_[A-Za-z0-9_]{12,}"),
    re.compile(r"sk-[A-Za-z0-9_\-]{20,}"),
]


def _load_scored_case_ids() -> set[str]:
    req_path = DATASET_DIR / "marketing_requests.csv"
    if not req_path.exists():
        return set()
    with open(req_path, encoding="utf-8") as f:
        return {row["case_id"] for row in csv.DictReader(f) if row.get("case_id")}


def build_code_zip() -> Path:
    if STAGE_DIR.exists():
        shutil.rmtree(STAGE_DIR)
    STAGE_DIR.mkdir(parents=True, exist_ok=True)

    scored_ids = _load_scored_case_ids()

    for root, dirs, files in os.walk(CODE_DIR):
        dirs[:] = sorted(d for d in dirs if d not in EXCLUDE_DIRS)
        rel_root = Path(root).relative_to(CODE_DIR)
        dest_root = STAGE_DIR / rel_root
        dest_root.mkdir(parents=True, exist_ok=True)

        in_traces_dir = rel_root.as_posix() == "evaluation/traces"
        for fname in sorted(files):
            if fname in EXCLUDE_FILES or fname.startswith(".coverage") or fname.endswith(EXCLUDE_SUFFIXES):
                continue
            if in_traces_dir and scored_ids and Path(fname).stem not in scored_ids:
                continue

            src = Path(root) / fname
            dst = dest_root / fname
            shutil.copy2(src, dst)

            if dst.suffix.lower() in {".py", ".ts", ".tsx", ".js", ".json", ".md", ".txt", ".sh", ".ps1", ".env", ".example"}:
                text = dst.read_text(encoding="utf-8", errors="ignore")
                for pat in SECRET_PATTERNS:
                    if pat.search(text):
                        raise RuntimeError(f"Secret pattern detected in staged submission file: {rel_root / fname}")

    if CODE_ZIP.exists():
        CODE_ZIP.unlink()

    with zipfile.ZipFile(CODE_ZIP, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(STAGE_DIR.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, arcname=file_path.relative_to(STAGE_DIR).as_posix())

    shutil.rmtree(STAGE_DIR)

    with zipfile.ZipFile(CODE_ZIP, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"Corrupt entry in {CODE_ZIP}: {bad}")
        members = zf.namelist()
        assert "README.md" in members and "main.py" in members, "Missing README.md or main.py at archive root"
        assert "evaluation/evaluation.md" in members and "evaluation/usage_report.md" in members, "Missing evaluation reports"

    size = CODE_ZIP.stat().st_size
    if size > MAX_UPLOAD_BYTES:
        raise RuntimeError(f"{CODE_ZIP.name} exceeds 50 MB limit ({size:,} bytes)")

    print(f"Created {CODE_ZIP} ({size:,} bytes, {len(members)} files)")
    return CODE_ZIP


if __name__ == "__main__":
    build_code_zip()
