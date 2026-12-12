import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { BarChart3, Building2, FileSearch, ShieldCheck } from "lucide-react";
import { api } from "./lib/api";
import type { ClientSummary, EvaluationSummary, OverviewData } from "./types";
import { OverviewPanel } from "./components/OverviewPanel";
import { ClientsPanel } from "./components/ClientsPanel";
import { CaseExplorerPanel } from "./components/CaseExplorerPanel";
import { EvaluatorPanel } from "./components/EvaluatorPanel";

type TabKey = "overview" | "clients" | "cases" | "evaluator";

export function App() {
  const [tab, setTab] = useState<TabKey>("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [evaluation, setEvaluation] = useState<EvaluationSummary | null>(null);
  const [provider, setProvider] = useState<string>("loading");
  const [selectedCampaign, setSelectedCampaign] = useState<string>("");
  const [selectedCase, setSelectedCase] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.health(), api.overview(), api.clients(), api.evaluation()])
      .then(([h, ov, cl, ev]) => {
        setProvider(h.active_provider);
        setOverview(ov);
        setClients(cl.clients);
        setEvaluation(ev);
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  function openCase(caseId: string) {
    setSelectedCase(caseId);
    setTab("cases");
  }

  function openClientCases(campaignId: string) {
    setSelectedCampaign(campaignId);
    setSelectedCase("");
    setTab("cases");
  }

  const navItems: Array<{ key: TabKey; label: string; icon: typeof BarChart3 }> = [
    { key: "overview", label: "Overview", icon: BarChart3 },
    { key: "clients", label: "30 Clients", icon: Building2 },
    { key: "cases", label: "Case Explorer", icon: FileSearch },
    { key: "evaluator", label: "Evaluator", icon: ShieldCheck },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/95 backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-balance text-zinc-900 dark:text-zinc-50">
                Orchestrate · Marketing Budget Intelligence
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Evidence-driven allocation across 30 client campaigns · Provider:{" "}
                <span className="font-mono text-emerald-700 dark:text-emerald-400">{provider}</span>
              </p>
            </div>

            <nav className="flex flex-wrap items-center gap-1" aria-label="Primary views">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <motion.button
                    key={item.key}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => setTab(item.key)}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </motion.button>
                );
              })}
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {error && (
            <div
              role="alert"
              className="mb-6 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
            >
              Failed to connect to backend API: {error}. Start FastAPI on port 8000 (`uvicorn api.server:app --port 8000`).
            </div>
          )}

          <AnimatePresence initial={false} mode="wait">
            {!overview && !error && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5" role="status" aria-label="Loading dashboard">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-28 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
                  />
                ))}
              </div>
            )}

            {tab === "overview" && overview && (
              <motion.div
                key="overview"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
              >
                <OverviewPanel data={overview} onSelectCase={openCase} />
              </motion.div>
            )}

            {tab === "clients" && (
              <motion.div
                key="clients"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
              >
                <ClientsPanel clients={clients} onSelectClient={openClientCases} />
              </motion.div>
            )}

            {tab === "cases" && (
              <motion.div
                key="cases"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
              >
                <CaseExplorerPanel
                  clients={clients}
                  initialCampaignId={selectedCampaign}
                  initialCaseId={selectedCase}
                />
              </motion.div>
            )}

            {tab === "evaluator" && evaluation && (
              <motion.div
                key="evaluator"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
              >
                <EvaluatorPanel data={evaluation} onSelectCase={openCase} />
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </MotionConfig>
  );
}
export default App;
