from __future__ import annotations

import csv
import re
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any, Iterator, Optional

from agent.schemas import CaseRequest


class DataStore:
    """Read-only repository over dataset CSVs, markdown campaign briefs, and SQLite tables."""

    def __init__(self, dataset_dir: Path) -> None:
        self.dataset_dir = Path(dataset_dir)
        self._briefs_cache: dict[str, dict[str, Any]] | None = None
        self._scored_cache: list[CaseRequest] | None = None
        self._sample_cache: list[CaseRequest] | None = None

    def _connect(self, db_name: str) -> Any:
        conn = sqlite3.connect(f"file:{self.dataset_dir / db_name}?mode=ro", uri=True)
        conn.row_factory = sqlite3.Row
        return closing(conn)

    def load_scored_requests(self) -> list[CaseRequest]:
        if self._scored_cache is None:
            with open(self.dataset_dir / "marketing_requests.csv", encoding="utf-8") as f:
                self._scored_cache = [CaseRequest.model_validate(r) for r in csv.DictReader(f)]
        return self._scored_cache

    def load_sample_requests(self) -> list[CaseRequest]:
        if self._sample_cache is None:
            with open(self.dataset_dir / "sample_marketing_requests.csv", encoding="utf-8") as f:
                self._sample_cache = [CaseRequest.model_validate(r) for r in csv.DictReader(f)]
        return self._sample_cache

    def get_sample_or_scored_request(self, case_id: str) -> Optional[CaseRequest]:
        for req in self.load_sample_requests():
            if req.case_id == case_id:
                return req
        for req in self.load_scored_requests():
            if req.case_id == case_id:
                return req
        return None

    def list_campaigns(self) -> dict[str, dict[str, Any]]:
        if self._briefs_cache is not None:
            return self._briefs_cache
        briefs: dict[str, dict[str, Any]] = {}
        briefs_dir = self.dataset_dir / "campaign_briefs"
        for md_path in sorted(briefs_dir.glob("*.md")):
            text = md_path.read_text(encoding="utf-8")
            m_id = re.search(r"Campaign ID\*\*?\s*`([^`]+)`", text)
            cid = m_id.group(1) if m_id else md_path.stem
            title_match = re.search(r"^#\s+(.+)$", text, re.MULTILINE)
            title = title_match.group(1).strip() if title_match else md_path.stem
            budget_match = re.search(r"Total budget\*\*?\s*USD\s*([0-9,.]+)", text, re.IGNORECASE)
            test_match = re.search(r"Testing allowance\*\*?\s*Up to USD\s*([0-9,.]+)", text, re.IGNORECASE)
            primary_match = re.search(r"Primary metric\*\*?\s*(.+)", text, re.IGNORECASE)
            qual_match = re.search(r"Qualifying outcome\*\*?\s*(.+)", text, re.IGNORECASE)
            briefs[cid] = {
                "campaign_id": cid,
                "file_name": md_path.name,
                "title": title,
                "brand": title.split("·")[0].strip(),
                "total_budget_usd": float(budget_match.group(1).replace(",", "")) if budget_match else None,
                "testing_allowance_usd": float(test_match.group(1).replace(",", "")) if test_match else None,
                "primary_metric_desc": primary_match.group(1).strip() if primary_match else "",
                "qualifying_outcome_desc": qual_match.group(1).strip() if qual_match else "",
                "raw_markdown": text,
            }
        self._briefs_cache = briefs
        return briefs

    def get_client_brief(self, campaign_id: str) -> Optional[dict[str, Any]]:
        return self.list_campaigns().get(campaign_id)

    def get_case_scopes(self, case_id: str) -> list[dict[str, Any]]:
        with self._connect("case_scopes.sqlite") as conn:
            rows = conn.execute(
                "SELECT * FROM case_scopes WHERE case_id = ? ORDER BY scope_id",
                (case_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def get_deliveries(self, scope_ids: list[str], as_of: str) -> list[dict[str, Any]]:
        if not scope_ids:
            return []
        ph = ",".join("?" * len(scope_ids))
        with self._connect("delivery_report.sqlite") as conn:
            rows = conn.execute(
                f"SELECT * FROM delivery_report WHERE scope_id IN ({ph}) AND delivery_date <= ? ORDER BY delivery_date, delivery_id",
                [*scope_ids, as_of],
            ).fetchall()
            return [dict(r) for r in rows]

    def get_delivery_by_id(self, delivery_id: str) -> Optional[dict[str, Any]]:
        with self._connect("delivery_report.sqlite") as conn:
            row = conn.execute("SELECT * FROM delivery_report WHERE delivery_id = ?", (delivery_id,)).fetchone()
            return dict(row) if row else None

    def get_outcome_reports(self, delivery_ids: list[str], as_of: str) -> list[dict[str, Any]]:
        if not delivery_ids:
            return []
        ph = ",".join("?" * len(delivery_ids))
        with self._connect("outcome_reports.sqlite") as conn:
            rows = conn.execute(
                f"SELECT * FROM outcome_reports WHERE delivery_id IN ({ph}) AND reported_on <= ? ORDER BY reported_on, report_id",
                [*delivery_ids, as_of],
            ).fetchall()
            return [dict(r) for r in rows]

    def get_secondary_reports(self, delivery_ids: list[str], as_of: str) -> list[dict[str, Any]]:
        if not delivery_ids:
            return []
        ph = ",".join("?" * len(delivery_ids))
        with self._connect("secondary_reports.sqlite") as conn:
            rows = conn.execute(
                f"SELECT * FROM secondary_reports WHERE delivery_id IN ({ph}) AND reported_on <= ? ORDER BY reported_on, report_id",
                [*delivery_ids, as_of],
            ).fetchall()
            return [dict(r) for r in rows]

    def get_ad_limits(self, scope_ids: list[str], as_of: str) -> list[dict[str, Any]]:
        if not scope_ids:
            return []
        ph = ",".join("?" * len(scope_ids))
        with self._connect("ad_limits.sqlite") as conn:
            rows = conn.execute(
                f"""
                SELECT * FROM ad_limits
                WHERE scope_id IN ({ph})
                  AND (reported_on IS NULL OR reported_on <= ?)
                  AND (effective_on IS NULL OR effective_on <= ?)
                ORDER BY effective_on DESC, reported_on DESC, limit_id DESC
                """,
                [*scope_ids, as_of, as_of],
            ).fetchall()
            return [dict(r) for r in rows]

    def get_ab_tests(self, delivery_ids: list[str], as_of: str) -> list[dict[str, Any]]:
        if not delivery_ids:
            return []
        ph = ",".join("?" * len(delivery_ids))
        with self._connect("ab_tests.sqlite") as conn:
            rows = conn.execute(
                f"""
                SELECT * FROM ab_tests
                WHERE comparison_id IN (
                    SELECT DISTINCT comparison_id FROM ab_tests WHERE delivery_id IN ({ph})
                )
                AND (reported_on IS NULL OR reported_on <= ?)
                ORDER BY comparison_id, arm_id
                """,
                [*delivery_ids, as_of],
            ).fetchall()
            return [dict(r) for r in rows]

    def get_video_segments(self, delivery_ids: list[str], as_of: str) -> list[dict[str, Any]]:
        if not delivery_ids:
            return []
        ph = ",".join("?" * len(delivery_ids))
        with self._connect("video_segment_metrics.sqlite") as conn:
            rows = conn.execute(
                f"""
                SELECT * FROM video_segment_metrics
                WHERE delivery_id IN ({ph})
                  AND (reported_on IS NULL OR reported_on <= ?)
                ORDER BY delivery_id, segment_start_ms
                """,
                [*delivery_ids, as_of],
            ).fetchall()
            return [dict(r) for r in rows]

    def get_campaign_ads(self, campaign_id: str, include_peer: bool = True) -> list[dict[str, Any]]:
        with self._connect("ads.sqlite") as conn:
            if include_peer:
                rows = conn.execute("SELECT * FROM ads WHERE campaign_id = ? ORDER BY ad_id", (campaign_id,)).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM ads WHERE campaign_id = ? AND ad_source = 'campaign' ORDER BY ad_id",
                    (campaign_id,),
                ).fetchall()
            return [dict(r) for r in rows]

    def get_ad(self, ad_id: str) -> Optional[dict[str, Any]]:
        with self._connect("ads.sqlite") as conn:
            row = conn.execute("SELECT * FROM ads WHERE ad_id = ?", (ad_id,)).fetchone()
            return dict(row) if row else None
