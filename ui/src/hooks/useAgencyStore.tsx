import { createContext, useContext, useState, type ReactNode } from "react";
import { clientService } from "../services/clientService";
import { campaignService } from "../services/campaignService";
import { recommendationService } from "../services/recommendationService";
import { evaluationService } from "../services/evaluationService";
import type {
  Advertisement,
  ApprovalStatus,
  BudgetAllocation,
  Campaign,
  Client,
  CreativeVariant,
  EvaluationResult,
  Experiment,
  Recommendation,
  ReportRecord,
} from "../types";

export type DateRangeKey = "7d" | "14d" | "30d";

export interface GuardrailSettings {
  strictGuardrails: boolean;
  holdDelayed: boolean;
  requireApproval: boolean;
}

interface AgencyContextValue {
  clients: Client[];
  campaigns: Campaign[];
  advertisements: Advertisement[];
  creatives: CreativeVariant[];
  allocations: BudgetAllocation[];
  recommendations: Recommendation[];
  experiments: Experiment[];
  evaluations: EvaluationResult[];
  reports: ReportRecord[];
  dateRange: DateRangeKey;
  setDateRange: (range: DateRangeKey) => void;
  workspace: string;
  setWorkspace: (ws: string) => void;
  guardrailSettings: GuardrailSettings;
  setGuardrailSettings: (next: GuardrailSettings) => void;
  addClient: (newClient: Client) => void;
  updateAllocationStatus: (allocationId: string, status: ApprovalStatus) => void;
  approveAllForClient: (clientId: string) => void;
  addExperiment: (exp: Experiment) => void;
  runEvaluationSuite: () => void;
  addReport: (rpt: ReportRecord) => void;
}

const AgencyContext = createContext<AgencyContextValue | null>(null);

export function AgencyProvider({ children }: { children: ReactNode }) {
  const [clients, setClients] = useState<Client[]>(() => clientService.getAll());
  const [campaigns] = useState<Campaign[]>(() => campaignService.getAllCampaigns());
  const [advertisements] = useState<Advertisement[]>(() => campaignService.getAllAdvertisements());
  const [creatives] = useState<CreativeVariant[]>(() => campaignService.getAllCreatives());
  const [allocations, setAllocations] = useState<BudgetAllocation[]>(() => recommendationService.getAllocations());
  const [recommendations, setRecommendations] = useState<Recommendation[]>(() =>
    recommendationService.getRecommendations()
  );
  const [experiments, setExperiments] = useState<Experiment[]>(() => evaluationService.getExperiments());
  const [evaluations, setEvaluations] = useState<EvaluationResult[]>(() => evaluationService.getEvaluations());
  const [reports, setReports] = useState<ReportRecord[]>(() => evaluationService.getReports());
  const [dateRange, setDateRange] = useState<DateRangeKey>("30d");
  const [workspace, setWorkspace] = useState<string>("NorthStar Global Agency");
  const [guardrailSettings, setGuardrailSettings] = useState<GuardrailSettings>({
    strictGuardrails: true,
    holdDelayed: true,
    requireApproval: true,
  });

  function addClient(newClient: Client) {
    setClients((prev) => [newClient, ...prev]);
  }

  function updateAllocationStatus(allocationId: string, status: ApprovalStatus) {
    setAllocations((prev) =>
      prev.map((a) => (a.id === allocationId ? { ...a, approvalStatus: status, updatedAt: "2026-12-12" } : a))
    );
    const target = allocations.find((a) => a.id === allocationId);
    if (target) {
      setRecommendations((prev) =>
        prev.map((r) =>
          r.clientId === target.clientId
            ? {
                ...r,
                history: [
                  {
                    date: "2026-12-12",
                    actor: "Agency Manager",
                    action: `${status} ${target.advertisementName}`,
                    note: `Simulated workflow updated ${target.id} to ${status}.`,
                  },
                  ...r.history,
                ],
              }
            : r
        )
      );
    }
  }

  function approveAllForClient(clientId: string) {
    setAllocations((prev) =>
      prev.map((a) =>
        a.clientId === clientId && a.decision !== "Unallocated" && a.constraintPassed
          ? { ...a, approvalStatus: "Approved", updatedAt: "2026-12-12" }
          : a
      )
    );
    setRecommendations((prev) =>
      prev.map((r) =>
        r.clientId === clientId
          ? {
              ...r,
              history: [
                {
                  date: "2026-12-12",
                  actor: "Agency Manager",
                  action: "Approved Validated Allocation Plan",
                  note: "Bulk-approved all guardrail-compliant funded allocations while preserving unallocated reserve.",
                },
                ...r.history,
              ],
            }
          : r
      )
    );
  }

  function addExperiment(exp: Experiment) {
    setExperiments((prev) => [exp, ...prev]);
  }

  function runEvaluationSuite() {
    setEvaluations((prev) => evaluationService.runFrontendSuite(prev));
  }

  function addReport(rpt: ReportRecord) {
    setReports((prev) => [rpt, ...prev]);
  }

  return (
    <AgencyContext.Provider
      value={{
        clients,
        campaigns,
        advertisements,
        creatives,
        allocations,
        recommendations,
        experiments,
        evaluations,
        reports,
        dateRange,
        setDateRange,
        workspace,
        setWorkspace,
        guardrailSettings,
        setGuardrailSettings,
        addClient,
        updateAllocationStatus,
        approveAllForClient,
        addExperiment,
        runEvaluationSuite,
        addReport,
      }}
    >
      {children}
    </AgencyContext.Provider>
  );
}

export function useAgencyStore(): AgencyContextValue {
  const ctx = useContext(AgencyContext);
  if (!ctx) throw new Error("useAgencyStore must be used inside AgencyProvider");
  return ctx;
}
