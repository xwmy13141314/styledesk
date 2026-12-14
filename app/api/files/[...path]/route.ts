import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import { getResultFilePath } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Context {
  params: Promise<{ path: string[] }>;
}

export async function GET(_request: NextRequest, { params }: Context) {
  const { path } = await params;
  if (!Array.isArray(path) || path.length !== 3 || path[0] !== "results") {
    return NextResponse.json({ error: "未找到文件" }, { status: 404 });
  }
  const styleFile = path[2].replace(/\.(?:jpe?g|png|webp)$/i, "");
  const file = getResultFilePath(path[1], styleFile);
  if (!file) {
    return NextResponse.json({ error: "未找到文件" }, { status: 404 });
  }
  try {
    const data = fs.readFileSync(file);
    // 早期版本曾把 PNG 字节写成 .jpg，这里按文件头返回真实 MIME，避免浏览器显示异常
    const mime =
      data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47
        ? "image/png"
        : data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP"
          ? "image/webp"
          : "image/jpeg";
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(data.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "未找到文件" }, { status: 404 });
  }
}
