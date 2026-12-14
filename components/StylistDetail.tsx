"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Refresh } from "./Icons";
import { Logo } from "./Logo";
import { analysisAvoid, analysisChips, analysisProfile, analysisVibe } from "@/lib/analysis";
import type { Consultation } from "@/lib/types";
import {
  ORDER_STATUS_LABEL,
  WORKBENCHES,
  formatDateTime,
  type WorkbenchConfig,
} from "@/lib/workbenches";

const FLOW = ["selected", "confirmed", "in_progress", "completed"] as const;
type FlowStatus = (typeof FLOW)[number];

function isFlowStatus(status: Consultation["status"]): status is FlowStatus {
  return (FLOW as readonly string[]).includes(status);
}

const ACTIONS: Partial<Record<FlowStatus, { action: string; label: string; help: string }>> = {
  selected: {
    action: "confirm",
    label: "确认接单",
    help: "顾客已确认方案，等待你接单。请核对下方方案与要点后确认接单。",
  },
  confirmed: {
    action: "start",
    label: "开始服务",
    help: "已接单。顾客到店后点击「开始服务」。",
  },
  in_progress: {
    action: "complete",
    label: "完成服务",
    help: "服务中。完成后点击「完成服务」，可顺便写下最终效果或反馈。",
  },
};

export function StylistDetail() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [record, setRecord] = useState<Consultation | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [networkError, setNetworkError] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackTouched, setFeedbackTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initializedRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/orders/${id}`, { cache: "no-store" });
      if (response.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      if (!response.ok) {
        setNetworkError(true);
        setLoading(false);
        return;
      }
      const data = (await response.json()) as Consultation;
      setRecord(data);
      if (initializedRef.current !== data.id) {
        initializedRef.current = data.id;
        setFeedback(data.stylist.feedback ?? "");
      }
      setNetworkError(false);
      setLoading(false);
    } catch {
      setNetworkError(true);
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) void load();
  }, [id, load]);

  const pollActive = Boolean(record) && record?.status !== "completed";
  useEffect(() => {
    if (!id || !pollActive) return;
    const timer = setInterval(() => {
      void load();
    }, 4000);
    return () => clearInterval(timer);
  }, [id, pollActive, load]);

  async function patch(action: string, extra?: Record<string, unknown>): Promise<boolean> {
    if (busyAction) return false;
    setBusyAction(action);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!response.ok || !data) {
        setError(typeof data?.error === "string" ? data.error : "操作失败，请稍后重试");
        return false;
      }
      const next = data as unknown as Consultation;
      setRecord(next);
      setFeedback(next.stylist.feedback ?? "");
      setFeedbackTouched(false);
      return true;
    } catch {
      setError("网络异常，请重试");
      return false;
    } finally {
      setBusyAction(null);
    }
  }

  const wb = record ? WORKBENCHES[record.workbench] : null;
  const vars = wb
    ? ({ "--accent": wb.accent, "--soft": wb.accentSoft, "--deep": wb.accentDeep } as CSSProperties)
    : undefined;
  const flowStatus = record && isFlowStatus(record.status) ? record.status : null;

  return (
    <div className="page" style={vars}>
      <header className="subheader">
        <Link href="/stylist" className="back-btn" aria-label="返回工单列表">
          <ArrowLeft size={20} />
        </Link>
        <Logo />
        <span className="header-tag">技师视角</span>
      </header>

      <main className="stylist-main detail-main">
        {loading ? (
          <div className="center-state">
            <span className="spinner" aria-label="加载中" />
            <p>正在加载工单…</p>
          </div>
        ) : notFound || !record || !wb ? (
          <div className="center-state">
            <span className="state-badge">
              <Refresh size={22} />
            </span>
            <h1>{networkError ? "暂时连不上服务" : "没找到这张工单"}</h1>
            <p className="state-sub">
              {networkError ? "请检查网络后重试。" : "链接可能不完整，或记录已被顾客删除。"}
            </p>
            <div className="button-row">
              {networkError && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setLoading(true);
                    setNetworkError(false);
                    void load();
                  }}
                >
                  <Refresh size={16} /> 重试
                </button>
              )}
              <Link href="/stylist" className="btn btn-outline">
                返回工单列表
              </Link>
            </div>
          </div>
        ) : !flowStatus ? (
          <div className="state-page">
            <section className="panel error-card">
              <span className="state-badge">
                <Refresh size={22} />
              </span>
              <h1>
                {record.status === "ready" || record.status === "analyzing" || record.status === "generating"
                  ? "顾客还没有确认方案"
                  : "顾客的方案没有生成成功"}
              </h1>
              <p className="state-sub">
                {record.status === "ready" || record.status === "analyzing" || record.status === "generating"
                  ? "等顾客在方案页选定并确认后，这里会自动更新。请让顾客把链接发给你，或者保持本页开启。"
                  : record.error || "请让顾客重新上传照片生成方案。"}
              </p>
              <div className="button-row">
                <button type="button" className="btn btn-primary" onClick={() => void load()}>
                  <Refresh size={16} /> 刷新
                </button>
                <Link href="/stylist" className="btn btn-outline">
                  返回工单列表
                </Link>
              </div>
            </section>
          </div>
        ) : (
          <OrderDetail
            record={record}
            wb={wb}
            feedback={feedback}
            feedbackTouched={feedbackTouched}
            saved={saved}
            busyAction={busyAction}
            error={error}
            onFeedbackChange={(value) => {
              setFeedback(value);
              setFeedbackTouched(true);
              setSaved(false);
            }}
            onAction={(action) => {
              void patch(action, { feedback });
            }}
            onSaveFeedback={() => {
              void patch("feedback", { feedback }).then((ok) => {
                if (ok) setSaved(true);
              });
            }}
          />
        )}
      </main>
    </div>
  );
}

function OrderDetail({
  record,
  wb,
  feedback,
  feedbackTouched,
  saved,
  busyAction,
  error,
  onFeedbackChange,
  onAction,
  onSaveFeedback,
}: {
  record: Consultation;
  wb: WorkbenchConfig;
  feedback: string;
  feedbackTouched: boolean;
  saved: boolean;
  busyAction: string | null;
  error: string | null;
  onFeedbackChange: (value: string) => void;
  onAction: (action: string) => void;
  onSaveFeedback: () => void;
}) {
  const status = record.status as FlowStatus;
  const statusIndex = FLOW.indexOf(status);
  const scheme =
    record.schemes.find((item) => item.id === record.selectedSchemeId) ?? record.schemes[0] ?? null;
  const chips = analysisChips(record.workbench, record.analysis);
  const profile = analysisProfile(record.analysis);
  const vibe = analysisVibe(record.analysis);
  const avoid = analysisAvoid(record.analysis);
  const nextAction = ACTIONS[status];
  const help = nextAction?.help ?? "服务已完成，可补充或修改服务反馈，顾客会在方案页看到。";
  const steps: { key: string; label: string; time?: number }[] = [
    { key: "selected", label: "已选方案", time: record.createdAt },
    { key: "confirmed", label: `${wb.provider}确认`, time: record.stylist.confirmedAt },
    { key: "in_progress", label: "开始服务", time: record.stylist.startedAt },
    { key: "completed", label: "完成", time: record.stylist.completedAt },
  ];

  return (
    <>
      <section className="order-head">
        <div>
          <p className="kicker">
            <span className="kicker-line" />
            {wb.name} · 工单 {record.code}
          </p>
          <h1>{scheme?.title ?? "已选方案"}</h1>
          <p className="state-sub">顾客确认于 {formatDateTime(record.createdAt)}</p>
        </div>
        <span className={`status-badge status-${status}`}>{ORDER_STATUS_LABEL[status]}</span>
      </section>

      <ol className="order-timeline">
        {steps.map((step, index) => {
          const state = index < statusIndex ? "done" : index === statusIndex ? "active" : "todo";
          return (
            <li key={step.key} className={`timeline-step is-${state}`}>
              <span className="timeline-dot">{state === "done" ? <Check size={12} /> : index + 1}</span>
              <span className="timeline-label">{step.label}</span>
              <span className="timeline-time">{step.time ? formatDateTime(step.time) : "—"}</span>
            </li>
          );
        })}
      </ol>

      <div className="detail-grid">
        <div className="detail-col">
          {scheme ? (
            <section className="panel scheme-panel">
              <div className="scheme-image-wrap">
                <img src={scheme.tryonImage ?? scheme.refImage} alt={`${scheme.title} 效果图`} />
                <span className="scheme-tag">
                  {scheme.tryonImage ? "顾客选择的试戴效果" : "参考原款（试戴图未生成）"}
                </span>
              </div>
              <div className="scheme-body">
                <div className="scheme-head">
                  <h2>{scheme.title}</h2>
                  {scheme.color && <span className="color-chip">{scheme.color}</span>}
                </div>
                <p className="scheme-reason">{scheme.reason}</p>
                {scheme.points.length > 0 && (
                  <ul className="point-list">
                    {scheme.points.map((point, index) => (
                      <li key={index}>{point}</li>
                    ))}
                  </ul>
                )}
                <div className="tech-box">
                  <span className="tech-label">执行要点</span>
                  <ul className="tech-list">
                    {scheme.techNotes.map((techNote, index) => (
                      <li key={index}>
                        <Check size={14} />
                        {techNote}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="ref-row">
                  <img src={scheme.refImage} alt="参考原款" loading="lazy" />
                  <div>
                    <span className="ref-label">参考原款</span>
                    <span className="ref-note">与顾客确认细节后再开始操作</span>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <section className="panel">
              <p className="state-sub">没有找到顾客选择的方案。</p>
            </section>
          )}
        </div>

        <div className="detail-col">
          <section className="panel">
            <h2 className="panel-title">顾客画像</h2>
            {profile && <p className="analysis-profile">{profile}</p>}
            <div className="chip-row">
              {chips.map((chip) => (
                <span className="info-chip" key={chip.key}>
                  <i>{chip.label}</i>
                  {chip.value}
                </span>
              ))}
            </div>
            {vibe && (
              <p className="analysis-line">
                <span>气质</span>
                {vibe}
              </p>
            )}
            {avoid.length > 0 && (
              <div className="avoid-row">
                <span className="avoid-label">避雷提示</span>
                <ul>
                  {avoid.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="note-quote">
              <span>顾客留言</span>
              <p>{record.note || "没有留言"}</p>
            </div>
          </section>

          <section className="panel action-panel">
            <h2 className="panel-title">服务进度</h2>
            <p className="action-help">{help}</p>
            <textarea
              className="feedback-input"
              rows={3}
              maxLength={300}
              value={feedback}
              placeholder="服务记录 / 结果反馈（选填，顾客可见）"
              onChange={(event) => onFeedbackChange(event.target.value)}
            />
            <div className="action-row">
              {nextAction && (
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  disabled={busyAction !== null}
                  onClick={() => onAction(nextAction.action)}
                >
                  {busyAction === nextAction.action ? "处理中…" : nextAction.label}
                  {busyAction !== nextAction.action && <ArrowRight size={16} />}
                </button>
              )}
              <button
                type="button"
                className="btn btn-outline btn-block"
                disabled={busyAction !== null || !feedbackTouched}
                onClick={onSaveFeedback}
              >
                {saved ? "反馈已保存" : "保存反馈"}
              </button>
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
