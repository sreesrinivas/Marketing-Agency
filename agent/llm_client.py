from __future__ import annotations

import base64
import json
import re
import threading
import time
from typing import Any, Optional

import httpx

from agent.config import Settings
from agent.schemas import UsageEvent

MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "gemini-3.8-flash": (0.20, 0.80),
    "gemini-3.6-flash": (0.15, 0.60),
    "gemini-3.5-flash-lite": (0.075, 0.30),
    "gemini-3.5-flash": (0.15, 0.60),
    "gemini-flash-lite-latest": (0.075, 0.30),
    "gemini-flash-latest": (0.15, 0.60),
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-pro": (1.25, 10.00),
    "gemini-2.0-flash": (0.10, 0.40),
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4o": (2.50, 10.00),
    "claude-3-5-sonnet-latest": (3.00, 15.00),
    "claude-3-5-haiku-latest": (0.80, 4.00),
}


def estimate_cost_usd(model: str, input_tokens: int, output_tokens: int) -> float:
    in_rate, out_rate = MODEL_PRICING_PER_1M.get(model, (0.20, 0.80))
    for key, rates in MODEL_PRICING_PER_1M.items():
        if key in model:
            in_rate, out_rate = rates
            break
    return round((input_tokens / 1_000_000) * in_rate + (output_tokens / 1_000_000) * out_rate, 6)


def _extract_json_block(text: str) -> dict[str, Any]:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        data = json.loads(text)
        return data if isinstance(data, dict) else {"result": data}
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", text, re.DOTALL)
        if m:
            try:
                data = json.loads(m.group(0))
                return data if isinstance(data, dict) else {"result": data}
            except json.JSONDecodeError:
                pass
    return {"raw_text": text}


class LLMClient:
    """Thread-safe multi-provider LLM & VLM client with timeouts, retries, and token accounting."""

    def __init__(self, settings: Settings, timeout_seconds: float = 60.0, max_retries: int = 3) -> None:
        self.settings = settings
        self.provider = settings.active_provider()
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self._lock = threading.Lock()
        self.usage_events: list[UsageEvent] = []

    def is_available(self) -> bool:
        return self.provider is not None

    def active_model_name(self) -> str:
        if self.provider == "gemini":
            return self.settings.gemini_model
        if self.provider == "openai":
            return self.settings.openai_model
        if self.provider == "anthropic":
            return self.settings.anthropic_model
        if self.provider == "openrouter":
            return self.settings.openrouter_model
        return "deterministic-local"

    def _call_gemini_rest(
        self,
        model: str,
        system_prompt: str,
        user_prompt: str,
        images_jpeg_bytes: Optional[list[bytes]],
        temperature: float,
    ) -> tuple[str, int, int]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        parts: list[dict[str, Any]] = [{"text": user_prompt}]
        if images_jpeg_bytes:
            for img in images_jpeg_bytes:
                parts.append(
                    {
                        "inline_data": {
                            "mime_type": "image/jpeg",
                            "data": base64.b64encode(img).decode("ascii"),
                        }
                    }
                )
        payload: dict[str, Any] = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }
        resp = httpx.post(
            url,
            headers={
                "Content-Type": "application/json",
                "X-goog-api-key": self.settings.gemini_api_key,
            },
            json=payload,
            timeout=self.timeout_seconds,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Gemini HTTP {resp.status_code}: {resp.text[:300]}")
        data = resp.json()
        candidates = data.get("candidates") or []
        raw_text = "{}"
        if candidates:
            cparts = (candidates[0].get("content") or {}).get("parts") or []
            raw_text = "".join(str(p.get("text", "")) for p in cparts) or "{}"
        um = data.get("usageMetadata") or {}
        in_tok = int(um.get("promptTokenCount") or 0)
        out_tok = int(um.get("candidatesTokenCount") or 0)
        return raw_text, in_tok, out_tok

    def _call_provider_once(
        self,
        system_prompt: str,
        user_prompt: str,
        images_jpeg_bytes: Optional[list[bytes]],
        temperature: float,
        attempt: int = 0,
    ) -> tuple[str, int, int, str]:
        model = self.active_model_name()
        in_tok = 0
        out_tok = 0
        raw_text = ""

        if self.provider == "gemini":
            # Cycle across user-specified Gemini models (3.5-flash-lite, 3.8-flash, 3.6-flash) on transient errors
            fallback_chain = [model, "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash"]
            dedup_chain = list(dict.fromkeys(fallback_chain))
            candidate_model = dedup_chain[attempt % len(dedup_chain)]
            raw_text, in_tok, out_tok = self._call_gemini_rest(
                candidate_model, system_prompt, user_prompt, images_jpeg_bytes, temperature
            )
            return raw_text, in_tok, out_tok, candidate_model

        elif self.provider in {"openai", "openrouter"}:
            from openai import OpenAI

            kwargs: dict[str, Any] = {
                "api_key": self.settings.openrouter_api_key
                if self.provider == "openrouter"
                else self.settings.openai_api_key,
                "timeout": self.timeout_seconds,
            }
            if self.provider == "openrouter":
                kwargs["base_url"] = "https://openrouter.ai/api/v1"
            client = OpenAI(**kwargs)
            content: list[dict[str, Any]] = [{"type": "text", "text": user_prompt}]
            if images_jpeg_bytes:
                for img in images_jpeg_bytes:
                    b64 = base64.b64encode(img).decode("ascii")
                    content.append(
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{b64}", "detail": "low"},
                        }
                    )
            resp = client.chat.completions.create(
                model=model,
                temperature=temperature,
                response_format={"type": "json_object"},
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": content},
                ],
            )
            raw_text = resp.choices[0].message.content or "{}"
            if resp.usage:
                in_tok = int(resp.usage.prompt_tokens or 0)
                out_tok = int(resp.usage.completion_tokens or 0)

        elif self.provider == "anthropic":
            import anthropic

            client = anthropic.Anthropic(
                api_key=self.settings.anthropic_api_key,
                timeout=self.timeout_seconds,
            )
            content = [{"type": "text", "text": user_prompt}]
            if images_jpeg_bytes:
                for img in images_jpeg_bytes:
                    b64 = base64.b64encode(img).decode("ascii")
                    content.append(
                        {
                            "type": "image",
                            "source": {"type": "base64", "media_type": "image/jpeg", "data": b64},
                        }
                    )
            resp = client.messages.create(
                model=model,
                max_tokens=2048,
                temperature=temperature,
                system=system_prompt,
                messages=[{"role": "user", "content": content}],
            )
            raw_text = "".join(
                blk.text for blk in resp.content if getattr(blk, "type", "") == "text"
            )
            if resp.usage:
                in_tok = int(resp.usage.input_tokens or 0)
                out_tok = int(resp.usage.output_tokens or 0)

        return raw_text, in_tok, out_tok, model

    def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        stage: str,
        images_jpeg_bytes: Optional[list[bytes]] = None,
        temperature: float = 0.1,
    ) -> tuple[dict[str, Any], Optional[UsageEvent]]:
        if not self.provider:
            raise RuntimeError("No active LLM provider configured.")

        t0 = time.perf_counter()
        last_exc: Exception | None = None

        for attempt in range(self.max_retries + 1):
            try:
                raw_text, in_tok, out_tok, used_model = self._call_provider_once(
                    system_prompt, user_prompt, images_jpeg_bytes, temperature, attempt=attempt
                )
                latency_ms = round((time.perf_counter() - t0) * 1000, 1)
                event = UsageEvent(
                    provider=self.provider,
                    model=used_model,
                    stage=stage,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    estimated_cost_usd=estimate_cost_usd(used_model, in_tok, out_tok),
                    latency_ms=latency_ms,
                )
                with self._lock:
                    self.usage_events.append(event)
                return _extract_json_block(raw_text), event
            except Exception as exc:
                last_exc = exc
                if attempt < self.max_retries:
                    time.sleep(1.5 * (2**attempt))

        raise RuntimeError(f"LLM call failed after {self.max_retries + 1} attempts: {last_exc}")
