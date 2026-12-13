import { AlertTriangle } from "lucide-react";
import { useMemo, useState } from "react";
import { HorizontalBarChart } from "../../components/charts/AnalyticsCharts";
import {
  ConstraintIndicator,
  SearchFilterBar,
  WarningPanel,
} from "../../components/common/CommonPanels";
import { StatusBadge } from "../../components/common/StatusBadge";
import { DataTable, type TableColumnDef } from "../../components/tables/DataTable";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { SlideOverDrawer } from "../../components/ui/Dialog";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { performanceService } from "../../services/performanceService";
import type { Market } from "../../types";
import { formatMoney, formatNumber, formatPct } from "../../utils/format";

export function MarketsPage({ embedded = false }: { embedded?: boolean }) {
  const { clients, dateRange } = useAgencyStore();
  const days = dateRange === "7d" ? 7 : dateRange === "14d" ? 14 : 30;
  const marketsBase = useMemo(() => performanceService.getMarkets(), []);
  const records = useMemo(() => performanceService.getRecords(days), [days]);

  const markets = useMemo(() => {
    const byKey = new Map<
      string,
      { impressions: number; clicks: number; conversions: number; spend: number }
    >();
    for (const r of records) {
      const key = `${r.clientId}|${r.region}|${r.platform}`;
      const cur = byKey.get(key) ?? { impressions: 0, clicks: 0, conversions: 0, spend: 0 };
      cur.impressions += r.impressions;
      cur.clicks += r.clicks;
      cur.conversions += r.conversions;
      cur.spend += r.spend;
      byKey.set(key, cur);
    }
    return marketsBase.map((m) => {
      const agg = byKey.get(`${m.clientId}|${m.region}|${m.platform}`);
      if (!agg) return m;
      return {
        ...m,
        impressions: agg.impressions,
        clicks: agg.clicks,
        conversions: agg.conversions,
        spend: agg.spend,
        costPerResult: agg.conversions > 0 ? Number((agg.spend / agg.conversions).toFixed(2)) : 0,
      };
    });
  }, [marketsBase, records]);

  const clientCurrencyMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c.currency])),
    [clients]
  );

  const [search, setSearch] = useState("");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [freshnessFilter, setFreshnessFilter] = useState("ALL");
  const [selectedMarket, setSelectedMarket] = useState<Market | null>(null);

  const countries = useMemo(
    () => Array.from(new Set(markets.map((m) => m.country))).sort(),
    [markets]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return markets.filter((m) => {
      if (countryFilter !== "ALL" && m.country !== countryFilter) return false;
      if (freshnessFilter !== "ALL" && m.freshness !== freshnessFilter) return false;
      if (
        q &&
        !m.country.toLowerCase().includes(q) &&
        !m.region.toLowerCase().includes(q) &&
        !m.platform.toLowerCase().includes(q) &&
        !m.clientName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [markets, search, countryFilter, freshnessFilter]);

  const incompleteMarkets = useMemo(
    () => filtered.filter((m) => m.freshness !== "Confirmed"),
    [filtered]
  );

  const countryRanking = useMemo(() => {
    const agg = new Map<string, { country: string; conversions: number }>();
    for (const m of filtered) {
      const cur = agg.get(m.country) ?? { country: m.country, conversions: 0 };
      cur.conversions += m.conversions;
      agg.set(m.country, cur);
    }
    return Array.from(agg.values())
      .sort((a, b) => b.conversions - a.conversions)
      .slice(0, 7);
  }, [filtered]);

  const columns: TableColumnDef<Market>[] = [
    {
      accessorKey: "country",
      header: "Country & Region",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-[#0F172A]">{row.original.country}</div>
          <div className="text-xs text-[#64748B]">{row.original.region}</div>
        </div>
      ),
    },
    {
      accessorKey: "platform",
      header: "Platform",
      cell: ({ row }) => (
        <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-xs font-medium text-[#334155]">
          {row.original.platform}
        </span>
      ),
    },
    {
      accessorKey: "clientName",
      header: "Client & Audience",
      cell: ({ row }) => (
        <div className="max-w-[220px]">
          <div className="truncate text-xs font-medium text-[#0F172A]">
            {row.original.clientName}
          </div>
          <div className="truncate text-[11px] text-[#64748B]">
            {row.original.audienceSegment}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "conversions",
      header: "Outcomes",
      cell: ({ row }) => (
        <span className="font-medium tabular-nums text-[#0F172A]">
          {formatNumber(row.original.conversions)}
        </span>
      ),
    },
    {
      accessorKey: "spend",
      header: "Spend & CPR",
      cell: ({ row }) => {
        const cur = clientCurrencyMap.get(row.original.clientId) ?? "USD";
        return (
          <div className="text-xs tabular-nums">
            <div className="font-medium text-[#0F172A]">
              {formatMoney(row.original.spend, cur)}
            </div>
            <div className="text-[#64748B]">
              {formatMoney(row.original.costPerResult, cur)} / result
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "freshness",
      header: "Data & Guardrail",
      cell: ({ row }) => (
        <div className="flex flex-col gap-1">
          <StatusBadge status={row.original.freshness} />
          <ConstraintIndicator
            label={
              row.original.secondaryRatePct === null
                ? `Limit <= ${row.original.secondaryLimitPct}%`
                : `${formatPct(row.original.secondaryRatePct)} (<= ${row.original.secondaryLimitPct}%)`
            }
            passed={row.original.secondaryMeetsLimit}
          />
        </div>
      ),
    },
  ];

  const hasFilters = search !== "" || countryFilter !== "ALL" || freshnessFilter !== "ALL";

  function clearFilters() {
    setSearch("");
    setCountryFilter("ALL");
    setFreshnessFilter("ALL");
  }

  return (
    <div className="space-y-4">
      {!embedded && (
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Markets &amp; Placements
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Regional performance and data completeness checks ({days}-day window).
          </p>
        </div>
      )}

      {incompleteMarkets.length > 0 && (
        <WarningPanel
          title={`${incompleteMarkets.length} Market Placements Have Incomplete or Delayed Data`}
          items={incompleteMarkets.slice(0, 3).map(
            (m) =>
              `${m.country} (${m.region}) · ${m.platform} [${m.clientName}]: ${m.freshness}. Test cautiously or keep reserve funds held.`
          )}
        />
      )}

      <Card>
        <CardHeader>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Top Countries by Verified Outcomes ({days}d)
          </h2>
          <p className="text-xs text-[#64748B]">
            Quick view of which regions contribute the most confirmed results. Click any row below for full funnel metrics.
          </p>
        </CardHeader>
        <CardContent>
          <HorizontalBarChart
            data={countryRanking}
            nameKey="country"
            valueKey="conversions"
            valueLabel="Outcomes"
            color="#2563EB"
            height={210}
          />
        </CardContent>
      </Card>

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search country, region, platform, or client…"
        hasActiveFilters={hasFilters}
        onClear={clearFilters}
      >
        <select
          aria-label="Filter by country"
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A]"
        >
          <option value="ALL">All Countries</option>
          {countries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by data freshness"
          value={freshnessFilter}
          onChange={(e) => setFreshnessFilter(e.target.value)}
          className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A]"
        >
          <option value="ALL">All Data States</option>
          <option value="Confirmed">Confirmed</option>
          <option value="Delayed">Delayed</option>
          <option value="Partial Window">Partial Window</option>
          <option value="Pending">Pending</option>
        </select>
      </SearchFilterBar>

      <DataTable
        data={filtered}
        columns={columns}
        pageSize={10}
        onRowClick={setSelectedMarket}
        emptyTitle="No markets match your filters"
        emptyDescription="Reset country or data freshness filters to inspect all client placements."
        onResetFilters={clearFilters}
      />

      <SlideOverDrawer
        open={Boolean(selectedMarket)}
        onOpenChange={(open) => !open && setSelectedMarket(null)}
        title={selectedMarket ? `${selectedMarket.country} · ${selectedMarket.region}` : ""}
        subtitle={
          selectedMarket ? `${selectedMarket.clientName} · ${selectedMarket.platform}` : undefined
        }
      >
        {selectedMarket && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedMarket.freshness} />
              <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-xs font-medium text-[#334155]">
                {selectedMarket.eligible ? "Eligible Market" : "Outside Brief Eligibility"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div>
                <div className="text-xs text-[#64748B]">Audience</div>
                <div className="mt-0.5 text-xs font-medium text-[#0F172A]">
                  {selectedMarket.audienceSegment}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Primary Result</div>
                <div className="mt-0.5 text-xs font-medium text-[#0F172A]">
                  {selectedMarket.primaryObjectivePerformance}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Spend ({days}d)</div>
                <div className="mt-0.5 font-semibold tabular-nums text-[#0F172A]">
                  {formatMoney(
                    selectedMarket.spend,
                    clientCurrencyMap.get(selectedMarket.clientId) ?? "USD"
                  )}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Impressions / Clicks</div>
                <div className="mt-0.5 text-xs font-medium tabular-nums text-[#0F172A]">
                  {formatNumber(selectedMarket.impressions)} / {formatNumber(selectedMarket.clicks)}
                </div>
              </div>
            </div>

            {selectedMarket.freshness !== "Confirmed" && (
              <div className="flex items-start gap-2 rounded-lg border border-[#FED7AA] bg-[#FFF7ED] p-3 text-xs text-[#9A3412]">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  Reporting status is <strong>{selectedMarket.freshness}</strong>. Hold extra scaling until delayed conversions settle.
                </span>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
