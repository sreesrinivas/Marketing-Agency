import { Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAgencyStore } from "../../hooks/useAgencyStore";

export function GlobalSearch() {
  const { clients, campaigns, creatives } = useAgencyStore();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out: Array<{ id: string; label: string; kind: "Client" | "Campaign" | "Creative"; to: string }> = [];

    clients.forEach((c) => {
      if (c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)) {
        out.push({ id: c.id, label: `${c.id} · ${c.name}`, kind: "Client", to: `/clients?selected=${c.id}` });
      }
    });
    campaigns.forEach((c) => {
      if (c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)) {
        out.push({ id: c.id, label: `${c.id} · ${c.name}`, kind: "Campaign", to: `/campaigns?selected=${c.id}` });
      }
    });
    creatives.forEach((c) => {
      if (c.id.toLowerCase().includes(q) || c.headline.toLowerCase().includes(q)) {
        out.push({ id: c.id, label: `${c.id} · ${c.headline}`, kind: "Creative", to: `/creatives?selected=${c.id}` });
      }
    });
    return out.slice(0, 8);
  }, [query, clients, campaigns, creatives]);

  function selectMatch(to: string) {
    navigate(to);
    setQuery("");
    setFocused(false);
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-xs"
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node)) {
          setFocused(false);
        }
      }}
    >
      <label className="relative block">
        <span className="sr-only">Global search across clients, campaigns, and creative IDs</span>
        <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-[#64748B]" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onFocus={() => setFocused(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setFocused(false);
            } else if (e.key === "Enter" && matches.length > 0) {
              e.preventDefault();
              selectMatch(matches[0].to);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setFocused(true);
          }}
          placeholder="Search clients, campaigns, CR IDs…"
          aria-expanded={focused && matches.length > 0}
          className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#64748B] focus:bg-white"
        />
      </label>

      {focused && matches.length > 0 && (
        <div
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-10 z-50 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-lg"
        >
          {matches.map((m) => (
            <button
              key={`${m.kind}-${m.id}`}
              type="button"
              role="option"
              aria-selected={false}
              onClick={() => selectMatch(m.to)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#F8FAFC] focus-visible:bg-[#EFF6FF]"
            >
              <span className="truncate font-medium text-[#0F172A]">{m.label}</span>
              <span className="shrink-0 rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#2563EB]">
                {m.kind}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
