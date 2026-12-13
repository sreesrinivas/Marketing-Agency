import type { Market, PerformanceRecord } from "../types";
import { MOCK_ADVERTISEMENTS, MOCK_CAMPAIGNS } from "./mockCampaigns";
import { MOCK_CLIENTS } from "./mockClients";

const clientMap = new Map(MOCK_CLIENTS.map((c) => [c.id, c]));
const campaignMap = new Map(MOCK_CAMPAIGNS.map((c) => [c.id, c]));

// 30-day historical performance records (2026-11-13 to 2026-12-12) across all ads
const dailyRecords: PerformanceRecord[] = [];
const DAYS = 30;
const BASE_DATE = new Date("2026-11-13T00:00:00Z");

for (let d = 0; d < DAYS; d++) {
  const dt = new Date(BASE_DATE);
  dt.setUTCDate(BASE_DATE.getUTCDate() + d);
  const dateStr = dt.toISOString().slice(0, 10);

  MOCK_ADVERTISEMENTS.forEach((ad, aIdx) => {
    const cmp = campaignMap.get(ad.campaignId);
    const client = clientMap.get(ad.clientId);
    if (!cmp || !client) return;

    const wave = 1 + 0.16 * Math.sin(((d - 14.5 + aIdx * 0.5) * 2 * Math.PI) / DAYS);
    const daySpend = Math.max(1, Math.round((ad.spend / DAYS) * wave));
    const dayImp = Math.max(10, Math.round((ad.impressions / DAYS) * wave));
    const dayClicks = Math.max(1, Math.round((ad.clicks / DAYS) * wave));
    const dayConv = Math.max(0, Math.round((ad.conversions / DAYS) * wave));
    const dayRev = Math.round((ad.revenue / DAYS) * wave);

    dailyRecords.push({
      date: dateStr,
      clientId: client.id,
      campaignId: cmp.id,
      adId: ad.id,
      platform: ad.platform,
      country: cmp.country,
      region: cmp.market,
      impressions: dayImp,
      clicks: dayClicks,
      spend: daySpend,
      conversions: dayConv,
      fulfilledOrders: client.applicableMetrics.includes("fulfilledOrders") ? dayConv : 0,
      qualifiedDownloads: client.applicableMetrics.includes("qualifiedDownloads") ? dayConv : 0,
      revenue: dayRev,
      returnRatePct: ad.returnRatePct ?? null,
      dataSource: `${ad.platform} Ads Manager API`,
      reportingPeriod: "2026-11-13 to 2026-12-12",
      freshness: d >= DAYS - 2 && ad.dataFreshness !== "Confirmed" ? ad.dataFreshness : "Confirmed",
    });
  });
}

export const MOCK_PERFORMANCE_RECORDS: PerformanceRecord[] = dailyRecords;

export const MOCK_MARKETS: Market[] = MOCK_CAMPAIGNS.map((cmp, idx) => {
  const client = clientMap.get(cmp.clientId);
  return {
    id: `MKT-${String(idx + 1).padStart(3, "0")}`,
    country: cmp.country,
    region: cmp.market,
    platform: cmp.platform,
    audienceSegment: client?.brief.targetAudience ?? "General digital audience",
    clientId: cmp.clientId,
    clientName: cmp.clientName,
    impressions: cmp.impressions,
    clicks: cmp.clicks,
    conversions: cmp.conversions,
    spend: cmp.spend,
    costPerResult: cmp.primaryResultValue,
    primaryObjectivePerformance: cmp.primaryResultLabel,
    secondaryRatePct: cmp.secondaryMetricValue,
    secondaryLimitPct: cmp.secondaryLimitPct,
    secondaryMeetsLimit: cmp.secondaryMeetsLimit,
    freshness: cmp.dataFreshness,
    eligible: !(cmp.dataFreshness === "Delayed" && idx % 3 === 0),
  };
});
