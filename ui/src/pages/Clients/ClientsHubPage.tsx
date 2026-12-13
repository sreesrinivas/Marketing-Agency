import { useNavigate } from "react-router-dom";
import { SubTabBar } from "../../components/common/CommonPanels";
import { useAgencyStore } from "../../hooks/useAgencyStore";
import { CampaignsPage } from "../Campaigns/CampaignsPage";
import { CreativesPage } from "../Creatives/CreativesPage";
import { MarketsPage } from "../Markets/MarketsPage";
import { ClientsPage } from "./ClientsPage";

export type ClientsHubTab = "clients" | "campaigns" | "creatives" | "markets";

const TAB_ROUTES: Record<ClientsHubTab, string> = {
  clients: "/clients",
  campaigns: "/campaigns",
  creatives: "/creatives",
  markets: "/markets",
};

export function ClientsHubPage({
  initialTab = "clients",
}: {
  initialTab?: ClientsHubTab;
}) {
  const { clients, campaigns, creatives } = useAgencyStore();
  const navigate = useNavigate();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
          Clients &amp; Ads
        </h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          All {clients.length} client briefs, campaigns, creative assets, and regional markets in one organized workspace.
        </p>
      </div>

      <SubTabBar<ClientsHubTab>
        active={initialTab}
        onChange={(tab) => navigate(TAB_ROUTES[tab])}
        tabs={[
          {
            id: "clients",
            label: `Clients (${clients.length})`,
            hint: "Shows each client's total budget cap, main business goal, and hard safety rule. Click a row to view full profile history or jump to their budget plan.",
          },
          {
            id: "campaigns",
            label: `Campaigns (${campaigns.length})`,
            hint: "Shows delivery flights across platforms. Click any campaign row to inspect spend pacing, funnel drop-off, and individual ads.",
          },
          {
            id: "creatives",
            label: `Creatives (${creatives.length})`,
            hint: "Shows headlines, visuals, and copy tested per ad. Select two variants to compare verified metrics separately from proposed creative ideas.",
          },
          {
            id: "markets",
            label: "Markets & Placements",
            hint: "Shows country, platform, and audience performance alongside data completeness alerts so delayed markets aren't funded early.",
          },
        ]}
      />

      {initialTab === "clients" && <ClientsPage embedded />}
      {initialTab === "campaigns" && <CampaignsPage embedded />}
      {initialTab === "creatives" && <CreativesPage embedded />}
      {initialTab === "markets" && <MarketsPage embedded />}
    </div>
  );
}
