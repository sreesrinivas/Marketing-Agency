import { Bell, Calendar, Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAgencyStore, type DateRangeKey } from "../../hooks/useAgencyStore";
import { GlobalSearch } from "../navigation/GlobalSearch";

export function TopBar({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const { dateRange, setDateRange, workspace, campaigns } = useAgencyStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const alerts = campaigns
    .filter(
      (c) =>
        c.secondaryMeetsLimit === false ||
        c.dataFreshness === "Delayed" ||
        c.dataFreshness === "Pending"
    )
    .slice(0, 4);

  useEffect(() => {
    if (!notifOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setNotifOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [notifOpen]);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 print:hidden">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] lg:hidden"
        >
          <Menu className="size-4" aria-hidden="true" />
        </button>
        <span className="hidden text-xs font-medium text-[#64748B] sm:inline">
          {workspace}
        </span>
      </div>

      <div className="flex flex-1 items-center justify-end gap-2.5 sm:gap-3">
        <GlobalSearch />

        <label className="hidden items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs md:inline-flex">
          <Calendar className="size-3.5 text-[#64748B]" aria-hidden="true" />
          <span className="sr-only">Date range</span>
          <select
            aria-label="Select date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as DateRangeKey)}
            className="bg-transparent font-medium text-[#0F172A] focus:outline-none"
          >
            <option value="7d">Last 7 days</option>
            <option value="14d">Last 14 days</option>
            <option value="30d">Last 30 days</option>
          </select>
        </label>

        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            className="relative inline-flex size-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <Bell className="size-4" aria-hidden="true" />
            {alerts.length > 0 && (
              <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-[#EA580C]" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 z-50 w-80 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-lg">
              <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-2">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Attention Alerts ({alerts.length})
                </span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="text-xs text-[#2563EB] hover:underline"
                >
                  Close
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {alerts.map((a) => (
                  <Link
                    key={a.id}
                    to={`/campaigns?selected=${a.id}`}
                    onClick={() => setNotifOpen(false)}
                    className="block rounded-lg border border-[#F1F5F9] p-2 text-xs hover:bg-[#F8FAFC]"
                  >
                    <div className="font-semibold text-[#0F172A]">
                      {a.clientName} · {a.id}
                    </div>
                    <div className="mt-0.5 text-[#64748B]">
                      {a.secondaryMeetsLimit === false
                        ? `Limit breach: ${a.secondaryMetricValue}% (limit ${a.secondaryOperator} ${a.secondaryLimitPct}%)`
                        : `${a.dataFreshness} data in ${a.market}`}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        <Link
          to="/settings"
          aria-label="Settings and user profile"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8]"
        >
          SC
        </Link>
      </div>
    </header>
  );
}
