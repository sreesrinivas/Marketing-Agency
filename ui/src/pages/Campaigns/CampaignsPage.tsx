import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GroupedBarChart, TrendLineChart } from "../../components/charts/AnalyticsCharts";
import { BudgetProgressBar, SearchFilterBar } from "../../components/common/CommonPanels";
import { StatusBadge } from "../../components/common/StatusBadge";
import { DataTable, type TableColumnDef } from "../../components/tables/DataTable";
import { SlideOverDrawer } from "../../components/ui/Dialog";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { performanceService } from "../../services/performanceService";
import type { Campaign } from "../../types";
import { formatNumber, formatPct } from "../../utils/format";

export function CampaignsPage({ embedded = false }: { embedded?: boolean }) {
  const { campaigns, clients, advertisements, creatives, dateRange } = useAgencyStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [clientId, setClientId] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);

  useEffect(() => {
    const sel = searchParams.get("selected");
    if (sel) {
      const found = campaigns.find((c) => c.id === sel);
      if (found) setSelectedCampaign(found);
    }
  }, [searchParams, campaigns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (clientId !== "ALL" && c.clientId !== clientId) return false;
      if (status !== "ALL" && c.status !== status) return false;
      if (
        q &&
        !c.id.toLowerCase().includes(q) &&
        !c.name.toLowerCase().includes(q) &&
        !c.clientName.toLowerCase().includes(q) &&
        !c.platform.toLowerCase().includes(q) &&
        !c.market.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [campaigns, search, clientId, status]);

  const columns: TableColumnDef<Campaign>[] = [
    {
      accessorKey: "name",
      header: "Campaign",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-[#0F172A]">{row.original.name}</div>
          <div className="font-mono text-[11px] text-[#64748B]">{row.original.id}</div>
        </div>
      ),
    },
    { accessorKey: "clientName", header: "Client" },
    {
      accessorKey: "platform",
      header: "Channel & Market",
      cell: ({ row }) => (
        <div className="text-xs">
          <div className="font-medium text-[#0F172A]">{row.original.platform}</div>
          <div className="text-[#64748B]">{row.original.market}</div>
        </div>
      ),
    },
    {
      accessorKey: "spend",
      header: "Spend / Cap",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs">
          <strong>{formatNumber(row.original.spend)}</strong> / {formatNumber(row.original.budget)}
        </span>
      ),
    },
    {
      accessorKey: "primaryResultLabel",
      header: "Key Result",
      cell: ({ row }) => (
        <div className="text-xs tabular-nums">
          <div className="font-medium text-[#0F172A]">
            {formatNumber(row.original.conversions)} outcomes
          </div>
          <div className="text-[#64748B]">{row.original.primaryResultLabel}</div>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  const days = dateRange === "7d" ? 7 : dateRange === "14d" ? 14 : 30;
  const detailAds = useMemo(
    () => (selectedCampaign ? advertisements.filter((a) => a.campaignId === selectedCampaign.id) : []),
    [selectedCampaign, advertisements]
  );
  const detailCreatives = useMemo(
    () => (selectedCampaign ? creatives.filter((cr) => cr.campaignId === selectedCampaign.id) : []),
    [selectedCampaign, creatives]
  );
  const detailDaily = useMemo(() => {
    if (!selectedCampaign) return [];
    const recs = performanceService.getRecords(days).filter((r) => r.campaignId === selectedCampaign.id);
    if (recs.length === 0) {
      return Array.from({ length: 6 }).map((_, i) => ({
        date: `12-${String(i * 2 + 2).padStart(2, "0")}`,
        spend: Math.round(selectedCampaign.spend / 6),
        outcomes: Math.round(selectedCampaign.conversions / 6),
      }));
    }
    return recs.map((r) => ({ date: r.date.slice(5), spend: r.spend, outcomes: r.conversions }));
  }, [selectedCampaign, days]);

  const funnelData = selectedCampaign
    ? [
        { stage: "Impressions", count: selectedCampaign.impressions },
        { stage: "Clicks", count: selectedCampaign.clicks },
        { stage: "Outcomes", count: selectedCampaign.conversions },
      ]
    : [];

  return (
    <div className="space-y-4">
      {!embedded && (
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Campaigns</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Track spend pacing and limit compliance across {campaigns.length} campaigns.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search campaign, client, platform, or market…"
          hasActiveFilters={Boolean(search || clientId !== "ALL" || status !== "ALL")}
          onClear={() => {
            setSearch("");
            setClientId("ALL");
            setStatus("ALL");
          }}
        >
          <select
            aria-label="Filter by client"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
          >
            <option value="ALL">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Under Review">Under Review</option>
            <option value="Paused">Paused</option>
            <option value="Completed">Completed</option>
          </select>
        </SearchFilterBar>

        <span className="text-xs tabular-nums text-[#64748B]">
          {campaigns.filter((c) => c.status === "Active").length} Active ·{" "}
          {campaigns.filter((c) => c.status === "Under Review").length} Under Review ·{" "}
          {campaigns.filter((c) => c.status === "Paused").length} Paused
        </span>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        pageSize={10}
        onRowClick={(row) => setSelectedCampaign(row)}
        onResetFilters={() => {
          setSearch("");
          setClientId("ALL");
          setStatus("ALL");
        }}
      />

      <SlideOverDrawer
        open={Boolean(selectedCampaign)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedCampaign(null);
            if (searchParams.has("selected")) {
              searchParams.delete("selected");
              setSearchParams(searchParams, { replace: true });
            }
          }
        }}
        title={selectedCampaign ? `${selectedCampaign.id} · ${selectedCampaign.name}` : "Campaign Detail"}
        subtitle={
          selectedCampaign
            ? `${selectedCampaign.clientName} · ${selectedCampaign.platform} · ${selectedCampaign.market}`
            : ""
        }
      >
        {selectedCampaign && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge status={selectedCampaign.status} />
                  <StatusBadge status={selectedCampaign.dataFreshness} />
                </div>
                <span className="font-mono text-xs text-[#64748B]">
                  {selectedCampaign.startDate} → {selectedCampaign.endDate}
                </span>
              </div>
              <div className="mt-4">
                <BudgetProgressBar
                  allocated={selectedCampaign.spend}
                  total={selectedCampaign.budget}
                  labelLeft="Spend vs. Campaign Cap"
                  labelRight={`${formatNumber(selectedCampaign.spend)} / ${formatNumber(selectedCampaign.budget)}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
                <div className="text-[#64748B]">Impressions</div>
                <div className="mt-1 text-base font-semibold tabular-nums">
                  {formatNumber(selectedCampaign.impressions)}
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
                <div className="text-[#64748B]">Clicks</div>
                <div className="mt-1 text-base font-semibold tabular-nums">
                  {formatNumber(selectedCampaign.clicks)}
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
                <div className="text-[#64748B]">Key Result</div>
                <div className="mt-1 text-sm font-semibold tabular-nums">
                  {selectedCampaign.primaryResultLabel}
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
                <div className="text-[#64748B]">Protected Rate</div>
                <div className="mt-1 text-base font-semibold tabular-nums">
                  {formatPct(selectedCampaign.secondaryMetricValue)}
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">Daily Trend</h3>
              <div className="rounded-xl border border-[#E2E8F0] p-3">
                <TrendLineChart
                  data={detailDaily}
                  xKey="date"
                  height={190}
                  lines={[
                    { key: "spend", label: "Spend", color: "#2563EB" },
                    { key: "outcomes", label: "Outcomes", color: "#15803D" },
                  ]}
                />
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">Conversion Funnel</h3>
              <div className="rounded-xl border border-[#E2E8F0] p-3">
                <GroupedBarChart
                  data={funnelData}
                  xKey="stage"
                  height={170}
                  bars={[{ key: "count", label: "Volume", color: "#2563EB" }]}
                />
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">
                Ads in Campaign ({detailAds.length})
              </h3>
              <div className="space-y-2">
                {detailAds.map((ad) => (
                  <div
                    key={ad.id}
                    className="flex items-center justify-between rounded-lg border border-[#E2E8F0] p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#0F172A]">
                        {ad.id} · {ad.name}
                      </div>
                      <div className="mt-0.5 tabular-nums text-[#64748B]">
                        Clicks: {formatNumber(ad.clicks)} · Outcomes: {formatNumber(ad.conversions)} · CPA: {ad.cpa}
                      </div>
                    </div>
                    <StatusBadge status={ad.dataFreshness} />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">
                Creative Versions ({detailCreatives.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                {detailCreatives.map((cr) => (
                  <button
                    key={cr.id}
                    type="button"
                    onClick={() => navigate(`/creatives?selected=${cr.id}`)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-left text-xs hover:bg-[#F8FAFC]"
                  >
                    <div className="font-mono font-semibold text-[#2563EB]">
                      {cr.id} ({cr.version})
                    </div>
                    <div className="text-[#475569]">{cr.headline}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
