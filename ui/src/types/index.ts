export type CurrencyCode = "USD" | "INR" | "GBP";

export type PlatformName = "Meta" | "Google Ads" | "Instagram" | "Facebook" | "TikTok" | "LinkedIn" | "YouTube";

export type ClientStatus = "Active" | "Under Review" | "At Risk" | "Paused";

export type CampaignStatus = "Active" | "Paused" | "Under Review" | "Completed";

export type DataFreshness = "Confirmed" | "Delayed" | "Partial Window" | "Pending";

export type ObjectiveType =
  | "cost_per_fulfilled_order"
  | "qualified_downloads"
  | "net_contribution"
  | "cost_per_acquisition"
  | "max_confirmed_outcomes";

export type SecondaryOperator = "<=" | ">=";

export type AllocationDecision =
  | "Fund"
  | "Increase Budget"
  | "Maintain"
  | "Reduce"
  | "Pause"
  | "Test"
  | "Unallocated";

export type ApprovalStatus = "Pending Review" | "Approved" | "Rejected";

export interface ClientBrief {
  clientId: string;
  campaignObjectiveSummary: string;
  targetAudience: string;
  primaryMetricLabel: string;
  primaryMetricType: ObjectiveType;
  protectedMetricLabel: string;
  secondaryOperator: SecondaryOperator;
  secondaryLimitPct: number;
  eligiblePlatforms: PlatformName[];
  eligibleMarkets: string[];
  durationLabel: string;
  restrictions: string[];
}

export interface Client {
  id: string;
  name: string;
  industry: string;
  currency: CurrencyCode;
  totalBudget: number;
  recommendedSpend: number;
  unallocatedBudget: number;
  primaryObjective: string;
  protectedMetric: string;
  secondaryLimitPct: number;
  secondaryOperator: SecondaryOperator;
  status: ClientStatus;
  lastUpdated: string;
  brief: ClientBrief;
  applicableMetrics: Array<
    "fulfilledOrders" | "returnRate" | "qualifiedDownloads" | "costPerDownload" | "conversions" | "cpa" | "revenue" | "roas"
  >;
}

export interface Campaign {
  id: string;
  clientId: string;
  clientName: string;
  name: string;
  platform: PlatformName;
  market: string;
  country: string;
  budget: number;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  fulfilledOrders?: number;
  qualifiedDownloads?: number;
  revenue: number;
  primaryResultValue: number;
  primaryResultLabel: string;
  secondaryMetricValue: number | null;
  secondaryLimitPct: number;
  secondaryOperator: SecondaryOperator;
  secondaryMeetsLimit: boolean | null;
  status: CampaignStatus;
  dataFreshness: DataFreshness;
  startDate: string;
  endDate: string;
  confidence: "High" | "Medium" | "Low" | "Insufficient";
}

export interface CreativeVariant {
  id: string;
  adId: string;
  campaignId: string;
  campaignName: string;
  clientId: string;
  clientName: string;
  version: string;
  format: "Image" | "Video" | "Carousel" | "Text";
  platform: PlatformName;
  headline: string;
  primaryText: string;
  description: string;
  cta: string;
  previewColor: string;
  visualTag: string;
  aspectLabel: string;
  durationSec?: number;
  impressions: number;
  clicks: number;
  ctr: number;
  conversions: number;
  costPerResult: number;
  primaryObjectiveResult: string;
  secondaryRate: number | null;
  secondaryLimitPct: number;
  status: "Approved" | "Testing" | "Blocked" | "Paused";
  observedNotes: string[];
  hypothesisNotes: string[];
}

export interface Advertisement {
  id: string;
  campaignId: string;
  clientId: string;
  name: string;
  platform: PlatformName;
  market: string;
  creativeVariantIds: string[];
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  fulfilledOrders?: number;
  qualifiedDownloads?: number;
  returnRatePct?: number | null;
  costPerDownload?: number | null;
  cpa: number;
  revenue: number;
  roas: number;
  dataFreshness: DataFreshness;
}

export interface PerformanceRecord {
  date: string;
  clientId: string;
  campaignId: string;
  adId: string;
  platform: PlatformName;
  country: string;
  region: string;
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  fulfilledOrders: number;
  qualifiedDownloads: number;
  revenue: number;
  returnRatePct: number | null;
  dataSource: string;
  reportingPeriod: string;
  freshness: DataFreshness;
}

export interface Market {
  id: string;
  country: string;
  region: string;
  platform: PlatformName;
  audienceSegment: string;
  clientId: string;
  clientName: string;
  impressions: number;
  clicks: number;
  conversions: number;
  spend: number;
  costPerResult: number;
  primaryObjectivePerformance: string;
  secondaryRatePct: number | null;
  secondaryLimitPct: number;
  secondaryMeetsLimit: boolean | null;
  freshness: DataFreshness;
  eligible: boolean;
}

export interface BudgetAllocation {
  id: string;
  clientId: string;
  clientName: string;
  advertisementId: string;
  advertisementName: string;
  creativeVersion: string;
  campaignId: string;
  campaignName: string;
  market: string;
  platform: PlatformName;
  currentSpending: number;
  recommendedBudget: number;
  primaryMetricDisplay: string;
  secondaryConstraintDisplay: string;
  secondaryMeetsLimit: boolean | null;
  constraintPassed: boolean;
  decision: AllocationDecision;
  explanation: string;
  evidenceRefs: string[];
  approvalStatus: ApprovalStatus;
  updatedAt: string;
}

export interface Recommendation {
  id: string;
  clientId: string;
  clientName: string;
  availableBudget: number;
  currentSpending: number;
  proposedAllocation: number;
  unallocatedFunds: number;
  unallocatedReason: string;
  summary: string;
  whatWouldChangePlan: string;
  constraintValidated: boolean;
  budgetValidated: boolean;
  history: Array<{
    date: string;
    actor: string;
    action: string;
    note: string;
  }>;
}

export interface Experiment {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  campaignId: string;
  campaignName: string;
  hypothesis: string;
  controlVariant: string;
  testVariant: string;
  heldFixed: string[];
  primarySuccessMetric: string;
  protectedMetric: string;
  testBudget: number;
  budgetSpent: number;
  status: "Proposed" | "Running" | "Completed";
  controlResult?: string;
  testResult?: string;
  evaluationResult?: "Winner" | "Inconclusive" | "Failed Guardrail" | "Pending";
  conclusion: string;
  createdAt: string;
  dailySeries: Array<{ day: string; controlCpa: number; testCpa: number; controlConv: number; testConv: number }>;
}

export interface EvaluationResult {
  testId: string;
  scenario: string;
  category: "Retrieval" | "Evidence" | "Decision" | "Output";
  clientId: string;
  clientName: string;
  expectedResult: string;
  actualResult: string;
  budgetValidation: boolean;
  constraintValidation: boolean;
  evidenceValidation: boolean;
  retrievalAccuracyPct: number;
  evidenceGroundingPct: number;
  status: "Pass" | "Fail";
  detail: string;
  lastRunAt: string;
}

export interface ReportRecord {
  id: string;
  title: string;
  type:
    | "Client Performance"
    | "Campaign Performance"
    | "Creative Comparison"
    | "Budget Allocation"
    | "Market Analysis"
    | "Experiment Results"
    | "Evaluator Results";
  clientId: string;
  clientName: string;
  dateRange: string;
  generatedAt: string;
  author: string;
  rowsCount: number;
}
