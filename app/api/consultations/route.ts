import { NextRequest, NextResponse } from "next/server";
import { ALLOWED_IMAGE_TYPES, MAX_PHOTO_BYTES, runPipeline } from "@/lib/pipeline";
import { createConsultation, writeTempImage } from "@/lib/store";
import { isWorkbenchId } from "@/lib/workbenches";
import type { Audience } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "请求格式不正确，请重新提交" }, { status: 400 });
  }
  const workbench = form.get("workbench");
  const photo = form.get("photo");
  const consent = form.get("consent");
  const rawAudience = form.get("audience");

  if (!isWorkbenchId(workbench)) {
    return NextResponse.json({ error: "工作台不存在" }, { status: 400 });
  }
  if (consent !== "true") {
    return NextResponse.json({ error: "请先阅读并同意照片处理说明" }, { status: 400 });
  }
  let audience: Audience = "all";
  if (workbench === "hair") {
    if (rawAudience !== "male" && rawAudience !== "female" && rawAudience !== "all") {
      return NextResponse.json({ error: "请选择发型方向：男士发型、女士发型或不限" }, { status: 400 });
    }
    audience = rawAudience;
  }
  if (!(photo instanceof File) || photo.size === 0) {
    return NextResponse.json({ error: "请选择一张照片" }, { status: 400 });
  }
  if (photo.size > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: "照片不能超过 12MB，请压缩后再试" }, { status: 413 });
  }
  const mime = (photo.type || "").toLowerCase();
  const ext = ALLOWED_IMAGE_TYPES[mime];
  if (!ext) {
    return NextResponse.json({ error: "仅支持 JPG、PNG 或 WebP 格式的照片" }, { status: 415 });
  }
  let buffer: Buffer;
  try {
    buffer = Buffer.from(await photo.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "照片读取失败，请重新选择" }, { status: 400 });
  }

  const consultation = createConsultation(workbench, audience);
  writeTempImage(consultation.id, buffer, ext);
  const normalizedMime = mime === "image/jpg" ? "image/jpeg" : mime;
  const dataUrl = `data:${normalizedMime};base64,${buffer.toString("base64")}`;
  // 异步推进 AI 流水线，立即返回让顾客进入进度页
  void runPipeline(consultation.id, dataUrl);
  return NextResponse.json({ id: consultation.id, code: consultation.code }, { status: 201 });
}
