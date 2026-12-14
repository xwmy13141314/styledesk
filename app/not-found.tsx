import Link from "next/link";
import { ArrowRight } from "@/components/Icons";

export default function NotFound() {
  return (
    <div className="page">
      <main className="center-state not-found">
        <p className="kicker">
          <span className="kicker-line" />
          404
        </p>
        <h1>这个页面不存在</h1>
        <p className="state-sub">链接可能写错了，或者工作台还没开放。回到首页重新选择吧。</p>
        <Link href="/" className="btn btn-primary">
          返回首页 <ArrowRight size={16} />
        </Link>
      </main>
    </div>
  );
}
