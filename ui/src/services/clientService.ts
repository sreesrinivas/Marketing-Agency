import { MOCK_CLIENTS } from "../data/mockClients";
import type { Client } from "../types";

export const clientService = {
  getAll(): Client[] {
    return MOCK_CLIENTS;
  },
  getById(id: string): Client | undefined {
    return MOCK_CLIENTS.find((c) => c.id === id);
  },
};
