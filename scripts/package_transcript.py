"""Cross-platform AI chat transcript and trace packager for HackerRank Orchestrate.

Stages Google Antigravity session traces under agent-trace/antigravity/
(preserving folder paths while recursively redacting API keys, third-party
credentials, personal emails/names, and OS user profile paths), builds
agent-trace.zip, and bundles log.txt + agent-trace.zip at the root of
chat_transcript.zip.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import zipfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
LOG_TXT = REPO_ROOT / "log.txt"
AGENT_TRACE_DIR = REPO_ROOT / "agent-trace"
AGENT_TRACE_ZIP = REPO_ROOT / "agent-trace.zip"
CHAT_TRANSCRIPT_ZIP = REPO_ROOT / "chat_transcript.zip"

MAX_UPLOAD_BYTES = 50 * 1024 * 1024

CONVERSATION_IDS = [
    "92603226-28f7-4180-aaf3-7c2195b9d7eb",  # Main session
    "2cef7985-be56-4d39-9874-cbd07c630618",  # Subagent: Senior Code Reviewer
    "07644e44-7d5b-4cbe-98f5-0d2f1866ce4f",  # Subagent: CampaignOS Code Reviewer
    "dab1b9fb-0b93-41ab-8e40-c3d0b3d4d12e",  # Subagent: CampaignOS Browser Verifier
    "e9ed5b8a-028e-40f7-b5fd-b28450ca363e",  # Subagent: Distilled UI Reviewer
]

REDACTION_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"AQ\.[A-Za-z0-9_\-]{12,}"), "[REDACTED_GEMINI_API_KEY]"),
    (re.compile(r"21st_sk_[A-Za-z0-9]{12,}"), "[REDACTED_21ST_API_KEY]"),
    (re.compile(r"ghp_[A-Za-z0-9]{12,}"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"github_pat_[A-Za-z0-9_]{12,}"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"sk-[A-Za-z0-9_\-]{20,}"), "[REDACTED_API_KEY]"),
    (re.compile(r'((?:\\)?"SELLER_PASSWORD(?:\\)?"\s*:\s*(?:\\)?")[^"\\]*(?:\\.[^"\\]*)*((?:\\)?")'), r"\1[REDACTED_PASSWORD]\2"),
    (re.compile(r'((?:\\)?"SELLER_EMAIL(?:\\)?"\s*:\s*(?:\\)?")[^"\\]*(?:\\.[^"\\]*)*((?:\\)?")'), r"\1[REDACTED_EMAIL]\2"),
    (re.compile(r'((?:\\)?"x-api-key(?:\\)?"\s*:\s*(?:\\)?")[^"\\]*(?:\\.[^"\\]*)*((?:\\)?")', re.IGNORECASE), r"\1[REDACTED_API_KEY]\2"),
    (re.compile(r'((?:\\)?"GEMINI_API_KEY(?:\\)?"\s*:\s*(?:\\)?")[^"\\]*(?:\\.[^"\\]*)*((?:\\)?")', re.IGNORECASE), r"\1[REDACTED_GEMINI_API_KEY]\2"),
    (re.compile(r"[A-Za-z0-9._%+-]+@(?:gmail|yahoo|outlook|hotmail)\.com", re.IGNORECASE), "[REDACTED_EMAIL]"),
    (re.compile(r"(Hello|Hey)\s+[A-Z][a-z]{2,},"), r"\1 [REDACTED_NAME],"),
    (re.compile(r"[A-Za-z]:\\+Users\\+[^\\/\s\"']+"), "%USERPROFILE%"),
    (re.compile(r"[A-Za-z]:/+Users/+[^\\/\s\"']+"), "%USERPROFILE%"),
]

FORBIDDEN_RESIDUALS = [
    re.compile(r"AQ\.[A-Za-z0-9_\-]{12,}"),
    re.compile(r"21st_sk_[A-Za-z0-9]{12,}"),
    re.compile(r"ghp_[A-Za-z0-9]{12,}"),
    re.compile(r"github_pat_[A-Za-z0-9_]{12,}"),
    re.compile(r"[A-Za-z0-9._%+-]+@(?:gmail|yahoo|outlook|hotmail)\.com", re.IGNORECASE),
]


def _resolve_brain_dir() -> Path:
    custom = os.environ.get("ANTIGRAVITY_BRAIN_DIR")
    if custom:
        return Path(custom)
    return Path.home() / ".gemini" / "antigravity" / "brain"


def _sanitize_text(text: str) -> str:
    out = text
    for pat, repl in REDACTION_RULES:
        out = pat.sub(repl, out)
    return out


def _sanitize_obj(val: Any) -> Any:
    if isinstance(val, str):
        return _sanitize_text(val)
    if isinstance(val, list):
        return [_sanitize_obj(x) for x in val]
    if isinstance(val, dict):
        return {k: _sanitize_obj(v) for k, v in val.items()}
    return val


def _sanitize_line(line: str) -> str:
    obj = json.loads(line)
    cleaned = _sanitize_obj(obj)
    return json.dumps(cleaned, ensure_ascii=False)


def build_transcript_archives() -> tuple[Path, Path]:
    if not LOG_TXT.exists():
        raise FileNotFoundError(f"Missing {LOG_TXT}")

    log_bytes = LOG_TXT.read_bytes()
    if b"\r\n" in log_bytes:
        log_bytes = log_bytes.replace(b"\r\n", b"\n")
        LOG_TXT.write_bytes(log_bytes)

    log_text = log_bytes.decode("utf-8")
    for pat in FORBIDDEN_RESIDUALS:
        if pat.search(log_text):
            raise RuntimeError(f"Sensitive pattern found in {LOG_TXT}: {pat.pattern}")

    brain_dir = _resolve_brain_dir()
    if AGENT_TRACE_DIR.exists():
        shutil.rmtree(AGENT_TRACE_DIR)
    AGENT_TRACE_DIR.mkdir(parents=True, exist_ok=True)

    staged_files: list[Path] = []
    for cid in CONVERSATION_IDS:
        src_log = brain_dir / cid / ".system_generated" / "logs" / "transcript.jsonl"
        if not src_log.exists():
            continue
        dst_log = AGENT_TRACE_DIR / "antigravity" / cid / ".system_generated" / "logs" / "transcript.jsonl"
        dst_log.parent.mkdir(parents=True, exist_ok=True)

        sanitized_lines: list[str] = []
        with open(src_log, encoding="utf-8", errors="replace") as f:
            for raw_line in f:
                stripped = raw_line.strip()
                if not stripped:
                    continue
                sanitized_lines.append(_sanitize_line(stripped))

        content = "\n".join(sanitized_lines) + "\n"
        for pat in FORBIDDEN_RESIDUALS:
            if pat.search(content):
                raise RuntimeError(f"Secret residual detected after sanitization in {cid}: {pat.pattern}")
        dst_log.write_bytes(content.encode("utf-8"))
        staged_files.append(dst_log)

    if not staged_files:
        raise RuntimeError(f"No Antigravity transcript.jsonl files found under {brain_dir}")

    if AGENT_TRACE_ZIP.exists():
        AGENT_TRACE_ZIP.unlink()
    with zipfile.ZipFile(AGENT_TRACE_ZIP, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(AGENT_TRACE_DIR.rglob("*")):
            if file_path.is_file():
                rel = file_path.relative_to(REPO_ROOT).as_posix()
                zf.write(file_path, arcname=rel)

    with zipfile.ZipFile(AGENT_TRACE_ZIP, "r") as zf:
        if zf.testzip() is not None:
            raise RuntimeError(f"Corrupt zip: {AGENT_TRACE_ZIP}")

    if CHAT_TRANSCRIPT_ZIP.exists():
        CHAT_TRANSCRIPT_ZIP.unlink()
    with zipfile.ZipFile(CHAT_TRANSCRIPT_ZIP, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(LOG_TXT, arcname="log.txt")
        zf.write(AGENT_TRACE_ZIP, arcname="agent-trace.zip")

    with zipfile.ZipFile(CHAT_TRANSCRIPT_ZIP, "r") as zf:
        if zf.testzip() is not None:
            raise RuntimeError(f"Corrupt zip: {CHAT_TRANSCRIPT_ZIP}")
        names = set(zf.namelist())
        assert names == {"log.txt", "agent-trace.zip"}, f"Unexpected root entries: {names}"

    trace_size = AGENT_TRACE_ZIP.stat().st_size
    chat_size = CHAT_TRANSCRIPT_ZIP.stat().st_size
    if chat_size > MAX_UPLOAD_BYTES:
        raise RuntimeError(f"{CHAT_TRANSCRIPT_ZIP.name} exceeds 50 MB limit ({chat_size:,} bytes)")

    print(
        f"Created {AGENT_TRACE_ZIP.name} ({trace_size:,} bytes, {len(staged_files)} session traces) "
        f"and {CHAT_TRANSCRIPT_ZIP.name} ({chat_size:,} bytes)"
    )
    return AGENT_TRACE_ZIP, CHAT_TRANSCRIPT_ZIP


if __name__ == "__main__":
    build_transcript_archives()
