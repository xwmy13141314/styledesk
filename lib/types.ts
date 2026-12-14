export type WorkbenchId = "hair" | "nail" | "makeup";

export type ConsultationStatus =
  | "analyzing"
  | "generating"
  | "ready"
  | "selected"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "failed";

export type OrderStatus = "selected" | "confirmed" | "in_progress" | "completed";

export type AnalysisData = Record<string, string | string[]>;

/** 顾客选择的造型方向；仅理发工作台使用，nail/makeup 固定为 all */
export type Audience = "male" | "female" | "all";

export interface Scheme {
  /** 方案内唯一 id，同时也是参考款式 id（如 hair-04） */
  id: string;
  styleId: string;
  title: string;
  color: string;
  reason: string;
  points: string[];
  refImage: string;
  tryonImage: string | null;
  tryonStatus: "pending" | "done" | "failed";
  techNotes: string[];
}

export interface StylistState {
  confirmedAt?: number;
  startedAt?: number;
  completedAt?: number;
  feedback?: string;
}

export interface Consultation {
  id: string;
  code: string;
  workbench: WorkbenchId;
  audience?: Audience;
  status: ConsultationStatus;
  createdAt: number;
  updatedAt: number;
  analysis: AnalysisData | null;
  schemes: Scheme[];
  selectedSchemeId: string | null;
  note: string;
  stylist: StylistState;
  originalDeleted: boolean;
  error: string | null;
  consentAt: number;
}

export interface StyleTags {
  faceShapes?: string[];
  skinTones?: string[];
  vibes?: string[];
  hairLengths?: string[];
  handShapes?: string[];
  fingerLengths?: string[];
  nailBeds?: string[];
  eyeShapes?: string[];
  skinTypes?: string[];
}

export interface StyleItem {
  id: string;
  title: string;
  color: string;
  desc: string;
  /** 发型库中的适用方向（仅 hair 方案设置） */
  audience?: "male" | "female";
  tags: StyleTags;
  techNotes: string[];
  tryonPrompt: string;
  genPrompt: string;
  image: string;
}

export interface PublicConsultation extends Omit<Consultation, "error"> {
  error: string | null;
}
