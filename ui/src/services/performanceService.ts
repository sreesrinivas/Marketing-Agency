import { MOCK_MARKETS, MOCK_PERFORMANCE_RECORDS } from "../data/mockPerformance";
import type { Market, PerformanceRecord } from "../types";

export const performanceService = {
  getRecords(dateDays?: number): PerformanceRecord[] {
    if (!dateDays || dateDays >= 30) return MOCK_PERFORMANCE_RECORDS;
    const cutoff = new Date("2026-12-12T00:00:00Z");
    cutoff.setUTCDate(cutoff.getUTCDate() - (dateDays - 1));
    const minStr = cutoff.toISOString().slice(0, 10);
    return MOCK_PERFORMANCE_RECORDS.filter((r) => r.date >= minStr);
  },
  getMarkets(): Market[] {
    return MOCK_MARKETS;
  },
};
