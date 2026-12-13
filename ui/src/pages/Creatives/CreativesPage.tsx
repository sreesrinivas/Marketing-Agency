import { ArrowLeftRight, CheckCircle2, Lightbulb } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CreativePreviewCard, CreativeVisualFrame } from "../../components/cards/CreativePreviewCard";
import { EmptyState, EvidencePanel, SearchFilterBar } from "../../components/common/CommonPanels";
import { StatusBadge } from "../../components/common/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import { SlideOverDrawer } from "../../components/ui/Dialog";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import type { CreativeVariant } from "../../types";
import { formatNumber, formatPct } from "../../utils/format";

export function CreativesPage({ embedded = false }: { embedded?: boolean }) {
  const { creatives, clients } = useAgencyStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<"gallery" | "compare">("gallery");
  const [search, setSearch] = useState("");
  const [clientId, setClientId] = useState("ALL");
  const [format, setFormat] = useState("ALL");
  const [selectedCreative, setSelectedCreative] = useState<CreativeVariant | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>(["CR-1001", "CR-1003"]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const sel = searchParams.get("selected");
    if (sel) {
      const found = creatives.find((c) => c.id === sel);
      if (found) setSelectedCreative(found);
    }
  }, [searchParams, creatives]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return creatives.filter((c) => {
      if (clientId !== "ALL" && c.clientId !== clientId) return false;
      if (format !== "ALL" && c.format !== format) return false;
      if (q && !c.id.toLowerCase().includes(q) && !c.headline.toLowerCase().includes(q) && !c.clientName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [creatives, search, clientId, format]);

  function toggleCompare(id: string) {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? [...prev.slice(1), id] : [...prev, id]
    );
  }

  const comparedCreatives = useMemo(
    () => compareIds.map((id) => creatives.find((c) => c.id === id)).filter((x): x is CreativeVariant => Boolean(x)),
    [compareIds, creatives]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {!embedded ? (
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Creatives</h1>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Inspect creative copy, visual assets, and controlled variant comparisons across {creatives.length} assets.
            </p>
          </div>
        ) : (
          <p className="text-xs text-[#64748B]">
            Switch to <strong>Compare</strong> to view observed performance vs. proposed hypotheses side-by-side.
          </p>
        )}

        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "gallery"}
            onClick={() => setTab("gallery")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === "gallery" ? "bg-[#2563EB] text-white" : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            Asset Gallery
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "compare"}
            onClick={() => setTab("compare")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === "compare" ? "bg-[#2563EB] text-white" : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <ArrowLeftRight className="size-3.5" aria-hidden="true" />
            Compare ({comparedCreatives.length})
          </button>
        </div>
      </div>

      {tab === "gallery" ? (
        <>
          <SearchFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search creative ID, headline, or client…"
            hasActiveFilters={Boolean(search || clientId !== "ALL" || format !== "ALL")}
            onClear={() => {
              setSearch("");
              setClientId("ALL");
              setFormat("ALL");
            }}
          >
            <select
              aria-label="Filter by client"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
            >
              <option value="ALL">All Clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by format"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
            >
              <option value="ALL">All Formats</option>
              <option value="Image">Image</option>
              <option value="Video">Video</option>
              <option value="Carousel">Carousel</option>
            </select>
          </SearchFilterBar>

          {filtered.length === 0 ? (
            <EmptyState
              title="No matching creatives"
              description="Adjust your search term, client filter, or media format filter to inspect creative variants."
              actionLabel="Clear Filters"
              onAction={() => {
                setSearch("");
                setClientId("ALL");
                setFormat("ALL");
              }}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {(showAll ? filtered : filtered.slice(0, 24)).map((cr) => (
                  <CreativePreviewCard
                    key={cr.id}
                    creative={cr}
                    onSelect={setSelectedCreative}
                    selected={compareIds.includes(cr.id)}
                    onToggleCompare={toggleCompare}
                  />
                ))}
              </div>
              {filtered.length > 24 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#64748B]">
                  <span className="tabular-nums">
                    Showing {showAll ? filtered.length : 24} of {filtered.length} matching creative assets
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => setShowAll((s) => !s)}>
                    {showAll ? "Show First 24" : `Show All (${filtered.length})`}
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="text-xs text-[#64748B]">
              Comparing {comparedCreatives.length} selected variants. Toggle checkboxes in the gallery to swap variants.
            </div>
            <Button size="sm" variant="secondary" onClick={() => setTab("gallery")}>
              Select Variants in Gallery
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {comparedCreatives.map((cr) => (
              <Card key={cr.id}>
                <CardHeader className="flex items-center justify-between">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#2563EB]">
                      {cr.id} · {cr.version}
                    </div>
                    <h2 className="text-sm font-semibold text-[#0F172A]">{cr.headline}</h2>
                  </div>
                  <StatusBadge status={cr.status} />
                </CardHeader>
                <CardContent className="space-y-4">
                  <CreativeVisualFrame creative={cr} large />
                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-[#64748B]">Description</dt>
                      <dd className="mt-0.5 text-[#0F172A]">{cr.description}</dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Call-to-Action</dt>
                      <dd className="mt-0.5 font-semibold text-[#2563EB]">{cr.cta}</dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Clicks & CTR</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">
                        {formatNumber(cr.clicks)} ({cr.ctr}%)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Primary Outcome</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">{cr.primaryObjectiveResult}</dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Conversions</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">{formatNumber(cr.conversions)}</dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Protected Rate</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">
                        {formatPct(cr.secondaryRate)} (Limit {cr.secondaryLimitPct}%)
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Suggested Improvements · Observed Data vs. Hypotheses
              </h2>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  Observed Evidence (Verified Records)
                </div>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-[#166534]">
                  {comparedCreatives.flatMap((c) => c.observedNotes.map((n, i) => <li key={`${c.id}-o-${i}`}>{c.id}: {n}</li>))}
                </ul>
              </div>
              <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1D4ED8]">
                  <Lightbulb className="size-4" aria-hidden="true" />
                  Proposed Hypotheses (Requires Controlled Test)
                </div>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-[#1E40AF]">
                  {comparedCreatives.flatMap((c) => c.hypothesisNotes.map((n, i) => <li key={`${c.id}-h-${i}`}>{c.id}: {n}</li>))}
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <SlideOverDrawer
        open={Boolean(selectedCreative)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedCreative(null);
            if (searchParams.has("selected")) {
              searchParams.delete("selected");
              setSearchParams(searchParams, { replace: true });
            }
          }
        }}
        title={selectedCreative ? `${selectedCreative.id} · ${selectedCreative.headline}` : "Creative Details"}
        subtitle={
          selectedCreative
            ? `${selectedCreative.clientName} · ${selectedCreative.platform} · ${selectedCreative.format}`
            : ""
        }
      >
        {selectedCreative && (
          <div className="space-y-5">
            <CreativeVisualFrame creative={selectedCreative} large />

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-lg border border-[#E2E8F0] p-3">
                <div className="text-[#64748B]">Impressions</div>
                <div className="mt-1 font-semibold tabular-nums">{formatNumber(selectedCreative.impressions)}</div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3">
                <div className="text-[#64748B]">Clicks / CTR</div>
                <div className="mt-1 font-semibold tabular-nums">
                  {formatNumber(selectedCreative.clicks)} ({selectedCreative.ctr}%)
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3">
                <div className="text-[#64748B]">Outcomes</div>
                <div className="mt-1 font-semibold tabular-nums">{formatNumber(selectedCreative.conversions)}</div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3">
                <div className="text-[#64748B]">Primary Result</div>
                <div className="mt-1 font-semibold tabular-nums">{selectedCreative.primaryObjectiveResult}</div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#E2E8F0] p-4 text-xs">
              <div>
                <span className="font-semibold text-[#64748B]">Headline: </span>
                <span className="text-[#0F172A]">{selectedCreative.headline}</span>
              </div>
              <div>
                <span className="font-semibold text-[#64748B]">Primary Text: </span>
                <span className="text-[#0F172A]">{selectedCreative.primaryText}</span>
              </div>
              <div>
                <span className="font-semibold text-[#64748B]">Description: </span>
                <span className="text-[#0F172A]">{selectedCreative.description}</span>
              </div>
              <div>
                <span className="font-semibold text-[#64748B]">CTA / Ad ID: </span>
                <span className="font-semibold text-[#2563EB]">{selectedCreative.cta}</span> ·{" "}
                <span className="font-mono">{selectedCreative.adId}</span>
              </div>
              <div>
                <span className="font-semibold text-[#64748B]">Version History: </span>
                <span>
                  {selectedCreative.version} ({selectedCreative.status})
                  {selectedCreative.version !== "v1.0" ? " ← v1.0 (Initial Baseline)" : " · Initial Baseline"}
                </span>
              </div>
            </div>

            <EvidencePanel
              title="Observed Evidence vs. Creative Hypotheses"
              refs={[selectedCreative.id, selectedCreative.adId, selectedCreative.campaignId]}
              notes={[...selectedCreative.observedNotes, ...selectedCreative.hypothesisNotes]}
            />
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
