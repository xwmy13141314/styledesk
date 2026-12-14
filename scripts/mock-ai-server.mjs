#!/usr/bin/env node
/**
 * 本地联调用的「假 AI」服务（仅用于端到端测试，不调用任何付费接口）。
 * 启动：node scripts/mock-ai-server.mjs
 * 然后把 .env.local 的 DASHSCOPE_BASE_URL 临时指向 http://127.0.0.1:4010 再启动应用。
 *
 * 它实现了应用用到的两个接口：
 *   POST /compatible-mode/v1/chat/completions
 *   POST /compatible-mode/v1/images/generations
 * 识别用户照片后返回固定的分析结果，并把方案库参考图当作“试戴结果”返回。
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const styles = JSON.parse(fs.readFileSync(path.join(root, "content/styles.json"), "utf8"));
const allStyles = Object.values(styles).flat();
const PORT = Number(process.env.MOCK_PORT || 4010);
const DELAY = Number(process.env.MOCK_DELAY_MS || 0);

const ANALYSIS = {
  hair: {
    face_shape: "鹅蛋脸",
    skin_tone: "中性",
    skin_brightness: "自然",
    hair_length: "中",
    hair_texture: "直",
    hair_volume: "适中",
    vibe: "温柔 通勤",
    profile: "鹅蛋脸比例均衡，中性肤色适配范围广；发量适中，适合保留一定层次的发型，搭配空气刘海或八字刘海都能修饰额头与颧骨。",
    avoid: ["过厚齐刘海", "贴头皮的中分直发"],
  },
  nail: {
    hand_shape: "匀称",
    finger_length: "中",
    nail_bed: "适中",
    skin_tone: "中性",
    vibe: "通勤 温柔",
    profile: "手型匀称、手指长度适中，甲床比例协调；适合方圆或杏仁甲型，低饱和裸色与雾面质感都能衬出干净气质。",
    avoid: ["过长的尖甲", "荧光高饱和色"],
  },
  makeup: {
    face_shape: "鹅蛋脸",
    skin_tone: "中性",
    skin_type: "混合性",
    eye_shape: "内双",
    eyebrow: "自然弯眉",
    lip: "适中",
    vibe: "温柔 通勤",
    profile: "鹅蛋脸、五官柔和，中性肤色偏自然，内双适合清透消肿的眼妆；底妆以轻薄水光为佳，腮红与唇色选择低饱和暖调更显气色。",
    avoid: ["厚重假面底妆", "大面积烟熏眼妆"],
  },
};

function workbenchFromPrompt(prompt) {
  if (prompt.includes("美甲")) return "nail";
  if (prompt.includes("妆容") || prompt.includes("化妆")) return "makeup";
  return "hair";
}

function chat(prompt) {
  if (prompt.includes("JSON 字段")) {
    return ANALYSIS[workbenchFromPrompt(prompt)];
  }
  const ids = [...prompt.matchAll(/id="([a-z0-9-]+)"/g)].map((m) => m[1]);
  return ids.map((id, index) => ({
    id,
    reason: `这套方案的线条和色彩跟你的特征很合拍，能修饰脸型比例，日常打理也轻松，整体气质更显干净利落（模拟文案 ${index + 1}）。`,
    points: ["贴合你的脸型轮廓", "衬托自然肤色", "日常打理不费力"],
  }));
}

function imageFor(prompt) {
  const style = allStyles.find((item) => prompt.includes(item.tryonPrompt.slice(0, 24)));
  if (!style) {
    const fallback = path.join(root, "public/styles/hair/hair-04.jpg");
    return fs.readFileSync(fallback);
  }
  // 有真实改图样本时优先使用（测试图 /tmp/edit1.png 是把测试人像改成酒红卷发的结果）
  if (style.id === "hair-06" || style.id === "hair-04") {
    const sample = "/tmp/edit1.png";
    if (fs.existsSync(sample)) return fs.readFileSync(sample);
  }
  return fs.readFileSync(path.join(root, "public", style.image.replace(/^\//, "")));
}

function send(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(text) });
  res.end(text);
}

const server = http.createServer((req, res) => {
  if (req.method !== "POST") return send(res, 404, { error: { message: "not found" } });
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    setTimeout(() => handle(req, res, raw), DELAY);
  });
});

function handle(req, res, raw) {
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return send(res, 400, { error: { message: "invalid json" } });
    }
    if (req.url?.endsWith("/chat/completions")) {
      const content = body.messages?.[0]?.content;
      const prompt = Array.isArray(content)
        ? content.map((part) => (part.type === "text" ? part.text : "")).join("\n")
        : String(content ?? "");
      const output = chat(prompt);
      console.log(`[mock-ai] chat -> ${Array.isArray(output) ? `${output.length} reasons` : "analysis"}`);
      return send(res, 200, {
        choices: [{ message: { role: "assistant", content: JSON.stringify(output) } }],
      });
    }
    if (req.url?.endsWith("/images/generations")) {
      try {
        const buf = imageFor(String(body.prompt ?? ""));
        console.log(`[mock-ai] image (${body.image ? "tryon" : "text2img"}) ${buf.length} bytes`);
        return send(res, 200, { data: [{ b64_json: buf.toString("base64") }] });
      } catch (error) {
        return send(res, 500, { error: { message: String(error) } });
      }
    }
    return send(res, 404, { error: { message: "not found" } });
}

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-ai] listening on http://127.0.0.1:${PORT} (test only)`);
});
