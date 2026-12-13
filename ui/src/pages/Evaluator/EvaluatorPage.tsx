import {
  AlertTriangle,
  CheckCircle2,
  Play,
  ShieldCheck,
  Target,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { KpiCard } from "../../components/cards/KpiCard";
import {
  ConstraintIndicator,
  SearchFilterBar,
} from "../../components/common/CommonPanels";
import { StatusBadge } from "../../components/common/StatusBadge";
import { DataTable, type TableColumnDef } from "../../components/tables/DataTable";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { SlideOverDrawer } from "../../components/ui/Dialog";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import type { EvaluationResult } from "../../types";

export function EvaluatorPage({ embedded = false }: { embedded?: boolean }) {
  const { evaluations, runEvaluationSuite } = useAgencyStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedEval, setSelectedEval] = useState<EvaluationResult | null>(null);
  const [runNotice, setRunNotice] = useState<string>("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluations.filter((ev) => {
      if (statusFilter !== "ALL" && ev.status !== statusFilter) return false;
      if (
        q &&
        !ev.testId.toLowerCase().includes(q) &&
        !ev.scenario.toLowerCase().includes(q) &&
        !ev.clientName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [evaluations, search, statusFilter]);

  const stats = useMemo(() => {
    const total = evaluations.length;
    const passed = evaluations.filter((e) => e.status === "Pass").length;
    const failed = total - passed;
    const constraintViolations = evaluations.filter(
      (e) => !e.constraintValidation || !e.budgetValidation
    ).length;
    const avgGrounding =
      total > 0
        ? Math.round(
            evaluations.reduce((s, e) => s + e.evidenceGroundingPct, 0) / total
          )
        : 0;
    const lastRun = evaluations[0]?.lastRunAt ?? "2026-12-12 18:10";
    return { total, passed, failed, constraintViolations, avgGrounding, lastRun };
  }, [evaluations]);

  function handleRunSuite() {
    runEvaluationSuite();
    setRunNotice(
      `Executed ${evaluations.length} scenario checks locally (${stats.passed} passed, ${stats.failed} flagged for remediation).`
    );
  }

  const columns: TableColumnDef<EvaluationResult>[] = [
    {
      accessorKey: "testId",
      header: "Check",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-[#2563EB]">
          {row.original.testId}
        </span>
      ),
    },
    {
      accessorKey: "scenario",
      header: "What Is Tested",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-[#0F172A]">{row.original.scenario}</div>
          <div className="text-[11px] text-[#64748B]">
            {row.original.category} · {row.original.clientName}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "actualResult",
      header: "Observed Outcome",
      cell: ({ row }) => (
        <span className="line-clamp-2 max-w-[260px] text-xs text-[#334155]">
          {row.original.actualResult}
        </span>
      ),
    },
    {
      accessorKey: "constraintValidation",
      header: "Budget & Limit Safe",
      cell: ({ row }) => (
        <ConstraintIndicator
          label={
            row.original.budgetValidation && row.original.constraintValidation
              ? "Safe & Reconciled"
              : "Violation"
          }
          passed={row.original.budgetValidation && row.original.constraintValidation}
        />
      ),
    },
    {
      accessorKey: "evidenceValidation",
      header: "Evidence Grounding",
      cell: ({ row }) => (
        <ConstraintIndicator
          label={`${row.original.evidenceGroundingPct}% ${row.original.evidenceValidation ? "Verified" : "Blocked"}`}
          passed={row.original.evidenceValidation}
        />
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  const hasFilters = search !== "" || statusFilter !== "ALL";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!embedded ? (
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Evaluator</h1>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Automated verification of evidence grounding, budget caps, and secondary limits.
            </p>
          </div>
        ) : (
          <span className="text-xs tabular-nums text-[#64748B]">
            Last benchmark suite run: <strong>{stats.lastRun}</strong>
          </span>
        )}

        <Button variant="primary" size="sm" onClick={handleRunSuite}>
          <Play className="size-3.5" aria-hidden="true" />
          Run Evaluation
        </Button>
      </div>

      {runNotice && (
        <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs font-medium text-[#1D4ED8]">
          {runNotice}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Benchmark Pass Rate"
          value={`${stats.passed} / ${stats.total}`}
          subtitle={`${Math.round((stats.passed / Math.max(1, stats.total)) * 100)}% passed`}
          trend="up"
          trendTone="positive"
          delta="Core checks verified"
          icon={CheckCircle2}
        />
        <KpiCard
          title="Guardrail Leaks"
          value={String(stats.constraintViolations)}
          subtitle="Budget or limit violations"
          trendTone={stats.constraintViolations === 0 ? "positive" : "negative"}
          delta={stats.constraintViolations === 0 ? "Zero leaks" : "Action required"}
          icon={ShieldCheck}
        />
        <KpiCard
          title="Evidence Grounding"
          value={`${stats.avgGrounding}%`}
          subtitle="Mean source citation match"
          icon={Target}
        />
        <KpiCard
          title="Flagged Failures"
          value={String(stats.failed)}
          subtitle="Unverified claim caught"
          trendTone={stats.failed > 0 ? "negative" : "positive"}
          delta={stats.failed > 0 ? "Inspect flagged row" : "All clear"}
          icon={stats.failed > 0 ? XCircle : AlertTriangle}
        />
      </div>

      <Card>
        <CardHeader className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              8 Mandatory Safety &amp; Evidence Checks
            </h2>
            <p className="text-xs text-[#64748B]">
              Click any check to compare expected policy behavior against observed output.
            </p>
          </div>
          <SearchFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search test ID, scenario, or client…"
            hasActiveFilters={hasFilters}
            onClear={() => {
              setSearch("");
              setStatusFilter("ALL");
            }}
          >
            <select
              aria-label="Filter evaluations by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A]"
            >
              <option value="ALL">All Outcomes</option>
              <option value="Pass">Pass</option>
              <option value="Fail">Fail</option>
            </select>
          </SearchFilterBar>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            data={filtered}
            columns={columns}
            pageSize={10}
            onRowClick={setSelectedEval}
            emptyTitle="No matching evaluation tests"
            emptyDescription="Clear filters to view all 8 benchmark scenarios."
            onResetFilters={() => {
              setSearch("");
              setStatusFilter("ALL");
            }}
          />
        </CardContent>
      </Card>

      <SlideOverDrawer
        open={Boolean(selectedEval)}
        onOpenChange={(open) => !open && setSelectedEval(null)}
        title={selectedEval ? `${selectedEval.testId} · ${selectedEval.scenario}` : ""}
        subtitle={
          selectedEval
            ? `${selectedEval.category} · ${selectedEval.clientName} (${selectedEval.clientId})`
            : undefined
        }
      >
        {selectedEval && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedEval.status} />
              <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-xs text-[#475569]">
                Executed {selectedEval.lastRunAt}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div>
                <div className="text-xs text-[#64748B]">Retrieval Accuracy</div>
                <div className="mt-0.5 text-lg font-semibold tabular-nums text-[#0F172A]">
                  {selectedEval.retrievalAccuracyPct}%
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Evidence Grounding</div>
                <div className="mt-0.5 text-lg font-semibold tabular-nums text-[#2563EB]">
                  {selectedEval.evidenceGroundingPct}%
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[#E2E8F0] p-4 text-xs">
              <div>
                <div className="font-semibold text-[#64748B]">Expected Behavior</div>
                <p className="mt-1 text-[#0F172A]">{selectedEval.expectedResult}</p>
              </div>
              <div>
                <div className="font-semibold text-[#64748B]">Observed Output</div>
                <p className="mt-1 text-[#0F172A]">{selectedEval.actualResult}</p>
              </div>
              <div>
                <div className="font-semibold text-[#64748B]">Audit Note</div>
                <p className="mt-1 text-[#334155]">{selectedEval.detail}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 rounded-xl border border-[#E2E8F0] p-4">
              <ConstraintIndicator label="Budget Total Check" passed={selectedEval.budgetValidation} />
              <ConstraintIndicator label="Constraint Limit Check" passed={selectedEval.constraintValidation} />
              <ConstraintIndicator label="Evidence Grounding Check" passed={selectedEval.evidenceValidation} />
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
