import type { AllocationDecision, BudgetAllocation, Recommendation } from "../types";
import { MOCK_ADVERTISEMENTS, MOCK_CAMPAIGNS } from "./mockCampaigns";
import { MOCK_CLIENTS } from "./mockClients";
import { formatMoney } from "../utils/format";

const campaignMap = new Map(MOCK_CAMPAIGNS.map((c) => [c.id, c]));

const allocations: BudgetAllocation[] = [];
const recommendations: Recommendation[] = [];

// Explicit exact allocations for CL-001 (Verve Athletic Retail) matching prompt's worked example
allocations.push(
  {
    id: "ALLOC-001",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    advertisementId: "AD-1002",
    advertisementName: "Advertisement B · Fit & Size Proof",
    creativeVersion: "v2.0 (Video)",
    campaignId: "CMP-101",
    campaignName: "India Performance Footwear · Q4",
    market: "India (Mumbai)",
    platform: "Instagram",
    currentSpending: 20000,
    recommendedBudget: 50000,
    primaryMetricDisplay: "300 fulfilled orders (₹66.7/order)",
    secondaryConstraintDisplay: "5.0% return rate (<= 8%)",
    secondaryMeetsLimit: true,
    constraintPassed: true,
    decision: "Fund",
    explanation:
      "Advertisement B is the strongest current funding candidate because it delivers 300 fulfilled orders at ₹66.70/order and stays safely below the 8% return-rate ceiling (5.0%).",
    evidenceRefs: ["CMP-101", "AD-1002", "CR-1003", "RET-AUD-01"],
    approvalStatus: "Pending Review",
    updatedAt: "2026-12-12",
  },
  {
    id: "ALLOC-002",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    advertisementId: "AD-1003",
    advertisementName: "Advertisement C · Bengal Run Test",
    creativeVersion: "v1.0 (Carousel)",
    campaignId: "CMP-102",
    campaignName: "India Running Studio · Discovery",
    market: "India (Bengaluru)",
    platform: "Facebook",
    currentSpending: 18500,
    recommendedBudget: 20000,
    primaryMetricDisplay: "80 fulfilled orders (₹231/order)",
    secondaryConstraintDisplay: "Return rate Pending (<= 8%)",
    secondaryMeetsLimit: null,
    constraintPassed: true,
    decision: "Test",
    explanation:
      "Advertisement C shows early traction (80 orders) in Bengaluru, but its 7-day return window is incomplete. Allocate a bounded ₹20,000 controlled test budget until returns settle.",
    evidenceRefs: ["CMP-102", "AD-1003", "CR-1005"],
    approvalStatus: "Pending Review",
    updatedAt: "2026-12-12",
  },
  {
    id: "ALLOC-003",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    advertisementId: "AD-1001",
    advertisementName: "Advertisement A · Flash Clicks",
    creativeVersion: "v1.2 (Image)",
    campaignId: "CMP-101",
    campaignName: "India Performance Footwear · Q4",
    market: "India (Mumbai)",
    platform: "Instagram",
    currentSpending: 18000,
    recommendedBudget: 0,
    primaryMetricDisplay: "100 fulfilled orders (₹180/order)",
    secondaryConstraintDisplay: "15.0% return rate (> 8% limit)",
    secondaryMeetsLimit: false,
    constraintPassed: false,
    decision: "Pause",
    explanation:
      "Although Advertisement A drives the highest clicks (8,900), its 15.0% return rate violates the 8% protected limit. Do not fund additional spend until sizing creative is revised.",
    evidenceRefs: ["CMP-101", "AD-1001", "CR-1001"],
    approvalStatus: "Pending Review",
    updatedAt: "2026-12-12",
  },
  {
    id: "ALLOC-004",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    advertisementId: "UNALLOC-CL-001",
    advertisementName: "Reserve Pool · Pending Evidence",
    creativeVersion: "—",
    campaignId: "CMP-102",
    campaignName: "India Running Studio · Discovery",
    market: "India (All Eligible)",
    platform: "Facebook",
    currentSpending: 0,
    recommendedBudget: 30000,
    primaryMetricDisplay: "Hold unallocated",
    secondaryConstraintDisplay: "Awaiting settled cohorts",
    secondaryMeetsLimit: null,
    constraintPassed: true,
    decision: "Unallocated",
    explanation:
      "₹30,000 remains unallocated rather than forcing budget exhaustion because Advertisement A failed the 8% return-rate guardrail and Advertisement C's Bengaluru returns are still pending.",
    evidenceRefs: ["CL-001-BRIEF", "CMP-102"],
    approvalStatus: "Pending Review",
    updatedAt: "2026-12-12",
  }
);

recommendations.push({
  id: "REC-CL-001",
  clientId: "CL-001",
  clientName: "Verve Athletic Retail",
  availableBudget: 100000,
  currentSpending: 56500,
  proposedAllocation: 70000,
  unallocatedFunds: 30000,
  unallocatedReason:
    "Advertisement A violated the 8% return-rate limit (15%) and Advertisement C's Bengaluru return cohort is still pending settlement.",
  summary:
    "Fund Advertisement B at ₹50,000 (300 fulfilled orders, 5% return rate), fund Advertisement C as a ₹20,000 controlled test, pause Advertisement A, and hold ₹30,000 unallocated.",
  whatWouldChangePlan:
    "If Advertisement C's Bengaluru return rate settles <= 8% with CPA below ₹120, shift up to ₹25,000 from the unallocated reserve into Bengaluru scaling.",
  constraintValidated: true,
  budgetValidated: true,
  history: [
    {
      date: "2026-12-12",
      actor: "Decision Engine",
      action: "Generated Q4 Allocation Proposal",
      note: "Blocked AD-1001 on 15% return rate; preserved ₹30,000 reserve.",
    },
    {
      date: "2026-12-05",
      actor: "Maya Rao (Account Lead)",
      action: "Updated Return-Rate Threshold",
      note: "Confirmed 8% ceiling for Q4 festive apparel & footwear.",
    },
  ],
});

let allocCounter = 5;

MOCK_CLIENTS.slice(1).forEach((client) => {
  const clientAds = MOCK_ADVERTISEMENTS.filter((a) => a.clientId === client.id);
  let remainingToAllocate = client.recommendedSpend;
  const totalCurSpend = clientAds.reduce((acc, a) => acc + a.spend, 0);

  // Score eligible ads deterministically
  const passingAds = clientAds.filter((a) => {
    const cmp = campaignMap.get(a.campaignId);
    const rate = a.returnRatePct ?? cmp?.secondaryMetricValue ?? null;
    if (rate === null || a.dataFreshness === "Pending" || a.dataFreshness === "Delayed") return false;
    return client.secondaryOperator === "<=" ? rate <= client.secondaryLimitPct : rate >= client.secondaryLimitPct;
  });

  passingAds.sort((a, b) => a.cpa - b.cpa);

  clientAds.forEach((ad, idx) => {
    const cmp = campaignMap.get(ad.campaignId);
    if (!cmp) return;
    const rate = ad.returnRatePct ?? cmp.secondaryMetricValue;
    const meets =
      rate === null
        ? null
        : client.secondaryOperator === "<="
          ? rate <= client.secondaryLimitPct
          : rate >= client.secondaryLimitPct;

    let decision: AllocationDecision = "Maintain";
    let recAmount = 0;
    let explanation = "";

    if (meets === false) {
      decision = "Pause";
      recAmount = 0;
      explanation = `${client.brief.protectedMetricLabel} of ${rate}% breaches the hard limit (${client.secondaryOperator} ${client.secondaryLimitPct}%). Funding halted until creative/audience revision clears guardrail.`;
    } else if (ad.dataFreshness === "Pending" || ad.dataFreshness === "Delayed" || meets === null) {
      decision = idx % 2 === 0 ? "Test" : "Reduce";
      recAmount = Math.min(remainingToAllocate, Math.round(client.recommendedSpend * 0.15));
      remainingToAllocate -= recAmount;
      explanation = `${ad.dataFreshness} reporting window for ${ad.market}. Capped at ${formatMoney(recAmount, client.currency)} test allowance until secondary metrics settle.`;
    } else if (passingAds[0]?.id === ad.id) {
      decision = "Increase Budget";
      recAmount = Math.min(remainingToAllocate, Math.round(client.recommendedSpend * 0.45));
      remainingToAllocate -= recAmount;
      explanation = `Strongest confirmed ${client.primaryObjective.toLowerCase()} (${formatMoney(ad.cpa, client.currency)}/outcome) while holding ${client.brief.protectedMetricLabel} at ${rate}% (${client.secondaryOperator} ${client.secondaryLimitPct}%).`;
    } else {
      decision = remainingToAllocate > 0 ? "Fund" : "Maintain";
      recAmount = Math.min(remainingToAllocate, Math.round(client.recommendedSpend * 0.25));
      remainingToAllocate -= recAmount;
      explanation = `Qualifying placement in ${ad.market} meeting secondary constraint (${rate}%) with ${ad.conversions} confirmed outcomes.`;
    }

    allocations.push({
      id: `ALLOC-${String(allocCounter++).padStart(3, "0")}`,
      clientId: client.id,
      clientName: client.name,
      advertisementId: ad.id,
      advertisementName: ad.name,
      creativeVersion: "v1.0",
      campaignId: cmp.id,
      campaignName: cmp.name,
      market: ad.market,
      platform: ad.platform,
      currentSpending: ad.spend,
      recommendedBudget: recAmount,
      primaryMetricDisplay: `${ad.conversions} outcomes (${formatMoney(ad.cpa, client.currency)}/unit)`,
      secondaryConstraintDisplay:
        rate === null
          ? `${ad.dataFreshness} (${client.secondaryOperator} ${client.secondaryLimitPct}%)`
          : `${rate}% (${client.secondaryOperator} ${client.secondaryLimitPct}%)`,
      secondaryMeetsLimit: meets,
      constraintPassed: meets !== false,
      decision,
      explanation,
      evidenceRefs: [cmp.id, ad.id, `${client.id}-BRIEF`],
      approvalStatus: idx % 5 === 0 ? "Approved" : "Pending Review",
      updatedAt: client.lastUpdated,
    });
  });

  // Add remaining / unallocated entry if client holds unallocated reserve
  const allocatedForClient = allocations
    .filter((a) => a.clientId === client.id)
    .reduce((acc, a) => acc + a.recommendedBudget, 0);
  const unallocForClient = Math.max(0, client.totalBudget - allocatedForClient);

  if (unallocForClient > 0) {
    allocations.push({
      id: `ALLOC-${String(allocCounter++).padStart(3, "0")}`,
      clientId: client.id,
      clientName: client.name,
      advertisementId: `UNALLOC-${client.id}`,
      advertisementName: "Unallocated Reserve Pool",
      creativeVersion: "—",
      campaignId: clientAds[0]?.campaignId ?? "—",
      campaignName: "Protected Reserve",
      market: "Held at Client Level",
      platform: client.brief.eligiblePlatforms[0],
      currentSpending: 0,
      recommendedBudget: unallocForClient,
      primaryMetricDisplay: "Reserve held",
      secondaryConstraintDisplay: "Evidence / Cap Protected",
      secondaryMeetsLimit: null,
      constraintPassed: true,
      decision: "Unallocated",
      explanation: `Left ${formatMoney(unallocForClient, client.currency)} unallocated due to pending market cohorts, placement caps, or secondary guardrail protections.`,
      evidenceRefs: [`${client.id}-BRIEF`],
      approvalStatus: "Pending Review",
      updatedAt: client.lastUpdated,
    });
  }

  recommendations.push({
    id: `REC-${client.id}`,
    clientId: client.id,
    clientName: client.name,
    availableBudget: client.totalBudget,
    currentSpending: totalCurSpend,
    proposedAllocation: allocatedForClient,
    unallocatedFunds: unallocForClient,
    unallocatedReason:
      unallocForClient > 0
        ? "Unsupported, delayed, or secondary-violating placements were withheld from scaling."
        : "All eligible placements met guardrails within available caps.",
    summary: `Recommended ${formatMoney(allocatedForClient, client.currency)} across qualifying ads while protecting ${client.protectedMetric} and reserving ${formatMoney(unallocForClient, client.currency)}.`,
    whatWouldChangePlan: `Settled ${client.brief.protectedMetricLabel.toLowerCase()} reports in pending markets or expanded placement spend caps would unlock the ${formatMoney(unallocForClient, client.currency)} reserve.`,
    constraintValidated: true,
    budgetValidated: allocatedForClient + unallocForClient === client.totalBudget,
    history: [
      {
        date: client.lastUpdated,
        actor: "Decision Engine",
        action: "Completed Budget Reconciliation",
        note: `Validated ${clientAds.length} ad cohorts against ${client.protectedMetric}.`,
      },
    ],
  });
});

export const MOCK_BUDGET_ALLOCATIONS: BudgetAllocation[] = allocations;
export const MOCK_RECOMMENDATIONS: Recommendation[] = recommendations;
