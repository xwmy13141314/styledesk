const DEFAULT_BASE = "https://dashscope.aliyuncs.com/compatible-mode/v1";

const VL_MODEL = () => process.env.DASHSCOPE_VL_MODEL || "qwen3-vl-plus";
// 文生图（方案库参考图）与图生图（试戴）统一使用 qwen-image-3.0-pro
const IMAGE_MODEL = () => process.env.DASHSCOPE_IMAGE_MODEL || "qwen-image-3.0-pro";
const TRYON_MODEL = () => process.env.DASHSCOPE_TRYON_MODEL || "qwen-image-3.0-pro";

export class AiError extends Error {
  status: number;
  code: string;
  retryAfterMs?: number;

  constructor(message: string, status = 502, code = "ai_error", retryAfterMs?: number) {
    super(message);
    this.name = "AiError";
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

function getBase(): string {
  const base = (process.env.DASHSCOPE_BASE_URL || DEFAULT_BASE).replace(/\/+$/, "");
  // 百炼工作空间 base url 通常不带 /compatible-mode/v1，这里统一补全路径
  return /\/compatible-mode(\/|$)/.test(base) ? base : `${base}/compatible-mode/v1`;
}

function getKey(): string {
  const key = (process.env.DASHSCOPE_API_KEY || "").trim();
  if (!key) throw new AiError("尚未配置 DASHSCOPE_API_KEY", 500, "missing_key");
  return key;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable(error: unknown): boolean {
  if (error instanceof AiError) {
    return error.status === 429 || error.status >= 500;
  }
  if (error && typeof error === "object" && "name" in error) {
    const name = String((error as { name?: unknown }).name ?? "");
    if (name === "TimeoutError" || name === "AbortError") return true;
  }
  return error instanceof TypeError;
}

async function withRetry<T>(fn: () => Promise<T>, attempts: number, baseDelayMs: number): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !isRetryable(error)) break;
      // 指数退避；如果服务端给了 Retry-After（如 RPM 限流），至少等那么久
      const backoff = Math.min(30_000, baseDelayMs * 2 ** (attempt - 1));
      const retryAfter = error instanceof AiError ? (error.retryAfterMs ?? 0) : 0;
      const delay = Math.min(60_000, Math.max(backoff, retryAfter));
      console.warn(
        `[dashscope] 第 ${attempt} 次调用失败，${delay}ms 后重试:`,
        error instanceof Error ? error.message : error,
      );
      await sleep(delay);
    }
  }
  throw lastError;
}

async function callApi(path: string, body: unknown, timeoutMs: number): Promise<unknown> {
  const response = await fetch(`${getBase()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getKey()}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // 非 JSON 响应，下面按文本处理
  }
  const errorObj = (json?.error ?? null) as Record<string, unknown> | null;
  if (!response.ok || errorObj) {
    const message =
      (typeof errorObj?.message === "string" && errorObj.message) ||
      (typeof json?.message === "string" && json.message) ||
      text.slice(0, 300) ||
      `HTTP ${response.status}`;
    const code =
      (typeof errorObj?.code === "string" && errorObj.code) ||
      (typeof json?.code === "string" && json.code) ||
      `http_${response.status}`;
    let retryAfterMs: number | undefined;
    const retryAfter = response.headers.get("retry-after");
    if (retryAfter) {
      const seconds = Number(retryAfter);
      if (Number.isFinite(seconds)) retryAfterMs = Math.max(0, seconds * 1000);
      else {
        const date = Date.parse(retryAfter);
        if (!Number.isNaN(date)) retryAfterMs = Math.max(0, date - Date.now());
      }
    }
    throw new AiError(message, response.status, code, retryAfterMs);
  }
  if (!json) throw new AiError("AI 服务返回了无法解析的内容", 502, "invalid_response");
  return json;
}

function extractJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const candidates: string[] = [cleaned];
  const firstObj = cleaned.indexOf("{");
  const lastObj = cleaned.lastIndexOf("}");
  if (firstObj >= 0 && lastObj > firstObj) candidates.push(cleaned.slice(firstObj, lastObj + 1));
  const firstArr = cleaned.indexOf("[");
  const lastArr = cleaned.lastIndexOf("]");
  if (firstArr >= 0 && lastArr > firstArr) candidates.push(cleaned.slice(firstArr, lastArr + 1));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // 继续尝试下一个候选
    }
  }
  throw new AiError("AI 返回内容无法解析为 JSON", 502, "parse_error");
}

/** 调用视觉/文本模型，返回解析后的 JSON */
export async function chatJson(prompt: string, imageDataUrl?: string): Promise<unknown> {
  const content = imageDataUrl
    ? [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ]
    : prompt;
  const body = {
    model: VL_MODEL(),
    messages: [{ role: "user", content }],
    temperature: 0.2,
    max_tokens: 1600,
  };
  const json = (await withRetry(() => callApi("/chat/completions", body, 90_000), 2, 1500)) as {
    choices?: { message?: { content?: unknown } }[];
  };
  let raw = json.choices?.[0]?.message?.content;
  if (Array.isArray(raw)) {
    raw = raw
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) return String((part as { text?: unknown }).text ?? "");
        return "";
      })
      .join("");
  }
  if (typeof raw !== "string" || !raw.trim()) {
    throw new AiError("AI 未返回分析内容", 502, "empty_response");
  }
  return extractJson(raw);
}

interface ImageResponse {
  data?: { url?: unknown; b64_json?: unknown }[];
}

/**
 * 生成图片（返回 JPEG/PNG 等图片二进制）。
 * 传入 imageDataUrl 时走图生图（试戴），否则为文生图（参考图）。
 */
export async function generateImage(prompt: string, imageDataUrl?: string): Promise<Buffer> {
  const body: Record<string, unknown> = {
    model: imageDataUrl ? TRYON_MODEL() : IMAGE_MODEL(),
    prompt,
    size: "1024x1024",
    n: 1,
    prompt_extend: false,
    watermark: false,
    // qwen-image-3.0 / 3.0-pro 支持同步调用直接返回 Base64，省去一次临时 URL 下载
    response_format: "b64_json",
  };
  if (imageDataUrl) {
    body.image = imageDataUrl;
    body.negative_prompt = "改变人物身份、五官、脸型、手型或背景，添加文字或水印";
  }
  const json = (await withRetry(
    () => callApi("/images/generations", body, 180_000),
    4,
    3000,
  )) as ImageResponse;
  const item = json.data?.[0];
  if (typeof item?.b64_json === "string" && item.b64_json.length > 0) {
    return Buffer.from(item.b64_json, "base64");
  }
  if (typeof item?.url !== "string" || !item.url) {
    throw new AiError("图片生成接口未返回图片", 502, "empty_image");
  }
  const imageUrl = item.url;
  return withRetry(
    async () => {
      const response = await fetch(imageUrl, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) {
        throw new AiError(`图片下载失败 HTTP ${response.status}`, response.status, "download_failed");
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length < 1024) {
        throw new AiError("图片生成结果为空", 502, "empty_image");
      }
      return buffer;
    },
    2,
    2000,
  );
}

/** 把内部错误转成可以展示给顾客/技师的友好文案 */
export function friendlyAiError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const status = error instanceof AiError ? error.status : 0;
  const code = error instanceof AiError ? error.code : "";

  if (code === "missing_key" || /DASHSCOPE_API_KEY|未配置/.test(message)) {
    return "AI 服务尚未配置，请检查 .env.local 中的 DASHSCOPE_API_KEY。";
  }
  if (status === 401 || status === 403 || /invalid.*api.*key|incorrect api key|invalidapikey/i.test(message)) {
    return "AI 服务鉴权失败，请检查 .env.local 中的百炼 API Key 和 Base URL。";
  }
  if (
    code === "Arrearage" ||
    /arrearage|overdue-payment|account is in good standing/i.test(message)
  ) {
    return "阿里云账户已欠费或状态异常（Arrearage），请登录阿里云控制台结清欠费或充值后再试。";
  }
  if (
    code === "insufficient_quota" ||
    /insufficient_quota|quota exhausted|free quota|余额不足|额度不足|欠费/i.test(message)
  ) {
    return "AI 服务额度不足，请检查阿里云百炼账户余额，或在控制台关闭“仅使用免费额度”。";
  }
  if (/rate limit|limit_requests|throttl|too many requests/i.test(message) || status === 429) {
    return "AI 服务当前繁忙（请求限流），请稍等片刻后重试。";
  }
  if (
    /datainspectionfailed|data inspection|inappropriate|sensitive|内容审核|违规|不合规/i.test(message) ||
    /datainspection|content_filter/i.test(code)
  ) {
    return "这张照片未通过内容检查，请换一张清晰的正面照片再试。";
  }
  if (
    code === "parse_error" ||
    code === "empty_response" ||
    /无法解析|未返回分析内容/.test(message)
  ) {
    return "AI 分析结果异常，请稍后重试。";
  }
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return "AI 服务响应超时，请稍后重试。";
  }
  if (/timeout|timed out/i.test(message)) {
    return "AI 服务响应超时，请稍后重试。";
  }
  if (/failed to fetch|fetch failed|network|ECONN|ENOTFOUND|socket/i.test(message)) {
    return "无法连接 AI 服务，请检查网络后重试。";
  }
  return "AI 服务暂时不可用，请稍后重试。";
}
