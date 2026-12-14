import type { AnalysisData, Audience, StyleItem, WorkbenchId } from "./types";
import { WORKBENCHES } from "./workbenches";

const ANALYSIS_SUBJECT: Record<WorkbenchId, string> = {
  hair: "脸型、肤色、发长、发质与发量",
  nail: "手型、手指长度、甲床与肤色",
  makeup: "脸型、肤色、肤质、眼型、眉形与唇形",
};

const ANALYSIS_FIELDS: Record<WorkbenchId, string[]> = {
  hair: [
    `"face_shape": "鹅蛋脸 / 圆脸 / 方脸 / 长脸 / 菱形脸 / 心形脸 / 不确定"`,
    `"skin_tone": "冷调 / 暖调 / 中性 / 不确定"`,
    `"skin_brightness": "白皙 / 自然 / 小麦 / 较深 / 不确定"`,
    `"hair_length": "短 / 中 / 长 / 不确定"`,
    `"hair_texture": "直 / 微卷 / 卷 / 粗硬 / 细软 / 不确定"`,
    `"hair_volume": "偏少 / 适中 / 偏多 / 不确定"`,
  ],
  nail: [
    `"hand_shape": "纤长 / 匀称 / 骨感 / 圆润 / 不确定"`,
    `"finger_length": "短 / 中 / 长 / 不确定"`,
    `"nail_bed": "修长 / 适中 / 短小 / 不确定"`,
    `"skin_tone": "冷调 / 暖调 / 中性 / 不确定"`,
  ],
  makeup: [
    `"face_shape": "鹅蛋脸 / 圆脸 / 方脸 / 长脸 / 菱形脸 / 心形脸 / 不确定"`,
    `"skin_tone": "冷调 / 暖调 / 中性 / 不确定"`,
    `"skin_type": "干性 / 混合性 / 中性 / 油性 / 不确定"`,
    `"eye_shape": "单眼皮 / 双眼皮 / 内双 / 肿眼泡 / 不确定"`,
    `"eyebrow": "一句话描述眉形，如 自然弯眉 / 平直眉 / 挑眉 / 浓眉"`,
    `"lip": "一句话描述唇形，如 薄唇 / 适中 / 饱满"`,
  ],
};

const VIBE_HINTS: Record<WorkbenchId, string> = {
  hair: "温柔、通勤、清新、知性、法式、酷飒、利落、现代、浪漫、少年感、氛围感、复古、元气、甜美、简约、成熟",
  nail: "通勤、高级、简约、干净、温柔、显长、复古、显白、甜美、清透、日常、文艺、清新、酷飒、个性、前卫、约会、精致",
  makeup: "通勤、清新、温柔、元气、甜美、约会、知性、高级、酷飒、个性、夜场、复古、明艳、成熟、日系、可爱、精致、华丽",
};

function audienceLabel(workbench: WorkbenchId, audience?: Audience): string {
  if (workbench !== "hair") return "";
  if (audience === "male") return "男士发型";
  if (audience === "female") return "女士发型";
  return "不限（男女款均可）";
}

export function analysisPrompt(workbench: WorkbenchId, audience: Audience = "all"): string {
  const cfg = WORKBENCHES[workbench];
  const directionLines =
    workbench === "hair"
      ? [
          "",
          "造型方向（关键约束）：",
          `顾客已明确选择「${audienceLabel(workbench, audience)}」。本工作台只根据顾客选择的方向筛选发型库，不需要也不应该从照片判断性别。`,
          audience === "male"
            ? "5. 所有 profile、vibe、avoid 必须围绕男士发型表达（如鬓角、渐变、短发层次、男士刘海等），绝对不要建议女性发型（如空气刘海长直发、波波头、大波浪长发等）。"
            : audience === "female"
              ? "5. 所有 profile、vibe、avoid 必须围绕女士发型表达，不要建议男士寸头、渐变侧分短发等男士专属款式。"
              : "5. 顾客选择不限方向，可兼顾男女款，但不要编造或推荐与所选方向矛盾的内容。",
        ]
      : [];
  return [
    `你是专业的${cfg.name} AI 形象顾问。请仔细观察这张用户照片，只针对${ANALYSIS_SUBJECT[workbench]}做客观、保守的分析，用于推荐造型方案。`,
    "要求：",
    "1. 只根据照片中可见的信息判断，看不清或没有把握的项目填“不确定”，不要猜测。",
    "2. 不要判断人物身份、年龄、性格、健康、种族或任何敏感属性。",
    "3. 所有字段值使用中文，严格从给定选项中选择；没有选项的用简短中文描述。",
    "4. 只输出一个 JSON 对象，不要 markdown 代码块，不要输出任何解释文字。",
    "",
    "JSON 字段：",
    "{",
    ...ANALYSIS_FIELDS[workbench].map((line, i, arr) => `  ${line}${i < arr.length - 1 ? "," : ","}`),
    `  "vibe": "从这些气质关键词里选 1-2 个最贴近的：${VIBE_HINTS[workbench]}",`,
    `  "profile": "60-90 字的整体分析，说明${ANALYSIS_SUBJECT[workbench]}的特点与适合的${cfg.shortName}风格方向",`,
    `  "avoid": ["2-3 条不建议尝试的雷区或注意事项，每条不超过 16 字"]`,
    "}",
    ...directionLines,
  ].join("\n");
}

const TRYON_TEMPLATES: Record<WorkbenchId, string> = {
  hair: "以输入照片中的人物为唯一主体，保持人物的五官、脸型、肤色、性别气质、年龄感、胡须/鬓角（如有）、眼镜等配饰、表情、姿势、服装、背景和光线完全不变，只改变头发：{style}。这是{audience}，必须呈现与该方向及人物原有性别气质一致的自然真实发型，严禁把人物异性化或生成异性发型。要求发丝清晰、发际线自然，结果像真实拍摄的试戴照片。不要改变脸，不要添加文字或水印。",
  nail: "以输入照片中的手部为唯一主体，保持手型、手指、皮肤、指甲形状、姿势、背景和光线不变，只改变指甲的美甲款式：{style}。要求美甲细节清晰真实，贴合自然甲型。不要改变手部结构，不要添加文字或水印。",
  makeup: "以输入照片中的人物为唯一主体，保持人物的五官、脸型、肤色底子、表情、姿势、服装、发型、背景和光线不变，只改变面部妆容：{style}。要求妆容贴合自然、细节清晰，结果像真实拍摄的试妆照片。不要改变五官形状，不要添加文字或水印。",
};

export function tryonPrompt(workbench: WorkbenchId, style: StyleItem): string {
  const audience =
    workbench === "hair" ? (style.audience === "male" ? "男士发型" : "女士发型") : "";
  return TRYON_TEMPLATES[workbench]
    .replace("{style}", style.tryonPrompt)
    .replace("{audience}", audience);
}

function fieldLabel(workbench: WorkbenchId, key: string): string {
  if (key === "vibe") return "气质";
  if (key === "profile") return "整体分析";
  if (key === "avoid") return "注意事项";
  return WORKBENCHES[workbench].analysisFields.find((field) => field.key === key)?.label ?? key;
}

export function reasonPrompt(
  workbench: WorkbenchId,
  analysis: AnalysisData,
  styles: StyleItem[],
  audience: Audience = "all",
): string {
  const cfg = WORKBENCHES[workbench];
  const analysisLines = Object.entries(analysis)
    .map(([key, value]) => `${fieldLabel(workbench, key)}=${Array.isArray(value) ? value.join("、") : value}`)
    .join("；");
  const styleLines = styles
    .map(
      (style, index) =>
        `${index + 1}. id="${style.id}" 标题="${style.title}" 色彩/款式="${style.color}" 描述="${style.desc}"`,
    )
    .join("\n");
  return [
    `你是资深的${cfg.provider}，正在向顾客解释为什么推荐下面这 ${styles.length} 套方案。请用专业、亲切、口语化的中文，对每套方案分别写：`,
    "- reason：40-70 字，以“你”称呼顾客，必须结合顾客的分析信息与这套方案的特点，说明为什么适合；不要夸大效果或做承诺。",
    "- points：2-3 条短语，每条 6-14 个字，说明具体的适配点或修饰作用，不要和 reason 完全重复。",
    "",
    `顾客分析：${analysisLines}`,
    ...(workbench === "hair" ? [`顾客选择的造型方向：${audienceLabel(workbench, audience)}（只可解释该方向内的方案）`] : []),
    "推荐方案：",
    styleLines,
    "",
    "只输出一个 JSON 数组，不要 markdown 代码块，不要多余文字，格式：",
    `[{"id":"${styles[0]?.id ?? ""}","reason":"...","points":["...","..."]}]`,
  ].join("\n");
}
