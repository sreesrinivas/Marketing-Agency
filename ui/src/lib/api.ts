import type {
  CaseDetailResponse,
  CaseListItem,
  ClientSummary,
  EvaluationSummary,
  OverviewData,
} from "../types";

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`Request failed (${res.status}): ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () =>
    fetchJson<{
      status: string;
      active_provider: string;
      scored_requests: number;
      campaigns: number;
      output_csv_exists: boolean;
    }>("/api/health"),
  overview: () => fetchJson<OverviewData>("/api/overview"),
  clients: () => fetchJson<{ clients: ClientSummary[] }>("/api/clients"),
  cases: (params: {
    dataset?: "scored" | "sample";
    campaign_id?: string;
    objective?: string;
    q?: string;
    offset?: number;
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params.dataset) sp.set("dataset", params.dataset);
    if (params.campaign_id) sp.set("campaign_id", params.campaign_id);
    if (params.objective) sp.set("objective", params.objective);
    if (params.q) sp.set("q", params.q);
    if (params.offset !== undefined) sp.set("offset", String(params.offset));
    if (params.limit !== undefined) sp.set("limit", String(params.limit));
    return fetchJson<{ total: number; items: CaseListItem[] }>(`/api/cases?${sp.toString()}`);
  },
  caseDetail: (caseId: string) => fetchJson<CaseDetailResponse>(`/api/cases/${caseId}`),
  runCase: (caseId: string, noLlm = false) =>
    fetchJson<{ case_id: string; mode: string }>(`/api/cases/${caseId}/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ no_llm: noLlm }),
    }),
  evaluation: () => fetchJson<EvaluationSummary>("/api/evaluation"),
};
