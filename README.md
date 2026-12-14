# STYLEDESK · AI 造型工作台（MVP）

> 先看见，再做决定。拍一张照片，AI 按你的脸型 / 手型 / 肤色等特征挑出 3 套造型方案并生成专属试戴图；选定后一键生成技师工单链接，技师无需登录即可查看方案、确认接单、记录进度与结果。

## 文档

- [产品需求文档（PRD）](docs/PRD.md)
- [技术架构说明](docs/ARCHITECTURE.md)

当前第一版包含 3 个工作台：

| 工作台 | 入口 | 核心特征 | 方案库 |
| --- | --- | --- | --- |
| 理发工作台 | `/hair` | 脸型、肤色、发长、发质、发量 + 必选造型方向 | 16 款发型 / 发色（8 款女士 + 8 款男士） |
| 美甲工作台 | `/nail` | 手型、手指长度、甲床、肤色 | 8 款甲型 / 款式 |
| 化妆工作台 | `/makeup` | 脸型、肤色、肤质、眼型、眉形、唇形 | 8 款妆容 |

## 快速预览

![首页](docs/screenshots/01-home-desktop.jpg)

| 手机端方案对比 | 技师端工单 |
| --- | --- |
| ![手机端方案](docs/screenshots/06-schemes-mobile.jpg) | ![技师端](docs/screenshots/11-stylist-detail-waiting.jpg) |

更多截图见 [`docs/screenshots/`](docs/screenshots/)（01~17：首页、上传、生成中、3 套方案、确认、技师列表/接单/服务中/完成、美甲与化妆工作台）。

> 截图说明：这些截图是用一张 AI 生成的示例男性人像、在理发工作台选择「男士发型」、通过**真实阿里云百炼接口**走完完整流程时截取的（`qwen3-vl-plus` 分析 + `qwen-image-3.0-pro` 图生图）。示例人像与生成结果均为合成内容，仅用于演示。

## 已实现的功能

**顾客端（手机优先）**

- 首页展示 3 个工作台与使用流程。
- 上传照片页：点击/拖拽选择、手机可直接拍照、格式与 12MB 校验、隐私同意勾选、拍照指引；理发工作台必须先选择造型方向（男士发型 / 女士发型 / 不限），否则无法提交。
- 生成过程页：轮询进度、步骤指示、骨架屏。
- 方案页：AI 画像（特征标签、整体分析、气质关键词、避雷提示）+ 3 套方案（试戴效果图、推荐理由、适配要点、参考原款）。
- 选择方案：点选、填写给技师的留言、确认后生成技师工单链接（可复制 / 打开）。
- 工单页：状态时间线（已选方案 → 技师确认 → 开始服务 → 完成）、查看方案与执行要点、完成反馈、删除本次记录（含结果图）、隐私说明。

**技师端（链接访问，无需账号）**

- `/stylist`：进行中 / 已完成 / 全部工单列表，自动轮询刷新。
- `/stylist/[id]`：查看顾客选择的方案、试戴图、执行要点、顾客画像与留言；按「确认接单 → 开始服务 → 完成服务」推进状态；可填写并保存服务记录/反馈。

**隐私设计**

- 上传的原图仅用于本次分析，流水线结束（无论成功失败）立即从 `data/temp` 删除，并把 `originalDeleted` 置为 `true`。
- 只保留 AI 画像、方案文案与试戴结果图；用户可在工单页删除整条记录及其结果图。
- 不判断身份、年龄、性格、健康、种族等敏感属性；生成文案避免夸大效果与承诺。
- 不做人脸识别比对，试戴图仅用于到店沟通参考。

## 技术栈与结构

- Next.js 15（App Router）+ React 19 + TypeScript（strict）
- 手写 CSS（`app/globals.css`），无 UI 框架依赖
- 存储：单进程 JSON 文件存储（`data/db.json`，原子写入），结果图存 `data/results/{consultationId}/{styleId}.{png|jpg|webp}`（按接口返回的真实图片格式保存）
- AI：阿里云百炼（Model Studio）兼容 OpenAI 协议接口
  - 视觉分析 / 文案：`qwen3-vl-plus`（`/compatible-mode/v1/chat/completions`）
  - 试戴图生成（图生图）：`qwen-image-3.0-pro`（`/images/generations`，带 `image` 字段、`response_format: b64_json`）
  - 方案库参考图（文生图）：`qwen-image-3.0-pro`
- 参考图生成脚本：`scripts/generate-styles.mjs`
- 本地 mock AI 与浏览器端到端脚本：`scripts/mock-ai-server.mjs`、`scripts/e2e-screenshots.mjs`（仅测试/演示用）

```
app/
  page.tsx                 首页
  [workbench]/page.tsx     上传照片页（hair / nail / makeup）
  consult/[id]/page.tsx    顾客方案与工单页
  stylist/page.tsx         技师工单列表
  stylist/[id]/page.tsx    技师工单详情
  api/consultations/       创建 / 查询 / 选择 / 删除
  api/orders/              工单列表 / 详情 / 状态流转 / 反馈
  api/files/[...path]/     结果图读取
components/                上传、方案、工单、技师端组件
content/styles.json        三个工作台共 32 款方案的配置（理发 16 款，含男女方向）
lib/
  workbenches.ts           工作台配置（字段、文案、主题色）
  catalog.ts               方案库读取
  matching.ts              特征与标签匹配打分
  prompts.ts               分析 / 试戴 / 推荐理由 Prompt
  dashscope.ts             百炼 API 封装、重试、超时、错误文案
  pipeline.ts              分析 → 匹配 → 文案 → 3 张试戴图 → 清理原图
  store.ts                 JSON 存储与结果图管理
scripts/                   参考图生成、mock AI、端到端截图
public/styles/             32 张方案参考图（AI 生成，规避版权）
docs/screenshots/          端到端走查截图
```

## 本地启动

环境要求：Node.js 20+（本项目验证于 Node 24）、npm。

```bash
git clone https://github.com/xwmy13141314/styledesk.git
cd styledesk
npm install
cp .env.example .env.local   # 然后填入你的 API Key 与 Base URL
npm run dev
```

打开 <http://localhost:3000>。手机与电脑在同一局域网时，用电脑的局域网 IP 访问，例如 `http://<你的电脑局域网IP>:3000`（`npm run dev` 已监听 `0.0.0.0:3000`）。

> 如 npm 全局缓存目录不可写（本机遇到过），可先执行：
> `export NPM_CONFIG_CACHE="$PWD/.npm-cache" NPM_CONFIG_LOGS_DIR="$PWD/.npm-logs"`

### 环境变量（`.env.local`）

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DASHSCOPE_API_KEY` | 是 | 百炼 API Key（建议使用工作空间专属 Key） |
| `DASHSCOPE_BASE_URL` | 是 | 业务空间专属 Base URL，如 `https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com`。代码会自动补 `/compatible-mode/v1`，带或不带均可 |
| `DASHSCOPE_VL_MODEL` | 否 | 默认 `qwen3-vl-plus` |
| `DASHSCOPE_TRYON_MODEL` | 否 | 默认 `qwen-image-3.0-pro`（图生图试戴） |
| `DASHSCOPE_IMAGE_MODEL` | 否 | 默认 `qwen-image-3.0-pro`（文生图，仅 `npm run styles` 生成参考图使用；当前与试戴统一使用 3.0-pro） |
| `TRYON_CONCURRENCY` | 否 | 试戴图并发数，默认 2；遇到限流可调为 1 |
| `STYLE_DESK_DATA_DIR` | 否 | 数据目录，默认项目下 `data/` |

### 如何开通阿里云百炼并获取 Key

1. 登录阿里云百炼控制台（Model Studio），完成实名/开通模型服务。
2. 进入你的业务空间，在「API-KEY」中创建 Key；在概览/接入信息中复制该空间专属的 Base URL。
3. 确认账户状态正常、没有欠费；如果控制台有“仅使用免费额度”选项，需要关闭或确保余额充足，否则付费模型会报错。
4. 在模型广场开通/确认可用模型：`qwen3-vl-plus`、`qwen-image-3.0-pro`。
5. 写入 `.env.local`：`DASHSCOPE_API_KEY=...`、`DASHSCOPE_BASE_URL=https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com`。
6. 建议先在控制台给账户充值少量金额（本项目前期联调参考：100~200 元）用于试跑。

### 重新生成方案库参考图（可选）

```bash
npm run styles                       # 生成缺失的参考图（已存在的会跳过）
npm run styles -- --force            # 全部重新生成
npm run styles -- --only hair-01,nail-02
```

### 费用与限流（参考官方文档，以控制台实时价格为准）

- `qwen-image-3.0-pro`（华北2·北京）按图片张数计费：图片输入 0.02 元/张（1K、2K 同价），生成 1K 图 0.25 元/张、2K 图 0.5 元/张。一次顾客咨询会生成 3 张 1024×1024 试戴图，图片费用约 0.75 元，另加视觉分析/文案的 Token 费用。
- 限流：该模型 RPM 约 5（每分钟请求数）；项目默认试戴并发 2，遇到 429 会按指数退避并遵循 `Retry-After` 重试。如果频繁限流，可将 `TRYON_CONCURRENCY` 调为 1。
- 免费额度：阿里云百炼在首次开通时通常会给**新人免费额度**（需实名认证；仅华北2·北京地域可用；有效期约 90 天；同一实名主体共享、不同模型额度独立；通常按 Token 计，具体以控制台「免费额度」页面为准）。官方页面没有单独列出 `qwen-image-3.0-pro` 的免费额度，是否可用/剩余多少请登录百炼控制台 →「免费额度」查看；额度用完后会自动按量计费，也可以在控制台开启“免费额度用完即停”。
- 本项目实测（2026-12-14）：账户调用 `qwen-image-3.0-pro` 与 `qwen3-vl-plus` 均正常返回；示例单次图生图请求约 11 秒。

## 数据与隐私

- `data/db.json`：每次咨询/工单一条记录（画像、方案、选择、技师状态、时间）。
- `data/temp/{id}.{ext}`：上传原图临时文件，流水线结束立即删除。
- `data/results/{id}/{styleId}.{png|jpg|webp}`：试戴结果图，删除记录时一并删除。
- 所有用户内容通过 API 路由读写；结果图仅通过 `/api/files/results/...` 读取。
- MVP 无账号体系：知道链接即可访问对应工单页/技师页，请勿把演示链接公开传播；正式上线前建议加入登录鉴权、链接有效期与操作审计。
- 本仓库不包含 `.env.local`、API Key、用户上传照片、咨询记录或试戴结果数据；`data/`、`.env.local`、`.memsearch/` 均被 Git 忽略。
- 医美/皮肤面诊类工作台不在当前版本内，架构上已预留（新增工作台配置即可扩展），但涉及医疗宣称，需另行评估合规要求。

## 扩展一个新工作台

1. 在 `lib/types.ts` 的 `WorkbenchId` 中加入新 id。
2. 在 `lib/workbenches.ts` 中补充该工作台的配置（名称、主题色、引导文案、`analysisFields` 分析字段等）。
3. 在 `content/styles.json` 中新增该工作台的方案条目（含 `tags`、`tryonPrompt`、`genPrompt`、`image`）。
4. 运行 `npm run styles -- --only <style-id>` 生成参考图。
5. 在 `lib/prompts.ts` 中补充分析字段选项、试戴模板与气质关键词。
6. 在 `lib/matching.ts` 的 `RULES` 中配置新字段与标签的权重。

## API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/consultations` | `multipart/form-data`：`workbench`、`photo`、`consent=true`、`audience`（理发必填 `male\|female\|all`，其余工作台固定 `all`），创建咨询并异步启动流水线，返回 `{id, code}` |
| GET | `/api/consultations/[id]` | 查询咨询/工单记录 |
| PATCH | `/api/consultations/[id]` | `{action:"select", schemeId, note}` 选择方案 |
| DELETE | `/api/consultations/[id]` | 删除记录及结果图 |
| GET | `/api/orders` | 技师端工单列表（已选方案/已接单/服务中/已完成） |
| GET | `/api/orders/[id]` | 工单详情 |
| PATCH | `/api/orders/[id]` | `{action:"confirm"|"start"|"complete"}` 状态流转；`{action:"feedback", feedback}` 保存反馈 |
| GET | `/api/files/results/[id]/[styleId].{png\|jpg\|webp}` | 读取试戴结果图（按文件头返回真实 Content-Type） |

## 本地 mock 联调与端到端测试（仅测试，非生产）

当百炼接口暂时不可用（如账户欠费）时，可以用本地 mock 走通完整界面与状态流转：

```bash
npm run mock   # 终端 1：启动假 AI，http://127.0.0.1:4010
# 终端 2：用 mock 作为 AI 地址启动
DASHSCOPE_BASE_URL=http://127.0.0.1:4010 npm run dev
```

然后上传任意人像照片即可完成「分析 → 3 套方案 → 试戴图 → 选择 → 技师流程」。mock 返回的试戴图来自方案库参考图（测试样本 `hair-04/hair-06` 会返回 `/tmp/edit1.png`），**绝不用于真实业务展示**。

浏览器端到端走查（需要本机 Chrome 与 `npm install --no-save puppeteer-core`；测试照片不随仓库提供，请自备合成或授权照片）：

```bash
E2E_PHOTO=/path/to/your-test-photo.jpg E2E_AUDIENCE=female node scripts/e2e-screenshots.mjs
E2E_PHOTO=/path/to/male-test-photo.jpg E2E_AUDIENCE=male node scripts/e2e-screenshots.mjs
```

脚本会用手机 + 桌面视口走完上传、生成、选方案、确认、技师接单/开始/完成，并把截图写入 `docs/screenshots/`（会覆盖已有截图）。

## 当前验证状态（2026-12-14）

- 已通过：`npm run typecheck`、`next build`。
- 已通过（真实百炼接口，结果已更新到 `docs/screenshots/`）：
  - `qwen-image-3.0-pro` 图生图：酒红卷发编辑在 11.4 秒内返回，五官/姿势/服装/背景保持一致。
  - 理发工作台完整流水线：上传合成示例人像 → `qwen3-vl-plus` 分析 → 匹配 3 套方案 → 3 张试戴图全部生成成功（`status=ready`），原图已删除。
  - 男士造型方向：上传合成男性示例人像并选择「男士发型」→ 分析文案围绕男士短发 → 匹配结果仅来自 8 款男士发型（不再出现女士款）→ 3 张试戴图保持人物五官、眼镜、服装与男性气质；浏览器端到端通过。
  - 浏览器端到端：上传 → 选择造型方向 → 分析 → 选方案 → 技师确认/开始/完成 → 顾客端完成，全流程通过。
- 账号曾出现 `Arrearage`（欠费/账户状态异常）错误，现已恢复；如再次遇到，错误会直接提示登录阿里云控制台结清欠费或充值。
- 说明：mock 模式（`npm run mock`）仅用于离线联调；截图与端到端验证均已使用真实接口。
- 发布前已清空本地 `data/`（上传记录、原图临时文件与试戴结果图）；仓库内的 `docs/screenshots/` 使用 AI 合成的示例人物，不包含任何用户上传照片。

## 后续迭代建议（MVP 之外）

- 账号与鉴权：顾客/门店/技师登录、权限隔离、工单链接有效期。
- 线上端与门店端复用同一套工作台配置，增加预约、支付、到店核销。
- 并发与可靠性：生成任务队列与重试策略（当前为进程内异步，单进程部署）。
- 存储升级：对象存储存放结果图、数据库替换 JSON 文件、定期清理过期记录。
- AI 质量：更多工作台（编发、纹眉、穿搭、医美面诊预留等）、多图参考、方案对比滑杆、用户反馈回流优化匹配。
- 合规：隐私政策与用户协议、AI 生成内容标识、未成年人保护。
