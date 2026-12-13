import type { Advertisement, Campaign, CampaignStatus, DataFreshness } from "../types";
import { MOCK_CLIENTS } from "./mockClients";

const CAMPAIGN_SUFFIXES = [
  "Core Conversion Flight",
  "Seasonal Retention Push",
  "Market Expansion Test",
];

const AD_ANGLES = [
  "Product Utility Proof",
  "Direct Outcome Offer",
  "Social Proof Cut",
  "Speed & Fulfillment Angle",
];

const generatedCampaigns: Campaign[] = [];
const generatedAds: Advertisement[] = [];

// Special exact showcase client CL-001 (Verve Athletic Retail) matching the worked example journey
generatedCampaigns.push(
  {
    id: "CMP-101",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    name: "India Performance Footwear · Q4",
    platform: "Instagram",
    market: "India (Mumbai)",
    country: "India",
    budget: 60000,
    spend: 38000,
    impressions: 420000,
    clicks: 14800,
    conversions: 480,
    fulfilledOrders: 400,
    revenue: 1120000,
    primaryResultValue: 95,
    primaryResultLabel: "₹95 / fulfilled order",
    secondaryMetricValue: 5.0,
    secondaryLimitPct: 8,
    secondaryOperator: "<=",
    secondaryMeetsLimit: true,
    status: "Active",
    dataFreshness: "Confirmed",
    startDate: "2026-11-12",
    endDate: "2026-12-12",
    confidence: "High",
  },
  {
    id: "CMP-102",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    name: "India Running Studio · Discovery",
    platform: "Facebook",
    market: "India (Bengaluru)",
    country: "India",
    budget: 40000,
    spend: 18500,
    impressions: 245000,
    clicks: 7900,
    conversions: 110,
    fulfilledOrders: 80,
    revenue: 224000,
    primaryResultValue: 231,
    primaryResultLabel: "₹231 / fulfilled order",
    secondaryMetricValue: null,
    secondaryLimitPct: 8,
    secondaryOperator: "<=",
    secondaryMeetsLimit: null,
    status: "Under Review",
    dataFreshness: "Pending",
    startDate: "2026-11-28",
    endDate: "2026-12-12",
    confidence: "Low",
  }
);

// Explicit Ads for CMP-101 & CMP-102 matching the A / B / C example
generatedAds.push(
  {
    id: "AD-1001",
    campaignId: "CMP-101",
    clientId: "CL-001",
    name: "Advertisement A · Flash Clicks",
    platform: "Instagram",
    market: "India (Mumbai)",
    creativeVariantIds: ["CR-1001", "CR-1002"],
    spend: 18000,
    impressions: 215000,
    clicks: 8900,
    conversions: 135,
    fulfilledOrders: 100,
    returnRatePct: 15.0,
    cpa: 180,
    revenue: 260000,
    roas: 14.4,
    dataFreshness: "Confirmed",
  },
  {
    id: "AD-1002",
    campaignId: "CMP-101",
    clientId: "CL-001",
    name: "Advertisement B · Fit & Size Proof",
    platform: "Instagram",
    market: "India (Mumbai)",
    creativeVariantIds: ["CR-1003", "CR-1004"],
    spend: 20000,
    impressions: 205000,
    clicks: 5900,
    conversions: 345,
    fulfilledOrders: 300,
    returnRatePct: 5.0,
    cpa: 66.7,
    revenue: 860000,
    roas: 43.0,
    dataFreshness: "Confirmed",
  },
  {
    id: "AD-1003",
    campaignId: "CMP-102",
    clientId: "CL-001",
    name: "Advertisement C · Bengal Run Test",
    platform: "Facebook",
    market: "India (Bengaluru)",
    creativeVariantIds: ["CR-1005"],
    spend: 18500,
    impressions: 245000,
    clicks: 7900,
    conversions: 110,
    fulfilledOrders: 80,
    returnRatePct: null,
    cpa: 231.25,
    revenue: 224000,
    roas: 12.1,
    dataFreshness: "Pending",
  }
);

// Generate remaining 60+ campaigns and 120+ ads across clients CL-002..CL-030 deterministically
let cmpCounter = 103;
let adCounter = 1004;

MOCK_CLIENTS.slice(1).forEach((client, cIdx) => {
  const numCampaigns = cIdx < 4 ? 3 : 2; // 2 + 4*3 + 25*2 = 64 campaigns total
  for (let k = 0; k < numCampaigns; k++) {
    const cid = `CMP-${cmpCounter++}`;
    const platform = client.brief.eligiblePlatforms[(cIdx + k) % client.brief.eligiblePlatforms.length];
    const market = client.brief.eligibleMarkets[k % client.brief.eligibleMarkets.length];
    const country = market.split("(")[0].trim();
    const campBudget = Math.round((client.totalBudget / numCampaigns) / 100) * 100;
    const spendRatio = 0.58 + ((cIdx + k) % 4) * 0.08;
    const spend = Math.round(campBudget * spendRatio);
    const impressions = 95000 + ((cIdx * 7 + k * 13) % 12) * 18500;
    const clicks = Math.round(impressions * (0.022 + ((cIdx + k) % 5) * 0.004));
    const outcomes = 140 + ((cIdx * 5 + k * 11) % 9) * 35;

    const isPending = (cIdx + k) % 9 === 5;
    const isDelayed = (cIdx + k) % 11 === 7;
    const isViolation = !isPending && (cIdx + k) % 7 === 4;

    const freshness: DataFreshness = isPending
      ? "Pending"
      : isDelayed
        ? "Delayed"
        : (cIdx + k) % 13 === 10
          ? "Partial Window"
          : "Confirmed";

    const secVal = isPending
      ? null
      : isViolation
        ? Number((client.secondaryLimitPct + 3.2 + (k % 3)).toFixed(1))
        : Number(Math.max(1.8, client.secondaryLimitPct - 2.4 - (k % 2) * 0.8).toFixed(1));

    const meets = secVal === null ? null : client.secondaryOperator === "<=" ? secVal <= client.secondaryLimitPct : secVal >= client.secondaryLimitPct;

    let status: CampaignStatus = "Active";
    if (client.status === "Paused" && k === 1) status = "Paused";
    else if (isPending || isDelayed || isViolation) status = "Under Review";
    else if ((cIdx + k) % 15 === 0) status = "Completed";

    const cpr = Number((spend / Math.max(outcomes, 1)).toFixed(2));
    const revenue = Math.round(outcomes * (client.currency === "INR" ? 1850 : 62));

    generatedCampaigns.push({
      id: cid,
      clientId: client.id,
      clientName: client.name,
      name: `${client.name.split(" ")[0]} · ${CAMPAIGN_SUFFIXES[k % CAMPAIGN_SUFFIXES.length]}`,
      platform,
      market,
      country,
      budget: campBudget,
      spend,
      impressions,
      clicks,
      conversions: outcomes,
      fulfilledOrders: client.applicableMetrics.includes("fulfilledOrders") ? outcomes : undefined,
      qualifiedDownloads: client.applicableMetrics.includes("qualifiedDownloads") ? outcomes : undefined,
      revenue,
      primaryResultValue: cpr,
      primaryResultLabel: `${client.currency === "INR" ? "₹" : client.currency === "GBP" ? "£" : "$"}${cpr} / outcome`,
      secondaryMetricValue: secVal,
      secondaryLimitPct: client.secondaryLimitPct,
      secondaryOperator: client.secondaryOperator,
      secondaryMeetsLimit: meets,
      status,
      dataFreshness: freshness,
      startDate: "2026-11-10",
      endDate: "2026-12-12",
      confidence: isPending || isDelayed ? "Low" : outcomes > 240 ? "High" : "Medium",
    });

    // 2 advertisements per campaign -> 128+ total advertisements
    for (let a = 0; a < 2; a++) {
      const aid = `AD-${adCounter++}`;
      const adSpend = Math.round(spend * (a === 0 ? 0.54 : 0.46));
      const adClicks = Math.round(clicks * (a === 0 ? 0.58 : 0.42)); // Ad 0 often gets more clicks!
      const adOutcomes = Math.round(outcomes * (a === 0 ? 0.42 : 0.58)); // Ad 1 often delivers more fulfilled outcomes!
      const adFreshness: DataFreshness = a === 1 && isPending ? "Pending" : freshness;
      const adRate =
        adFreshness === "Pending"
          ? null
          : a === 0 && isViolation
            ? Number((client.secondaryLimitPct + 4.1).toFixed(1))
            : Number(Math.max(1.5, client.secondaryLimitPct - (a === 1 ? 2.8 : 1.1)).toFixed(1));
      const adCpa = Number((adSpend / Math.max(adOutcomes, 1)).toFixed(2));
      const adRev = Math.round(adOutcomes * (client.currency === "INR" ? 1850 : 62));

      generatedAds.push({
        id: aid,
        campaignId: cid,
        clientId: client.id,
        name: `${AD_ANGLES[(cIdx + k + a) % AD_ANGLES.length]} (${a === 0 ? "Var A" : "Var B"})`,
        platform,
        market,
        creativeVariantIds: [`CR-${adCounter}A`, `CR-${adCounter}B`],
        spend: adSpend,
        impressions: Math.round(impressions * (a === 0 ? 0.52 : 0.48)),
        clicks: adClicks,
        conversions: adOutcomes,
        fulfilledOrders: client.applicableMetrics.includes("fulfilledOrders") ? adOutcomes : undefined,
        qualifiedDownloads: client.applicableMetrics.includes("qualifiedDownloads") ? adOutcomes : undefined,
        returnRatePct: client.applicableMetrics.includes("returnRate") ? adRate : undefined,
        costPerDownload: client.applicableMetrics.includes("costPerDownload") ? adCpa : undefined,
        cpa: adCpa,
        revenue: adRev,
        roas: Number((adRev / Math.max(adSpend, 1)).toFixed(2)),
        dataFreshness: adFreshness,
      });
    }
  }
});

export const MOCK_CAMPAIGNS: Campaign[] = generatedCampaigns;
export const MOCK_ADVERTISEMENTS: Advertisement[] = generatedAds;
