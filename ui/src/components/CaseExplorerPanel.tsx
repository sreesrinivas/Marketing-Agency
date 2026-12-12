import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Play, Search, Sparkles, Video, Image as ImageIcon, FileCheck2, ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "../lib/api";
import { formatPct, formatUsd } from "../lib/utils";
import type { CaseDetailResponse, CaseListItem, ClientSummary } from "../types";
import { StatusBadge } from "./StatusBadge";

interface CaseExplorerPanelProps {
  clients: ClientSummary[];
  initialCampaignId?: string;
  initialCaseId?: string;
}

const PAGE_SIZE = 50;

export function CaseExplorerPanel({
  clients,
  initialCampaignId = "",
  initialCaseId = "",
}: CaseExplorerPanelProps) {
  const [dataset, setDataset] = useState<"scored" | "sample">("scored");
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const [objective, setObjective] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [selectedId, setSelectedId] = useState(initialCaseId);
  const [detail, setDetail] = useState<CaseDetailResponse | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [runningCase, setRunningCase] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCampaignId) {
      setCampaignId(initialCampaignId);
      setOffset(0);
    }
  }, [initialCampaignId]);

  useEffect(() => {
    if (initialCaseId) setSelectedId(initialCaseId);
  }, [initialCaseId]);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    setActionError(null);
    api
      .cases({
        dataset,
        campaign_id: campaignId || undefined,
        objective: objective || undefined,
        q: search || undefined,
        offset,
        limit: PAGE_SIZE,
      })
      .then((res) => {
        if (!active) return;
        setCases(res.items);
        setTotal(res.total);
        if (res.items.length > 0 && !res.items.some((i) => i.case_id === selectedId)) {
          setSelectedId(res.items[0].case_id);
        } else if (res.items.length === 0) {
          setSelectedId("");
          setDetail(null);
        }
      })
      .catch((err) => {
        if (active) setActionError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [dataset, campaignId, objective, search, offset]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setLoadingDetail(true);
    setActionError(null);
    api
      .caseDetail(selectedId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) setActionError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  async function handleRunCase() {
    if (!selectedId || runningCase) return;
    setRunningCase(true);
    setActionError(null);
    try {
      await api.runCase(selectedId, false);
      const updated = await api.caseDetail(selectedId);
      setDetail(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningCase(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <aside className="space-y-3 lg:col-span-4">
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between gap-2">
            <div
              className="inline-flex rounded-md border border-zinc-200 p-0.5 dark:border-zinc-700"
              role="tablist"
              aria-label="Request dataset selector"
            >
              {(["scored", "sample"] as const).map((ds) => (
                <button
                  key={ds}
                  type="button"
                  role="tab"
                  aria-selected={dataset === ds}
                  onClick={() => {
                    setDataset(ds);
                    setOffset(0);
                    setSelectedId("");
                  }}
                  className={`min-h-8 rounded px-2.5 text-xs font-medium capitalize transition-colors ${
                    dataset === ds
                      ? "bg-emerald-600 text-white"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  }`}
                >
                  {ds} ({ds === "scored" ? "500" : "37"})
                </button>
              ))}
            </div>
            <span className="text-xs tabular-nums text-zinc-500">
              {total === 0 ? "0" : `${offset + 1}–${Math.min(offset + PAGE_SIZE, total)}`} of {total}
            </span>
          </div>

          <div className="mt-3 space-y-2">
            <label className="relative block">
              <span className="sr-only">Search requests</span>
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-zinc-400" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setOffset(0);
                }}
                placeholder="Search case ID, brand, or question…"
                className="h-9 w-full rounded-md border border-zinc-200 bg-zinc-50 pl-8 pr-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filter by client campaign"
                value={campaignId}
                onChange={(e) => {
                  setCampaignId(e.target.value);
                  setOffset(0);
                }}
                className="h-9 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="">All 30 clients</option>
                {clients.map((c) => (
                  <option key={c.campaign_id} value={c.campaign_id}>
                    {c.brand} ({c.campaign_id})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by objective"
                value={objective}
                onChange={(e) => {
                  setObjective(e.target.value);
                  setOffset(0);
                }}
                className="h-9 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="">All objectives</option>
                <option value="cost_per_outcome">cost_per_outcome</option>
                <option value="max_confirmed_outcomes">max_confirmed_outcomes</option>
                <option value="net_value">net_value</option>
              </select>
            </div>
          </div>

          {total > PAGE_SIZE && (
            <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-xs dark:border-zinc-800">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                className="inline-flex min-h-8 items-center gap-1 rounded border border-zinc-200 px-2 disabled:opacity-40 dark:border-zinc-700"
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Prev
              </button>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
                className="inline-flex min-h-8 items-center gap-1 rounded border border-zinc-200 px-2 disabled:opacity-40 dark:border-zinc-700"
              >
                Next
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="max-h-[64dvh] space-y-1.5 overflow-y-auto overscroll-contain pr-1">
          {loadingList && cases.length === 0 && (
            <div className="rounded-lg border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
              Loading requests…
            </div>
          )}
          {cases.map((c) => {
            const active = c.case_id === selectedId;
            return (
              <button
                key={c.case_id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedId(c.case_id)}
                className={`w-full rounded-lg border p-3 text-left transition-colors duration-150 ${
                  active
                    ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30"
                    : "border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {c.case_id} · {c.brand}
                  </span>
                  <StatusBadge status={c.verdict} />
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">{c.question}</p>
                <div className="mt-2 flex items-center justify-between text-[11px] tabular-nums text-zinc-500">
                  <span>Cutoff {c.as_of}</span>
                  <span>
                    {formatUsd(c.allocated_usd)} / {formatUsd(c.budget_usd)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      <section className="lg:col-span-8">
        {actionError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {actionError}
          </div>
        )}

        <AnimatePresence initial={false} mode="wait">
          {detail ? (
            <motion.div
              key={detail.request.case_id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              className="space-y-5"
            >
              <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {detail.request.case_id}
                      </span>
                      <span className="text-xs text-zinc-400">·</span>
                      <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                        {detail.brief?.title || detail.request.campaign_id}
                      </span>
                      {detail.verdict && <StatusBadge status={detail.verdict.verdict} />}
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-balance text-zinc-900 dark:text-zinc-50">
                      {detail.request.question}
                    </h2>
                  </div>

                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    aria-busy={runningCase}
                    aria-disabled={runningCase}
                    onClick={handleRunCase}
                    className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Play className="size-3.5" aria-hidden="true" />
                    <span>{runningCase ? "Running Agent…" : "Run Case Agent"}</span>
                  </motion.button>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 text-xs sm:grid-cols-4 dark:border-zinc-800">
                  <div>
                    <dt className="text-zinc-500">Evidence Cutoff (as_of)</dt>
                    <dd className="mt-0.5 font-mono font-medium tabular-nums">{detail.request.as_of}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Decision Deadline</dt>
                    <dd className="mt-0.5 font-mono font-medium tabular-nums">{detail.request.decision_deadline}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Objective</dt>
                    <dd className="mt-0.5 font-mono font-medium">{detail.request.objective}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Secondary Guardrail</dt>
                    <dd className="mt-0.5 font-mono font-medium tabular-nums">
                      {detail.request.secondary_metric} {detail.request.secondary_operator}{" "}
                      {detail.request.secondary_limit_pct}%
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    <Sparkles className="size-4 text-emerald-600" aria-hidden="true" />
                    <span>Budget Allocation & Rationale</span>
                  </h3>
                  <span className="font-mono text-xs text-zinc-500">
                    mode: {detail.trace?.mode ?? "not-run"}
                  </span>
                </div>

                <p className="mt-2 max-w-[65ch] text-sm text-pretty text-zinc-700 dark:text-zinc-300">
                  {detail.plan.rationale}
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {detail.plan.allocations.map((a) => (
                    <div
                      key={`${a.ad_variant_id}-${a.scope.scope_id}`}
                      className="rounded-md border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                    >
                      <div className="font-mono text-xs text-emerald-800 dark:text-emerald-300">
                        {a.ad_variant_id} · {a.scope.scope_id}
                      </div>
                      <div className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                        {formatUsd(a.allocation_usd)}
                      </div>
                    </div>
                  ))}
                  <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                    <div className="text-xs font-medium text-zinc-500">Unallocated Reserve</div>
                    <div className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                      {formatUsd(detail.plan.unallocated_budget_usd)}
                    </div>
                    <div className="mt-0.5 text-[11px] tabular-nums text-zinc-500">
                      Request budget: {formatUsd(detail.request.budget_usd)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                  Ad & Scope Performance Cohorts (Filtered ≤ {detail.request.as_of})
                </h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                        <th scope="col" className="py-2 pr-3">Ad</th>
                        <th scope="col" className="py-2 pr-3">Scope</th>
                        <th scope="col" className="py-2 pr-3 text-right">Spend</th>
                        <th scope="col" className="py-2 pr-3 text-right">Outcomes</th>
                        <th scope="col" className="py-2 pr-3 text-right">Primary ({detail.request.objective})</th>
                        <th scope="col" className="py-2 pr-3 text-right">Secondary</th>
                        <th scope="col" className="py-2">Limit Check</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {detail.plan.decision_metrics.map((m) => (
                        <tr key={`${m.ad_variant_id}-${m.scope.scope_id}`}>
                          <td className="py-2 pr-3 font-mono font-medium">{m.ad_variant_id}</td>
                          <td className="py-2 pr-3 font-mono text-zinc-600 dark:text-zinc-400">{m.scope.scope_id}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{formatUsd(m.spend_usd)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {m.qualifying_outcomes ?? (m.primary.status === "unavailable" ? "Unavailable" : "Pending")}
                          </td>
                          <td className="py-2 pr-3 text-right font-semibold tabular-nums">
                            {m.primary.value !== null
                              ? m.primary.unit === "USD"
                                ? formatUsd(m.primary.value)
                                : m.primary.value
                              : m.primary.status}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {m.secondary.value !== null
                              ? formatPct(m.secondary.value)
                              : m.secondary.status === "unavailable"
                                ? "Unavailable"
                                : "Pending"}
                            {m.secondary.numerator !== undefined && m.secondary.denominator ? (
                              <span className="ml-1 text-[10px] text-zinc-400">
                                ({m.secondary.numerator}/{m.secondary.denominator})
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2">
                            <StatusBadge
                              status={String(m.secondary.meets_limit)}
                              label={
                                m.secondary.meets_limit === true
                                  ? "Pass"
                                  : m.secondary.meets_limit === false
                                    ? "Fail"
                                    : m.secondary.status === "unavailable"
                                      ? "Unavailable"
                                      : "Pending"
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {detail.ads.length > 0 && (
                <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    Campaign & Peer Creative Assets
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                    {detail.ads.map((ad) => {
                      const urls = ad.media_urls && ad.media_urls.length > 0 ? ad.media_urls : ad.media_url ? [ad.media_url] : [];
                      const isVideo = urls.some((u) => u.toLowerCase().endsWith(".mp4"));
                      return (
                        <div
                          key={ad.ad_id}
                          className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-mono font-semibold">
                              {isVideo ? (
                                <Video className="size-3.5 text-emerald-600" aria-hidden="true" />
                              ) : (
                                <ImageIcon className="size-3.5 text-emerald-600" aria-hidden="true" />
                              )}
                              {ad.ad_id} · {ad.brand}
                            </span>
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] uppercase dark:bg-zinc-800">
                              {ad.ad_source}
                            </span>
                          </div>
                          {urls.length > 0 && (
                            <div className={`mt-2 grid gap-2 ${urls.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
                              {urls.map((mediaUrl, i) => {
                                const vid = mediaUrl.toLowerCase().endsWith(".mp4");
                                return (
                                  <div
                                    key={mediaUrl}
                                    className="aspect-video overflow-hidden rounded bg-zinc-100 ring-1 ring-black/10 dark:bg-zinc-950 dark:ring-white/10"
                                  >
                                    {vid ? (
                                      <video
                                        src={mediaUrl}
                                        controls
                                        muted
                                        preload="metadata"
                                        className="size-full object-contain"
                                      />
                                    ) : (
                                      <img
                                        src={mediaUrl}
                                        alt={`Creative asset ${i + 1} for ${ad.ad_id}`}
                                        loading="lazy"
                                        className="size-full object-cover"
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <p className="mt-2 text-xs text-pretty text-zinc-700 dark:text-zinc-300">
                            {ad.ad_copy}
                          </p>
                          <div className="mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            CTA: {ad.cta}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(detail.plan.comparisons.length > 0 || detail.plan.creative_recommendations.length > 0) && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      A/B Comparisons & Proposed Tests
                    </h3>
                    <div className="mt-3 space-y-3">
                      {detail.plan.comparisons.map((cp, idx) => (
                        <div key={idx} className="rounded-md border border-zinc-100 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold uppercase">{cp.status}</span>
                            {cp.fits_budget !== null && cp.fits_budget !== undefined && (
                              <StatusBadge
                                status={String(cp.fits_budget)}
                                label={cp.fits_budget ? "Fits Budget" : "Over Budget"}
                              />
                            )}
                          </div>
                          <p className="mt-1.5 text-zinc-700 dark:text-zinc-300">
                            {cp.finding || cp.decision_rule}
                          </p>
                          <div className="mt-1.5 text-[11px] text-zinc-500">
                            Arms: {cp.arms.join(" vs ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      Creative Recommendations
                    </h3>
                    <div className="mt-3 space-y-3">
                      {detail.plan.creative_recommendations.map((cr, idx) => (
                        <div key={idx} className="rounded-md border border-zinc-100 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
                          <div className="font-mono font-semibold">
                            {cr.ad_variant_id ?? "New Concept"} · {cr.element}
                            {cr.reference ? ` (${cr.reference})` : ""}
                          </div>
                          <p className="mt-1 text-zinc-700 dark:text-zinc-300">{cr.proposed_change}</p>
                          {cr.reason && <p className="mt-1 text-[11px] text-zinc-500">{cr.reason}</p>}
                        </div>
                      ))}
                      {detail.plan.creative_recommendations.length === 0 && (
                        <p className="text-xs text-zinc-500">No creative edit required for this request.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {detail.verdict && (
                <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                  <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    <FileCheck2 className="size-4 text-emerald-600" aria-hidden="true" />
                    <span>Automated Evaluator Audit ({detail.verdict.score}%)</span>
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {detail.verdict.checks.map((chk) => (
                      <div
                        key={chk.check_name}
                        className="flex items-start justify-between gap-2 rounded-md border border-zinc-100 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <div>
                          <div className="font-mono font-semibold">{chk.check_name}</div>
                          <div className="mt-0.5 text-zinc-500">{chk.detail}</div>
                        </div>
                        <StatusBadge status={chk.passed ? "PASS" : "FAIL"} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <div className="rounded-lg border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
              {loadingDetail ? "Loading case analysis…" : "Select a request from the left list to inspect evidence and recommendations."}
            </div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
