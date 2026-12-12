import { useState } from "react";
import { CheckCircle2, AlertTriangle, XCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import type { EvaluationSummary } from "../types";
import { StatusBadge } from "./StatusBadge";

interface EvaluatorPanelProps {
  data: EvaluationSummary;
  onSelectCase: (caseId: string) => void;
}

const EVAL_PAGE_SIZE = 100;

export function EvaluatorPanel({ data, onSelectCase }: EvaluatorPanelProps) {
  const [filter, setFilter] = useState<"ALL" | "PASS" | "WARN" | "FAIL">("ALL");
  const [page, setPage] = useState(0);

  const filtered = data.verdicts.filter((v) => filter === "ALL" || v.verdict === filter);
  const start = page * EVAL_PAGE_SIZE;
  const pageRows = filtered.slice(start, start + EVAL_PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-xs text-zinc-500">Evaluated Cases</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {data.evaluated_count} / {data.total_scored}
          </div>
          <div className="mt-1 text-xs tabular-nums text-zinc-500">Pass rate {data.pass_rate_pct}%</div>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            Passed All Checks
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{data.pass_count}</div>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
          <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
            <AlertTriangle className="size-4" aria-hidden="true" />
            Warnings
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{data.warn_count}</div>
        </div>
        <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-900/60 dark:bg-rose-950/20">
          <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
            <XCircle className="size-4" aria-hidden="true" />
            Failed Hard Checks
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{data.fail_count}</div>
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Per-Case Evaluation Verdicts
            </h2>
            <span className="text-xs tabular-nums text-zinc-500">
              {filtered.length === 0 ? "0" : `${start + 1}–${Math.min(start + EVAL_PAGE_SIZE, filtered.length)}`} of {filtered.length}
            </span>
          </div>
          <div className="inline-flex rounded-md border border-zinc-200 p-0.5 dark:border-zinc-700" role="group" aria-label="Filter verdicts">
            {(["ALL", "PASS", "WARN", "FAIL"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => {
                  setFilter(f);
                  setPage(0);
                }}
                className={`min-h-8 rounded px-3 text-xs font-medium transition-colors ${
                  filter === f
                    ? "bg-emerald-600 text-white"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[60dvh] overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-white dark:bg-zinc-900">
              <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th scope="col" className="py-2 pr-4">Case ID</th>
                <th scope="col" className="py-2 pr-4">Campaign</th>
                <th scope="col" className="py-2 pr-4">Verdict</th>
                <th scope="col" className="py-2 pr-4 text-right">Score</th>
                <th scope="col" className="py-2">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {pageRows.map((v) => (
                <tr key={v.case_id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                  <td className="py-2 pr-4 font-mono">
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => onSelectCase(v.case_id)}
                      className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {v.case_id}
                    </motion.button>
                  </td>
                  <td className="py-2 pr-4 font-mono text-zinc-600 dark:text-zinc-400">{v.campaign_id}</td>
                  <td className="py-2 pr-4">
                    <StatusBadge status={v.verdict} />
                  </td>
                  <td className="py-2 pr-4 text-right font-semibold tabular-nums">{v.score.toFixed(1)}%</td>
                  <td className="py-2 text-zinc-600 dark:text-zinc-400">{v.summary}</td>
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-500">
                    No evaluation verdicts match this filter yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > EVAL_PAGE_SIZE && (
          <div className="mt-3 flex items-center justify-end gap-2 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex min-h-8 items-center gap-1 rounded border border-zinc-200 px-2.5 disabled:opacity-40 dark:border-zinc-700"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Prev
            </button>
            <button
              type="button"
              disabled={start + EVAL_PAGE_SIZE >= filtered.length}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex min-h-8 items-center gap-1 rounded border border-zinc-200 px-2.5 disabled:opacity-40 dark:border-zinc-700"
            >
              Next
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
