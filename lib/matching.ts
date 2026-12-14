import { getStyles } from "./catalog";
import type { AnalysisData, Audience, StyleItem, StyleTags, WorkbenchId } from "./types";

interface TagRule {
  analysisKey: string;
  tagKey: keyof StyleTags;
  weight: number;
}

/** 各工作台的分析项 → 方案标签 → 匹配权重 */
const RULES: Record<WorkbenchId, TagRule[]> = {
  hair: [
    { analysisKey: "face_shape", tagKey: "faceShapes", weight: 3 },
    { analysisKey: "skin_tone", tagKey: "skinTones", weight: 1.5 },
    { analysisKey: "vibe", tagKey: "vibes", weight: 2 },
    { analysisKey: "hair_length", tagKey: "hairLengths", weight: 1 },
  ],
  nail: [
    { analysisKey: "hand_shape", tagKey: "handShapes", weight: 3 },
    { analysisKey: "skin_tone", tagKey: "skinTones", weight: 1.5 },
    { analysisKey: "vibe", tagKey: "vibes", weight: 2 },
    { analysisKey: "nail_bed", tagKey: "nailBeds", weight: 1.5 },
    { analysisKey: "finger_length", tagKey: "fingerLengths", weight: 1 },
  ],
  makeup: [
    { analysisKey: "face_shape", tagKey: "faceShapes", weight: 3 },
    { analysisKey: "skin_tone", tagKey: "skinTones", weight: 1.5 },
    { analysisKey: "vibe", tagKey: "vibes", weight: 2 },
    { analysisKey: "eye_shape", tagKey: "eyeShapes", weight: 1 },
    { analysisKey: "skin_type", tagKey: "skinTypes", weight: 1 },
  ],
};

function stringValues(value: string | string[] | undefined): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return [String(value).trim()].filter(Boolean);
}

function scoreStyle(style: StyleItem, analysis: AnalysisData, rules: TagRule[]): number {
  let score = 0;
  for (const rule of rules) {
    const analysisValues = stringValues(analysis[rule.analysisKey]);
    if (analysisValues.length === 0) continue;
    const tagValues = (style.tags[rule.tagKey] ?? []).map((item) => String(item));
    if (tagValues.length === 0) {
      // 该款式没有标注这一维度，给一个较小的基础分，避免绝对排除
      score += rule.weight * 0.25;
      continue;
    }
    const hit = analysisValues.some((needle) =>
      tagValues.some((tag) =>
        rule.tagKey === "vibes"
          ? tag.includes(needle) || needle.includes(tag)
          : tag === needle,
      ),
    );
    if (hit) score += rule.weight;
  }
  return score;
}

/**
 * 按分析结果给方案库打分，返回得分最高的 count 套方案。
 * 同分时保持方案库顺序（保证结果稳定、可复现）。
 */
export function matchStyles(
  workbench: WorkbenchId,
  analysis: AnalysisData,
  count = 3,
  audience: Audience = "all",
): StyleItem[] {
  const rules = RULES[workbench];
  const pool =
    workbench === "hair" && audience !== "all"
      ? getStyles(workbench).filter((style) => style.audience === audience)
      : getStyles(workbench);
  return pool
    .map((style, index) => ({ style, index, score: scoreStyle(style, analysis, rules) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, count)
    .map((item) => item.style);
}
