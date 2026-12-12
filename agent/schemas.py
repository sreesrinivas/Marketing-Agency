from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field, field_validator


MetricStatus = Literal["confirmed", "pending", "unavailable", "partial_window", "projected"]


class CaseRequest(BaseModel):
    case_id: str
    campaign_id: str
    question: str
    as_of: str
    decision_deadline: str
    budget_usd: float
    objective: Literal["cost_per_outcome", "max_confirmed_outcomes", "net_value"]
    success_event: str
    outcome_value_usd: Optional[float] = None
    incentive_cost_usd: Optional[float] = None
    secondary_metric: str
    secondary_operator: Literal["<=", ">="]
    secondary_limit_pct: float

    @field_validator("outcome_value_usd", "incentive_cost_usd", mode="before")
    @classmethod
    def empty_str_to_none(cls, v: Any) -> Optional[float]:
        if v is None or v == "":
            return None
        return float(v)


class ScopeRef(BaseModel):
    scope_id: str


class AllocationItem(BaseModel):
    ad_variant_id: str
    scope: ScopeRef
    allocation_usd: float


class PrimaryMetric(BaseModel):
    name: str
    value: Optional[float] = None
    unit: str
    status: MetricStatus


class SecondaryMetric(BaseModel):
    name: str
    value: Optional[float] = None
    unit: str = "percent"
    status: MetricStatus
    operator: Literal["<=", ">="]
    limit: float
    meets_limit: Optional[bool] = None
    numerator: Optional[int] = None
    denominator: Optional[int] = None


class DecisionMetricItem(BaseModel):
    ad_variant_id: str
    scope: ScopeRef
    spend_usd: Optional[float] = None
    qualifying_outcomes: Optional[int] = None
    primary: PrimaryMetric
    secondary: SecondaryMetric


class CreativeRecommendationItem(BaseModel):
    ad_variant_id: Optional[str] = None
    element: str
    proposed_change: str
    reference: Optional[str] = None
    reason: Optional[str] = None
    source_id: Optional[str] = None


class ComparisonItem(BaseModel):
    status: Literal["analyzed", "proposed"]
    comparison_id: Optional[str] = None
    arms: list[str] = Field(default_factory=list)
    varied: list[str] = Field(default_factory=list)
    held_fixed: list[str] = Field(default_factory=list)
    finding: Optional[str] = None
    decision_rule: Optional[str] = None
    estimated_cost_usd: Optional[float] = None
    available_for_test_usd: Optional[float] = None
    fits_budget: Optional[bool] = None
    fits_deadline: Optional[bool] = None


class EvidenceRefItem(BaseModel):
    source_id: str
    detail: str


class CampaignPlan(BaseModel):
    case_id: str
    allocations: list[AllocationItem] = Field(default_factory=list)
    unallocated_budget_usd: float
    decision_metrics: list[DecisionMetricItem] = Field(default_factory=list)
    creative_recommendations: list[CreativeRecommendationItem] = Field(default_factory=list)
    comparisons: list[ComparisonItem] = Field(default_factory=list)
    evidence_refs: list[EvidenceRefItem] = Field(default_factory=list)
    rationale: str


class ToolCallTrace(BaseModel):
    step: int
    tool_name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    summary: str
    source_ids: list[str] = Field(default_factory=list)


class UsageEvent(BaseModel):
    provider: str
    model: str
    stage: str
    input_tokens: int = 0
    output_tokens: int = 0
    estimated_cost_usd: float = 0.0
    latency_ms: float = 0.0


class AgentTrace(BaseModel):
    case_id: str
    campaign_id: str
    as_of: str
    mode: str
    tool_calls: list[ToolCallTrace] = Field(default_factory=list)
    llm_calls: list[UsageEvent] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    plan: CampaignPlan


class EvalCheckDetail(BaseModel):
    category: Literal["evidence", "reasoning", "decision", "output"]
    check_name: str
    passed: bool
    detail: str


class EvalVerdict(BaseModel):
    case_id: str
    campaign_id: str
    verdict: Literal["PASS", "WARN", "FAIL"]
    score: float
    checks: list[EvalCheckDetail] = Field(default_factory=list)
    summary: str
