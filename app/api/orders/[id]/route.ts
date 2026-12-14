import { NextRequest, NextResponse } from "next/server";
import { getConsultation, updateConsultation } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";
import { ORDER_STATUSES, STATUS_LABEL } from "@/lib/workbenches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

interface Context {
  params: Promise<{ id: string }>;
}

interface ActionConfig {
  from: OrderStatus;
  to: OrderStatus;
  stamp: "confirmedAt" | "startedAt" | "completedAt";
}

const ACTIONS: Record<string, ActionConfig> = {
  confirm: { from: "selected", to: "confirmed", stamp: "confirmedAt" },
  start: { from: "confirmed", to: "in_progress", stamp: "startedAt" },
  complete: { from: "in_progress", to: "completed", stamp: "completedAt" },
};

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
    | { action?: unknown; feedback?: unknown }
    | null;
  const action = typeof body?.action === "string" ? body.action : "";
  const feedback =
    body && typeof body.feedback === "string" ? body.feedback.trim().slice(0, 300) : undefined;

  if (!(ORDER_STATUSES as readonly string[]).includes(consultation.status)) {
    return NextResponse.json(
      { error: "顾客还没有确认方案，暂时不能操作" },
      { status: 409, headers: NO_STORE },
    );
  }

  if (action === "feedback") {
    const updated = updateConsultation(id, (current) => {
      current.stylist.feedback = feedback ?? "";
    });
    return NextResponse.json(updated, { headers: NO_STORE });
  }

  const config = ACTIONS[action];
  if (!config) {
    return NextResponse.json({ error: "不支持的操作" }, { status: 400, headers: NO_STORE });
  }
  // 重复提交同一动作时保持幂等
  if (consultation.status === config.to) {
    return NextResponse.json(consultation, { headers: NO_STORE });
  }
  if (consultation.status !== config.from) {
    return NextResponse.json(
      {
        error: `当前状态为「${STATUS_LABEL[consultation.status] ?? consultation.status}」，不能执行该操作`,
      },
      { status: 409, headers: NO_STORE },
    );
  }
  const updated = updateConsultation(id, (current) => {
    current.status = config.to;
    current.stylist[config.stamp] = Date.now();
    if (feedback !== undefined) current.stylist.feedback = feedback;
  });
  return NextResponse.json(updated, { headers: NO_STORE });
}
