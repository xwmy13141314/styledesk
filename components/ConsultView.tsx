"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Copy, Refresh, Shield, Sparkle } from "./Icons";
import { Logo } from "./Logo";
import { analysisAvoid, analysisChips, analysisProfile, analysisVibe } from "@/lib/analysis";
import type { Consultation, Scheme } from "@/lib/types";
import { STATUS_LABEL, WORKBENCHES, formatDateTime, type WorkbenchConfig } from "@/lib/workbenches";

const POLL_MS = 3000;
const ORDER_FLOW = ["selected", "confirmed", "in_progress", "completed"] as const;
type OrderFlowStatus = (typeof ORDER_FLOW)[number];

function schemeById(record: Consultation, id: string | null): Scheme | null {
  if (!id) return null;
  return record.schemes.find((scheme) => scheme.id === id) ?? null;
}

function errorFrom(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "error" in data) {
    const value = (data as { error?: unknown }).error;
    if (typeof value === "string" && value) return value;
  }
  return fallback;
}

export function ConsultView() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const router = useRouter();
  const [record, setRecord] = useState<Consultation | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [networkError, setNetworkError] = useState(false);
  const [pendingScheme, setPendingScheme] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [origin, setOrigin] = useState("");
  const initializedRef = useRef<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/consultations/${id}`, { cache: "no-store" });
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
      setNetworkError(false);
      setLoading(false);
    } catch {
      setNetworkError(true);
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    void load();
  }, [id, load]);

  useEffect(() => {
    if (!record || initializedRef.current === record.id) return;
    initializedRef.current = record.id;
    if (record.selectedSchemeId) setPendingScheme(record.selectedSchemeId);
    setNote(record.note || "");
  }, [record]);

  const status = record?.status;
  const pollActive =
    status === "analyzing" ||
    status === "generating" ||
    status === "selected" ||
    status === "confirmed" ||
    status === "in_progress";
  useEffect(() => {
    if (!id || !pollActive) return;
    const timer = setInterval(() => {
      void load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [id, pollActive, load]);

  async function confirmSelection() {
    if (!pendingScheme || submitting) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const response = await fetch(`/api/consultations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "select", schemeId: pendingScheme, note }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok || !data) {
        setActionError(errorFrom(data, "确认失败，请稍后重试"));
        return;
      }
      setRecord(data as Consultation);
      setAskDelete(false);
    } catch {
      setActionError("网络异常，请重试");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyStylistLink() {
    if (!origin || !record) return;
    const url = `${origin}/stylist/${record.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      try {
        const element = document.createElement("textarea");
        element.value = url;
        element.style.position = "fixed";
        element.style.opacity = "0";
        document.body.appendChild(element);
        element.select();
        document.execCommand("copy");
        document.body.removeChild(element);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      } catch {
        setActionError("复制失败，请长按链接手动复制");
      }
    }
  }

  async function deleteRecord() {
    if (!askDelete) {
      setAskDelete(true);
      return;
    }
    setActionError(null);
    try {
      const response = await fetch(`/api/consultations/${id}`, { method: "DELETE" });
      if (response.ok) {
        router.push("/");
        return;
      }
      setActionError("删除失败，请稍后重试");
    } catch {
      setActionError("网络异常，删除失败");
    }
  }

  const wb = record ? WORKBENCHES[record.workbench] : null;
  const vars = wb
    ? ({ "--accent": wb.accent, "--soft": wb.accentSoft, "--deep": wb.accentDeep } as CSSProperties)
    : undefined;
  const isReady = record?.status === "ready";
  const isOrder = record ? (ORDER_FLOW as readonly string[]).includes(record.status) : false;

  return (
    <div className="page" style={vars}>
      <header className="subheader">
        <Link href={wb ? `/${wb.id}` : "/"} className="back-btn" aria-label={wb ? "返回上传照片" : "返回首页"}>
          <ArrowLeft size={20} />
        </Link>
        <Logo />
        <span className="header-tag">{record ? record.code : "CONSULT"}</span>
      </header>

      <main className={`consult-main${isReady ? " has-bar" : ""}${isOrder ? " is-order" : ""}`}>
        {loading ? (
          <div className="center-state">
            <span className="spinner" aria-label="加载中" />
            <p>正在加载这次造型记录…</p>
          </div>
        ) : notFound || !record || !wb ? (
          <div className="center-state">
            <span className="state-badge">
              <Sparkle size={22} />
            </span>
            <h1>{networkError ? "暂时连不上服务" : "没找到这次记录"}</h1>
            <p className="state-sub">
              {networkError ? "请检查网络后重试。" : "记录可能已被删除，或者链接不完整。可以重新拍一张照片开始。"}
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
              <Link href="/" className="btn btn-outline">
                返回首页
              </Link>
            </div>
          </div>
        ) : record.status === "analyzing" || record.status === "generating" ? (
          <ProcessingView record={record} wb={wb} />
        ) : record.status === "failed" ? (
          <FailedView record={record} wb={wb} />
        ) : record.status === "ready" ? (
          <ReadyView
            record={record}
            wb={wb}
            pendingScheme={pendingScheme}
            onPick={(nextId) => {
              setPendingScheme(nextId || null);
              setActionError(null);
            }}
            note={note}
            onNoteChange={setNote}
            submitting={submitting}
            actionError={actionError}
            onConfirm={() => void confirmSelection()}
          />
        ) : (
          <OrderView
            record={record}
            wb={wb}
            origin={origin}
            copied={copied}
            onCopy={() => void copyStylistLink()}
            askDelete={askDelete}
            onDelete={() => void deleteRecord()}
            actionError={actionError}
          />
        )}
      </main>
    </div>
  );
}

function ProcessingView({ record, wb }: { record: Consultation; wb: WorkbenchConfig }) {
  const activeStep = record.status === "analyzing" ? 0 : 3;
  return (
    <div className="state-page">
      <section className="processing-hero">
        <div className="scan-ring">
          <span className="scan-char">{wb.char}</span>
        </div>
        <p className="kicker">
          <span className="kicker-line" />
          {wb.name} · 正在定制
        </p>
        <h1>{record.status === "analyzing" ? "正在阅读你的照片…" : "正在为你生成 3 套方案…"}</h1>
        <p className="state-sub">
          预计需要 1-3 分钟，请保持页面开启。
          {record.originalDeleted ? "原图已删除。" : "生成结束后原图会立即删除。"}
        </p>
        <div className="mini-meta">
          <span className="order-code">{record.code}</span>
          <span>创建于 {formatDateTime(record.createdAt)}</span>
        </div>
      </section>

      <ol className="progress-steps">
        {wb.analyzingSteps.map((step, index) => {
          const state = index < activeStep ? "done" : index === activeStep ? "active" : "todo";
          return (
            <li key={index} className={`progress-step is-${state}`}>
              <span className="step-icon">
                {state === "done" ? <Check size={14} /> : state === "active" ? <span className="mini-spin" /> : index + 1}
              </span>
              <span>{step}</span>
            </li>
          );
        })}
      </ol>

      <div className="skeleton-grid" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <div className="skeleton-card" key={index}>
            <div className="skeleton-img" />
            <div className="skeleton-line w70" />
            <div className="skeleton-line" />
            <div className="skeleton-line w50" />
          </div>
        ))}
      </div>
      <p className="processing-tip">
        <Sparkle size={14} /> 试戴效果由 AI 合成，仅供到店沟通参考，请以技师最终判断为准。
      </p>
    </div>
  );
}

function FailedView({ record, wb }: { record: Consultation; wb: WorkbenchConfig }) {
  return (
    <div className="state-page">
      <section className="panel error-card">
        <span className="state-badge error">
          <Refresh size={24} />
        </span>
        <p className="kicker">
          <span className="kicker-line" />
          生成中断
        </p>
        <h1>这次没能完成方案</h1>
        <p className="state-sub">{record.error || "AI 服务暂时不可用，请稍后重新上传照片。"}</p>
        <p className="privacy-line">
          <Shield size={14} /> {record.originalDeleted ? "原图已删除，记录中只保留本次信息。" : "原图会在处理结束后立即删除。"}
        </p>
        <div className="button-row">
          <Link href={`/${wb.id}`} className="btn btn-primary">
            重新上传照片 <ArrowRight size={16} />
          </Link>
          <Link href="/" className="btn btn-outline">
            返回首页
          </Link>
        </div>
      </section>
    </div>
  );
}

function ReadyView({
  record,
  wb,
  pendingScheme,
  onPick,
  note,
  onNoteChange,
  submitting,
  actionError,
  onConfirm,
}: {
  record: Consultation;
  wb: WorkbenchConfig;
  pendingScheme: string | null;
  onPick: (id: string) => void;
  note: string;
  onNoteChange: (value: string) => void;
  submitting: boolean;
  actionError: string | null;
  onConfirm: () => void;
}) {
  const chips = analysisChips(record.workbench, record.analysis);
  const profile = analysisProfile(record.analysis);
  const vibe = analysisVibe(record.analysis);
  const avoid = analysisAvoid(record.analysis);
  const selected = schemeById(record, pendingScheme);
  return (
    <>
      <section className="analysis-card">
        <div className="analysis-head">
          <p className="kicker">
            <span className="kicker-line" />
            {wb.name} · 你的专属画像
          </p>
          <span className="order-code">{record.code}</span>
        </div>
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
            <span>气质关键词</span>
            {vibe}
          </p>
        )}
        {avoid.length > 0 && (
          <div className="avoid-row">
            <span className="avoid-label">
              <Shield size={14} /> 避雷提示
            </span>
            <ul>
              {avoid.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="scheme-section" id="schemes">
        <div className="section-head">
          <div>
            <p className="kicker">
              <span className="kicker-line" />
              STEP 03 · 3 套方案
            </p>
            <h2>为你挑的 {record.schemes.length} 套方案</h2>
          </div>
          <p className="section-note">点击方案即可选中，对比试戴效果再做决定</p>
        </div>
        <div className="scheme-grid">
          {record.schemes.map((scheme, index) => (
            <SchemeCard
              key={scheme.id}
              scheme={scheme}
              index={index}
              selected={pendingScheme === scheme.id}
              onSelect={() => onPick(scheme.id)}
              disclaimer={wb.tryonDisclaimer}
            />
          ))}
        </div>
        <p className="scheme-foot">
          不满意？可以{" "}
          <Link href={`/${wb.id}`} className="text-link">
            重新拍一张
          </Link>{" "}
          或{" "}
          <Link href="/" className="text-link">
            换个工作台
          </Link>
          。
        </p>
      </section>

      <div className="confirm-bar">
        <div className="confirm-inner">
          {selected ? (
            <>
              <div className="confirm-top">
                <div>
                  <span className="confirm-label">已选方案</span>
                  <strong>{selected.title}</strong>
                </div>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    onPick("");
                    document.getElementById("schemes")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                >
                  换一套
                </button>
              </div>
              <input
                className="note-input"
                type="text"
                value={note}
                maxLength={200}
                onChange={(event) => onNoteChange(event.target.value)}
                placeholder={wb.noteLabel}
                aria-label={wb.noteLabel}
              />
              <button type="button" className="btn btn-primary btn-block" disabled={submitting} onClick={onConfirm}>
                {submitting ? "正在确认…" : "确认这套，发送给技师"}
                {!submitting && <ArrowRight size={18} />}
              </button>
              {actionError && (
                <p className="form-error" role="alert">
                  {actionError}
                </p>
              )}
            </>
          ) : (
            <div className="confirm-empty">
              <Sparkle size={16} />
              <span>对比上面 {record.schemes.length} 套试戴效果，点选你最喜欢的一套</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function SchemeCard({
  scheme,
  index,
  selected,
  onSelect,
  disclaimer,
}: {
  scheme: Scheme;
  index: number;
  selected: boolean;
  onSelect: () => void;
  disclaimer: string;
}) {
  return (
    <article className={`scheme-card${selected ? " is-selected" : ""}`}>
      <button
        type="button"
        className="scheme-media"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`选择方案：${scheme.title}`}
      >
        {scheme.tryonImage ? (
          <img src={scheme.tryonImage} alt={`${scheme.title} 试戴效果`} />
        ) : scheme.tryonStatus === "failed" ? (
          <div className="scheme-fallback">
            <span>这张试戴图没有生成成功</span>
            <small>可参考下方原款图，或重新上传再试</small>
          </div>
        ) : (
          <div className="scheme-fallback">
            <span className="mini-spin" />
            <small>试戴图生成中…</small>
          </div>
        )}
        <span className="scheme-tag">方案 {String(index + 1).padStart(2, "0")} · 试戴效果</span>
        <span className="scheme-check" aria-hidden="true">
          <Check size={16} />
        </span>
      </button>
      <div className="scheme-body">
        <div className="scheme-head">
          <h3>{scheme.title}</h3>
          <button
            type="button"
            className={`pick-btn${selected ? " is-selected" : ""}`}
            onClick={onSelect}
            aria-pressed={selected}
          >
            {selected ? "已选中" : "选这套"}
          </button>
        </div>
        {scheme.color && <span className="color-chip">{scheme.color}</span>}
        <p className="scheme-reason">{scheme.reason}</p>
        {scheme.points.length > 0 && (
          <ul className="point-list">
            {scheme.points.map((point, pointIndex) => (
              <li key={pointIndex}>{point}</li>
            ))}
          </ul>
        )}
        <div className="ref-row">
          <img src={scheme.refImage} alt={`${scheme.title} 参考款式`} loading="lazy" />
          <div>
            <span className="ref-label">参考原款</span>
            <span className="ref-note">{disclaimer}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function OrderView({
  record,
  wb,
  origin,
  copied,
  onCopy,
  askDelete,
  onDelete,
  actionError,
}: {
  record: Consultation;
  wb: WorkbenchConfig;
  origin: string;
  copied: boolean;
  onCopy: () => void;
  askDelete: boolean;
  onDelete: () => void;
  actionError: string | null;
}) {
  const scheme = schemeById(record, record.selectedSchemeId) ?? record.schemes[0] ?? null;
  const status = record.status as OrderFlowStatus;
  const statusIndex = Math.max(0, ORDER_FLOW.indexOf(status));
  const isCompleted = status === "completed";
  const messages: Record<OrderFlowStatus, { title: string; sub: string }> = {
    selected: {
      title: "方案已发送给技师",
      sub: `把下面的链接发给${wb.provider}，对方打开即可看到你选的方案与要点。`,
    },
    confirmed: {
      title: `${wb.provider}已确认接单`,
      sub: `对方已经看过你的方案。到店后请再次确认试戴效果与细节。`,
    },
    in_progress: {
      title: "造型进行中",
      sub: `${wb.provider}已开始为你服务，完成后会在这里更新结果。`,
    },
    completed: {
      title: "本次造型已完成",
      sub: "希望这次的结果让你满意，下次可以换个工作台再试试。",
    },
  };
  const message = messages[status] ?? { title: STATUS_LABEL[record.status], sub: "" };
  const steps: { key: string; label: string; time?: number }[] = [
    { key: "selected", label: "已选方案", time: record.createdAt },
    { key: "confirmed", label: `${wb.provider}确认`, time: record.stylist.confirmedAt },
    { key: "in_progress", label: "开始服务", time: record.stylist.startedAt },
    { key: "completed", label: "完成", time: record.stylist.completedAt },
  ];
  const stylistUrl = origin ? `${origin}/stylist/${record.id}` : "";

  return (
    <>
      <section className="order-hero">
        <div className="order-hero-head">
          <span className={`status-badge status-${record.status}`}>
            <Check size={14} /> {STATUS_LABEL[record.status]}
          </span>
          <span className="order-code">{record.code}</span>
        </div>
        <h1>{message.title}</h1>
        <p className="state-sub">{message.sub}</p>
        {scheme && (
          <div className="order-scheme">
            <div className="order-scheme-img">
              <img src={scheme.tryonImage ?? scheme.refImage} alt={`${scheme.title} 效果图`} />
              <span className="scheme-tag">{scheme.tryonImage ? "你选择的方案" : "参考原款"}</span>
            </div>
            <div className="order-scheme-info">
              <p className="kicker">
                <span className="kicker-line" />
                {wb.name}
              </p>
              <h2>{scheme.title}</h2>
              {scheme.color && <span className="color-chip">{scheme.color}</span>}
              <p className="scheme-reason">{scheme.reason}</p>
              {record.note && (
                <div className="note-quote">
                  <span>你的留言</span>
                  <p>“{record.note}”</p>
                </div>
              )}
              {scheme.techNotes.length > 0 && (
                <div className="tech-box">
                  <span className="tech-label">给{wb.provider}的重点</span>
                  <ul className="tech-list">
                    {scheme.techNotes.slice(0, 3).map((techNote, index) => (
                      <li key={index}>
                        <Check size={13} />
                        {techNote}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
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

      {!isCompleted && (
        <section className="share-card">
          <div className="share-head">
            <span className="share-icon">
              <Shield size={20} />
            </span>
            <div>
              <h3>把这页交给{wb.provider}</h3>
              <p>无需登录。{wb.provider}打开链接即可查看方案、要点并更新服务进度。</p>
            </div>
          </div>
          <div className="share-link">
            <code>{stylistUrl || "正在生成链接…"}</code>
            <button type="button" className="btn btn-dark btn-small" onClick={onCopy} disabled={!stylistUrl}>
              {copied ? (
                <>
                  <Check size={14} /> 已复制
                </>
              ) : (
                <>
                  <Copy size={14} /> 复制链接
                </>
              )}
            </button>
          </div>
          {stylistUrl && (
            <a href={stylistUrl} className="btn btn-primary btn-block" target="_blank" rel="noreferrer">
              打开技师端 <ArrowRight size={16} />
            </a>
          )}
        </section>
      )}

      {isCompleted && record.stylist.feedback && (
        <section className="feedback-card">
          <p className="kicker">
            <span className="kicker-line" />
            技师记录
          </p>
          <p>{record.stylist.feedback}</p>
        </section>
      )}

      <div className="order-actions">
        <Link href={`/${wb.id}`} className="btn btn-outline">
          重新拍一张
        </Link>
        <Link href="/" className="btn btn-outline">
          返回首页
        </Link>
      </div>
      <div className="delete-zone">
        <button type="button" className={`text-link${askDelete ? " danger" : ""}`} onClick={onDelete}>
          {askDelete ? "再次点击确认删除（含结果图与技师记录）" : "删除这次记录"}
        </button>
      </div>
      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}
    </>
  );
}
