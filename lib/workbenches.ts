import type { WorkbenchId } from "./types";

export interface AnalysisFieldConfig {
  key: string;
  label: string;
}

export interface WorkbenchConfig {
  id: WorkbenchId;
  name: string;
  shortName: string;
  en: string;
  char: string;
  provider: string;
  tagline: string;
  description: string;
  cover: string;
  accent: string;
  accentSoft: string;
  accentDeep: string;
  photoTitle: string;
  photoGuide: string[];
  photoHint: string;
  analyzingSteps: string[];
  analysisFields: AnalysisFieldConfig[];
  noteLabel: string;
  tryonDisclaimer: string;
}

export const WORKBENCHES: Record<WorkbenchId, WorkbenchConfig> = {
  hair: {
    id: "hair",
    name: "理发工作台",
    shortName: "理发",
    en: "HAIR",
    char: "发",
    provider: "发型师",
    tagline: "找到属于你的那一款发型",
    description: "按脸型、肤色与发质，匹配 3 套发型与发色方案，先看试戴效果再决定。",
    cover: "/styles/hair/hair-04.jpg",
    accent: "#C4552F",
    accentSoft: "#F6E3DA",
    accentDeep: "#8F3A1F",
    photoTitle: "先拍一张正脸照",
    photoGuide: [
      "正面面对镜头，头发自然放下，露出额头和耳朵",
      "光线充足均匀，避免逆光和大阴影",
      "把头发别到耳后，方便看清脸型与发量",
      "照片只用于本次分析，原图用后即删",
    ],
    photoHint: "建议让朋友用后置摄像头拍，更清晰",
    analyzingSteps: [
      "识别脸型与五官比例",
      "分析肤色、发质与发量",
      "从方案库挑选 3 套适配方案",
      "生成你的专属试戴效果图",
    ],
    analysisFields: [
      { key: "face_shape", label: "脸型" },
      { key: "skin_tone", label: "肤色" },
      { key: "skin_brightness", label: "肤色深浅" },
      { key: "hair_length", label: "发长" },
      { key: "hair_texture", label: "发质" },
      { key: "hair_volume", label: "发量" },
    ],
    noteLabel: "想对发型师说的话（选填）",
    tryonDisclaimer: "试戴效果由 AI 生成，仅供到店沟通参考",
  },
  nail: {
    id: "nail",
    name: "美甲工作台",
    shortName: "美甲",
    en: "NAIL",
    char: "甲",
    provider: "美甲师",
    tagline: "从手型到肤色，挑到最衬你的款式",
    description: "按手型、手指长度与肤色，匹配 3 套甲型与款式方案，先看上手效果再决定。",
    cover: "/styles/nail/nail-08.jpg",
    accent: "#B45F6F",
    accentSoft: "#F7E4E8",
    accentDeep: "#7E3D4B",
    photoTitle: "拍一张手部照片",
    photoGuide: [
      "手背朝上，五指自然张开，放在干净简单的背景上",
      "光线充足，不要开美颜滤镜",
      "指甲干净、不涂旧甲油，方便识别甲型与甲床",
      "照片只用于本次分析，原图用后即删",
    ],
    photoHint: "对照浅色桌面拍摄，甲型细节更清楚",
    analyzingSteps: [
      "识别手型、手指长度与甲床",
      "分析肤色冷暖与气质",
      "从方案库挑选 3 套适配款式",
      "生成你的专属试戴效果图",
    ],
    analysisFields: [
      { key: "hand_shape", label: "手型" },
      { key: "finger_length", label: "手指长度" },
      { key: "nail_bed", label: "甲床" },
      { key: "skin_tone", label: "肤色" },
    ],
    noteLabel: "想对美甲师说的话（选填）",
    tryonDisclaimer: "试戴效果由 AI 生成，仅供到店沟通参考",
  },
  makeup: {
    id: "makeup",
    name: "化妆工作台",
    shortName: "化妆",
    en: "MAKEUP",
    char: "妆",
    provider: "化妆师",
    tagline: "先试妆，再决定今天的妆",
    description: "按脸型、肤色与五官特征，匹配 3 套妆容方案，先看试妆效果再决定。",
    cover: "/styles/makeup/makeup-02.jpg",
    accent: "#8A5A7A",
    accentSoft: "#F0E3EC",
    accentDeep: "#5E3A55",
    photoTitle: "先拍一张素颜正脸照",
    photoGuide: [
      "正面面对镜头，素颜或淡妆，头发扎起露出全脸",
      "光线均匀，避免强光直射和浓重阴影",
      "取下眼镜，表情自然放松",
      "照片只用于本次分析，原图用后即删",
    ],
    photoHint: "靠近窗户的自然光最合适",
    analyzingSteps: [
      "识别脸型与五官特征",
      "判断肤色冷暖与肤质",
      "从方案库挑选 3 套适配妆容",
      "生成你的专属试妆效果图",
    ],
    analysisFields: [
      { key: "face_shape", label: "脸型" },
      { key: "skin_tone", label: "肤色" },
      { key: "skin_type", label: "肤质" },
      { key: "eye_shape", label: "眼型" },
      { key: "eyebrow", label: "眉形" },
      { key: "lip", label: "唇形" },
    ],
    noteLabel: "想对化妆师说的话（选填）",
    tryonDisclaimer: "试妆效果由 AI 生成，仅供到店沟通参考",
  },
};

export const WORKBENCH_IDS: WorkbenchId[] = ["hair", "nail", "makeup"];

export function isWorkbenchId(v: unknown): v is WorkbenchId {
  return v === "hair" || v === "nail" || v === "makeup";
}

export const ORDER_STATUSES = ["selected", "confirmed", "in_progress", "completed"] as const;

export const STATUS_LABEL: Record<string, string> = {
  analyzing: "AI 分析中",
  generating: "正在生成方案",
  ready: "待选择方案",
  selected: "已选方案 · 待技师确认",
  confirmed: "技师已确认",
  in_progress: "服务中",
  completed: "已完成",
  failed: "生成失败",
};

export const ORDER_STATUS_LABEL: Record<string, string> = {
  selected: "待接单",
  confirmed: "已接单",
  in_progress: "服务中",
  completed: "已完成",
};

export function formatDateTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}
