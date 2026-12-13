import { AlertTriangle, CheckCircle2, Clock, PauseCircle, ShieldAlert, XCircle } from "lucide-react";
import { cn } from "../../utils/format";

type BadgeTone = "success" | "warning" | "danger" | "info" | "neutral";

const TONE_MAP: Record<string, BadgeTone> = {
  active: "success",
  approved: "success",
  confirmed: "success",
  pass: "success",
  winner: "success",
  fund: "success",
  "increase budget": "success",
  completed: "info",
  running: "info",
  maintain: "info",
  testing: "warning",
  test: "warning",
  "under review": "warning",
  "pending review": "warning",
  pending: "warning",
  delayed: "warning",
  "partial window": "warning",
  reduce: "warning",
  "at risk": "danger",
  blocked: "danger",
  fail: "danger",
  "failed guardrail": "danger",
  rejected: "danger",
  paused: "neutral",
  pause: "danger",
  proposed: "neutral",
  unallocated: "neutral",
  inconclusive: "neutral",
};

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  warning: "border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]",
  danger: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  info: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
  neutral: "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const key = status.trim().toLowerCase();
  const tone = TONE_MAP[key] ?? "neutral";
  const Icon =
    tone === "success"
      ? CheckCircle2
      : tone === "danger"
        ? key === "pause" || key === "blocked"
          ? ShieldAlert
          : XCircle
        : tone === "warning"
          ? key === "delayed" || key === "pending" || key === "pending review"
            ? Clock
            : AlertTriangle
          : PauseCircle;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
        className
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
