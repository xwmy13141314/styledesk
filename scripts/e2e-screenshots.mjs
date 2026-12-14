#!/usr/bin/env node
/**
 * 浏览器端到端走查 + 截图（需要先启动 mock-ai-server 和 next dev，且 dev 的 DASHSCOPE_BASE_URL 指向 mock）。
 * 运行：node scripts/e2e-screenshots.mjs
 */
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
const OUT = path.resolve("docs/screenshots");
const PHOTO = process.env.E2E_PHOTO || "/tmp/portrait1.png";
// 理发工作台必须选择发型方向；与 E2E_PHOTO 配套使用
const AUDIENCE = process.env.E2E_AUDIENCE || "female";
const AUDIENCE_LABEL = { male: "男士发型", female: "女士发型", all: "不限" }[AUDIENCE];
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
});

const desktop = { width: 1440, height: 900, deviceScaleFactor: 1 };
const mobile = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function newPage(viewport) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  page.on("pageerror", (err) => console.log("[pageerror]", err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log("[console.error]", msg.text());
  });
  return page;
}

async function shot(page, name, fullPage = true) {
  await new Promise((r) => setTimeout(r, 350));
  const file = path.join(OUT, `${name}.jpg`);
  await page.screenshot({ path: file, fullPage, type: "jpeg", quality: 86 });
  console.log("shot", name);
}

async function relaxFixed(page) {
  await page.addStyleTag({ content: ".confirm-bar{position:static!important;background:transparent!important;backdrop-filter:none!important}" });
}

async function clickText(page, text, scope = "button") {
  const ok = await page.evaluate(
    (t, s) => {
      const nodes = [...document.querySelectorAll(s)];
      const el = nodes.find((n) => n.textContent?.replace(/\s+/g, "").includes(t.replace(/\s+/g, "")));
      if (!el) return false;
      el.click();
      return true;
    },
    text,
    scope,
  );
  if (!ok) throw new Error(`未找到可点击元素: ${text}`);
  await new Promise((r) => setTimeout(r, 400));
}

async function waitForText(page, text, timeout = 60000) {
  await page.waitForFunction(
    (t) => document.body.innerText.includes(t),
    { timeout },
    text,
  );
}

// 1. 首页
const d = await newPage(desktop);
await d.goto(`${BASE}/`, { waitUntil: "networkidle0" });
await shot(d, "01-home-desktop");
const m = await newPage(mobile);
await m.goto(`${BASE}/`, { waitUntil: "networkidle0" });
await shot(m, "02-home-mobile");

// 2. 上传页
await m.goto(`${BASE}/hair`, { waitUntil: "networkidle0" });
await shot(m, "03-upload-hair-mobile");
const input = await m.$('input[type="file"]');
await input.uploadFile(PHOTO);
await new Promise((r) => setTimeout(r, 600));
if (AUDIENCE_LABEL) await clickText(m, AUDIENCE_LABEL, ".audience-option");
await m.click(".consent-box");
await shot(m, "04-upload-ready-mobile");

// 3. 点击生成
await m.click(".upload-panel .btn-primary");
await m.waitForFunction(() => location.pathname.startsWith("/consult/"), { timeout: 20000 });
const consultUrl = m.url();
console.log("consult", consultUrl);
const consultId = consultUrl.split("/").pop();

// 处理中截图（如果还来得及）
await shot(m, "05-processing-mobile").catch(() => {});

// 等待方案就绪
await m.waitForSelector(".scheme-card", { timeout: 120000 });
await waitForText(m, "为你挑的 3 套方案");
await relaxFixed(m);
await shot(m, "06-schemes-mobile");

// 选中第二个方案
const cards = await m.$$(".scheme-card");
await cards[1].$eval(".pick-btn", (el) => el.click());
await new Promise((r) => setTimeout(r, 500));
await shot(m, "07-scheme-selected-mobile");

// 桌面端方案页
await d.goto(consultUrl, { waitUntil: "networkidle0" });
await d.waitForSelector(".scheme-card", { timeout: 60000 });
await relaxFixed(d);
await shot(d, "08-schemes-desktop");

// 4. 确认方案
await m.type(".note-input", "想要显白一点，平时不太会打理");
await clickText(m, "确认这套，发送给技师");
await m.waitForSelector(".order-hero", { timeout: 60000 });
await shot(m, "09-order-mobile");

// 5. 技师端
const stylist = await newPage(desktop);
await stylist.goto(`${BASE}/stylist`, { waitUntil: "networkidle0" });
await stylist.waitForSelector(".order-card", { timeout: 60000 });
await shot(stylist, "10-stylist-list");

await stylist.goto(`${BASE}/stylist/${consultId}`, { waitUntil: "networkidle0" });
await stylist.waitForSelector(".detail-grid", { timeout: 60000 });
await shot(stylist, "11-stylist-detail-waiting");

await clickText(stylist, "确认接单");
await stylist.waitForFunction(() => document.querySelector(".status-badge")?.textContent?.includes("已接单"), { timeout: 20000 });
await shot(stylist, "12-stylist-confirmed");
await clickText(stylist, "开始服务");
await stylist.waitForFunction(() => document.querySelector(".status-badge")?.textContent?.includes("服务中"), { timeout: 20000 });
await shot(stylist, "13-stylist-in-progress");

await stylist.type(".feedback-input", "按方案完成，发色微调了一点，整体效果很自然。");
await clickText(stylist, "完成服务");
await stylist.waitForFunction(() => document.querySelector(".status-badge")?.textContent?.includes("已完成"), { timeout: 20000 });
await shot(stylist, "14-stylist-completed");

await m.reload({ waitUntil: "networkidle0" });
await waitForText(m, "本次造型已完成");
await shot(m, "15-order-completed-mobile");

// 6. 美甲 / 化妆工作台上传页
for (const [wb, name] of [
  ["nail", "16-upload-nail-mobile"],
  ["makeup", "17-upload-makeup-mobile"],
]) {
  await m.goto(`${BASE}/${wb}`, { waitUntil: "networkidle0" });
  await shot(m, name);
}

await browser.close();
console.log("done", { consultId });
