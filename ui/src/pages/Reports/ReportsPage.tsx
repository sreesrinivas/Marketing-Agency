import type { TableColumnDef } from "../../components/tables/DataTable";
import { Download, Eye, FileSpreadsheet, Plus, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { DataTable } from "../../components/tables/DataTable";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { DialogModal } from "../../components/ui/Dialog";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { performanceService } from "../../services/performanceService";
import type { ReportRecord } from "../../types";
import { downloadCsv } from "../../utils/csv";
import { formatMoney, formatNumber } from "../../utils/format";

const REPORT_TYPES: ReportRecord["type"][] = [
  "Client Performance",
  "Campaign Performance",
  "Creative Comparison",
  "Budget Allocation",
  "Market Analysis",
  "Experiment Results",
  "Evaluator Results",
];

interface BuiltDataset {
  headers: string[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
}

export function ReportsPage({ embedded = false }: { embedded?: boolean }) {
  const {
    clients,
    campaigns,
    creatives,
    allocations,
    experiments,
    evaluations,
    reports,
    dateRange,
    addReport,
  } = useAgencyStore();

  const markets = useMemo(() => performanceService.getMarkets(), []);

  const [selectedType, setSelectedType] =
    useState<ReportRecord["type"]>("Budget Allocation");
  const [clientFilter, setClientFilter] = useState("ALL");
  const [previewReport, setPreviewReport] = useState<ReportRecord | null>(null);

  const rangeLabel =
    dateRange === "7d"
      ? "Dec 06 – Dec 12, 2026"
      : dateRange === "14d"
        ? "Nov 29 – Dec 12, 2026"
        : "Nov 13 – Dec 12, 2026";

  function buildReportDataset(
    type: ReportRecord["type"],
    clientId: string
  ): BuiltDataset {
    const byClient = <T extends { clientId: string }>(arr: T[]) =>
      clientId === "ALL" ? arr : arr.filter((item) => item.clientId === clientId);

    switch (type) {
      case "Client Performance": {
        const list =
          clientId === "ALL" ? clients : clients.filter((c) => c.id === clientId);
        return {
          headers: [
            "Client ID",
            "Client Name",
            "Industry",
            "Currency",
            "Total Budget",
            "Recommended Spend",
            "Unallocated",
            "Primary Objective",
            "Protected Metric",
            "Status",
          ],
          rows: list.map((c) => [
            c.id,
            c.name,
            c.industry,
            c.currency,
            c.totalBudget,
            c.recommendedSpend,
            c.unallocatedBudget,
            c.primaryObjective,
            c.protectedMetric,
            c.status,
          ]),
        };
      }
      case "Campaign Performance": {
        const list = byClient(campaigns);
        return {
          headers: [
            "Campaign ID",
            "Client",
            "Campaign Name",
            "Platform",
            "Market",
            "Budget",
            "Spend",
            "Impressions",
            "Clicks",
            "Conversions",
            "Primary Result",
            "Status",
          ],
          rows: list.map((c) => [
            c.id,
            c.clientName,
            c.name,
            c.platform,
            c.market,
            c.budget,
            c.spend,
            c.impressions,
            c.clicks,
            c.conversions,
            c.primaryResultLabel,
            c.status,
          ]),
        };
      }
      case "Creative Comparison": {
        const list = byClient(creatives);
        return {
          headers: [
            "Creative ID",
            "Client",
            "Campaign",
            "Version",
            "Format",
            "Platform",
            "Headline",
            "Impressions",
            "Clicks",
            "CTR %",
            "Conversions",
            "Primary Result",
            "Status",
          ],
          rows: list.map((cr) => [
            cr.id,
            cr.clientName,
            cr.campaignName,
            cr.version,
            cr.format,
            cr.platform,
            cr.headline,
            cr.impressions,
            cr.clicks,
            cr.ctr,
            cr.conversions,
            cr.primaryObjectiveResult,
            cr.status,
          ]),
        };
      }
      case "Budget Allocation": {
        const list = byClient(allocations);
        return {
          headers: [
            "Allocation ID",
            "Client",
            "Advertisement",
            "Creative Version",
            "Campaign",
            "Market",
            "Current Spending",
            "Recommended Budget",
            "Primary Metric",
            "Secondary Constraint",
            "Decision",
            "Workflow",
          ],
          rows: list.map((a) => [
            a.id,
            a.clientName,
            a.advertisementName,
            a.creativeVersion,
            a.campaignName,
            a.market,
            a.currentSpending,
            a.recommendedBudget,
            a.primaryMetricDisplay,
            a.secondaryConstraintDisplay,
            a.decision,
            a.approvalStatus,
          ]),
        };
      }
      case "Market Analysis": {
        const list = byClient(markets);
        return {
          headers: [
            "Market ID",
            "Client",
            "Country",
            "Region",
            "Platform",
            "Audience Segment",
            "Spend",
            "Conversions",
            "Cost per Result",
            "Secondary Rate %",
            "Data Freshness",
          ],
          rows: list.map((m) => [
            m.id,
            m.clientName,
            m.country,
            m.region,
            m.platform,
            m.audienceSegment,
            m.spend,
            m.conversions,
            m.costPerResult,
            m.secondaryRatePct ?? "Pending",
            m.freshness,
          ]),
        };
      }
      case "Experiment Results": {
        const list = byClient(experiments);
        return {
          headers: [
            "Experiment ID",
            "Client",
            "Name",
            "Hypothesis",
            "Control Variant",
            "Test Variant",
            "Test Budget",
            "Budget Spent",
            "Status",
            "Outcome",
          ],
          rows: list.map((e) => [
            e.id,
            e.clientName,
            e.name,
            e.hypothesis,
            e.controlVariant,
            e.testVariant,
            e.testBudget,
            e.budgetSpent,
            e.status,
            e.evaluationResult ?? "Pending",
          ]),
        };
      }
      case "Evaluator Results": {
        const list = byClient(evaluations);
        return {
          headers: [
            "Test ID",
            "Scenario",
            "Category",
            "Client",
            "Budget Valid",
            "Constraint Valid",
            "Evidence Valid",
            "Retrieval %",
            "Grounding %",
            "Status",
          ],
          rows: list.map((ev) => [
            ev.testId,
            ev.scenario,
            ev.category,
            ev.clientName,
            ev.budgetValidation,
            ev.constraintValidation,
            ev.evidenceValidation,
            ev.retrievalAccuracyPct,
            ev.evidenceGroundingPct,
            ev.status,
          ]),
        };
      }
    }
  }

  const activeDataset = useMemo(
    () => buildReportDataset(selectedType, clientFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedType, clientFilter, clients, campaigns, creatives, allocations, experiments, evaluations, markets]
  );

  const clientName =
    clientFilter === "ALL"
      ? "All 30 Clients"
      : clients.find((c) => c.id === clientFilter)?.name ?? clientFilter;

  function handleGenerateReport() {
    const newRpt: ReportRecord = {
      id: `RPT-${210 + reports.length}`,
      title: `${selectedType} · ${clientName}`,
      type: selectedType,
      clientId: clientFilter,
      clientName,
      dateRange: rangeLabel,
      generatedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
      author: "Agency Lead",
      rowsCount: activeDataset.rows.length,
    };
    addReport(newRpt);
    setPreviewReport(newRpt);
  }

  function exportReportCsv(type: ReportRecord["type"], cid: string) {
    const ds = buildReportDataset(type, cid);
    const slug = `${type.toLowerCase().replace(/\s+/g, "_")}_${cid.toLowerCase()}.csv`;
    downloadCsv(slug, ds.headers, ds.rows);
  }

  const historyColumns: TableColumnDef<ReportRecord>[] = [
    {
      accessorKey: "id",
      header: "Report ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-[#2563EB]">
          {row.original.id}
        </span>
      ),
    },
    {
      accessorKey: "title",
      header: "Report Title",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-[#0F172A]">{row.original.title}</div>
          <div className="text-[11px] text-[#64748B]">{row.original.type}</div>
        </div>
      ),
    },
    { accessorKey: "clientName", header: "Scope" },
    { accessorKey: "dateRange", header: "Period" },
    {
      accessorKey: "rowsCount",
      header: "Rows",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs text-[#334155]">
          {formatNumber(row.original.rowsCount)}
        </span>
      ),
    },
    {
      accessorKey: "generatedAt",
      header: "Generated",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs text-[#64748B]">
          {row.original.generatedAt}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => (
        <div
          className="flex items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPreviewReport(row.original)}
          >
            <Eye className="size-3.5" aria-hidden="true" />
            Preview
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => exportReportCsv(row.original.type, row.original.clientId)}
          >
            <Download className="size-3.5" aria-hidden="true" />
            CSV
          </Button>
        </div>
      ),
    },
  ];

  const modalDataset = useMemo(
    () =>
      previewReport
        ? buildReportDataset(previewReport.type, previewReport.clientId)
        : activeDataset,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [previewReport, activeDataset]
  );

  const clientCountSummary = useMemo(() => {
    const totalBudget = clients.reduce((s, c) => s + c.totalBudget, 0);
    return formatMoney(totalBudget, "USD");
  }, [clients]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {!embedded ? (
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Reports</h1>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Generate, preview, and export CSV or printable PDF reports across all {clients.length} accounts.
            </p>
          </div>
        ) : (
          <span className="text-xs text-[#64748B]">
            Choose a report type and client scope below to preview or download CSV/PDF packs.
          </span>
        )}

        <div className="print:hidden flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="size-3.5" aria-hidden="true" />
            Export PDF
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => exportReportCsv(selectedType, clientFilter)}
          >
            <Download className="size-3.5" aria-hidden="true" />
            Export CSV
          </Button>
          <Button variant="primary" size="sm" onClick={handleGenerateReport}>
            <Plus className="size-3.5" aria-hidden="true" />
            Save Snapshot
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-[#64748B]">
              Report Type
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value as ReportRecord["type"])}
                className="ml-2 h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-medium text-[#0F172A]"
              >
                {REPORT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-medium text-[#64748B]">
              Client Scope
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="ml-2 h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-medium text-[#0F172A]"
              >
                <option value="ALL">All 30 Clients</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <FileSpreadsheet className="size-4 text-[#2563EB]" aria-hidden="true" />
            <span>
              Period: <strong className="text-[#0F172A]">{rangeLabel}</strong> ·{" "}
              <span className="tabular-nums">{activeDataset.rows.length}</span> rows · Mixed-currency portfolio total {clientCountSummary}
            </span>
          </div>
        </CardHeader>

        <CardContent>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Live Report Preview — {selectedType} ({clientName})
            </h2>
            <span className="text-xs text-[#64748B]">Showing up to 12 preview rows</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                <tr>
                  {activeDataset.headers.map((h) => (
                    <th key={h} className="px-3 py-2.5 font-semibold uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {activeDataset.rows.slice(0, 12).map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F8FAFC]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2.5 tabular-nums text-[#0F172A]">
                        {cell === true ? "Pass" : cell === false ? "Fail" : String(cell ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="print:hidden">
        <CardHeader>
          <h2 className="text-sm font-semibold text-[#0F172A]">Report History</h2>
          <p className="text-xs text-[#64748B]">
            Previously generated agency audit packs and downloadable CSV exports.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            data={reports}
            columns={historyColumns}
            pageSize={8}
            onRowClick={setPreviewReport}
          />
        </CardContent>
      </Card>

      <DialogModal
        open={Boolean(previewReport)}
        onOpenChange={(open) => !open && setPreviewReport(null)}
        title={previewReport ? previewReport.title : "Report Preview"}
        description={
          previewReport
            ? `${previewReport.type} · ${previewReport.dateRange} · Generated by ${previewReport.author}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {previewReport && (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    {modalDataset.headers.map((h) => (
                      <th key={h} className="px-3 py-2 font-semibold uppercase">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {modalDataset.rows.slice(0, 20).map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 tabular-nums text-[#0F172A]">
                          {cell === true ? "Pass" : cell === false ? "Fail" : String(cell ?? "—")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                Print / Save PDF
              </Button>
              <Button
                variant="primary"
                onClick={() =>
                  exportReportCsv(previewReport.type, previewReport.clientId)
                }
              >
                <Download className="size-4" aria-hidden="true" />
                Download Full CSV ({modalDataset.rows.length} rows)
              </Button>
            </div>
          </div>
        )}
      </DialogModal>
    </div>
  );
}
