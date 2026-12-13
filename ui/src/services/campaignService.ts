import { MOCK_ADVERTISEMENTS, MOCK_CAMPAIGNS } from "../data/mockCampaigns";
import { MOCK_CREATIVES } from "../data/mockCreatives";
import type { Advertisement, Campaign, CreativeVariant } from "../types";

export const campaignService = {
  getAllCampaigns(): Campaign[] {
    return MOCK_CAMPAIGNS;
  },
  getCampaignsByClient(clientId: string): Campaign[] {
    return MOCK_CAMPAIGNS.filter((c) => c.clientId === clientId);
  },
  getAllAdvertisements(): Advertisement[] {
    return MOCK_ADVERTISEMENTS;
  },
  getAllCreatives(): CreativeVariant[] {
    return MOCK_CREATIVES;
  },
};
