import type { CreativeVariant } from "../types";
import { MOCK_ADVERTISEMENTS, MOCK_CAMPAIGNS } from "./mockCampaigns";
import { MOCK_CLIENTS } from "./mockClients";

const PREVIEW_PALETTES = [
  "#DBEAFE",
  "#DCFCE7",
  "#F1F5F9",
  "#E0F2FE",
  "#FEF3C7",
  "#E2E8F0",
];

const FORMATS: CreativeVariant["format"][] = ["Image", "Video", "Carousel", "Image"];
const CTAS = ["Shop Now", "Order Now", "Install App", "Download Guide", "Book Demo", "Check Offer"];
const VISUAL_TAGS = [
  "Studio shoe close-up + sizing badge",
  "Side-by-side delivery speed demo",
  "Workflow dashboard walkthrough",
  "Customer unboxing & fit check",
  "Price comparison still frame",
  "Opening 3s product demonstration",
];

const campaignById = new Map(MOCK_CAMPAIGNS.map((c) => [c.id, c]));
const clientById = new Map(MOCK_CLIENTS.map((c) => [c.id, c]));

const variants: CreativeVariant[] = [];

// Explicit creatives for CL-001 (Verve Athletic Retail)
variants.push(
  {
    id: "CR-1001",
    adId: "AD-1001",
    campaignId: "CMP-101",
    campaignName: "India Performance Footwear · Q4",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    version: "v1.2",
    format: "Image",
    platform: "Instagram",
    headline: "50% Off Flash Run Sneakers Today",
    primaryText: "Limited-time flash drop on running shoes. Tap now before sizes sell out across India.",
    description: "Fast checkout with easy doorstep delivery across major Indian cities.",
    cta: "Shop Now",
    previewColor: "#DBEAFE",
    visualTag: "Running shoe levitating on blue background",
    aspectLabel: "1:1 Square",
    impressions: 215000,
    clicks: 8900,
    ctr: 4.14,
    conversions: 100,
    costPerResult: 180,
    primaryObjectiveResult: "₹180 / fulfilled order",
    secondaryRate: 15.0,
    secondaryLimitPct: 8,
    status: "Paused",
    observedNotes: [
      "Highest raw click volume (8,900 clicks, 4.14% CTR) across India Instagram placements.",
      "High return rate (15.0%) breaches the client's 8% maximum guardrail due to sizing mismatches.",
    ],
    hypothesisNotes: [
      "Hypothesis: Replacing the flash discount headline with fit-guide messaging could reduce post-delivery returns.",
    ],
  },
  {
    id: "CR-1003",
    adId: "AD-1002",
    campaignId: "CMP-101",
    campaignName: "India Performance Footwear · Q4",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    version: "v2.0",
    format: "Video",
    platform: "Instagram",
    headline: "True-to-Size Road Trainers Built for 10K",
    primaryText: "Watch how the cushioned heel and breathable mesh hold up over 10km training runs. Verify your EU/UK size chart on tap.",
    description: "Includes true-to-size fit chart and verified runner mileage breakdown.",
    cta: "Order Now",
    previewColor: "#DCFCE7",
    visualTag: "00:00-00:03 road runner heel-strike + size chart overlay",
    aspectLabel: "4:5 Vertical",
    durationSec: 15,
    impressions: 205000,
    clicks: 5900,
    ctr: 2.88,
    conversions: 300,
    costPerResult: 66.7,
    primaryObjectiveResult: "₹66.7 / fulfilled order",
    secondaryRate: 5.0,
    secondaryLimitPct: 8,
    status: "Approved",
    observedNotes: [
      "Generated 300 fulfilled orders (3x Advertisement A) at ₹66.70 per fulfilled order.",
      "Maintained a confirmed 5.0% return rate, 3.0 percentage points safely under the 8% limit.",
    ],
    hypothesisNotes: [
      "Hypothesis: Moving the size-chart overlay from 00:05 to 00:02 could lower CPA further without hurting returns.",
    ],
  },
  {
    id: "CR-1005",
    adId: "AD-1003",
    campaignId: "CMP-102",
    campaignName: "India Running Studio · Discovery",
    clientId: "CL-001",
    clientName: "Verve Athletic Retail",
    version: "v1.0",
    format: "Carousel",
    platform: "Facebook",
    headline: "Compare Cushion vs Tempo Trainers",
    primaryText: "Swipe through road stability and tempo specs before ordering your next pair.",
    description: "Three-card specification comparison for Bengaluru running clubs.",
    cta: "Shop Now",
    previewColor: "#FEF3C7",
    visualTag: "3-card trainer spec comparison carousel",
    aspectLabel: "1:1 Carousel",
    impressions: 245000,
    clicks: 7900,
    ctr: 3.22,
    conversions: 80,
    costPerResult: 231.25,
    primaryObjectiveResult: "₹231 / fulfilled order",
    secondaryRate: null,
    secondaryLimitPct: 8,
    status: "Testing",
    observedNotes: [
      "80 fulfilled orders recorded so far in Bengaluru.",
      "7-day post-delivery return window has not settled yet (Pending).",
    ],
    hypothesisNotes: [
      "Hypothesis: Requires ₹20,000 controlled test reserve until Bengaluru return metrics finalize.",
    ],
  }
);

MOCK_ADVERTISEMENTS.slice(3).forEach((ad, idx) => {
  const cmp = campaignById.get(ad.campaignId);
  const client = clientById.get(ad.clientId);
  if (!cmp || !client) return;

  const format = FORMATS[idx % FORMATS.length];
  const cta = CTAS[idx % CTAS.length];
  const visualTag = VISUAL_TAGS[idx % VISUAL_TAGS.length];
  const ctr = Number(((ad.clicks / Math.max(ad.impressions, 1)) * 100).toFixed(2));
  const rate = ad.returnRatePct ?? cmp.secondaryMetricValue;
  const blocked = rate !== null && (client.secondaryOperator === "<=" ? rate > client.secondaryLimitPct : rate < client.secondaryLimitPct);

  variants.push({
    id: ad.creativeVariantIds[0],
    adId: ad.id,
    campaignId: cmp.id,
    campaignName: cmp.name,
    clientId: client.id,
    clientName: client.name,
    version: idx % 2 === 0 ? "v1.0" : "v2.1",
    format,
    platform: ad.platform,
    headline: `${client.name.split(" ")[0]} · ${idx % 2 === 0 ? "High-Intent Outcome Cut" : "Direct Utility Value Prop"}`,
    primaryText: `Verified ${client.primaryObjective.toLowerCase()} offer tailored for ${client.brief.targetAudience.toLowerCase()}.`,
    description: `Eligible placement for ${ad.market} on ${ad.platform}.`,
    cta,
    previewColor: PREVIEW_PALETTES[idx % PREVIEW_PALETTES.length],
    visualTag,
    aspectLabel: format === "Video" ? "9:16 Vertical" : "1:1 Square",
    durationSec: format === "Video" ? 15 + (idx % 3) * 5 : undefined,
    impressions: ad.impressions,
    clicks: ad.clicks,
    ctr,
    conversions: ad.conversions,
    costPerResult: ad.cpa,
    primaryObjectiveResult: `${client.currency === "INR" ? "₹" : client.currency === "GBP" ? "£" : "$"}${ad.cpa} / outcome`,
    secondaryRate: rate ?? null,
    secondaryLimitPct: client.secondaryLimitPct,
    status: blocked ? "Blocked" : ad.dataFreshness === "Pending" ? "Testing" : "Approved",
    observedNotes: [
      `Observed ${ad.conversions} qualifying outcomes across ${ad.clicks.toLocaleString()} clicks (${ctr}% CTR).`,
      rate === null
        ? "Secondary guardrail cohort is still settling (Pending)."
        : `${client.brief.protectedMetricLabel} measured at ${rate}% vs limit ${client.secondaryOperator} ${client.secondaryLimitPct}%.`,
    ],
    hypothesisNotes: [
      `Hypothesis: Testing an opening ${format.toLowerCase()} cue mentioning qualification criteria may improve conversion efficiency.`,
    ],
  });
});

export const MOCK_CREATIVES: CreativeVariant[] = variants;
