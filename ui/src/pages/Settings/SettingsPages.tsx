import { BookOpen, Building2, CheckCircle2, Sliders, User } from "lucide-react";
import { useEffect, useState } from "react";
import { SectionGuide } from "../../components/common/CommonPanels";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { API_CONFIG } from "../../services/api";

const CORE_RULES = [
  {
    title: "Optimize Real Outcomes",
    body: "High clicks never justify budget without fulfilled orders or qualified downloads.",
  },
  {
    title: "Protect Secondary Limits",
    body: "Guardrails such as Return Rate <= 8% are hard caps that block unsafe scaling.",
  },
  {
    title: "Hold Unsettled Reserves",
    body: "Delayed or incomplete cohorts receive bounded tests or remain unallocated until settled.",
  },
  {
    title: "Separate Fact from Hypothesis",
    body: "Observed telemetry is listed separately from creative edit ideas until tested.",
  },
];

export function SettingsPage() {
  const { workspace, setWorkspace, guardrailSettings, setGuardrailSettings, clients } =
    useAgencyStore();
  const [wsInput, setWsInput] = useState(workspace);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    setWsInput(workspace);
  }, [workspace]);

  function handleSave() {
    if (wsInput.trim()) {
      setWorkspace(wsInput.trim());
    }
    setSavedMsg("Workspace and guardrail preferences updated.");
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
          Settings &amp; Guide
        </h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Workspace preferences, budget safety rules, user profile, and core decision principles.
        </p>
      </div>

      <SectionGuide
        summary="Configure agency-wide safety guardrails or review the four core rules behind every budget plan."
      />

      {savedMsg && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs font-medium text-[#15803D]">
          {savedMsg}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2 className="size-4 text-[#2563EB]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#0F172A]">Workspace &amp; Account</h2>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8]">
                SC
              </div>
              <div className="text-xs">
                <div className="font-semibold text-[#0F172A]">Sarah Chen · VP Analytics</div>
                <div className="text-[#64748B]">Overseeing {clients.length} client accounts</div>
              </div>
            </div>

            <label className="block text-xs font-medium text-[#0F172A]">
              Active Workspace Name
              <input
                type="text"
                value={wsInput}
                onChange={(e) => setWsInput(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
              />
            </label>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
              Data Mode: <strong className="text-[#0F172A]">{API_CONFIG.mode}</strong> · API Path:{" "}
              <span className="font-mono">{API_CONFIG.baseUrl}</span>
            </div>

            <Button variant="primary" size="sm" onClick={handleSave}>
              Save Preferences
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sliders className="size-4 text-[#2563EB]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#0F172A]">Budget Guardrail Toggles</h2>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={guardrailSettings.strictGuardrails}
                onChange={(e) =>
                  setGuardrailSettings({
                    ...guardrailSettings,
                    strictGuardrails: e.target.checked,
                  })
                }
                className="mt-0.5 size-4 rounded border-[#CBD5E1]"
              />
              <span>
                <strong className="block text-[#0F172A]">Enforce Hard Secondary Limits</strong>
                <span className="text-[#64748B]">
                  Block scaling proposals whenever return rate, CPA, or download cost breaches the client limit.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={guardrailSettings.holdDelayed}
                onChange={(e) =>
                  setGuardrailSettings({ ...guardrailSettings, holdDelayed: e.target.checked })
                }
                className="mt-0.5 size-4 rounded border-[#CBD5E1]"
              />
              <span>
                <strong className="block text-[#0F172A]">Hold Reserve for Delayed Markets</strong>
                <span className="text-[#64748B]">
                  Leave unsupported spend unallocated until regional attribution settles.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={guardrailSettings.requireApproval}
                onChange={(e) =>
                  setGuardrailSettings({
                    ...guardrailSettings,
                    requireApproval: e.target.checked,
                  })
                }
                className="mt-0.5 size-4 rounded border-[#CBD5E1]"
              />
              <span>
                <strong className="block text-[#0F172A]">Require Manager Approval Before Export</strong>
                <span className="text-[#64748B]">
                  Track explicit approval/rejection sign-off inside the Budget Plan log.
                </span>
              </span>
            </label>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 text-[#2563EB]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#0F172A]">How CampaignOS Decides</h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Quick summary of the four rules applied across every recommendation and QA check.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {CORE_RULES.map((rule) => (
            <div
              key={rule.title}
              className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#15803D]" aria-hidden="true" />
              <div>
                <div className="font-semibold text-[#0F172A]">{rule.title}</div>
                <p className="mt-0.5 text-[#475569]">{rule.body}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-xs text-[#64748B]">
        <User className="size-3.5" aria-hidden="true" />
        <span>
          Support contact: <strong className="text-[#0F172A]">analytics-ops@campaignos.local</strong>
        </span>
      </div>
    </div>
  );
}
