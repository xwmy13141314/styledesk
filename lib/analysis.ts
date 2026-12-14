import type { AnalysisData, WorkbenchId } from "./types";
import { WORKBENCHES } from "./workbenches";

export interface AnalysisChip {
  key: string;
  label: string;
  value: string;
}

export function analysisChips(workbench: WorkbenchId, analysis: AnalysisData | null): AnalysisChip[] {
  if (!analysis) return [];
  const chips: AnalysisChip[] = [];
  for (const field of WORKBENCHES[workbench].analysisFields) {
    const raw = analysis[field.key];
    const value = Array.isArray(raw) ? raw.join("、") : typeof raw === "string" ? raw : "";
    if (value && value !== "不确定" && value !== "无法判断") {
      chips.push({ key: field.key, label: field.label, value });
    }
  }
  return chips;
}

export function analysisProfile(analysis: AnalysisData | null): string {
  if (!analysis) return "";
  return typeof analysis.profile === "string" ? analysis.profile : "";
}

export function analysisVibe(analysis: AnalysisData | null): string {
  if (!analysis) return "";
  return typeof analysis.vibe === "string" ? analysis.vibe : "";
}

export function analysisAvoid(analysis: AnalysisData | null): string[] {
  if (!analysis) return [];
  const value = analysis.avoid;
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string" && item.length > 0);
  if (typeof value === "string" && value) return [value];
  return [];
}
