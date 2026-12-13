import { DollarSign, Eye, MousePointerClick, ShoppingBag } from "lucide-react";
import { useMemo, useState } from "react";
import { KpiCard } from "../../components/cards/KpiCard";
import { GroupedBarChart, TrendLineChart } from "../../components/charts/AnalyticsCharts";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { performanceService } from "../../services/performanceService";
import { formatMoney, formatNumber } from "../../utils/format";

export function PerformancePage({ embedded = false }: { embedded?: boolean }) {
  const { clients, advertisements, dateRange } = useAgencyStore();
  const [clientId, setClientId] = useState("ALL");
  const days = dateRange === "7d" ? 7 : dateRange === "14d" ? 14 : 30;

  const activeClient = useMemo(
    () => clients.find((c) => c.id === clientId),
    [clients, clientId]
  );

  const records = useMemo(() => {
    const all = performanceService.getRecords(days);
    return clientId === "ALL" ? all : all.filter((r) => r.clientId === clientId);
  }, [days, clientId]);

  const adMetaMap = useMemo(
    () => new Map(advertisements.map((a) => [a.id, a])),
    [advertisements]
  );

  const totals = useMemo(() => {
    const impressions = records.reduce((s, r) => s + r.impressions, 0);
    const clicks = records.reduce((s, r) => s + r.clicks, 0);
    const spend = records.reduce((s, r) => s + r.spend, 0);
    const conversions = records.reduce((s, r) => s + r.conversions, 0);
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : "0";
    const cpc = clicks > 0 ? Number((spend / clicks).toFixed(2)) : 0;
    const cpa = conversions > 0 ? Number((spend / conversions).toFixed(2)) : 0;
    return { impressions, clicks, spend, conversions, ctr, cpc, cpa };
  }, [records]);

  const timeSeries = useMemo(() => {
    const map = new Map<string, { date: string; spend: number; conversions: number }>();
    records.forEach((r) => {
      const cur = map.get(r.date) ?? { date: r.date.slice(5), spend: 0, conversions: 0 };
      cur.spend += r.spend;
      cur.conversions += r.conversions;
      map.set(r.date, cur);
    });
    return Array.from(map.values());
  }, [records]);

  const adComparison = useMemo(() => {
    const agg = new Map<
      string,
      { name: string; conversions: number; spend: number; returnRate: number | null }
    >();
    records.forEach((r) => {
      const meta = adMetaMap.get(r.adId);
      const cur = agg.get(r.adId) ?? {
        name: r.adId,
        conversions: 0,
        spend: 0,
        returnRate: meta?.returnRatePct ?? r.returnRatePct,
      };
      cur.conversions += r.conversions;
      cur.spend += r.spend;
      agg.set(r.adId, cur);
    });
    return Array.from(agg.values())
      .slice(0, 8)
      .map((item) => ({
        name: item.name,
        conversions: item.conversions,
        cpa: item.conversions > 0 ? Number((item.spend / item.conversions).toFixed(2)) : 0,
        returnRate: item.returnRate,
      }));
  }, [records, adMetaMap]);

  const adChartRows = useMemo(
    () =>
      adComparison.map(({ name, conversions, cpa }) => ({
        name,
        conversions,
        cpa,
      })),
    [adComparison]
  );

  const settledReturnRates = useMemo(
    () =>
      adComparison
        .filter((a): a is typeof a & { returnRate: number } => a.returnRate !== null)
        .map((a) => ({ name: a.name, returnRate: a.returnRate })),
    [adComparison]
  );

  const curCode = activeClient?.currency ?? "USD";
  const showReturnRate = !activeClient || activeClient.applicableMetrics.includes("returnRate");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!embedded ? (
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Performance Trends
            </h1>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Window: Last {days} days through 2026-12-12.
            </p>
          </div>
        ) : (
          <span className="text-xs text-[#64748B]">
            Showing settled telemetry for the last <strong>{days} days</strong> (change range in the top bar).
          </span>
        )}

        <select
          aria-label="Filter analytics by client"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#0F172A]"
        >
          <option value="ALL">All 30 Clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.id} · {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Impressions"
          value={formatNumber(totals.impressions)}
          subtitle={`${totals.ctr}% click-through rate`}
          icon={Eye}
        />
        <KpiCard
          title="Clicks & CPC"
          value={formatNumber(totals.clicks)}
          subtitle={`${formatMoney(totals.cpc, curCode)} avg CPC`}
          icon={MousePointerClick}
        />
        <KpiCard
          title={
            activeClient?.primaryObjective === "Qualified downloads"
              ? "Qualified Downloads"
              : "Confirmed Outcomes"
          }
          value={formatNumber(totals.conversions)}
          subtitle={`Last ${days} days`}
          icon={ShoppingBag}
        />
        <KpiCard
          title="Spend & Avg CPA"
          value={formatMoney(totals.cpa, curCode)}
          subtitle={`Total spend ${formatMoney(totals.spend, curCode)}`}
          icon={DollarSign}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Spend vs. Outcomes Trend ({days}d)
            </h2>
            <p className="text-xs text-[#64748B]">
              Shows whether rising spend actually produces more confirmed outcomes.
            </p>
          </CardHeader>
          <CardContent>
            <TrendLineChart
              data={timeSeries}
              xKey="date"
              lines={[
                { key: "spend", label: "Daily Spend", color: "#2563EB" },
                { key: "conversions", label: "Confirmed Outcomes", color: "#15803D" },
              ]}
              height={240}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Ad Comparison: Outcomes vs. Cost/Result
            </h2>
            <p className="text-xs text-[#64748B]">
              Highlights ads delivering volume at sustainable acquisition cost.
            </p>
          </CardHeader>
          <CardContent>
            <GroupedBarChart
              data={adChartRows}
              xKey="name"
              bars={[
                { key: "conversions", label: "Outcomes", color: "#2563EB" },
                { key: "cpa", label: "Cost / Result", color: "#EA580C" },
              ]}
              height={230}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              {showReturnRate ? "Settled Return Rate Guardrail (%)" : "Secondary Metric Note"}
            </h2>
            <p className="text-xs text-[#64748B]">
              {showReturnRate
                ? "Pending cohorts are excluded instead of shown as 0%."
                : `Return rate does not apply to ${activeClient?.name}.`}
            </p>
          </CardHeader>
          <CardContent>
            {showReturnRate ? (
              <GroupedBarChart
                data={settledReturnRates}
                xKey="name"
                bars={[{ key: "returnRate", label: "Return Rate %", color: "#DC2626" }]}
                height={230}
              />
            ) : (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#475569]">
                Protected rule: <strong className="text-[#0F172A]">{activeClient?.protectedMetric}</strong>.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
