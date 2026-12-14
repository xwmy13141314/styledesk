import Link from "next/link";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className={`logo${light ? " logo-light" : ""}`} aria-label="STYLEDESK 首页">
      <span className="logo-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="logo-text">
        STYLEDESK
        <small>AI 造型工作台</small>
      </span>
    </Link>
  );
}
