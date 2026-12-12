"""Cross-platform submission packager for HackerRank Orchestrate December 2026.

Stages clean code/ files (excluding virtualenvs, node_modules, caches, .env, dataset/)
and writes code.zip at the repository root.
"""
from __future__ import annotations

import os
import shutil
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
CODE_DIR = REPO_ROOT / "code"
STAGE_DIR = REPO_ROOT / "submission-stage"
CODE_ZIP = REPO_ROOT / "code.zip"

EXCLUDE_DIRS = {
    ".venv",
    "venv",
    "node_modules",
    "dist",
    "__pycache__",
    ".pytest_cache",
    ".cache",
    ".git",
}
EXCLUDE_FILES = {".env", ".env.local", ".DS_Store", "Thumbs.db"}


def build_code_zip() -> Path:
    if STAGE_DIR.exists():
        shutil.rmtree(STAGE_DIR)
    STAGE_DIR.mkdir(parents=True, exist_ok=True)

    for root, dirs, files in os.walk(CODE_DIR):
        dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
        rel_root = Path(root).relative_to(CODE_DIR)
        dest_root = STAGE_DIR / rel_root
        dest_root.mkdir(parents=True, exist_ok=True)
        for fname in files:
            if fname in EXCLUDE_FILES or fname.endswith(".pyc"):
                continue
            shutil.copy2(Path(root) / fname, dest_root / fname)

    if CODE_ZIP.exists():
        CODE_ZIP.unlink()

    with zipfile.ZipFile(CODE_ZIP, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(STAGE_DIR.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, arcname=file_path.relative_to(STAGE_DIR).as_posix())

    shutil.rmtree(STAGE_DIR)
    print(f"Created {CODE_ZIP} ({CODE_ZIP.stat().st_size:,} bytes)")
    return CODE_ZIP


if __name__ == "__main__":
    build_code_zip()
