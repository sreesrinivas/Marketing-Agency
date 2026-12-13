import { AlertTriangle, Building2, Megaphone, ShieldAlert, Wallet } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { KpiCard } from "../../components/cards/KpiCard";
import { DonutBreakdownChart, TrendLineChart } from "../../components/charts/AnalyticsCharts";
import { SectionGuide } from "../../components/common/CommonPanels";
import { StatusBadge } from "../../components/common/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { performanceService } from "../../services/performanceService";
import { formatMoney } from "../../utils/format";

export function OverviewPage() {
  const { clients, campaigns, dateRange } = useAgencyStore();
  const navigate = useNavigate();

  const totalBudget = useMemo(
    () => clients.reduce((sum, c) => sum + c.totalBudget, 0),
    [clients]
  );
  const recommendedSpend = useMemo(
    () => clients.reduce((sum, c) => sum + c.recommendedSpend, 0),
    [clients]
  );
  const unallocatedBudget = useMemo(
    () => clients.reduce((sum, c) => sum + c.unallocatedBudget, 0),
    [clients]
  );

  const activeCount = useMemo(
    () => campaigns.filter((c) => c.status === "Active").length,
    [campaigns]
  );

  const attentionCampaigns = useMemo(
    () =>
      campaigns.filter(
        (c) =>
          c.secondaryMeetsLimit === false ||
          c.dataFreshness === "Delayed" ||
          c.dataFreshness === "Pending" ||
          c.confidence === "Low" ||
          c.confidence === "Insufficient"
      ),
    [campaigns]
  );

  const days = dateRange === "7d" ? 7 : dateRange === "14d" ? 14 : 30;
  const timeSeries = useMemo(() => {
    const recs = performanceService.getRecords(days);
    const byDate = new Map<string, { date: string; spend: number; conversions: number }>();
    recs.forEach((r) => {
      const cur = byDate.get(r.date) ?? { date: r.date.slice(5), spend: 0, conversions: 0 };
      cur.spend += r.spend;
      cur.conversions += r.conversions;
      byDate.set(r.date, cur);
    });
    return Array.from(byDate.values());
  }, [days]);

  const budgetDonut = [
    { name: "Recommended Spend", value: recommendedSpend, color: "#2563EB" },
    { name: "Unallocated Reserve", value: unallocatedBudget, color: "#EA580C" },
  ];

  const featuredClients = clients.slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Overview</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Executive summary of client budgets, campaign health, and accounts needing review.
          </p>
        </div>
        <Button variant="primary" size="md" onClick={() => navigate("/budget-allocation")}>
          Open Budget Plan
        </Button>
      </div>

      <SectionGuide
        summary="This page summarizes the entire 30-client portfolio at a glance."
        tip="Click any summary card or flagged item to jump straight to that client's campaigns or budget plan."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Managed Clients"
          value={String(clients.length)}
          delta="View briefs & ads"
          trend="up"
          trendTone="positive"
          subtitle="Independent client budgets"
          icon={Building2}
          onClick={() => navigate("/clients")}
        />
        <KpiCard
          title="Proposed Allocation"
          value={formatMoney(recommendedSpend)}
          delta={`${Math.round((recommendedSpend / Math.max(totalBudget, 1)) * 100)}% of cap`}
          trend="up"
          trendTone="positive"
          subtitle={`${formatMoney(unallocatedBudget)} held safely`}
          icon={Wallet}
          onClick={() => navigate("/budget-allocation")}
        />
        <KpiCard
          title="Active Campaigns"
          value={String(activeCount)}
          subtitle={`Out of ${campaigns.length} tracked campaigns`}
          icon={Megaphone}
          onClick={() => navigate("/campaigns")}
        />
        <KpiCard
          title="Needs Attention"
          value={String(attentionCampaigns.length)}
          delta={`${attentionCampaigns.filter((c) => c.secondaryMeetsLimit === false).length} guardrail breaches`}
          trend="down"
          trendTone="negative"
          subtitle="Violations or incomplete data"
          icon={ShieldAlert}
          onClick={() => navigate("/campaigns")}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <h2 className="text-sm font-semibold text-[#0F172A]">Portfolio Budget Split</h2>
            <p className="text-xs text-[#64748B]">
              Funded spend vs. reserve withheld due to guardrails or pending data.
            </p>
          </CardHeader>
          <CardContent>
            <DonutBreakdownChart data={budgetDonut} height={240} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Portfolio Activity ({days} Days)
            </h2>
            <p className="text-xs text-[#64748B]">
              Combined daily spend and qualifying outcomes across settled reporting days.
            </p>
          </CardHeader>
          <CardContent>
            <TrendLineChart
              data={timeSeries}
              xKey="date"
              lines={[
                { key: "spend", label: "Daily Spend", color: "#2563EB" },
                { key: "conversions", label: "Qualifying Outcomes", color: "#15803D" },
              ]}
              height={240}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-[#EA580C]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#0F172A]">Priority Alerts</h2>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Campaigns blocked by limit breaches or incomplete market data.
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => navigate("/campaigns")}>
              View All
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {attentionCampaigns.slice(0, 5).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => navigate(`/budget-allocation?client=${c.clientId}`)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] p-3 text-left transition-colors hover:bg-[#F8FAFC]"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[#0F172A]">
                    {c.clientName} · {c.name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#64748B]">
                    {c.secondaryMeetsLimit === false
                      ? `Limit violated (${c.secondaryMetricValue}% vs ${c.secondaryOperator} ${c.secondaryLimitPct}%)`
                      : `${c.dataFreshness} window in ${c.market}`}
                  </div>
                </div>
                <StatusBadge
                  status={c.secondaryMeetsLimit === false ? "At Risk" : c.dataFreshness}
                />
              </button>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Featured Client Plans</h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Quick access to top accounts, protected guardrails, and budget splits.
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => navigate("/clients")}>
              All {clients.length} Clients
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-[#F1F5F9] p-0">
            {featuredClients.map((client) => (
              <div
                key={client.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#2563EB]">{client.id}</span>
                    <span className="truncate font-medium text-[#0F172A]">{client.name}</span>
                  </div>
                  <div className="mt-0.5 truncate text-[#64748B]">
                    Goal: {client.primaryObjective} · Rule: {client.protectedMetric}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right tabular-nums">
                    <div className="font-semibold text-[#0F172A]">
                      {formatMoney(client.recommendedSpend, client.currency)}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      of {formatMoney(client.totalBudget, client.currency)}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => navigate(`/budget-allocation?client=${client.id}`)}
                  >
                    Plan
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
