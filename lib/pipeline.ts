import { getStyle } from "./catalog";
import { chatJson, friendlyAiError, generateImage } from "./dashscope";
import { matchStyles } from "./matching";
import { analysisPrompt, reasonPrompt, tryonPrompt } from "./prompts";
import {
  deleteTempImages,
  getConsultation,
  saveResultImage,
  updateConsultation,
} from "./store";
import type { AnalysisData, Scheme, StyleItem, WorkbenchId } from "./types";
import { WORKBENCHES } from "./workbenches";

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const MAX_PHOTO_BYTES = 12 * 1024 * 1024;

function asString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    const first = value.find((item) => typeof item === "string" && item.trim());
    return typeof first === "string" ? first.trim() : "";
  }
  return "";
}

function asStringArray(value: unknown, maxItems: number, maxLength: number): string[] {
  let items: unknown[];
  if (Array.isArray(value)) items = value;
  else if (typeof value === "string") items = value.split(/[、,，;；\n]/);
  else return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const text = item.trim().slice(0, maxLength);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeAnalysis(workbench: WorkbenchId, raw: unknown): AnalysisData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("AI 分析结果格式异常");
  }
  const obj = raw as Record<string, unknown>;
  const cfg = WORKBENCHES[workbench];
  const out: AnalysisData = {};
  const scalarKeys = cfg.analysisFields.map((field) => field.key);
  let known = 0;
  for (const key of scalarKeys) {
    const value = asString(obj[key]);
    if (value && !/^(不确定|无法判断|未知|看不清)$/.test(value)) {
      out[key] = value.slice(0, 40);
      known += 1;
    } else {
      out[key] = "不确定";
    }
  }
  if (known === 0) {
    throw new Error("无法从照片中识别出有效特征，请换一张更清晰、光线充足的照片");
  }
  const vibe = asString(obj.vibe).slice(0, 40);
  if (vibe) out.vibe = vibe;
  const profile = asString(obj.profile).slice(0, 220);
  if (profile) out.profile = profile;
  const avoid = asStringArray(obj.avoid, 4, 30);
  if (avoid.length > 0) out.avoid = avoid;
  return out;
}

function fieldValue(workbench: WorkbenchId, analysis: AnalysisData, key: string): string {
  const value = asString(analysis[key]);
  if (!value || value === "不确定") return "";
  return value;
}

function fallbackReason(workbench: WorkbenchId, analysis: AnalysisData, style: StyleItem): string {
  const label = style.color ? `${style.title}（${style.color}）` : style.title;
  if (workbench === "hair") {
    const face = fieldValue(workbench, analysis, "face_shape") || "脸型";
    const tone = fieldValue(workbench, analysis, "skin_tone") || "肤色";
    return `${label}比较契合你的${face}与${tone}肤色。${style.desc}`;
  }
  if (workbench === "nail") {
    const hand = fieldValue(workbench, analysis, "hand_shape") || "手型";
    const tone = fieldValue(workbench, analysis, "skin_tone") || "肤色";
    return `${label}比较契合你的${hand}与${tone}肤色。${style.desc}`;
  }
  const face = fieldValue(workbench, analysis, "face_shape") || "脸型";
  const tone = fieldValue(workbench, analysis, "skin_tone") || "肤色";
  return `${label}比较契合你的${face}与${tone}肤色。${style.desc}`;
}

function fallbackPoints(workbench: WorkbenchId, analysis: AnalysisData, style: StyleItem): string[] {
  const points: string[] = [];
  const face = fieldValue(workbench, analysis, "face_shape");
  if (face && style.tags.faceShapes?.includes(face)) points.push(`适配${face}`);
  const hand = fieldValue(workbench, analysis, "hand_shape");
  if (hand && style.tags.handShapes?.includes(hand)) points.push(`适合${hand}手型`);
  const tone = fieldValue(workbench, analysis, "skin_tone");
  if (tone && style.tags.skinTones?.includes(tone)) points.push(`衬${tone}肤色`);
  const nailBed = fieldValue(workbench, analysis, "nail_bed");
  if (nailBed && style.tags.nailBeds?.includes(nailBed)) points.push(`适配${nailBed}甲床`);
  const finger = fieldValue(workbench, analysis, "finger_length");
  if (finger && style.tags.fingerLengths?.includes(finger)) points.push(`${finger}手指更出彩`);
  const hairLength = fieldValue(workbench, analysis, "hair_length");
  if (hairLength && style.tags.hairLengths?.includes(hairLength)) points.push(`贴近你现在的${hairLength}发长度`);
  const eye = fieldValue(workbench, analysis, "eye_shape");
  if (eye && style.tags.eyeShapes?.includes(eye)) points.push(`适配${eye}`);
  const skinType = fieldValue(workbench, analysis, "skin_type");
  if (skinType && style.tags.skinTypes?.includes(skinType)) points.push(`${skinType}肤质友好`);
  if (points.length === 0) return style.techNotes.slice(0, 2).map((note) => note.slice(0, 20));
  return points.slice(0, 3);
}

interface ReasonEntry {
  reason: string;
  points: string[];
}

function parseReasons(raw: unknown): Record<string, ReasonEntry> {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.reasons)) list = obj.reasons;
    else if (Array.isArray(obj.schemes)) list = obj.schemes;
  }
  const out: Record<string, ReasonEntry> = {};
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = asString(obj.id);
    if (!id) continue;
    const reason = asString(obj.reason).slice(0, 200);
    const points = Array.isArray(obj.points)
      ? obj.points
          .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
          .map((value) => value.trim().slice(0, 40))
          .slice(0, 3)
      : [];
    out[id] = { reason, points };
  }
  return out;
}

async function runPool(tasks: (() => Promise<void>)[], limit: number): Promise<void> {
  let next = 0;
  const concurrency = Math.max(1, Math.min(limit, tasks.length));
  const workers = Array.from({ length: concurrency }, async () => {
    while (next < tasks.length) {
      const index = next;
      next += 1;
      await tasks[index]();
    }
  });
  await Promise.all(workers);
}

/**
 * 运行一次完整流水线：分析 → 匹配 → 文案 → 试戴图 → 清理原图。
 * 该函数自行处理全部异常并写回状态，不会向外抛出。
 */
export async function runPipeline(id: string, imageDataUrl: string): Promise<void> {
  const initial = getConsultation(id);
  if (!initial) return;
  const workbench = initial.workbench;
  const audience = workbench === "hair" ? (initial.audience ?? "all") : "all";
  try {
    const rawAnalysis = await chatJson(analysisPrompt(workbench, audience), imageDataUrl);
    const analysis = normalizeAnalysis(workbench, rawAnalysis);
    const styles = matchStyles(workbench, analysis, 3, audience);
    if (styles.length === 0) {
      throw new Error(
        workbench === "hair"
          ? `方案库中没有符合「${audience === "male" ? "男士" : audience === "female" ? "女士" : "不限"}」方向的发型`
          : "方案库为空",
      );
    }
    const schemes: Scheme[] = styles.map((style) => ({
      id: style.id,
      styleId: style.id,
      title: style.title,
      color: style.color,
      reason: "",
      points: [],
      refImage: style.image,
      tryonImage: null,
      tryonStatus: "pending",
      techNotes: style.techNotes,
    }));
    const updated = updateConsultation(id, (consultation) => {
      consultation.analysis = analysis;
      consultation.schemes = schemes;
      consultation.status = "generating";
    });
    if (!updated) return;

    let reasons: Record<string, ReasonEntry> = {};
    try {
      const rawReasons = await chatJson(reasonPrompt(workbench, analysis, styles, audience));
      reasons = parseReasons(rawReasons);
    } catch (error) {
      console.error(`[pipeline ${id}] 推荐文案生成失败，使用兜底文案`, error);
    }
    updateConsultation(id, (consultation) => {
      for (const scheme of consultation.schemes) {
        const style = getStyle(workbench, scheme.styleId);
        if (!style) continue;
        const entry = reasons[scheme.id];
        scheme.reason = entry?.reason || fallbackReason(workbench, analysis, style);
        scheme.points = entry?.points.length ? entry.points : fallbackPoints(workbench, analysis, style);
      }
    });

    let lastFailure: unknown = null;
    const configuredConcurrency = Number(process.env.TRYON_CONCURRENCY);
    const concurrency =
      Number.isFinite(configuredConcurrency) && configuredConcurrency >= 1
        ? Math.floor(configuredConcurrency)
        : 2;
    const tasks = schemes.map((scheme) => async () => {
      const style = getStyle(workbench, scheme.styleId);
      if (!style) {
        updateConsultation(id, (consultation) => {
          const target = consultation.schemes.find((item) => item.id === scheme.id);
          if (target) target.tryonStatus = "failed";
        });
        return;
      }
      try {
        const buffer = await generateImage(tryonPrompt(workbench, style), imageDataUrl);
        const url = saveResultImage(id, scheme.id, buffer);
        updateConsultation(id, (consultation) => {
          const target = consultation.schemes.find((item) => item.id === scheme.id);
          if (target) {
            target.tryonImage = url;
            target.tryonStatus = "done";
          }
        });
      } catch (error) {
        lastFailure = lastFailure ?? error;
        console.error(`[pipeline ${id}] 试戴图 ${scheme.id} 生成失败`, error);
        updateConsultation(id, (consultation) => {
          const target = consultation.schemes.find((item) => item.id === scheme.id);
          if (target) target.tryonStatus = "failed";
        });
      }
    });
    await runPool(tasks, concurrency);

    const finalRecord = getConsultation(id);
    if (!finalRecord) return;
    const anyDone = finalRecord.schemes.some((item) => item.tryonStatus === "done");
    updateConsultation(id, (consultation) => {
      if (anyDone) {
        consultation.status = "ready";
        consultation.error = null;
      } else {
        consultation.status = "failed";
        consultation.error = friendlyAiError(lastFailure ?? new Error("试戴图全部生成失败"));
        for (const scheme of consultation.schemes) {
          if (scheme.tryonStatus === "pending") scheme.tryonStatus = "failed";
        }
      }
    });
  } catch (error) {
    console.error(`[pipeline ${id}] 失败`, error);
    updateConsultation(id, (consultation) => {
      consultation.status = "failed";
      consultation.error = friendlyAiError(error);
      for (const scheme of consultation.schemes) {
        if (scheme.tryonStatus === "pending") scheme.tryonStatus = "failed";
      }
    });
  } finally {
    // 原图用完即删：无论成功失败，流水线结束都清理临时原图
    deleteTempImages(id);
    updateConsultation(id, (consultation) => {
      consultation.originalDeleted = true;
    });
  }
}
