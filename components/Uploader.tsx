"use client";

import { useEffect, useState, type ChangeEvent, type CSSProperties, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Camera, Check, Shield, Sparkle } from "./Icons";
import { Logo } from "./Logo";
import type { Audience, WorkbenchId } from "@/lib/types";
import { WORKBENCHES } from "@/lib/workbenches";

const ACCEPT = "image/jpeg,image/png,image/webp";
const ACCEPT_LIST = ACCEPT.split(",");
const MAX_BYTES = 12 * 1024 * 1024;

export function Uploader({ workbench }: { workbench: WorkbenchId }) {
  const wb = WORKBENCHES[workbench];
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  // 理发工作台必须由顾客明确选择发型方向，避免混入不适合的性别款式
  const [audience, setAudience] = useState<Audience | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function selectFile(next: File | null | undefined) {
    if (!next) return;
    if (!ACCEPT_LIST.includes(next.type)) {
      setError("仅支持 JPG、PNG 或 WebP 格式的照片");
      return;
    }
    if (next.size > MAX_BYTES) {
      setError("照片不能超过 12MB，请压缩后再试");
      return;
    }
    setError(null);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0];
    event.target.value = "";
    selectFile(next);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    selectFile(event.dataTransfer.files?.[0]);
  }

  async function handleSubmit() {
    if (!file || !consent || busy) return;
    if (workbench === "hair" && !audience) {
      setError("请先选择发型方向：男士发型、女士发型或不限");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("workbench", workbench);
      form.append("consent", "true");
      form.append("audience", workbench === "hair" ? audience : "all");
      form.append("photo", file);
      const response = await fetch("/api/consultations", { method: "POST", body: form });
      const data = (await response.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!response.ok || !data?.id) {
        setError(data?.error || "上传失败，请稍后重试");
        setBusy(false);
        return;
      }
      router.push(`/consult/${data.id}`);
    } catch {
      setError("网络异常，请检查连接后重试");
      setBusy(false);
    }
  }

  const vars = {
    "--accent": wb.accent,
    "--soft": wb.accentSoft,
    "--deep": wb.accentDeep,
  } as CSSProperties;

  return (
    <div className="page wb-page" style={vars}>
      <header className="subheader">
        <Link href="/" className="back-btn" aria-label="返回首页">
          <ArrowLeft size={20} />
        </Link>
        <Logo />
        <span className="header-tag">{wb.en}</span>
      </header>

      <main className="upload-main">
        <section className="upload-intro">
          <p className="kicker">
            <span className="kicker-line" />
            {wb.name} · 第 1 步 / 共 2 步
          </p>
          <h1>{wb.photoTitle}</h1>
          <p className="intro-sub">{wb.description}</p>
        </section>

        <div className="upload-grid">
          <section className="panel upload-panel">
            <div
              className={`upload-zone${preview ? " has-image" : ""}${dragOver ? " is-over" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
            >
              {preview ? (
                <>
                  <img src={preview} alt="待分析照片预览" className="upload-preview" />
                  <div className="upload-overlay">
                    <span className="upload-ready">
                      <Check size={14} /> 照片已就绪
                    </span>
                    <label className="btn btn-light btn-small">
                      重新选择
                      <input type="file" accept={ACCEPT} className="sr-only" onChange={onInputChange} />
                    </label>
                  </div>
                </>
              ) : (
                <label className="upload-empty">
                  <span className="upload-icon">
                    <Camera size={26} />
                  </span>
                  <strong>点击拍照或从相册选择</strong>
                  <span className="upload-hint">支持 JPG / PNG / WebP，不超过 12MB</span>
                  <span className="btn btn-outline btn-small">选择照片</span>
                  <input type="file" accept={ACCEPT} className="sr-only" onChange={onInputChange} />
                </label>
              )}
            </div>
            <p className="photo-hint">
              <Sparkle size={14} /> {wb.photoHint}
            </p>

            {workbench === "hair" && (
              <fieldset className="audience-field">
                <legend>
                  你的发型方向 <span>必选，用于从对应发型库中推荐</span>
                </legend>
                <div className="audience-options" role="radiogroup" aria-label="发型方向">
                  {(
                    [
                      { value: "male", label: "男士发型" },
                      { value: "female", label: "女士发型" },
                      { value: "all", label: "不限" },
                    ] as const
                  ).map((option) => (
                    <label
                      key={option.value}
                      className={`audience-option${audience === option.value ? " is-active" : ""}`}
                    >
                      <input
                        type="radio"
                        name="audience"
                        value={option.value}
                        checked={audience === option.value}
                        onChange={() => {
                          setAudience(option.value);
                          setError(null);
                        }}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
                <p className="audience-hint">
                  男士只会从男士发型中推荐；选「不限」时会混合推荐男女款。
                </p>
              </fieldset>
            )}

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <label className="consent">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
              <span className="consent-box" aria-hidden="true">
                <Check size={13} />
              </span>
              <span className="consent-text">
                我同意将这张照片用于本次 AI 分析。原图在生成结束后立即删除，平台只保留方案与试戴结果。
              </span>
            </label>

            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={!file || !consent || busy || (workbench === "hair" && !audience)}
              onClick={() => void handleSubmit()}
            >
              {busy ? "正在上传…" : "开始生成我的方案"}
              {!busy && <ArrowRight size={18} />}
            </button>
            <p className="disclaimer">
              生成通常需要 1-3 分钟，请保持页面开启。{wb.tryonDisclaimer}。
            </p>
          </section>

          <aside className="panel guide-panel">
            <h2 className="panel-title">这样拍，效果更准</h2>
            <ul className="guide-list">
              {wb.photoGuide.map((item, index) => (
                <li key={index}>
                  <span className="guide-check">
                    <Check size={13} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="privacy-box">
              <Shield size={18} />
              <div>
                <strong>你的照片只用于这次分析</strong>
                <p>分析完成后原图立即删除，不会留存；技师端只能看到方案、要点与试戴结果图。</p>
              </div>
            </div>
          </aside>
        </div>

        <section className="upload-flow" aria-label="生成流程">
          {wb.analyzingSteps.map((step, index) => (
            <div className="upload-flow-item" key={index}>
              <span className="flow-num">{String(index + 1).padStart(2, "0")}</span>
              <span>{step}</span>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
