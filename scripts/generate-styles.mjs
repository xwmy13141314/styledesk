#!/usr/bin/env node
/**
 * 生成方案库参考图（无版权风险，全部由 AI 生成）。
 * 用法:
 *   npm run styles                 # 生成所有缺失的参考图
 *   npm run styles -- --force      # 强制重新生成全部
 *   npm run styles -- --only hair-01,nail-03
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();

function loadEnvLocal() {
  const file = path.join(ROOT, ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    if (process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}
loadEnvLocal();

const API_KEY = process.env.DASHSCOPE_API_KEY;
const BASE = (process.env.DASHSCOPE_BASE_URL || "https://dashscope.aliyuncs.com").replace(/\/$/, "");
const MODEL = process.env.DASHSCOPE_IMAGE_MODEL || "qwen-image-3.0-pro";
if (!API_KEY) {
  console.error("缺少 DASHSCOPE_API_KEY，请检查 .env.local");
  process.exit(1);
}

const args = process.argv.slice(2);
const force = args.includes("--force");
const onlyArg = args.find((a) => a.startsWith("--only=")) || args[args.indexOf("--only") + 1];
const only = args.includes("--only")
  ? new Set(String(onlyArg).split(",").map((s) => s.trim()).filter(Boolean))
  : null;
// qwen-image-3.0-pro 默认限流约 5 RPM，默认并发 2 并配合重试
const conc = Number(process.env.STYLE_CONCURRENCY || 2);

const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "content/styles.json"), "utf8"));
const jobs = [];
for (const wb of Object.keys(catalog)) {
  for (const style of catalog[wb]) {
    if (only && !only.has(style.id)) continue;
    const target = path.join(ROOT, "public", style.image.replace(/^\//, ""));
    if (!force && fs.existsSync(target) && fs.statSync(target).size > 10000) continue;
    jobs.push({ style, target });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generateOne({ style, target }) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(`${BASE}/compatible-mode/v1/images/generations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          model: MODEL,
          prompt: style.genPrompt,
          n: 1,
          size: "1024x1024",
          prompt_extend: false,
          watermark: false,
          response_format: "b64_json",
        }),
        signal: AbortSignal.timeout(180000),
      });
      const text = await res.text();
      if (!res.ok) {
        const retryAfterHeader = Number(res.headers.get("retry-after"));
        const err = new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
        err.retryAfterMs = Number.isFinite(retryAfterHeader) ? Math.max(0, retryAfterHeader * 1000) : 0;
        throw err;
      }
      const data = JSON.parse(text);
      const item = data?.data?.[0];
      let buf;
      if (typeof item?.b64_json === "string" && item.b64_json.length > 0) {
        buf = Buffer.from(item.b64_json, "base64");
      } else {
        const url = item?.url;
        if (!url) throw new Error(`响应缺少图片数据: ${text.slice(0, 200)}`);
        const imgRes = await fetch(url, { signal: AbortSignal.timeout(120000) });
        if (!imgRes.ok) throw new Error(`下载图片失败 HTTP ${imgRes.status}`);
        buf = Buffer.from(await imgRes.arrayBuffer());
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const tmp = path.join(os.tmpdir(), `styledesk-${style.id}-${process.pid}.png`);
      fs.writeFileSync(tmp, buf);
      try {
        execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "82", "-Z", "768", tmp, "--out", target], {
          stdio: "ignore",
        });
      } finally {
        fs.rmSync(tmp, { force: true });
      }
      console.log(`✓ ${style.id} ${style.title} (${buf.length} bytes)`);
      return;
    } catch (err) {
      const msg = err?.name === "TimeoutError" ? "超时" : err?.message || String(err);
      console.error(`✗ ${style.id} 第 ${attempt} 次失败: ${msg}`);
      if (attempt < 5) {
        const backoff = Math.min(60000, 5000 * 2 ** (attempt - 1));
        await sleep(Math.max(backoff, err?.retryAfterMs || 0));
      }
    }
  }
  throw new Error(`${style.id} 生成失败`);
}

let cursor = 0;
let failed = 0;
await Promise.all(
  Array.from({ length: Math.min(conc, jobs.length) }, async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      try {
        await generateOne(job);
      } catch {
        failed++;
      }
    }
  })
);
console.log(`\n方案库参考图完成: ${jobs.length - failed}/${jobs.length} 成功`);
process.exit(failed ? 1 : 0);
