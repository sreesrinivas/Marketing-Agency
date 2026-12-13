import { useState, type FormEvent } from "react";
import { Button } from "../ui/Button";
import { DialogModal } from "../ui/Dialog";
import type { Client, CurrencyCode, Experiment, PlatformName } from "../../types";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "primary",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  onConfirm: () => void;
}) {
  return (
    <DialogModal open={open} onOpenChange={onOpenChange} title={title} maxWidthClass="max-w-md">
      <p className="text-sm text-[#475569]">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          variant={tone === "danger" ? "danger" : "primary"}
          onClick={() => {
            onConfirm();
            onOpenChange(false);
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </DialogModal>
  );
}

export function AddClientDialog({
  open,
  onOpenChange,
  nextId,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nextId: string;
  onCreate: (client: Client) => void;
}) {
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("Retail & Apparel");
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [budget, setBudget] = useState("50000");
  const [objective, setObjective] = useState("Cost per fulfilled order");
  const [protectedMetric, setProtectedMetric] = useState("Return rate");
  const [limitPct, setLimitPct] = useState("8");
  const [error, setError] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Client name is required.");
      return;
    }
    const parsedBudget = Number(budget);
    const parsedLimit = Number(limitPct);
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      setError("Total budget must be a positive number.");
      return;
    }
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      setError("Secondary metric limit (%) must be a positive number.");
      return;
    }
    const newClient: Client = {
      id: nextId,
      name: name.trim(),
      industry,
      currency,
      totalBudget: parsedBudget,
      recommendedSpend: 0,
      unallocatedBudget: parsedBudget,
      primaryObjective: objective,
      protectedMetric: `${protectedMetric} <= ${parsedLimit}%`,
      secondaryLimitPct: parsedLimit,
      secondaryOperator: "<=",
      status: "Under Review",
      lastUpdated: "2026-12-12",
      applicableMetrics: ["fulfilledOrders", "returnRate", "conversions", "cpa", "revenue", "roas"],
      brief: {
        clientId: nextId,
        campaignObjectiveSummary: `Optimize ${objective.toLowerCase()} while protecting ${protectedMetric.toLowerCase()} <= ${parsedLimit}%.`,
        targetAudience: "Primary high-intent digital buyers",
        primaryMetricLabel: objective,
        primaryMetricType: "cost_per_fulfilled_order",
        protectedMetricLabel: protectedMetric,
        secondaryOperator: "<=",
        secondaryLimitPct: parsedLimit,
        eligiblePlatforms: ["Instagram", "Facebook"] as PlatformName[],
        eligibleMarkets: ["United States"],
        durationLabel: "Q4 2026 Onboarding Cycle",
        restrictions: [`Keep ${protectedMetric} <= ${parsedLimit}% across all funded placements.`],
      },
    };
    onCreate(newClient);
    setName("");
    setError("");
    onOpenChange(false);
  }

  return (
    <DialogModal
      open={open}
      onOpenChange={onOpenChange}
      title="Add New Client"
      description="Create a client brief with primary success criteria and secondary guardrail limits."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#0F172A]">
            Client Name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Horizon Footwear India"
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-[#0F172A]">
            Industry
            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-[#0F172A]">
            Currency
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            >
              <option value="USD">USD ($)</option>
              <option value="INR">INR (₹)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-[#0F172A]">
            Available Budget
            <input
              type="number"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm tabular-nums"
            />
          </label>
          <label className="block text-xs font-medium text-[#0F172A]">
            Primary Objective
            <input
              type="text"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-[#0F172A]">
            Protected Metric
            <input
              type="text"
              value={protectedMetric}
              onChange={(e) => setProtectedMetric(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-[#0F172A]">
            Max Limit (%)
            <input
              type="number"
              value={limitPct}
              onChange={(e) => setLimitPct(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm tabular-nums"
            />
          </label>
        </div>
        {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Create Client
          </Button>
        </div>
      </form>
    </DialogModal>
  );
}

export function CreateExperimentDialog({
  open,
  onOpenChange,
  clients,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: Client[];
  onCreate: (exp: Experiment) => void;
}) {
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState(clients[0]?.id ?? "CL-001");
  const [hypothesis, setHypothesis] = useState("");
  const [controlVariant, setControlVariant] = useState("Current Rollout Creative");
  const [testVariant, setTestVariant] = useState("Revised Opening Cue");
  const [testBudget, setTestBudget] = useState("10000");
  const [error, setError] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !hypothesis.trim()) {
      setError("Experiment name and hypothesis are required.");
      return;
    }
    const parsedTestBudget = Number(testBudget);
    if (!Number.isFinite(parsedTestBudget) || parsedTestBudget <= 0) {
      setError("Test budget must be a positive number.");
      return;
    }
    const client = clients.find((c) => c.id === clientId) ?? clients[0];
    const exp: Experiment = {
      id: `EXP-${Date.now().toString().slice(-4)}`,
      name: name.trim(),
      clientId: client.id,
      clientName: client.name,
      campaignId: "CMP-101",
      campaignName: `${client.name.split(" ")[0]} · Controlled Test`,
      hypothesis: hypothesis.trim(),
      controlVariant,
      testVariant,
      heldFixed: [client.brief.eligibleMarkets[0] ?? "Target Market", "Audience", "CTA", "Arm Spend"],
      primarySuccessMetric: client.primaryObjective,
      protectedMetric: client.protectedMetric,
      testBudget: parsedTestBudget,
      budgetSpent: 0,
      status: "Proposed",
      evaluationResult: "Pending",
      conclusion: "Proposed A/B design awaiting kickoff.",
      createdAt: "2026-12-12",
      dailySeries: [
        { day: "Day 1", controlCpa: 10, testCpa: 10, controlConv: 0, testConv: 0 },
      ],
    };
    onCreate(exp);
    setName("");
    setHypothesis("");
    setError("");
    onOpenChange(false);
  }

  return (
    <DialogModal
      open={open}
      onOpenChange={onOpenChange}
      title="Create Controlled Experiment"
      description="Define a single isolated change, held-fixed controls, and protected metric criteria."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-xs font-medium text-[#0F172A]">
          Experiment Name
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Headline Price Clarity Test"
            className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-[#0F172A]">
            Client
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[#0F172A]">
            Test Budget
            <input
              type="number"
              value={testBudget}
              onChange={(e) => setTestBudget(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm tabular-nums"
            />
          </label>
        </div>
        <label className="block text-xs font-medium text-[#0F172A]">
          Hypothesis
          <textarea
            rows={2}
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            placeholder="State what will change, what stays fixed, and the expected outcome…"
            className="mt-1 w-full rounded-lg border border-[#CBD5E1] p-2.5 text-sm"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-[#0F172A]">
            Control Variant
            <input
              type="text"
              value={controlVariant}
              onChange={(e) => setControlVariant(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-[#0F172A]">
            Test Variant
            <input
              type="text"
              value={testVariant}
              onChange={(e) => setTestVariant(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
        </div>
        {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Create Experiment
          </Button>
        </div>
      </form>
    </DialogModal>
  );
}
