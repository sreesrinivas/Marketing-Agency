import type { TableColumnDef } from "../../components/tables/DataTable";
import { Download, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { TrendLineChart } from "../../components/charts/AnalyticsCharts";
import { BudgetProgressBar, SearchFilterBar } from "../../components/common/CommonPanels";
import { StatusBadge } from "../../components/common/StatusBadge";
import { AddClientDialog } from "../../components/dialogs/EntityDialogs";
import { DataTable } from "../../components/tables/DataTable";
import { Button } from "../../components/ui/Button";
import { SlideOverDrawer } from "../../components/ui/Dialog";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { performanceService } from "../../services/performanceService";
import type { Client } from "../../types";
import { downloadCsv } from "../../utils/csv";
import { formatMoney } from "../../utils/format";

export function ClientsPage({ embedded = false }: { embedded?: boolean }) {
  const { clients, campaigns, recommendations, addClient } = useAgencyStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [industry, setIndustry] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    const selId = searchParams.get("selected");
    if (selId) {
      const found = clients.find((c) => c.id === selId);
      if (found) setSelectedClient(found);
    }
  }, [searchParams, clients]);

  const industries = useMemo(() => Array.from(new Set(clients.map((c) => c.industry))).sort(), [clients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (industry !== "ALL" && c.industry !== industry) return false;
      if (status !== "ALL" && c.status !== status) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.id.toLowerCase().includes(q) && !c.primaryObjective.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [clients, search, industry, status]);

  const columns: TableColumnDef<Client>[] = [
    {
      accessorKey: "name",
      header: "Client",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-[#0F172A]">{row.original.name}</div>
          <div className="font-mono text-[11px] text-[#64748B]">
            {row.original.id} · {row.original.industry}
          </div>
        </div>
      ),
    },
    { accessorKey: "primaryObjective", header: "Main Goal" },
    {
      accessorKey: "totalBudget",
      header: "Total Budget",
      cell: ({ row }) => (
        <span className="font-medium tabular-nums">
          {formatMoney(row.original.totalBudget, row.original.currency)}
        </span>
      ),
    },
    { accessorKey: "protectedMetric", header: "Protected Rule" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="secondary" onClick={() => setSelectedClient(row.original)}>
            Brief
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate(`/budget-allocation?client=${row.original.id}`)}
          >
            Plan
          </Button>
        </div>
      ),
    },
  ];

  function handleExportCsv() {
    downloadCsv(
      "campaignos_clients.csv",
      ["Client ID", "Client Name", "Industry", "Primary Objective", "Total Budget", "Currency", "Protected Metric", "Status", "Last Updated"],
      filtered.map((c) => [
        c.id,
        c.name,
        c.industry,
        c.primaryObjective,
        c.totalBudget,
        c.currency,
        c.protectedMetric,
        c.status,
        c.lastUpdated,
      ])
    );
  }

  const clientCampaigns = useMemo(
    () => (selectedClient ? campaigns.filter((c) => c.clientId === selectedClient.id) : []),
    [selectedClient, campaigns]
  );

  const clientRec = useMemo(
    () => (selectedClient ? recommendations.find((r) => r.clientId === selectedClient.id) : undefined),
    [selectedClient, recommendations]
  );

  const clientHistorySeries = useMemo(() => {
    if (!selectedClient) return [];
    const recs = performanceService.getRecords(14).filter((r) => r.clientId === selectedClient.id);
    if (recs.length === 0) {
      return [
        { date: "12-06", spend: Math.round(selectedClient.recommendedSpend * 0.08), conversions: 28 },
        { date: "12-08", spend: Math.round(selectedClient.recommendedSpend * 0.09), conversions: 34 },
        { date: "12-10", spend: Math.round(selectedClient.recommendedSpend * 0.1), conversions: 39 },
        { date: "12-12", spend: Math.round(selectedClient.recommendedSpend * 0.11), conversions: 44 },
      ];
    }
    const map = new Map<string, { date: string; spend: number; conversions: number }>();
    recs.forEach((r) => {
      const cur = map.get(r.date) ?? { date: r.date.slice(5), spend: 0, conversions: 0 };
      cur.spend += r.spend;
      cur.conversions += r.conversions;
      map.set(r.date, cur);
    });
    return Array.from(map.values());
  }, [selectedClient]);

  const nextClientId = `CL-${String(clients.length + 1).padStart(3, "0")}`;

  return (
    <div className="space-y-4">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Clients</h1>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Manage {clients.length} client briefs, protected rules, and active budget pools.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search client ID, name, or goal…"
          hasActiveFilters={Boolean(search || industry !== "ALL" || status !== "ALL")}
          onClear={() => {
            setSearch("");
            setIndustry("ALL");
            setStatus("ALL");
          }}
        >
          <select
            aria-label="Filter by industry"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium text-[#0F172A]"
          >
            <option value="ALL">All Industries</option>
            {industries.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium text-[#0F172A]"
          >
            <option value="ALL">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Under Review">Under Review</option>
            <option value="At Risk">At Risk</option>
            <option value="Paused">Paused</option>
          </select>
        </SearchFilterBar>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportCsv}>
            <Download className="size-3.5" aria-hidden="true" />
            Export CSV
          </Button>
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            Add Client
          </Button>
        </div>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        pageSize={10}
        onRowClick={(c) => setSelectedClient(c)}
        onResetFilters={() => {
          setSearch("");
          setIndustry("ALL");
          setStatus("ALL");
        }}
      />

      <AddClientDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        nextId={nextClientId}
        onCreate={(newC) => addClient(newC)}
      />

      <SlideOverDrawer
        open={Boolean(selectedClient)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedClient(null);
            if (searchParams.has("selected")) {
              searchParams.delete("selected");
              setSearchParams(searchParams, { replace: true });
            }
          }
        }}
        title={selectedClient ? `${selectedClient.name} (${selectedClient.id})` : "Client Profile"}
        subtitle={selectedClient ? `${selectedClient.industry} · ${selectedClient.brief.durationLabel}` : ""}
      >
        {selectedClient && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Company Overview & Objective
                </span>
                <StatusBadge status={selectedClient.status} />
              </div>
              <p className="mt-2 text-sm text-[#0F172A]">{selectedClient.brief.campaignObjectiveSummary}</p>
              <p className="mt-1 text-xs text-[#64748B]">
                Target Audience: {selectedClient.brief.targetAudience}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#E2E8F0] p-3.5">
                <div className="text-xs text-[#64748B]">Primary Success Metric</div>
                <div className="mt-1 text-sm font-semibold text-[#0F172A]">
                  {selectedClient.primaryObjective}
                </div>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] p-3.5">
                <div className="text-xs text-[#64748B]">Protected Secondary Metric</div>
                <div className="mt-1 text-sm font-semibold text-[#0F172A]">
                  {selectedClient.protectedMetric}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A]">Budget Details</h3>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => navigate(`/budget-allocation?client=${selectedClient.id}`)}
                >
                  Open Budget Plan
                </Button>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <div className="text-[#64748B]">Available Budget</div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums">
                    {formatMoney(selectedClient.totalBudget, selectedClient.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Recommended Spend</div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums text-[#2563EB]">
                    {formatMoney(selectedClient.recommendedSpend, selectedClient.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Unallocated Reserve</div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums text-[#C2410C]">
                    {formatMoney(selectedClient.unallocatedBudget, selectedClient.currency)}
                  </div>
                </div>
              </div>
              <div className="mt-3">
                <BudgetProgressBar
                  allocated={selectedClient.recommendedSpend}
                  total={selectedClient.totalBudget}
                  labelLeft="Allocated share"
                  labelRight={`${Math.round((selectedClient.recommendedSpend / Math.max(selectedClient.totalBudget, 1)) * 100)}%`}
                />
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">
                Campaigns ({clientCampaigns.length})
              </h3>
              <div className="space-y-2">
                {clientCampaigns.map((cmp) => (
                  <button
                    key={cmp.id}
                    type="button"
                    onClick={() => navigate(`/campaigns?selected=${cmp.id}`)}
                    className="flex w-full items-center justify-between rounded-lg border border-[#E2E8F0] p-3 text-left text-xs hover:bg-[#F8FAFC]"
                  >
                    <div>
                      <div className="font-semibold text-[#0F172A]">
                        {cmp.id} · {cmp.name}
                      </div>
                      <div className="mt-0.5 text-[#64748B]">
                        {cmp.platform} · {cmp.market} · {cmp.primaryResultLabel}
                      </div>
                    </div>
                    <StatusBadge status={cmp.status} />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">Performance History</h3>
              <div className="rounded-xl border border-[#E2E8F0] p-3">
                <TrendLineChart
                  data={clientHistorySeries}
                  xKey="date"
                  height={190}
                  lines={[
                    { key: "spend", label: "Spend", color: "#2563EB" },
                    { key: "conversions", label: "Outcomes", color: "#16A34A" },
                  ]}
                />
              </div>
            </div>

            {clientRec && (
              <div className="rounded-xl border border-[#E2E8F0] p-4">
                <h3 className="text-sm font-semibold text-[#0F172A]">Previous Recommendations</h3>
                <p className="mt-1.5 text-xs text-[#475569]">{clientRec.summary}</p>
                <div className="mt-3 space-y-2 border-t border-[#F1F5F9] pt-2.5">
                  {clientRec.history.map((h, i) => (
                    <div key={i} className="text-xs">
                      <span className="font-mono text-[#64748B]">{h.date}</span> ·{" "}
                      <span className="font-semibold text-[#0F172A]">{h.action}</span> —{" "}
                      <span className="text-[#475569]">{h.note}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
