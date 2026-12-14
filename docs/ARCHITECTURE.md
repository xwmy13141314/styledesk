# 技术架构说明（MVP）

## 1. 技术选型

- **框架**：Next.js 15（App Router）+ React 19 + TypeScript（strict）
- **样式**：手写 CSS（`app/globals.css`），无 UI 框架依赖
- **运行时**：Node.js 20+（在 Node 24 验证）；API 路由均为 `runtime = "nodejs"`
- **存储**：单进程 JSON 文件（`data/db.json`）+ 本地结果图文件
- **AI**：阿里云百炼（Model Studio）兼容 OpenAI 协议的 HTTP 接口
- **测试**：`tsc --noEmit`、`next build`、本地 mock AI、Puppeteer 浏览器端到端脚本

## 2. 目录结构

```
app/
  page.tsx                 首页
  [workbench]/page.tsx     上传页（hair / nail / makeup）
  consult/[id]/page.tsx    顾客方案与工单页
  stylist/page.tsx         技师工单列表
  stylist/[id]/page.tsx    技师工单详情
  api/consultations/       创建 / 查询 / 选择 / 删除
  api/orders/              工单列表 / 详情 / 状态流转 / 反馈
  api/files/[...path]/     试戴结果图读取
  icon.svg                 站点图标
components/                Uploader、ConsultView、StylistList、StylistDetail 等
content/styles.json        32 款方案库配置
docs/                      PRD、架构说明、端到端截图
lib/
  types.ts                 领域类型
  workbenches.ts           工作台配置与状态文案
  catalog.ts               方案库读取
  matching.ts              标签匹配打分与发型方向过滤
  prompts.ts               分析 / 试戴 / 理由 Prompt
  dashscope.ts             百炼 API 封装、重试、超时、错误映射
  pipeline.ts              异步流水线
  store.ts                 JSON 存储与结果图管理
  analysis.ts              前端画像辅助函数
scripts/                   参考图生成、mock AI、端到端截图
public/styles/             AI 生成的方案参考图
```

## 3. 请求与数据流

```mermaid
sequenceDiagram
  participant C as 顾客浏览器
  participant A as Next.js API
  participant P as pipeline.ts
  participant AI as 百炼 API
  participant S as 文件存储

  C->>A: POST /api/consultations (multipart: workbench, photo, consent, audience)
  A->>A: 校验 consent / 类型 / 大小 / audience
  A->>S: 写入 data/temp/{id}.{ext}
  A->>P: void runPipeline(id, dataUrl)
  A-->>C: 201 {id, code}
  P->>AI: chatJson(analysisPrompt)
  AI-->>P: 特征 JSON
  P->>P: normalizeAnalysis → matchStyles(按 audience 过滤)
  P->>S: 更新记录：analysis + 3 套 schemes，状态 generating
  P->>AI: chatJson(reasonPrompt)（失败用兜底文案）
  P->>AI: 并发生成 3 张 tryon 图（TRYON_CONCURRENCY=2）
  P->>S: 保存结果图，更新 schemes / 状态 ready（全部失败则 failed）
  P->>S: finally 删除临时原图，originalDeleted=true
  C->>A: 轮询 GET /api/consultations/[id]
  A-->>C: 状态、画像、方案与试戴图 URL
```

- 上传请求立即返回 `{id, code}`，实际生成在后台运行；前端每 3 秒轮询咨询状态。
- 技师列表每 8 秒、详情每 4 秒轮询（详情完成后停止轮询）。

## 4. 数据模型

核心类型见 `lib/types.ts`：

```ts
type WorkbenchId = "hair" | "nail" | "makeup";
type Audience = "male" | "female" | "all";
type ConsultationStatus =
  | "analyzing" | "generating" | "ready" | "selected"
  | "confirmed" | "in_progress" | "completed" | "failed";
type OrderStatus = "selected" | "confirmed" | "in_progress" | "completed";
```

- `Consultation`：`id`、`code`（H/N/M-4 位数字）、`workbench`、`audience`、`status`、`createdAt/updatedAt`、`analysis`、`schemes`、`selectedSchemeId`、`note`、`stylist{confirmedAt, startedAt, completedAt, feedback}`、`originalDeleted`、`error`、`consentAt`。
- `Scheme`：`id/styleId`、标题、颜色、推荐理由、要点、参考原图 `refImage`、试戴图 `tryonImage`、`tryonStatus(pending|done|failed)`、执行要点 `techNotes`。
- `StyleItem`：方案库条目，含 `audience?: "male" | "female"`（仅理发）、`tags`、`techNotes`、`tryonPrompt`、`genPrompt`、`image`。

**状态机**

```
analyzing → generating → ready → selected → confirmed → in_progress → completed
    └────────────┬──────────────┘
                 └→ failed（生成失败；可重新上传）
```

- `selected` 之后允许在 `ready/selected` 且未确认时重新选择方案。
- 技师操作同动作幂等；非法流转返回 409。

## 5. 方案库与匹配

- `content/styles.json` 顶层为 `{ hair, nail, makeup }`，每个工作台一个数组；理发库 16 款（`hair-01..08` 为女士，`audience:"female"`；`hair-m-01..08` 为男士，`audience:"male"`）。
- 匹配在 `lib/matching.ts`：
  - 打分规则（分析字段 → 标签 → 权重）：
    - hair：`face_shape→faceShapes 3`、`skin_tone→skinTones 1.5`、`vibe→vibes 2`、`hair_length→hairLengths 1`
    - nail：`hand_shape→handShapes 3`、`skin_tone→skinTones 1.5`、`vibe→vibes 2`、`nail_bed→nailBeds 1.5`、`finger_length→fingerLengths 1`
    - makeup：`face_shape→faceShapes 3`、`skin_tone→skinTones 1.5`、`vibe→vibes 2`、`eye_shape→eyeShapes 1`、`skin_type→skinTypes 1`
  - 标签缺失记 `weight * 0.25`；气质标签使用子串包含匹配；同分保持方案库顺序；取前 3 套。
  - **方向过滤**：`workbench === "hair" && audience !== "all"` 时先过滤 `style.audience === audience`，再打分。这是修复"男士被推荐女士发型"的核心约束。

## 6. AI 调用（`lib/dashscope.ts`）

- 环境变量：
  - `DASHSCOPE_API_KEY`（必填）
  - `DASHSCOPE_BASE_URL`（必填，工作空间专属 Base URL，代码自动补 `/compatible-mode/v1`）
  - `DASHSCOPE_VL_MODEL`（默认 `qwen3-vl-plus`）
  - `DASHSCOPE_IMAGE_MODEL` / `DASHSCOPE_TRYON_MODEL`（默认 `qwen-image-3.0-pro`）
- `chatJson(prompt, imageDataUrl?)`：POST `/chat/completions`，`temperature: 0.2`、`max_tokens: 1600`，超时 90 秒，重试 2 次（基础退避 1.5 秒），从响应文本中提取 JSON。
- `generateImage(prompt, imageDataUrl?)`：POST `/images/generations`，`size: "1024x1024"`、`n: 1`、`prompt_extend: false`、`response_format: "b64_json"`、`watermark: false`；带输入图时附加 `negative_prompt` 约束身份与背景不变；超时 180 秒，重试 4 次（基础退避 3 秒），支持 `b64_json` 或下载 URL。
- 重试：指数退避上限 60 秒；解析 `Retry-After` 响应头（秒或 HTTP 日期），与退避时间取较大值。
- 错误映射 `friendlyAiError`：额度不足、`Arrearage` 欠费、鉴权失败、限流、内容检查、超时、网络异常等转为中文可操作提示。

## 7. 存储与文件访问（`lib/store.ts`）

- 数据目录由 `STYLE_DESK_DATA_DIR` 指定，默认 `process.cwd()/data`。
- `data/db.json`：原子写（写临时文件后 rename，权限 0600）。
- `data/temp/{id}.{ext}`：上传原图；`runPipeline` 的 `finally` 中删除。
- `data/results/{id}/{styleId}.{png|jpg|webp}`：通过文件头 `detectImageFormat` 决定扩展名与 Content-Type（修复了接口返回 PNG 却被当作 JPEG 的问题）。
- `GET /api/files/[...path]` 仅允许 `results` 目录，id / styleId 做正则校验，不接受任意路径。
- 局限：单进程、同步文件读写，不适合并发多实例；正式环境需替换数据库/对象存储，并用任务队列承载流水线。

## 8. API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/consultations` | `multipart/form-data`：`workbench`、`photo`、`consent=true`、`audience`（hair 必填 `male\|female\|all`，其余工作台固定 `all`）；返回 201 `{id, code}` |
| GET | `/api/consultations/[id]` | 查询咨询 / 工单记录 |
| PATCH | `/api/consultations/[id]` | `{action:"select", schemeId, note}` 选择方案（限 ready 或未确认的 selected） |
| DELETE | `/api/consultations/[id]` | 删除记录及结果图 |
| GET | `/api/orders` | 技师端工单列表（selected/confirmed/in_progress/completed，按更新时间倒序） |
| GET | `/api/orders/[id]` | 工单详情 |
| PATCH | `/api/orders/[id]` | `{action:"confirm"\|"start"\|"complete"}` 状态流转；`{action:"feedback", feedback}` 保存反馈（≤300 字） |
| GET | `/api/files/results/[id]/[styleId].{png\|jpg\|webp}` | 读取试戴结果图（按文件头返回 Content-Type） |

所有 API 路由设置 `runtime = "nodejs"`、`dynamic = "force-dynamic"`、`Cache-Control: no-store`。

## 9. 前端页面与交互

- 首页：工作台入口（3 张卡片）、4 步流程、技师端入口、隐私说明。
- 上传页（`Uploader`）：文件预览/拖拽/拍照、格式与大小校验、隐私勾选、发型方向单选（`.audience-field` / `.audience-option`）、上传后路由跳转。
- 方案页（`ConsultView`）：轮询状态；分析中/生成中/失败/可查看方案/工单状态多种视图；方案卡展示试戴图并回退参考图；确认栏固定在底部（移动端）。
- 技师端（`StylistList` / `StylistDetail`）：轮询列表与详情、按状态显示操作按钮、反馈输入、时间线。
- 样式：`app/globals.css`，奶油底色 `#F4EFE7`、三工作台 accent 变量、移动端断点 760/960px、`prefers-reduced-motion` 支持。

## 10. 测试与验证

- 静态检查：`npm run typecheck`；生产构建：`npm run build`。
- Mock AI：`npm run mock` 启动 `scripts/mock-ai-server.mjs`（127.0.0.1:4010），配合 `DASHSCOPE_BASE_URL=http://127.0.0.1:4010 npm run dev` 离线联调。
- 端到端截图：`scripts/e2e-screenshots.mjs`（需本机 Chrome 与 `npm install --no-save puppeteer-core`）；支持 `E2E_PHOTO` 指定测试照片、`E2E_AUDIENCE=male|female|all` 选择方向。
  - 注意：测试照片不随仓库提供（避免包含任何个人照片），请准备自己的合成或授权测试图。
  - 默认输出 `docs/screenshots/01~17.jpg`。
- 真实接口验证记录（2026-12-14）：`qwen-image-3.0-pro` 图生图成功；理发男士方向完整流水线成功（3 套男士发型，人物五官/眼镜/服装保持）；浏览器端到端通过；typecheck/build 通过。
- 仓库中的 `docs/screenshots/` 均为 AI 合成的示例人物，不包含任何真实用户照片或用户数据。

## 11. 扩展指南

**新增一款发型/方案**：在 `content/styles.json` 对应工作台数组中添加条目（含 `id`、`audience`（理发）、`tags`、`tryonPrompt`、`genPrompt`、`image`）；运行 `npm run styles -- --only <id>` 生成参考图。

**新增工作台**：

1. 在 `lib/types.ts` 的 `WorkbenchId` 中加入新 id，并在 `lib/workbenches.ts` 配置文案、字段、主题色；
2. 在 `content/styles.json` 增加数组，在 `lib/catalog.ts` 类型中兼容；
3. 在 `lib/prompts.ts` 增加分析字段枚举、试戴模板与理由提示；
4. 在 `lib/matching.ts` 的 `RULES` 配置字段权重；
5. 在 `app/[workbench]/page.tsx` 与 `lib/workbenches.ts` 中确认引导语；
6. 生成参考图并跑端到端回归。

## 12. 已知限制

- 无账号与权限控制，工单链接即凭证；仅适合演示/内测。
- 流水线在进程内异步执行，Next.js 进程重启会丢失进行中的任务；无任务队列。
- JSON 文件存储仅适合单进程；多实例部署存在覆盖风险。
- 百炼模型存在 RPM 限制（约 5 RPM）与账户额度/欠费约束。
- 试戴图质量受输入照片清晰度、光线、角度以及模型能力影响，不能保证每次完全保持人物特征。
- 尚未实现用户协议、隐私政策页面与 AI 生成内容显式标识，正式上线前需补齐。
