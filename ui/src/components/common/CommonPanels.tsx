import { AlertTriangle, CheckCircle2, FileText, Info, Search, ShieldCheck, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../ui/Button";
import { cn } from "../../utils/format";

export function SectionGuide({
  summary,
  tip,
}: {
  summary: string;
  tip?: string;
}) {
  return (
    <div className="flex flex-wrap items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs text-[#475569]">
      <Info className="mt-0.5 size-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
      <div className="min-w-0 flex-1 leading-relaxed">
        <span className="font-medium text-[#0F172A]">{summary}</span>
        {tip && <span className="ml-1.5 text-[#64748B]">· {tip}</span>}
      </div>
    </div>
  );
}

export function SubTabBar<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; hint?: string }>;
  active: T;
  onChange: (id: T) => void;
}) {
  const activeTab = tabs.find((t) => t.id === active);
  return (
    <div className="space-y-2.5">
      <div
        role="tablist"
        className="inline-flex flex-wrap gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.id)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors duration-150",
                isActive
                  ? "bg-[#2563EB] text-white"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {activeTab?.hint && <SectionGuide summary={activeTab.hint} />}
    </div>
  );
}

export function BudgetProgressBar({
  allocated,
  total,
  labelLeft,
  labelRight,
}: {
  allocated: number;
  total: number;
  labelLeft?: string;
  labelRight?: string;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((allocated / total) * 100)) : 0;
  return (
    <div>
      {(labelLeft || labelRight) && (
        <div className="mb-1.5 flex items-center justify-between text-xs text-[#64748B]">
          <span>{labelLeft}</span>
          <span className="font-medium tabular-nums text-[#0F172A]">{labelRight}</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
        <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ConstraintIndicator({
  label,
  passed,
}: {
  label: string;
  passed: boolean | null;
}) {
  if (passed === true) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (passed === false) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2626]">
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C2410C]">
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function WarningPanel({
  title,
  items,
  tone = "warning",
}: {
  title: string;
  items: string[];
  tone?: "warning" | "danger";
}) {
  if (items.length === 0) return null;
  const styles =
    tone === "danger"
      ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
      : "border-[#FED7AA] bg-[#FFF7ED] text-[#9A3412]";
  return (
    <div className={cn("rounded-xl border p-4 text-xs", styles)}>
      <div className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        <span>{title}</span>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {items.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function EvidencePanel({
  title = "Retrieved Evidence & Citations",
  refs,
  notes,
}: {
  title?: string;
  refs: string[];
  notes?: string[];
}) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
        <ShieldCheck className="size-4 text-[#2563EB]" aria-hidden="true" />
        <span>{title}</span>
      </div>
      {notes && notes.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-[#475569]">
          {notes.map((n, i) => (
            <li key={i} className="flex items-start gap-2">
              <FileText className="mt-0.5 size-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
              <span>{n}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {refs.map((r) => (
          <span
            key={r}
            className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[11px] text-[#334155]"
          >
            {r}
          </span>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white px-6 py-12 text-center">
      <p className="text-sm font-semibold text-[#0F172A]">{title}</p>
      <p className="mt-1 max-w-md text-xs text-[#64748B]">{description}</p>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function SearchFilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search…",
  children,
  onClear,
  hasActiveFilters,
}: {
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  children?: ReactNode;
  onClear?: () => void;
  hasActiveFilters?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <label className="relative flex-1 min-w-[220px] max-w-sm">
        <span className="sr-only">{searchPlaceholder}</span>
        <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-[#64748B]" aria-hidden="true" />
        <input
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#64748B]"
        />
      </label>
      {children}
      {hasActiveFilters && onClear && (
        <Button variant="ghost" size="sm" onClick={onClear}>
          <X className="size-3.5" aria-hidden="true" />
          Clear Filters
        </Button>
      )}
    </div>
  );
}
