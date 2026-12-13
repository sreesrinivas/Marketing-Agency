import {
  Check,
  CheckCheck,
  Download,
  Lock,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { KpiCard } from "../../components/cards/KpiCard";
import { RecommendationPanel } from "../../components/cards/RecommendationPanel";
import { GroupedBarChart } from "../../components/charts/AnalyticsCharts";
import {
  BudgetProgressBar,
  ConstraintIndicator,
  EvidencePanel,
  SectionGuide,
  WarningPanel,
} from "../../components/common/CommonPanels";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ConfirmDialog } from "../../components/dialogs/EntityDialogs";
import { DataTable, type TableColumnDef } from "../../components/tables/DataTable";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { SlideOverDrawer } from "../../components/ui/Dialog";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import type { ApprovalStatus, BudgetAllocation } from "../../types";
import { downloadCsv } from "../../utils/csv";
import { formatMoney } from "../../utils/format";

export function BudgetAllocationPage() {
  const {
    clients,
    allocations,
    recommendations,
    updateAllocationStatus,
    approveAllForClient,
  } = useAgencyStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialClient = searchParams.get("client");
  const [selectedClientId, setSelectedClientId] = useState<string>(
    initialClient && clients.some((c) => c.id === initialClient)
      ? initialClient
      : clients[0]?.id ?? "CL-001"
  );
  const [selectedRow, setSelectedRow] = useState<BudgetAllocation | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    allocationId?: string;
    mode: "single" | "bulk";
    status?: ApprovalStatus;
    title: string;
    message: string;
    tone: "primary" | "danger";
  }>({
    open: false,
    mode: "single",
    title: "",
    message: "",
    tone: "primary",
  });

  useEffect(() => {
    const paramId = searchParams.get("client");
    if (paramId && clients.some((c) => c.id === paramId)) {
      setSelectedClientId(paramId);
    }
  }, [searchParams, clients]);

  function handleClientChange(id: string) {
    setSelectedClientId(id);
    setSearchParams({ client: id });
    setSelectedRow(null);
  }

  const client = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? clients[0],
    [clients, selectedClientId]
  );

  const clientAllocations = useMemo(
    () => allocations.filter((a) => a.clientId === client.id),
    [allocations, client.id]
  );

  const recommendation = useMemo(() => {
    const found = recommendations.find((r) => r.clientId === client.id);
    if (found) return found;
    return {
      id: `REC-${client.id}`,
      clientId: client.id,
      clientName: client.name,
      availableBudget: client.totalBudget,
      currentSpending: clientAllocations.reduce((s, a) => s + a.currentSpending, 0),
      proposedAllocation: client.recommendedSpend,
      unallocatedFunds: client.unallocatedBudget,
      unallocatedReason:
        "No validated allocation rows exist for this newly added client yet.",
      summary: client.brief.campaignObjectiveSummary,
      whatWouldChangePlan: "Run baseline creative and conversion tracking across eligible markets.",
      constraintValidated: true,
      budgetValidated: true,
      history: [
        {
          date: client.lastUpdated,
          actor: "Allocation Engine",
          action: "Initialized client brief",
          note: "Awaiting performance ingestion before scaling spend.",
        },
      ],
    };
  }, [recommendations, client, clientAllocations]);

  const fundedAllocations = useMemo(
    () => clientAllocations.filter((a) => a.decision !== "Unallocated"),
    [clientAllocations]
  );

  const proposedTotal = useMemo(
    () => fundedAllocations.reduce((s, a) => s + a.recommendedBudget, 0),
    [fundedAllocations]
  );
  const currentTotal = useMemo(
    () => fundedAllocations.reduce((s, a) => s + a.currentSpending, 0),
    [fundedAllocations]
  );
  const explicitUnallocated = useMemo(
    () =>
      clientAllocations
        .filter((a) => a.decision === "Unallocated")
        .reduce((s, a) => s + a.recommendedBudget, 0),
    [clientAllocations]
  );
  const unallocatedTotal =
    explicitUnallocated > 0
      ? explicitUnallocated
      : Math.max(0, client.totalBudget - proposedTotal);
  const budgetExactValid = proposedTotal + unallocatedTotal === client.totalBudget;

  const groupedChartData = useMemo(
    () =>
      fundedAllocations.map((a) => ({
        name: a.advertisementName.split("·")[0].trim(),
        current: a.currentSpending,
        proposed: a.recommendedBudget,
      })),
    [fundedAllocations]
  );

  function openSingleConfirm(row: BudgetAllocation, status: ApprovalStatus) {
    setConfirmState({
      open: true,
      mode: "single",
      allocationId: row.id,
      status,
      title: `${status === "Approved" ? "Approve" : "Reject"} ${row.advertisementName}?`,
      message:
        status === "Approved"
          ? `Approve ${formatMoney(row.recommendedBudget, client.currency)} (${row.decision}) in this agency preview. No live ad spend will execute.`
          : `Reject allocation for ${row.advertisementName} and record this decision in approval history.`,
      tone: status === "Rejected" ? "danger" : "primary",
    });
  }

  function handleExportCsv() {
    const hasReserveRow = clientAllocations.some((a) => a.decision === "Unallocated");
    downloadCsv(
      `campaignos_budget_plan_${client.id}.csv`,
      [
        "Client ID",
        "Client Name",
        "Allocation ID",
        "Advertisement",
        "Creative Version",
        "Campaign",
        "Market",
        "Platform",
        "Current Spending",
        "Recommended Budget",
        "Primary Metric",
        "Secondary Constraint",
        "Decision",
        "Approval Status",
        "Explanation",
      ],
      [
        ...clientAllocations.map((a) => [
          a.clientId,
          a.clientName,
          a.id,
          a.advertisementName,
          a.creativeVersion,
          a.campaignName,
          a.market,
          a.platform,
          a.currentSpending,
          a.recommendedBudget,
          a.primaryMetricDisplay,
          a.secondaryConstraintDisplay,
          a.decision,
          a.approvalStatus,
          a.explanation,
        ]),
        ...(!hasReserveRow && unallocatedTotal > 0
          ? [
              [
                client.id,
                client.name,
                `UNALLOC-${client.id}`,
                "Unallocated Reserve",
                "—",
                "—",
                "—",
                "—",
                0,
                unallocatedTotal,
                "—",
                client.protectedMetric,
                "Unallocated",
                "Reserved",
                recommendation.unallocatedReason,
              ],
            ]
          : []),
      ]
    );
  }

  const columns: TableColumnDef<BudgetAllocation>[] = [
    {
      accessorKey: "advertisementName",
      header: "Ad & Market",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-[#0F172A]">{row.original.advertisementName}</div>
          <div className="text-[11px] text-[#64748B]">
            {row.original.platform} · {row.original.market}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "currentSpending",
      header: "Current",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs text-[#64748B]">
          {formatMoney(row.original.currentSpending, client.currency)}
        </span>
      ),
    },
    {
      accessorKey: "recommendedBudget",
      header: "Proposed",
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums text-[#0F172A]">
          {formatMoney(row.original.recommendedBudget, client.currency)}
        </span>
      ),
    },
    {
      accessorKey: "primaryMetricDisplay",
      header: "Result & Guardrail",
      cell: ({ row }) => (
        <div className="space-y-1 text-xs">
          <div className="text-[#0F172A]">{row.original.primaryMetricDisplay}</div>
          <ConstraintIndicator
            label={row.original.secondaryConstraintDisplay}
            passed={row.original.secondaryMeetsLimit}
          />
        </div>
      ),
    },
    {
      accessorKey: "decision",
      header: "Decision",
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={row.original.decision} />
          {row.original.decision !== "Unallocated" && (
            <StatusBadge status={row.original.approvalStatus} />
          )}
        </div>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) =>
        row.original.decision === "Unallocated" ? (
          <span className="text-xs text-[#64748B]">Reserve Held</span>
        ) : (
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Approve ${row.original.advertisementName}`}
              disabled={!row.original.constraintPassed && row.original.recommendedBudget > 0}
              onClick={() => openSingleConfirm(row.original, "Approved")}
            >
              <Check className="size-3.5 text-[#15803D]" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Reject ${row.original.advertisementName}`}
              onClick={() => openSingleConfirm(row.original, "Rejected")}
            >
              <X className="size-3.5 text-[#B91C1C]" aria-hidden="true" />
            </Button>
          </div>
        ),
    },
  ];

  const activeRow = useMemo(
    () =>
      selectedRow
        ? clientAllocations.find((a) => a.id === selectedRow.id) ?? selectedRow
        : null,
    [selectedRow, clientAllocations]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Budget Plan</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Recommended budget split per client, with hard limit checks and unallocated reserves.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select client for budget allocation"
            value={client.id}
            onChange={(e) => handleClientChange(e.target.value)}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-medium text-[#0F172A]"
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} · {c.name} ({c.currency})
              </option>
            ))}
          </select>
          <Button
            variant="primary"
            size="md"
            onClick={() =>
              setConfirmState({
                open: true,
                mode: "bulk",
                title: `Approve validated plan for ${client.name}?`,
                message: `Approves compliant rows totaling ${formatMoney(proposedTotal, client.currency)} while keeping ${formatMoney(unallocatedTotal, client.currency)} unallocated.`,
                tone: "primary",
              })
            }
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            Approve Validated Plan
          </Button>
          <Button variant="secondary" size="md" onClick={handleExportCsv}>
            <Download className="size-4" aria-hidden="true" />
            Export CSV
          </Button>
        </div>
      </div>

      <SectionGuide
        summary={`Reviewing ${client.name}: Main Goal is ${client.primaryObjective}; Guardrail Limit is ${client.protectedMetric}.`}
        tip="Click any table row to inspect full creative details and supporting source IDs."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Available Cap"
          value={formatMoney(client.totalBudget, client.currency)}
          subtitle={client.brief.durationLabel}
          icon={Wallet}
        />
        <KpiCard
          title="Current Spend"
          value={formatMoney(currentTotal, client.currency)}
          subtitle="Pre-review run rate"
          icon={TrendingUp}
        />
        <KpiCard
          title="Proposed Spend"
          value={formatMoney(proposedTotal, client.currency)}
          subtitle={`${client.totalBudget > 0 ? Math.round((proposedTotal / client.totalBudget) * 100) : 0}% backed by evidence`}
          trendTone="positive"
          delta={budgetExactValid ? "Cap reconciled" : "Cap mismatch"}
          icon={ShieldCheck}
        />
        <KpiCard
          title="Unallocated Reserve"
          value={formatMoney(unallocatedTotal, client.currency)}
          subtitle="Held safely from weak/pending ads"
          icon={Lock}
        />
      </div>

      {!budgetExactValid && (
        <WarningPanel
          tone="danger"
          title="Budget Total Validation Failed"
          items={[
            `Proposed (${formatMoney(proposedTotal, client.currency)}) + Unallocated (${formatMoney(unallocatedTotal, client.currency)}) does not match Available Budget.`,
          ]}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <h2 className="text-sm font-semibold text-[#0F172A]">Current vs. Proposed Spend</h2>
            <p className="text-xs text-[#64748B]">
              Compares previous spend to recommended allocation per ad.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <BudgetProgressBar
              allocated={proposedTotal}
              total={client.totalBudget}
              labelLeft="Supported Spend vs. Total Cap"
              labelRight={`${formatMoney(proposedTotal, client.currency)} / ${formatMoney(client.totalBudget, client.currency)}`}
            />
            <GroupedBarChart
              data={groupedChartData}
              xKey="name"
              bars={[
                { key: "current", label: "Current", color: "#94A3B8" },
                { key: "proposed", label: "Proposed", color: "#2563EB" },
              ]}
              height={210}
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Plan Summary &amp; Next Evidence</h2>
              <p className="text-xs text-[#64748B]">
                Plain-language explanation of what gets funded and why reserve funds wait.
              </p>
            </div>
            <ConstraintIndicator
              label="Guardrails Verified"
              passed={recommendation.constraintValidated}
            />
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="font-semibold text-[#0F172A]">Recommended Action</div>
              <p className="mt-1 leading-relaxed text-[#334155]">{recommendation.summary}</p>
            </div>
            <div className="rounded-lg border border-[#FED7AA] bg-[#FFF7ED]/70 p-3">
              <div className="font-semibold text-[#9A3412]">
                Why {formatMoney(unallocatedTotal, client.currency)} Is Unallocated
              </div>
              <p className="mt-1 leading-relaxed text-[#7C2D12]">
                {recommendation.unallocatedReason}
              </p>
            </div>
            <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3">
              <div className="font-semibold text-[#1D4ED8]">What Would Unlock Remaining Budget</div>
              <p className="mt-1 leading-relaxed text-[#1E3A8A]">
                {recommendation.whatWouldChangePlan}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-sm font-semibold text-[#0F172A]">Ad-Level Decisions</h2>
          <p className="text-xs text-[#64748B]">
            Approve, reject, or click any row to inspect creative evidence and guardrail proof.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            data={clientAllocations}
            columns={columns}
            pageSize={10}
            onRowClick={setSelectedRow}
            emptyTitle="No allocation candidates yet"
            emptyDescription="Select a client with ingested campaign data."
          />
        </CardContent>
      </Card>

      <RecommendationPanel recommendation={recommendation} />

      <SlideOverDrawer
        open={Boolean(activeRow)}
        onOpenChange={(open) => !open && setSelectedRow(null)}
        title={activeRow ? activeRow.advertisementName : ""}
        subtitle={
          activeRow
            ? `${activeRow.campaignName} · ${activeRow.market} (${activeRow.platform})`
            : undefined
        }
      >
        {activeRow && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={activeRow.decision} />
              <StatusBadge status={activeRow.approvalStatus} />
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div>
                <div className="text-xs text-[#64748B]">Current Spend</div>
                <div className="mt-0.5 font-semibold tabular-nums text-[#0F172A]">
                  {formatMoney(activeRow.currentSpending, client.currency)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Recommended Budget</div>
                <div className="mt-0.5 font-semibold tabular-nums text-[#2563EB]">
                  {formatMoney(activeRow.recommendedBudget, client.currency)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Primary Outcome</div>
                <div className="mt-0.5 text-xs font-medium text-[#0F172A]">
                  {activeRow.primaryMetricDisplay}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Guardrail Check</div>
                <div className="mt-0.5">
                  <ConstraintIndicator
                    label={activeRow.secondaryConstraintDisplay}
                    passed={activeRow.secondaryMeetsLimit}
                  />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Why This Decision Was Made
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#334155]">
                {activeRow.explanation}
              </p>
            </div>

            <EvidencePanel
              title="Supporting Source Records"
              refs={activeRow.evidenceRefs}
              notes={[
                `Creative Version: ${activeRow.creativeVersion}`,
                `Last Validated: ${activeRow.updatedAt}`,
              ]}
            />

            {activeRow.decision !== "Unallocated" && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <Button
                  variant="danger"
                  onClick={() => openSingleConfirm(activeRow, "Rejected")}
                >
                  <X className="size-4" aria-hidden="true" />
                  Reject
                </Button>
                <Button
                  variant="success"
                  disabled={!activeRow.constraintPassed && activeRow.recommendedBudget > 0}
                  onClick={() => openSingleConfirm(activeRow, "Approved")}
                >
                  <Check className="size-4" aria-hidden="true" />
                  Approve
                </Button>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>

      <ConfirmDialog
        open={confirmState.open}
        onOpenChange={(open) => setConfirmState((s) => ({ ...s, open }))}
        title={confirmState.title}
        message={confirmState.message}
        tone={confirmState.tone}
        confirmLabel={confirmState.mode === "bulk" ? "Approve Plan" : "Confirm"}
        onConfirm={() => {
          if (confirmState.mode === "bulk") {
            approveAllForClient(client.id);
          } else if (confirmState.allocationId && confirmState.status) {
            updateAllocationStatus(confirmState.allocationId, confirmState.status);
          }
        }}
      />
    </div>
  );
}
