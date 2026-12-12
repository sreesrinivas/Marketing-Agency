import { AlertTriangle, CheckCircle2, Clock, XCircle } from "lucide-react";
import { cn } from "../lib/utils";

interface StatusBadgeProps {
  status: "PASS" | "WARN" | "FAIL" | "PENDING" | "true" | "false" | "null" | string;
  label?: string;
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const norm = status.toUpperCase();
  if (norm === "PASS" || norm === "TRUE" || norm === "CONFIRMED") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
          "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
        )}
      >
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{label ?? status}</span>
      </span>
    );
  }
  if (norm === "FAIL" || norm === "FALSE") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
          "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
        )}
      >
        <XCircle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{label ?? status}</span>
      </span>
    );
  }
  if (norm === "WARN") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
          "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300"
        )}
      >
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{label ?? status}</span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
        "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
      )}
    >
      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label ?? status}</span>
    </span>
  );
}
