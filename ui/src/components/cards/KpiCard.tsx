import { TrendingDown, TrendingUp, Minus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../ui/Card";
import { cn } from "../../utils/format";

export interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  delta?: string;
  trend?: "up" | "down" | "neutral";
  trendTone?: "positive" | "negative" | "neutral";
  icon?: LucideIcon;
  onClick?: () => void;
}

export function KpiCard({
  title,
  value,
  subtitle,
  delta,
  trend = "neutral",
  trendTone = "neutral",
  icon: Icon,
  onClick,
}: KpiCardProps) {
  const toneColor =
    trendTone === "positive"
      ? "text-[#15803D]"
      : trendTone === "negative"
        ? "text-[#B91C1C]"
        : "text-[#64748B]";

  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;

  return (
    <Card
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "p-4 transition-colors duration-150",
        onClick && "cursor-pointer hover:border-[#CBD5E1] hover:bg-[#F8FAFC]/60 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#64748B]">{title}</span>
        {Icon && <Icon className="size-4 shrink-0 text-[#2563EB]" aria-hidden="true" />}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-[#0F172A]">
        {value}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {delta && (
          <span className={cn("inline-flex items-center gap-1 font-medium tabular-nums", toneColor)}>
            <TrendIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{delta}</span>
          </span>
        )}
        {subtitle && <span className="text-[#64748B]">{subtitle}</span>}
      </div>
    </Card>
  );
}
