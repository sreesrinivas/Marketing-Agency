import { Film, Image as ImageIcon, Layers, MessageSquareText, PlayCircle } from "lucide-react";
import type { CreativeVariant } from "../../types";
import { StatusBadge } from "../common/StatusBadge";
import { Card } from "../ui/Card";

export function CreativeVisualFrame({
  creative,
  large = false,
}: {
  creative: CreativeVariant;
  large?: boolean;
}) {
  const FormatIcon =
    creative.format === "Video"
      ? Film
      : creative.format === "Carousel"
        ? Layers
        : creative.format === "Text"
          ? MessageSquareText
          : ImageIcon;

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-lg border border-[#E2E8F0] p-4 ${
        large ? "aspect-video" : "aspect-[16/10]"
      }`}
      style={{ backgroundColor: creative.previewColor }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded bg-white/95 px-2 py-0.5 text-[11px] font-medium text-[#0F172A] shadow-xs">
          <FormatIcon className="size-3.5 text-[#2563EB]" aria-hidden="true" />
          {creative.format} · {creative.aspectLabel}
        </span>
        {creative.durationSec && (
          <span className="inline-flex items-center gap-1 rounded bg-[#0F172A]/85 px-2 py-0.5 font-mono text-[11px] text-white">
            <PlayCircle className="size-3" aria-hidden="true" />
            00:{String(creative.durationSec).padStart(2, "0")}
          </span>
        )}
      </div>

      <div className="my-auto py-2">
        <div className="text-[11px] font-medium uppercase tracking-wide text-[#475569]">
          {creative.clientName} · {creative.platform}
        </div>
        <p className={`mt-1 font-semibold leading-snug text-[#0F172A] ${large ? "text-base" : "line-clamp-2 text-sm"}`}>
          {creative.headline}
        </p>
        <p className="mt-1 line-clamp-1 text-xs text-[#334155]">{creative.visualTag}</p>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono text-[#475569]">{creative.id} · {creative.version}</span>
        <span className="rounded-md bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white">
          {creative.cta}
        </span>
      </div>
    </div>
  );
}

export function CreativePreviewCard({
  creative,
  onSelect,
  selected = false,
  onToggleCompare,
}: {
  creative: CreativeVariant;
  onSelect: (c: CreativeVariant) => void;
  selected?: boolean;
  onToggleCompare?: (id: string) => void;
}) {
  return (
    <Card className="flex flex-col justify-between p-4 transition-colors hover:border-[#CBD5E1]">
      <div>
        <button
          type="button"
          onClick={() => onSelect(creative)}
          className="w-full text-left focus-visible:outline-2 focus-visible:outline-[#2563EB]"
        >
          <CreativeVisualFrame creative={creative} />
        </button>

        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold text-[#0F172A]">
            {creative.id} · {creative.version}
          </span>
          <StatusBadge status={creative.status} />
        </div>

        <h3 className="mt-1.5 line-clamp-1 text-sm font-semibold text-[#0F172A]">{creative.headline}</h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-[#64748B]">
          {creative.clientName} · {creative.campaignName}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-3 text-xs">
        <div className="tabular-nums">
          <span className="font-semibold text-[#0F172A]">{creative.primaryObjectiveResult}</span>
          <span className="ml-2 text-[#64748B]">CTR {creative.ctr}%</span>
        </div>
        {onToggleCompare && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#2563EB]">
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleCompare(creative.id)}
              className="size-4 accent-[#2563EB]"
            />
            Compare
          </label>
        )}
      </div>
    </Card>
  );
}
