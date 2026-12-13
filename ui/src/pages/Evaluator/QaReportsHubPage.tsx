import { useNavigate } from "react-router-dom";
import { SubTabBar } from "../../components/common/CommonPanels";
import { ReportsPage } from "../Reports/ReportsPage";
import { EvaluatorPage } from "./EvaluatorPage";

export type QaHubTab = "evaluator" | "reports";

const TAB_ROUTES: Record<QaHubTab, string> = {
  evaluator: "/evaluator",
  reports: "/reports",
};

export function QaReportsHubPage({
  initialTab = "evaluator",
}: {
  initialTab?: QaHubTab;
}) {
  const navigate = useNavigate();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
          QA &amp; Reports
        </h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Verify recommendation safety across 8 benchmark rules and export CSV or PDF packs.
        </p>
      </div>

      <SubTabBar<QaHubTab>
        active={initialTab}
        onChange={(tab) => navigate(TAB_ROUTES[tab])}
        tabs={[
          {
            id: "evaluator",
            label: "QA Benchmarks (8 Checks)",
            hint: "Tests whether recommendations cite retrieved metrics, never exceed budgets, and protect client limits. Click any check row for full expected vs. actual output.",
          },
          {
            id: "reports",
            label: "Reports & Exports",
            hint: "Preview portfolio, campaign, creative, market, or evaluator summaries and download CSV spreadsheets or printable PDF copies.",
          },
        ]}
      />

      {initialTab === "evaluator" && <EvaluatorPage embedded />}
      {initialTab === "reports" && <ReportsPage embedded />}
    </div>
  );
}
