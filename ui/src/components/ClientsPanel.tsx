import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { motion } from "motion/react";
import { formatUsd } from "../lib/utils";
import type { ClientSummary } from "../types";

interface ClientsPanelProps {
  clients: ClientSummary[];
  onSelectClient: (campaignId: string) => void;
}

export function ClientsPanel({ clients, onSelectClient }: ClientsPanelProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.brand.toLowerCase().includes(q) ||
        c.campaign_id.toLowerCase().includes(q) ||
        c.primary_metric_desc.toLowerCase().includes(q)
    );
  }, [clients, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-balance text-zinc-900 dark:text-zinc-50">
            30 Client Campaigns
          </h2>
          <p className="text-xs text-pretty text-zinc-500 dark:text-zinc-400">
            Select any client to filter its scored requests, creatives, and budget plans.
          </p>
        </div>
        <label className="relative flex items-center">
          <span className="sr-only">Search clients</span>
          <Search className="pointer-events-none absolute left-3 size-4 text-zinc-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by brand or metric…"
            className="h-10 w-64 rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((c) => (
          <motion.button
            key={c.campaign_id}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => onSelectClient(c.campaign_id)}
            className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-4 text-left transition-colors duration-150 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800/60"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                  {c.campaign_id}
                </span>
                <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs font-medium tabular-nums text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {c.scored_case_count} cases
                </span>
              </div>
              <h3 className="mt-1.5 text-base font-semibold text-zinc-900 dark:text-zinc-50">
                {c.brand}
              </h3>
              <p className="mt-1 line-clamp-2 text-xs text-pretty text-zinc-600 dark:text-zinc-400">
                {c.primary_metric_desc || c.title}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
              <div>
                <div className="text-zinc-500 dark:text-zinc-400">Allocated</div>
                <div className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatUsd(c.allocated_usd)}
                </div>
              </div>
              <div>
                <div className="text-zinc-500 dark:text-zinc-400">Unallocated</div>
                <div className="font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                  {formatUsd(c.unallocated_usd)}
                </div>
              </div>
              <div>
                <div className="text-zinc-500 dark:text-zinc-400">Creatives</div>
                <div className="font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                  {c.campaign_ads_count} + {c.peer_ads_count} peer
                </div>
              </div>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
