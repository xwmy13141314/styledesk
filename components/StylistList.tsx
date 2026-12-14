"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Refresh } from "./Icons";
import { Logo } from "./Logo";
import type { Consultation } from "@/lib/types";
import { ORDER_STATUS_LABEL, WORKBENCHES, formatDateTime } from "@/lib/workbenches";

type Tab = "active" | "done" | "all";

export function StylistList() {
  const [orders, setOrders] = useState<Consultation[] | null>(null);
  const [tab, setTab] = useState<Tab>("active");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/orders", { cache: "no-store" });
      const data = (await response.json().catch(() => null)) as
        | { orders?: Consultation[]; error?: string }
        | null;
      if (!response.ok || !data?.orders) {
        setError(data?.error || "工单加载失败，请稍后重试");
        return;
      }
      setOrders(data.orders);
      setError(null);
    } catch {
      setError("网络异常，请检查连接后重试");
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, 8000);
    return () => clearInterval(timer);
  }, [load]);

  const all = orders ?? [];
  const active = all.filter((order) => order.status !== "completed");
  const done = all.filter((order) => order.status === "completed");
  const visible = tab === "active" ? active : tab === "done" ? done : all;
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "active", label: "进行中", count: active.length },
    { key: "done", label: "已完成", count: done.length },
    { key: "all", label: "全部", count: all.length },
  ];

  return (
    <div className="page">
      <header className="subheader">
        <Link href="/" className="back-btn" aria-label="返回首页">
          <ArrowLeft size={20} />
        </Link>
        <Logo />
        <span className="header-tag">技师端</span>
      </header>

      <main className="stylist-main">
        <section className="stylist-intro">
          <p className="kicker">
            <span className="kicker-line" />
            FOR STYLISTS
          </p>
          <h1>技师工作台</h1>
          <p className="intro-sub">
            顾客确认方案后，工单会出现在这里。打开工单查看方案与要点，确认接单、开始服务、记录结果。
          </p>
        </section>

        <div className="tab-row" role="tablist" aria-label="工单筛选">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              className={`tab-btn${tab === item.key ? " is-active" : ""}`}
              onClick={() => setTab(item.key)}
            >
              {item.label}
              <span>{item.count}</span>
            </button>
          ))}
          <button type="button" className="refresh-btn" onClick={() => void load()} aria-label="刷新工单">
            <Refresh size={16} />
          </button>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {orders === null && !error ? (
          <div className="center-state compact">
            <span className="spinner" aria-label="加载中" />
            <p>正在加载工单…</p>
          </div>
        ) : visible.length === 0 ? (
          <div className="empty-state">
            <span className="empty-mark" aria-hidden="true">
              空
            </span>
            <h2>{tab === "done" ? "还没有已完成的工单" : tab === "active" ? "暂时没有进行中的工单" : "还没有工单"}</h2>
            <p>顾客在方案页确认选择后，把页面上的技师端链接发给你；打开链接或在本页刷新即可看到。</p>
          </div>
        ) : (
          <div className="order-list">
            {visible.map((order) => {
              const wb = WORKBENCHES[order.workbench];
              const scheme =
                order.schemes.find((item) => item.id === order.selectedSchemeId) ?? order.schemes[0] ?? null;
              return (
                <Link key={order.id} href={`/stylist/${order.id}`} className="order-card">
                  <div className="order-thumb">
                    {scheme ? (
                      <img src={scheme.tryonImage ?? scheme.refImage} alt={scheme.title} loading="lazy" />
                    ) : (
                      <span>{wb.char}</span>
                    )}
                  </div>
                  <div className="order-info">
                    <div className="order-top">
                      <span className="wb-pill" style={{ "--pill": wb.accent } as CSSProperties}>
                        {wb.shortName}
                      </span>
                      <span className="order-code">{order.code}</span>
                      <span className={`status-badge status-${order.status}`}>{ORDER_STATUS_LABEL[order.status]}</span>
                    </div>
                    <h3>{scheme?.title ?? "待选方案"}</h3>
                    <p className="order-meta">
                      {formatDateTime(order.updatedAt)} 更新 · 顾客确认于 {formatDateTime(order.createdAt)}
                    </p>
                    {order.note && <p className="order-note">“{order.note}”</p>}
                  </div>
                  <span className="order-go" aria-hidden="true">
                    <ArrowRight size={16} />
                  </span>
                </Link>
              );
            })}
          </div>
        )}

        <p className="stylist-foot">演示版技师端不设账号，拥有链接即可查看工单。请只把链接发给负责本次服务的技师。</p>
      </main>
    </div>
  );
}
