export interface OverviewData {
  total_clients: number;
  total_requests: number;
  total_budget_usd: number;
  recommended_spend_usd: number;
  unallocated_budget_usd: number;
  allocation_rate_pct: number;
  objective_counts: Record<string, number>;
  verdict_counts: Record<string, number>;
  token_usage: {
    total_calls: number;
    total_tokens: number;
    estimated_cost_usd: number;
  };
  campaign_rollups: Array<{
    campaign_id: string;
    brand: string;
    allocated: number;
    unallocated: number;
    cases: number;
  }>;
  attention_cases: Array<{
    case_id: string;
    campaign_id: string;
    brand: string;
    budget_usd: number;
    allocated_usd: number;
    unallocated_budget_usd: number;
    verdict: string;
    reason: string;
  }>;
}

export interface ClientSummary {
  campaign_id: string;
  brand: string;
  title: string;
  brief_budget_usd: number | null;
  testing_allowance_usd: number | null;
  primary_metric_desc: string;
  qualifying_outcome_desc: string;
  scored_case_count: number;
  total_request_budget_usd: number;
  allocated_usd: number;
  unallocated_usd: number;
  passed_cases: number;
  campaign_ads_count: number;
  peer_ads_count: number;
}

export interface CaseListItem {
  case_id: string;
  campaign_id: string;
  brand: string;
  as_of: string;
  decision_deadline: string;
  budget_usd: number;
  allocated_usd: number;
  unallocated_budget_usd: number;
  objective: string;
  secondary_metric: string;
  secondary_operator: string;
  secondary_limit_pct: number;
  question: string;
  verdict: string;
  mode: string;
}

export interface CaseDetailResponse {
  request: {
    case_id: string;
    campaign_id: string;
    question: string;
    as_of: string;
    decision_deadline: string;
    budget_usd: number;
    objective: string;
    success_event: string;
    outcome_value_usd: number | null;
    incentive_cost_usd: number | null;
    secondary_metric: string;
    secondary_operator: string;
    secondary_limit_pct: number;
  };
  brief: {
    title: string;
    brand: string;
    total_budget_usd: number | null;
    testing_allowance_usd: number | null;
    primary_metric_desc: string;
    qualifying_outcome_desc: string;
    raw_markdown: string;
  } | null;
  scopes: Array<{
    scope_id: string;
    region: string;
    country: string;
    platform: string;
    channel: string;
    os: string;
    audience: string;
    eligible: number;
    max_spend_usd: number | null;
  }>;
  ad_limits: Array<{
    limit_id: string;
    scope_id: string;
    ad_id: string;
    max_spend_usd: number | null;
    remaining_capacity: number | null;
    effective_on: string | null;
    reason: string;
  }>;
  ads: Array<{
    ad_id: string;
    ad_source: string;
    brand: string;
    ad_copy: string;
    cta: string;
    media_path: string;
    media_url: string | null;
    media_urls?: string[];
  }>;
  video_segments: Array<{
    segment_report_id: string;
    delivery_id: string;
    segment_start_ms: number;
    segment_end_ms: number;
    playbacks_at_start: number;
    playbacks_at_end: number;
    cta_clicks: number;
  }>;
  plan: {
    case_id: string;
    allocations: Array<{
      ad_variant_id: string;
      scope: { scope_id: string };
      allocation_usd: number;
    }>;
    unallocated_budget_usd: number;
    decision_metrics: Array<{
      ad_variant_id: string;
      scope: { scope_id: string };
      spend_usd?: number | null;
      qualifying_outcomes?: number | null;
      primary: { name: string; value: number | null; unit: string; status: string };
      secondary: {
        name: string;
        value: number | null;
        unit: string;
        status: string;
        operator: string;
        limit: number;
        meets_limit: boolean | null;
        numerator?: number | null;
        denominator?: number | null;
      };
    }>;
    creative_recommendations: Array<{
      ad_variant_id: string | null;
      element: string;
      proposed_change: string;
      reference?: string | null;
      reason?: string | null;
      source_id?: string | null;
    }>;
    comparisons: Array<{
      status: "analyzed" | "proposed";
      comparison_id: string | null;
      arms: string[];
      varied: string[];
      held_fixed: string[];
      finding?: string | null;
      decision_rule?: string | null;
      estimated_cost_usd?: number | null;
      available_for_test_usd?: number | null;
      fits_budget?: boolean | null;
      fits_deadline?: boolean | null;
    }>;
    evidence_refs: Array<{ source_id: string; detail: string }>;
    rationale: string;
  };
  verdict: {
    verdict: string;
    score: number;
    summary: string;
    checks: Array<{
      category: string;
      check_name: string;
      passed: boolean;
      detail: string;
    }>;
  } | null;
  trace: {
    mode: string;
    tool_calls: Array<{
      step: number;
      tool_name: string;
      arguments: Record<string, unknown>;
      summary: string;
      source_ids: string[];
    }>;
    warnings: string[];
  } | null;
}

export interface EvaluationSummary {
  evaluated_count: number;
  total_scored: number;
  pass_count: number;
  warn_count: number;
  fail_count: number;
  pass_rate_pct: number;
  verdicts: Array<{
    case_id: string;
    campaign_id: string;
    verdict: string;
    score: number;
    summary: string;
    checks: Array<{
      category: string;
      check_name: string;
      passed: boolean;
      detail: string;
    }>;
  }>;
}
