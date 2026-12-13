import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { TrendLineChart } from "../../components/charts/AnalyticsCharts";
import {
  BudgetProgressBar,
  EmptyState,
  SearchFilterBar,
} from "../../components/common/CommonPanels";
import { StatusBadge } from "../../components/common/StatusBadge";
import { CreateExperimentDialog } from "../../components/dialogs/EntityDialogs";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { SlideOverDrawer } from "../../components/ui/Dialog";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import type { Experiment } from "../../types";
import { formatMoney } from "../../utils/format";

export function ExperimentsPage({ embedded = false }: { embedded?: boolean }) {
  const { experiments, clients, addExperiment } = useAgencyStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedExp, setSelectedExp] = useState<Experiment | null>(null);

  const clientCurrencyMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c.currency])),
    [clients]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return experiments.filter((exp) => {
      if (statusFilter !== "ALL" && exp.status !== statusFilter) return false;
      if (
        q &&
        !exp.name.toLowerCase().includes(q) &&
        !exp.clientName.toLowerCase().includes(q) &&
        !exp.hypothesis.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [experiments, search, statusFilter]);

  const hasFilters = search !== "" || statusFilter !== "ALL";

  return (
    <div className="space-y-4">
      {!embedded && (
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Experiments</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Controlled split tests verifying one hypothesis at a time before full budget rollout.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search test name, client, or hypothesis…"
          hasActiveFilters={hasFilters}
          onClear={() => {
            setSearch("");
            setStatusFilter("ALL");
          }}
        >
          <select
            aria-label="Filter experiments by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A]"
          >
            <option value="ALL">All Statuses</option>
            <option value="Proposed">Proposed</option>
            <option value="Running">Running</option>
            <option value="Completed">Completed</option>
          </select>
        </SearchFilterBar>

        <div className="flex items-center gap-3">
          <span className="text-xs tabular-nums text-[#64748B]">
            {experiments.filter((e) => e.status === "Running").length} Running ·{" "}
            {experiments.filter((e) => e.status === "Completed").length} Completed
          </span>
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            New Experiment
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No experiments match your filters"
          description="Clear search or status filters to inspect active and completed tests."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearch("");
            setStatusFilter("ALL");
          }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((exp) => {
            const currency = clientCurrencyMap.get(exp.clientId) ?? "USD";
            return (
              <Card
                key={exp.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedExp(exp)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedExp(exp);
                  }
                }}
                className="cursor-pointer transition-colors duration-150 hover:border-[#CBD5E1] hover:bg-[#F8FAFC]/50 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                <CardHeader className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-mono font-semibold text-[#2563EB]">{exp.id}</span>
                      <span>·</span>
                      <span className="truncate">{exp.clientName}</span>
                    </div>
                    <h2 className="mt-1 truncate text-sm font-semibold text-[#0F172A]">
                      {exp.name}
                    </h2>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <StatusBadge status={exp.status} />
                    {exp.evaluationResult && <StatusBadge status={exp.evaluationResult} />}
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-xs">
                  <p className="leading-relaxed text-[#334155]">
                    <strong className="text-[#0F172A]">Hypothesis: </strong>
                    {exp.hypothesis}
                  </p>

                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase text-[#64748B]">
                        Control
                      </div>
                      <div className="mt-0.5 font-medium text-[#0F172A]">{exp.controlVariant}</div>
                      {exp.controlResult && (
                        <div className="mt-0.5 tabular-nums text-[#64748B]">
                          {exp.controlResult}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase text-[#64748B]">
                        Test
                      </div>
                      <div className="mt-0.5 font-medium text-[#2563EB]">{exp.testVariant}</div>
                      {exp.testResult && (
                        <div className="mt-0.5 tabular-nums text-[#0F172A]">{exp.testResult}</div>
                      )}
                    </div>
                  </div>

                  <BudgetProgressBar
                    allocated={exp.budgetSpent}
                    total={exp.testBudget}
                    labelLeft="Test Budget Used"
                    labelRight={`${formatMoney(exp.budgetSpent, currency)} / ${formatMoney(exp.testBudget, currency)}`}
                  />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <SlideOverDrawer
        open={Boolean(selectedExp)}
        onOpenChange={(open) => !open && setSelectedExp(null)}
        title={selectedExp ? selectedExp.name : ""}
        subtitle={
          selectedExp
            ? `${selectedExp.id} · ${selectedExp.clientName} (${selectedExp.campaignName})`
            : undefined
        }
      >
        {selectedExp && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedExp.status} />
              {selectedExp.evaluationResult && (
                <StatusBadge status={selectedExp.evaluationResult} />
              )}
              <span className="text-xs text-[#64748B]">Created {selectedExp.createdAt}</span>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Test Design &amp; Held-Fixed Controls
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#0F172A]">
                {selectedExp.hypothesis}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {selectedExp.heldFixed.map((item) => (
                  <span
                    key={item}
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                  >
                    Fixed: {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] p-4">
              <div className="mb-2 text-xs font-semibold text-[#0F172A]">
                Cost Per Outcome Trajectory (Control vs. Test)
              </div>
              <TrendLineChart
                data={selectedExp.dailySeries}
                xKey="day"
                lines={[
                  { key: "controlCpa", label: "Control Cost/Outcome", color: "#64748B" },
                  { key: "testCpa", label: "Test Cost/Outcome", color: "#2563EB" },
                ]}
                height={210}
              />
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Conclusion
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
                {selectedExp.conclusion}
              </p>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      <CreateExperimentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        clients={clients}
        onCreate={addExperiment}
      />
    </div>
  );
}
