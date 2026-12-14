import { NextRequest, NextResponse } from "next/server";
import { deleteConsultation, getConsultation, updateConsultation } from "@/lib/store";
import { ORDER_STATUSES } from "@/lib/workbenches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

interface Context {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  const consultation = getConsultation(id);
  if (!consultation) {
    return NextResponse.json({ error: "记录不存在或已被删除" }, { status: 404, headers: NO_STORE });
  }
  return NextResponse.json(consultation, { headers: NO_STORE });
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const consultation = getConsultation(id);
  if (!consultation) {
    return NextResponse.json({ error: "记录不存在或已被删除" }, { status: 404, headers: NO_STORE });
  }
  const body = (await request.json().catch(() => null)) as
    | { action?: unknown; schemeId?: unknown; note?: unknown }
    | null;
  if (!body || body.action !== "select") {
    return NextResponse.json({ error: "不支持的操作" }, { status: 400, headers: NO_STORE });
  }
  const schemeId = typeof body.schemeId === "string" ? body.schemeId : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";
  const canChoose =
    consultation.status === "ready" ||
    (consultation.status === "selected" && !consultation.stylist.confirmedAt);
  if (!canChoose) {
    if ((ORDER_STATUSES as readonly string[]).includes(consultation.status)) {
      return NextResponse.json(
        { error: "方案已进入接单流程，如需更换方案请联系技师或重新上传照片" },
        { status: 409, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { error: "当前状态还不能选择方案，请稍候" },
      { status: 409, headers: NO_STORE },
    );
  }
  if (!consultation.schemes.some((scheme) => scheme.id === schemeId)) {
    return NextResponse.json({ error: "所选方案不存在" }, { status: 400, headers: NO_STORE });
  }
  const updated = updateConsultation(id, (current) => {
    current.selectedSchemeId = schemeId;
    current.note = note;
    current.status = "selected";
  });
  return NextResponse.json(updated, { headers: NO_STORE });
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  const deleted = deleteConsultation(id);
  if (!deleted) {
    return NextResponse.json({ error: "记录不存在或已被删除" }, { status: 404, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
