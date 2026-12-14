import { NextResponse } from "next/server";
import { listConsultations } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";
import { ORDER_STATUSES } from "@/lib/workbenches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const orders = listConsultations().filter((item) =>
    (ORDER_STATUSES as readonly string[]).includes(item.status),
  );
  return NextResponse.json(
    { orders: orders.map((order) => ({ ...order, status: order.status as OrderStatus })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
