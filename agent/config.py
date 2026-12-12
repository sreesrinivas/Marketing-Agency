from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict


CODE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = CODE_DIR.parent

# Load .env from repo root or code/ if present (without overwriting explicit env vars)
load_dotenv(REPO_ROOT / ".env", override=False)
load_dotenv(CODE_DIR / ".env", override=False)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    llm_provider: str = os.getenv("LLM_PROVIDER", "auto")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    anthropic_api_key: str = os.getenv("ANTHROPIC_API_KEY", "")
    anthropic_model: str = os.getenv("ANTHROPIC_MODEL", "claude-3-5-sonnet-latest")
    openrouter_api_key: str = os.getenv("OPENROUTER_API_KEY", "")
    openrouter_model: str = os.getenv("OPENROUTER_MODEL", "google/gemini-2.5-flash")

    agent_max_concurrency: int = int(os.getenv("AGENT_MAX_CONCURRENCY", "6"))
    agent_cache_media: bool = os.getenv("AGENT_CACHE_MEDIA", "true").lower() == "true"
    agent_use_llm: bool = os.getenv("AGENT_USE_LLM", "true").lower() == "true"

    dataset_dir: Path = Path(os.getenv("DATASET_DIR", str(REPO_ROOT / "dataset"))).resolve()
    output_csv_path: Path = Path(os.getenv("OUTPUT_CSV_PATH", str(REPO_ROOT / "output.csv"))).resolve()
    evaluation_dir: Path = CODE_DIR / "evaluation"
    traces_dir: Path = CODE_DIR / "evaluation" / "traces"
    cache_dir: Path = CODE_DIR / ".cache"

    def active_provider(self) -> str | None:
        if not self.agent_use_llm:
            return None
        pref = (self.llm_provider or "auto").lower()
        if pref != "auto":
            if pref == "gemini" and self.gemini_api_key:
                return "gemini"
            if pref == "openai" and self.openai_api_key:
                return "openai"
            if pref == "anthropic" and self.anthropic_api_key:
                return "anthropic"
            if pref == "openrouter" and self.openrouter_api_key:
                return "openrouter"
            return None
        if self.gemini_api_key:
            return "gemini"
        if self.openai_api_key:
            return "openai"
        if self.anthropic_api_key:
            return "anthropic"
        if self.openrouter_api_key:
            return "openrouter"
        return None


def get_settings() -> Settings:
    return Settings()
