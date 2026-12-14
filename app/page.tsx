import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Camera, Shield, Sparkle } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { WORKBENCHES, WORKBENCH_IDS } from "@/lib/workbenches";

const FLOW_STEPS = [
  { num: "01", title: "拍一张照片", desc: "正脸或手部清晰照，AI 读取你的特征" },
  { num: "02", title: "生成 3 套方案", desc: "按你的特点匹配，并合成专属试戴图" },
  { num: "03", title: "挑出心动的一套", desc: "对比试戴效果与要点，选好即确认" },
  { num: "04", title: "交给技师照做", desc: "技师端看到方案与要点，确认、开始、完成" },
];

export default function HomePage() {
  return (
    <div className="page home">
      <div className="home-glow" aria-hidden="true" />
      <header className="home-top">
        <Logo />
        <Link href="/stylist" className="top-link">
          技师工作台 <ArrowRight size={14} />
        </Link>
      </header>

      <main className="home-main">
        <section className="hero">
          <p className="kicker">
            <span className="kicker-line" />
            AI 造型工作台 · MVP
          </p>
          <h1>
            先看见，
            <br />
            <em>再做决定。</em>
          </h1>
          <p className="hero-sub">
            拍一张照片，AI 按你的脸型、肤色与发质，挑出 3 套最适合你的方案，生成试戴效果图。选好了，直接交给技师。
          </p>
          <div className="hero-meta">
            <span>
              <Sparkle size={14} /> 3 套专属方案
            </span>
            <span>
              <Camera size={14} /> 只需 1 张照片
            </span>
            <span>
              <Shield size={14} /> 原图用后即删
            </span>
          </div>
        </section>

        <section className="wb-section">
          <div className="section-head">
            <h2>选择一个工作台</h2>
            <span className="section-en">CHOOSE A WORKBENCH</span>
          </div>
          <div className="wb-grid">
            {WORKBENCH_IDS.map((id, index) => {
              const wb = WORKBENCHES[id];
              const style = {
                "--accent": wb.accent,
                "--soft": wb.accentSoft,
                "--deep": wb.accentDeep,
              } as CSSProperties;
              return (
                <Link key={id} href={`/${id}`} className="wb-card" style={style}>
                  <div className="wb-cover">
                    <img src={wb.cover} alt={wb.name} loading={index === 0 ? "eager" : "lazy"} />
                    <span className="wb-char" aria-hidden="true">
                      {wb.char}
                    </span>
                    <span className="wb-en">{wb.en}</span>
                  </div>
                  <div className="wb-info">
                    <div className="wb-title-row">
                      <h3>{wb.name}</h3>
                      <span className="go-chip" aria-hidden="true">
                        <ArrowRight size={16} />
                      </span>
                    </div>
                    <p className="wb-tag">{wb.tagline}</p>
                    <p className="wb-desc">{wb.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="flow-section">
          <div className="section-head">
            <h2>从照片到落座，只要 4 步</h2>
            <span className="section-en">HOW IT WORKS</span>
          </div>
          <ol className="flow-list">
            {FLOW_STEPS.map((step) => (
              <li key={step.num}>
                <span className="flow-num">{step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="stylist-banner">
          <div>
            <p className="kicker kicker-light">
              <span className="kicker-line" />
              FOR STYLISTS
            </p>
            <h2>
              你是技师？
              <br />
              在手机上接单。
            </h2>
            <p>
              顾客确认方案后，专属链接会同步到这里。看方案、确认接单、记录结果，一步到位。
            </p>
          </div>
          <Link href="/stylist" className="btn btn-cream">
            打开技师工作台 <ArrowRight size={16} />
          </Link>
        </section>
      </main>

      <footer className="home-foot">
        <p>照片仅用于本次 AI 分析，原图在生成结束后立即删除；平台只保留方案与结果图。</p>
        <p className="foot-brand">STYLEDESK · AI 造型工作台 · MVP 演示版</p>
      </footer>
    </div>
  );
}
