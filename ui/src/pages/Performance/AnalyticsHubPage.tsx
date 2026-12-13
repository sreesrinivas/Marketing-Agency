import { useNavigate } from "react-router-dom";
import { SubTabBar } from "../../components/common/CommonPanels";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { ExperimentsPage } from "../Experiments/ExperimentsPage";
import { PerformancePage } from "./PerformancePage";

export type AnalyticsHubTab = "performance" | "experiments";

const TAB_ROUTES: Record<AnalyticsHubTab, string> = {
  performance: "/performance",
  experiments: "/experiments",
};

export function AnalyticsHubPage({
  initialTab = "performance",
}: {
  initialTab?: AnalyticsHubTab;
}) {
  const { experiments } = useAgencyStore();
  const navigate = useNavigate();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
          Analytics &amp; Tests
        </h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Track multi-day delivery metrics and run controlled A/B tests before scaling budgets.
        </p>
      </div>

      <SubTabBar<AnalyticsHubTab>
        active={initialTab}
        onChange={(tab) => navigate(TAB_ROUTES[tab])}
        tabs={[
          {
            id: "performance",
            label: "Performance Trends",
            hint: "Shows spend, click efficiency, confirmed outcomes, and settled return rates across 7d, 14d, or 30d windows.",
          },
          {
            id: "experiments",
            label: `A/B Experiments (${experiments.length})`,
            hint: "Shows proposed, live, and completed split tests with held-fixed variables and protected metric limits.",
          },
        ]}
      />

      {initialTab === "performance" && <PerformancePage embedded />}
      {initialTab === "experiments" && <ExperimentsPage embedded />}
    </div>
  );
}
