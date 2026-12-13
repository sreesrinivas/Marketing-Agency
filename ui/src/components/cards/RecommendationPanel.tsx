import { CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent, CardHeader } from "../ui/Card";
import type { Recommendation } from "../../types";

export function RecommendationPanel({
  recommendation,
}: {
  recommendation: Recommendation;
}) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-semibold text-[#0F172A]">Approval History</h2>
        <p className="text-xs text-[#64748B]">
          Recent validation and simulated workflow actions for {recommendation.clientName}.
        </p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-[#F1F5F9]">
          {recommendation.history.map((entry, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
            >
              <div className="flex items-center gap-2">
                {entry.action.toLowerCase().includes("approve") ? (
                  <CheckCircle2 className="size-3.5 text-[#15803D]" aria-hidden="true" />
                ) : (
                  <Clock className="size-3.5 text-[#64748B]" aria-hidden="true" />
                )}
                <span className="font-medium text-[#0F172A]">{entry.action}</span>
                <span className="text-[#64748B]">— {entry.note}</span>
              </div>
              <span className="tabular-nums text-[#64748B]">
                {entry.actor} · {entry.date}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
