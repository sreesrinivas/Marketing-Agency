from __future__ import annotations

import hashlib
import io
import json
import os
import tempfile
import threading
from pathlib import Path
from typing import Any, Optional

import cv2
from PIL import Image

from agent.llm_client import LLMClient
from agent.schemas import UsageEvent


def split_media_paths(raw: Optional[str]) -> list[str]:
    """Split single or newline-delimited carousel media paths into clean relative paths."""
    if not raw:
        return []
    return [line.strip() for line in raw.splitlines() if line.strip()]


class MediaInspector:
    """Thread-safe inspector extracting metadata, video segment frames, and VLM visual insights."""

    def __init__(
        self,
        dataset_dir: Path,
        cache_dir: Path,
        llm_client: Optional[LLMClient] = None,
        enable_cache: bool = True,
    ) -> None:
        self.dataset_dir = Path(dataset_dir)
        self.cache_dir = Path(cache_dir)
        self.llm_client = llm_client
        self.enable_cache = enable_cache
        self.cache_file = self.cache_dir / "media_insights.json"
        self._lock = threading.Lock()
        self._cache: dict[str, dict[str, Any]] = self._load_cache()

    def _load_cache(self) -> dict[str, dict[str, Any]]:
        if self.enable_cache and self.cache_file.exists():
            try:
                return json.loads(self.cache_file.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError):
                return {}
        return {}

    def _save_cache_locked(self) -> None:
        if not self.enable_cache:
            return
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(self._cache, ensure_ascii=False, indent=2)
        fd, tmp_path = tempfile.mkstemp(dir=self.cache_dir, prefix="media_cache_", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(payload)
            os.replace(tmp_path, self.cache_file)
        except Exception:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
            raise

    def _file_fingerprint(self, file_paths: list[Path]) -> str:
        sig = "|".join(f"{p.name}:{p.stat().st_size}" for p in file_paths if p.exists())
        return hashlib.sha256(sig.encode()).hexdigest()[:16]

    def extract_technical_metadata(self, media_rel_path: str) -> dict[str, Any]:
        """Inspect image dimensions or video duration/fps/resolution directly from local media file(s)."""
        paths = split_media_paths(media_rel_path)
        if not paths:
            return {"exists": False, "media_type": "none"}
        if len(paths) > 1:
            items = [self.extract_technical_metadata(p) for p in paths]
            return {
                "exists": all(it.get("exists") for it in items),
                "media_type": "carousel",
                "count": len(items),
                "items": items,
            }

        rel = paths[0]
        full_path = self.dataset_dir / rel
        if not full_path.exists():
            return {"exists": False, "media_type": "missing", "path": rel}

        ext = full_path.suffix.lower()
        if ext in {".jpg", ".jpeg", ".png", ".webp"}:
            with Image.open(full_path) as im:
                w, h = im.size
                return {
                    "exists": True,
                    "media_type": "image",
                    "width": w,
                    "height": h,
                    "aspect_ratio": round(w / max(h, 1), 3),
                    "file_bytes": full_path.stat().st_size,
                }
        if ext in {".mp4", ".mov", ".webm"}:
            cap = cv2.VideoCapture(str(full_path))
            try:
                if not cap.isOpened():
                    return {"exists": True, "media_type": "video", "error": "unreadable_video"}
                fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
                frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
                w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
                h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
                duration_ms = int(round((frames / fps) * 1000)) if fps > 0 else 0
                return {
                    "exists": True,
                    "media_type": "video",
                    "width": w,
                    "height": h,
                    "fps": round(fps, 2),
                    "frame_count": frames,
                    "duration_ms": duration_ms,
                    "file_bytes": full_path.stat().st_size,
                }
            finally:
                cap.release()
        return {"exists": True, "media_type": ext}

    def sample_frames_as_jpeg(
        self,
        media_rel_path: str,
        timestamps_ms: Optional[list[int]] = None,
        max_frames: int = 5,
        max_dim: int = 768,
    ) -> list[tuple[int, bytes]]:
        """Return list of (timestamp_ms, jpeg_bytes) from image(s) or video file."""
        paths = split_media_paths(media_rel_path)
        if not paths:
            return []
        if len(paths) > 1:
            combined: list[tuple[int, bytes]] = []
            for idx, p in enumerate(paths[:max_frames]):
                sub = self.sample_frames_as_jpeg(p, max_frames=1, max_dim=max_dim)
                for _, b in sub:
                    combined.append((idx, b))
            return combined

        full_path = self.dataset_dir / paths[0]
        if not full_path.exists():
            return []
        ext = full_path.suffix.lower()
        if ext in {".jpg", ".jpeg", ".png", ".webp"}:
            with Image.open(full_path) as im:
                im_rgb = im.convert("RGB")
                im_rgb.thumbnail((max_dim, max_dim))
                buf = io.BytesIO()
                im_rgb.save(buf, format="JPEG", quality=82)
                return [(0, buf.getvalue())]

        if ext in {".mp4", ".mov", ".webm"}:
            cap = cv2.VideoCapture(str(full_path))
            try:
                if not cap.isOpened():
                    return []
                fps = float(cap.get(cv2.CAP_PROP_FPS) or 25.0)
                total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
                duration_ms = int(round((total_frames / max(fps, 1.0)) * 1000))
                if not timestamps_ms:
                    if duration_ms <= 0:
                        timestamps_ms = [0]
                    else:
                        step = max(duration_ms // max(max_frames, 1), 1)
                        timestamps_ms = [min(i * step, max(duration_ms - 100, 0)) for i in range(max_frames)]
                else:
                    timestamps_ms = timestamps_ms[:max_frames]

                out: list[tuple[int, bytes]] = []
                for ts in timestamps_ms:
                    cap.set(cv2.CAP_PROP_POS_MSEC, float(ts))
                    ok, frame = cap.read()
                    if not ok:
                        continue
                    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                    im = Image.fromarray(rgb)
                    im.thumbnail((max_dim, max_dim))
                    buf = io.BytesIO()
                    im.save(buf, format="JPEG", quality=80)
                    out.append((int(ts), buf.getvalue()))
                return out
            finally:
                cap.release()
        return []

    def inspect_ad_media(
        self,
        ad: dict[str, Any],
        segment_timestamps_ms: Optional[list[int]] = None,
    ) -> tuple[dict[str, Any], Optional[UsageEvent]]:
        """Inspect media file metadata and run VLM creative inspection when LLM/VLM is configured."""
        media_raw = ad.get("media_path") or ""
        paths = split_media_paths(media_raw)
        meta = self.extract_technical_metadata(media_raw)
        if not paths or not meta.get("exists"):
            return {"meta": meta, "visual_summary": None, "vlm_used": False}, None

        full_paths = [self.dataset_dir / p for p in paths]
        ts_key = ",".join(str(t) for t in sorted(segment_timestamps_ms or []))
        cache_key = f"{'|'.join(paths)}::{self._file_fingerprint(full_paths)}::{ts_key}"

        if self.enable_cache:
            with self._lock:
                if cache_key in self._cache:
                    return self._cache[cache_key], None

        if not self.llm_client or not self.llm_client.is_available():
            return {
                "meta": meta,
                "visual_summary": None,
                "vlm_used": False,
                "note": "Local technical metadata extracted; set an API key in .env to run VLM visual inspection.",
            }, None

        frames = self.sample_frames_as_jpeg(media_raw, timestamps_ms=segment_timestamps_ms)
        if not frames:
            return {"meta": meta, "visual_summary": None, "vlm_used": False}, None

        ts_desc = ", ".join(f"{ts}ms" for ts, _ in frames)
        system_prompt = (
            "You are a precision marketing creative analyst inspecting ad visuals. "
            "Report ONLY concrete, directly visible facts in JSON: exact product colors/finishes "
            "(e.g., 'matte black/dark iPhone' vs 'silver/white iPhone'), exact item/cup counts, "
            "camera framing/angle (explicitly distinguish 'forward-facing / facing camera' vs 'side-profile close-up on ear'), "
            "people/actions, exact word-for-word on-screen captions/text overlays (empty list [] if none), and per-timestamp scene notes."
        )
        user_prompt = (
            f"Ad ID: {ad.get('ad_id')} | Brand: {ad.get('brand')} | Source: {ad.get('ad_source')}\n"
            f"Ad Copy: {ad.get('ad_copy')}\nCTA: {ad.get('cta')}\n"
            f"Media Type: {meta.get('media_type')} | Sampled frame timestamps: [{ts_desc}]\n"
            "Return JSON with keys: scene_summary (string), visible_objects (list[str]), "
            "colors_and_finishes (list[str]), item_counts (string), framing_and_angle (string), "
            "on_screen_text (list[str]), timeline_observations (list[object with timestamp_ms and observation])."
        )
        visual_json, usage = self.llm_client.generate_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            stage="vlm_media_inspection",
            images_jpeg_bytes=[b for _, b in frames],
            temperature=0.0,
        )
        result = {
            "meta": meta,
            "visual_summary": visual_json,
            "sampled_timestamps_ms": [ts for ts, _ in frames],
            "vlm_used": True,
        }
        if self.enable_cache:
            with self._lock:
                self._cache[cache_key] = result
                self._save_cache_locked()
        return result, usage
