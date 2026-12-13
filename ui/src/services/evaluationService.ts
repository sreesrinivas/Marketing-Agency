import { MOCK_EVALUATIONS, MOCK_EXPERIMENTS, MOCK_REPORTS } from "../data/mockEvaluations";
import type { EvaluationResult, Experiment, ReportRecord } from "../types";

export const evaluationService = {
  getEvaluations(): EvaluationResult[] {
    return MOCK_EVALUATIONS;
  },
  getExperiments(): Experiment[] {
    return MOCK_EXPERIMENTS;
  },
  getReports(): ReportRecord[] {
    return MOCK_REPORTS;
  },
  runFrontendSuite(current: EvaluationResult[]): EvaluationResult[] {
    const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
    return current.map((item) => ({
      ...item,
      lastRunAt: stamp,
      // Keep deterministic scenario outcomes while refreshing timestamp & grounding verification
      status: item.evidenceValidation && item.constraintValidation && item.budgetValidation ? "Pass" : "Fail",
    }));
  },
};
