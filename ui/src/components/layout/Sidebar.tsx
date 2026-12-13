import {
  BarChart3,
  Building2,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Wallet,
  X as XIcon,
} from "lucide-react";
import { useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { cn } from "../../utils/format";

export const MAIN_NAV = [
  {
    to: "/",
    label: "Overview",
    end: true,
    matchPaths: ["/"],
    icon: LayoutDashboard,
  },
  {
    to: "/clients",
    label: "Clients & Ads",
    matchPaths: ["/clients", "/campaigns", "/creatives", "/markets"],
    icon: Building2,
  },
  {
    to: "/budget-allocation",
    label: "Budget Plan",
    matchPaths: ["/budget-allocation"],
    icon: Wallet,
  },
  {
    to: "/performance",
    label: "Analytics & Tests",
    matchPaths: ["/performance", "/experiments"],
    icon: BarChart3,
  },
  {
    to: "/evaluator",
    label: "QA & Reports",
    matchPaths: ["/evaluator", "/reports"],
    icon: ShieldCheck,
  },
];

export const BOTTOM_NAV = [
  {
    to: "/settings",
    label: "Settings & Guide",
    matchPaths: ["/settings", "/help", "/profile"],
    icon: Settings,
  },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCloseMobile();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  function isRouteActive(matchPaths: string[], end?: boolean) {
    if (end) return pathname === "/";
    return matchPaths.some((p) => p !== "/" && pathname.startsWith(p));
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3.5">
          {!collapsed ? (
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-7 items-center justify-center rounded-lg bg-[#2563EB] text-xs font-bold text-white">
                  CO
                </span>
                <span className="truncate text-sm font-bold tracking-tight text-[#0F172A]">
                  CampaignOS
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                Budget Decision Workspace
              </p>
            </div>
          ) : (
            <span className="mx-auto inline-flex size-7 items-center justify-center rounded-lg bg-[#2563EB] text-xs font-bold text-white">
              CO
            </span>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] lg:inline-flex"
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] lg:hidden"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <nav className="space-y-1 px-2.5 py-3" aria-label="Primary navigation">
          {MAIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.matchPaths, item.end);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors duration-150",
                  collapsed && "justify-center px-2",
                  active
                    ? "bg-[#EFF6FF] text-[#2563EB]"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#E2E8F0] px-2.5 py-3">
        <nav className="space-y-1" aria-label="Workspace settings navigation">
          {BOTTOM_NAV.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.matchPaths);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors duration-150",
                  collapsed && "justify-center px-2",
                  active
                    ? "bg-[#EFF6FF] text-[#2563EB]"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          "hidden shrink-0 border-r border-[#E2E8F0] bg-white transition-[width] duration-200 lg:block",
          collapsed ? "w-16" : "w-56"
        )}
      >
        <div className="sticky top-0 h-dvh">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div className="fixed inset-0 bg-[#0F172A]/35" onClick={onCloseMobile} />
          <div className="relative z-10 h-full w-64 border-r border-[#E2E8F0] bg-white">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
