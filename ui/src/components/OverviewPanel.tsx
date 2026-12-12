import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, ShieldCheck, Wallet, AlertCircle, Cpu } from "lucide-react";
import { motion } from "motion/react";
import { formatUsd } from "../lib/utils";
import type { OverviewData } from "../types";
import { StatusBadge } from "./StatusBadge";

interface OverviewPanelProps {
  data: OverviewData;
  onSelectCase: (caseId: string) => void;
}

export function OverviewPanel({ data, onSelectCase }: OverviewPanelProps) {
  const kpis = [
    {
      label: "Client Campaigns",
      value: String(data.total_clients),
      sub: `${data.total_requests.toLocaleString()} scored requests`,
      icon: ShieldCheck,
    },
    {
      label: "Total Available Budget",
      value: formatUsd(data.total_budget_usd),
      sub: `${data.allocation_rate_pct}% evidence-backed`,
      icon: Wallet,
    },
    {
      label: "Recommended Spend",
      value: formatUsd(data.recommended_spend_usd),
      sub: "Passed eligibility & secondary limits",
      icon: ArrowRight,
    },
    {
      label: "Unallocated Reserve",
      value: formatUsd(data.unallocated_budget_usd),
      sub: "Held back for pending / capped / failed options",
      icon: AlertCircle,
    },
    {
      label: "Evaluator Pass Count",
      value: `${data.verdict_counts.PASS ?? 0} / ${data.total_requests}`,
      sub: `${data.verdict_counts.WARN ?? 0} warn · ${data.verdict_counts.FAIL ?? 0} fail`,
      icon: Cpu,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <span>{kpi.label}</span>
                <Icon className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                {kpi.value}
              </div>
              <p className="mt-1 text-xs text-pretty text-zinc-500 dark:text-zinc-400">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-zinc-200 bg-white p-5 lg:col-span-2 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-balance text-zinc-900 dark:text-zinc-50">
                Allocated vs. Unallocated Budget Across 30 Campaigns
              </h2>
              <p className="text-xs text-pretty text-zinc-500 dark:text-zinc-400">
                Stacked USD totals aggregated from validated case plans.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-zinc-600 dark:text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-emerald-600" />
                Allocated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-zinc-300 dark:bg-zinc-700" />
                Unallocated
              </span>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.campaign_rollups} margin={{ top: 8, right: 8, left: 0, bottom: 28 }}>
                <XAxis
                  dataKey="brand"
                  angle={-35}
                  textAnchor="end"
                  interval={0}
                  height={64}
                  tick={{ fontSize: 10, fill: "#71717a" }}
                />
                <YAxis tick={{ fontSize: 11, fill: "#71717a" }} />
                <Tooltip
                  formatter={(value) => formatUsd(Number(value))}
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #e4e4e7",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="allocated" stackId="a" fill="#059669" isAnimationActive={false} />
                <Bar dataKey="unallocated" stackId="a" fill="#a1a1aa" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-base font-semibold text-balance text-zinc-900 dark:text-zinc-50">
            Run Telemetry & Objectives
          </h2>
          <p className="mt-1 text-xs text-pretty text-zinc-500 dark:text-zinc-400">
            Distribution of client goals and model usage across the active dataset.
          </p>

          <div className="mt-4 space-y-2.5">
            {Object.entries(data.objective_counts).map(([obj, cnt]) => (
              <div
                key={obj}
                className="flex items-center justify-between rounded-md border border-zinc-100 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              >
                <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">{obj}</span>
                <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{cnt}</span>
              </div>
            ))}
          </div>

          <div className="mt-5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Token & Cost Ledger
            </h3>
            <dl className="mt-2 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-zinc-500 dark:text-zinc-400">Model Calls</dt>
                <dd className="font-medium tabular-nums">{data.token_usage.total_calls.toLocaleString()}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500 dark:text-zinc-400">Total Tokens</dt>
                <dd className="font-medium tabular-nums">{data.token_usage.total_tokens.toLocaleString()}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500 dark:text-zinc-400">Estimated Cost</dt>
                <dd className="font-medium tabular-nums">${data.token_usage.estimated_cost_usd.toFixed(4)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-balance text-zinc-900 dark:text-zinc-50">
              Requests Holding Unallocated Reserves
            </h2>
            <p className="text-xs text-pretty text-zinc-500 dark:text-zinc-400">
              Cases where spend was intentionally withheld due to caps, failing secondary limits, or pending evidence.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th scope="col" className="py-2 pr-4">Case</th>
                <th scope="col" className="py-2 pr-4">Brand</th>
                <th scope="col" className="py-2 pr-4 text-right">Budget</th>
                <th scope="col" className="py-2 pr-4 text-right">Allocated</th>
                <th scope="col" className="py-2 pr-4 text-right">Unallocated</th>
                <th scope="col" className="py-2 pr-4">Verdict</th>
                <th scope="col" className="py-2">Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {data.attention_cases.map((item) => (
                <tr
                  key={item.case_id}
                  className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                >
                  <td className="py-2.5 pr-4 font-mono text-xs">
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => onSelectCase(item.case_id)}
                      className="min-h-8 font-semibold text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400"
                    >
                      {item.case_id}
                    </motion.button>
                  </td>
                  <td className="py-2.5 pr-4 font-medium">{item.brand}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{formatUsd(item.budget_usd)}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{formatUsd(item.allocated_usd)}</td>
                  <td className="py-2.5 pr-4 text-right font-medium tabular-nums text-amber-700 dark:text-amber-400">
                    {formatUsd(item.unallocated_budget_usd)}
                  </td>
                  <td className="py-2.5 pr-4">
                    <StatusBadge status={item.verdict} />
                  </td>
                  <td className="max-w-md truncate py-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                    {item.reason}
                  </td>
                </tr>
              ))}
              {data.attention_cases.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-zinc-500">
                    Run the agent pipeline to populate case attention records.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
