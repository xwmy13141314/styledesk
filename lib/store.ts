import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Audience, Consultation, WorkbenchId } from "./types";

interface Database {
  consultations: Consultation[];
}

export function dataDir(): string {
  return process.env.STYLE_DESK_DATA_DIR
    ? path.resolve(process.env.STYLE_DESK_DATA_DIR)
    : path.join(process.cwd(), "data");
}

function dbFile(): string {
  return path.join(dataDir(), "db.json");
}

function resultsRoot(): string {
  return path.join(dataDir(), "results");
}

function tempRoot(): string {
  return path.join(dataDir(), "temp");
}

function readDb(): Database {
  try {
    const raw = fs.readFileSync(dbFile(), "utf8");
    const parsed = JSON.parse(raw) as Database;
    if (!parsed || !Array.isArray(parsed.consultations)) return { consultations: [] };
    return parsed;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "ENOENT") {
      return { consultations: [] };
    }
    throw error;
  }
}

function writeDb(db: Database): void {
  fs.mkdirSync(dataDir(), { recursive: true });
  const target = dbFile();
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, target);
}

const CODE_PREFIX: Record<WorkbenchId, string> = { hair: "H", nail: "N", makeup: "M" };

function newId(existing: Set<string>): string {
  for (let i = 0; i < 30; i += 1) {
    const id = crypto.randomBytes(5).toString("hex");
    if (!existing.has(id)) return id;
  }
  throw new Error("无法生成唯一编号");
}

export function createConsultation(workbench: WorkbenchId, audience: Audience = "all"): Consultation {
  const db = readDb();
  const now = Date.now();
  const id = newId(new Set(db.consultations.map((item) => item.id)));
  let code = "";
  do {
    code = `${CODE_PREFIX[workbench]}-${crypto.randomInt(1000, 10000)}`;
  } while (db.consultations.some((item) => item.code === code));
  const consultation: Consultation = {
    id,
    code,
    workbench,
    audience,
    status: "analyzing",
    createdAt: now,
    updatedAt: now,
    analysis: null,
    schemes: [],
    selectedSchemeId: null,
    note: "",
    stylist: {},
    originalDeleted: false,
    error: null,
    consentAt: now,
  };
  db.consultations.push(consultation);
  writeDb(db);
  return consultation;
}

export function getConsultation(id: string): Consultation | null {
  return readDb().consultations.find((item) => item.id === id) ?? null;
}

export function updateConsultation(
  id: string,
  updater: (consultation: Consultation) => void,
): Consultation | null {
  const db = readDb();
  const consultation = db.consultations.find((item) => item.id === id);
  if (!consultation) return null;
  updater(consultation);
  consultation.updatedAt = Date.now();
  writeDb(db);
  return consultation;
}

export function listConsultations(): Consultation[] {
  return [...readDb().consultations].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function deleteConsultation(id: string): boolean {
  const db = readDb();
  const before = db.consultations.length;
  db.consultations = db.consultations.filter((item) => item.id !== id);
  if (db.consultations.length === before) return false;
  writeDb(db);
  cleanupConsultationFiles(id);
  return true;
}

export function writeTempImage(id: string, buffer: Buffer, ext: string): string {
  fs.mkdirSync(tempRoot(), { recursive: true, mode: 0o700 });
  const target = path.join(tempRoot(), `${id}.${ext}`);
  fs.writeFileSync(target, buffer, { mode: 0o600 });
  return target;
}

export function deleteTempImages(id: string): void {
  try {
    if (!fs.existsSync(tempRoot())) return;
    for (const name of fs.readdirSync(tempRoot())) {
      if (name.startsWith(`${id}.`)) {
        fs.rmSync(path.join(tempRoot(), name), { force: true });
      }
    }
  } catch (error) {
    console.error(`[store] 清理临时原图失败 ${id}`, error);
  }
}

function cleanupConsultationFiles(id: string): void {
  try {
    fs.rmSync(path.join(resultsRoot(), id), { recursive: true, force: true });
  } catch (error) {
    console.error(`[store] 清理结果图失败 ${id}`, error);
  }
  deleteTempImages(id);
}

/** 根据文件头判断图片真实格式（API 可能返回 PNG/JPEG/WebP） */
export function detectImageFormat(buffer: Buffer): "jpg" | "png" | "webp" {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return "png";
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return "webp";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpg";
  }
  return "jpg";
}

export function saveResultImage(id: string, styleId: string, buffer: Buffer): string {
  const dir = path.join(resultsRoot(), id);
  fs.mkdirSync(dir, { recursive: true });
  const ext = detectImageFormat(buffer);
  fs.writeFileSync(path.join(dir, `${styleId}.${ext}`), buffer);
  return `/api/files/results/${id}/${styleId}.${ext}`;
}

/** 校验并读取结果图路径；非法或不存在返回 null */
export function getResultFilePath(id: string, styleId: string): string | null {
  if (!/^[a-z0-9]+$/.test(id) || !/^[a-z0-9-]+$/.test(styleId)) return null;
  for (const ext of ["jpg", "png", "webp"]) {
    const file = path.join(resultsRoot(), id, `${styleId}.${ext}`);
    if (fs.existsSync(file)) return file;
  }
  return null;
}
