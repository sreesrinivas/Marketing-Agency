import { MOCK_BUDGET_ALLOCATIONS, MOCK_RECOMMENDATIONS } from "../data/mockRecommendations";
import type { BudgetAllocation, Recommendation } from "../types";

export const recommendationService = {
  getAllocations(clientId?: string): BudgetAllocation[] {
    return clientId
      ? MOCK_BUDGET_ALLOCATIONS.filter((a) => a.clientId === clientId)
      : MOCK_BUDGET_ALLOCATIONS;
  },
  getRecommendations(): Recommendation[] {
    return MOCK_RECOMMENDATIONS;
  },
};
