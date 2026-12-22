export type InstrumentAdministration = "SELF" | "CLINICIAN";

export type ChoiceOption = {
  value: number;
  label: string;
};

export type InstrumentChoiceItem = {
  code: string;
  prompt: string;
  responseMode: "choice";
  options: ChoiceOption[];
  reverse?: boolean;
  excludeFromTotalValue?: number;
};

export type InstrumentDualChoiceItem = {
  code: string;
  prompt: string;
  responseMode: "dual_choice";
  freqOptions: ChoiceOption[];
  durOptions: ChoiceOption[];
};

export type InstrumentSliderItem = {
  code: string;
  prompt: string;
  responseMode: "slider";
  min: number;
  max: number;
  step: number;
  labels: [string, string];
};

export type InstrumentItem = InstrumentChoiceItem | InstrumentDualChoiceItem | InstrumentSliderItem;

export type InstrumentSection = {
  id: string;
  title: string;
  items: InstrumentItem[];
};

export type InstrumentSubscaleDefinition = {
  code: string;
  label: string;
  itemCodes: string[];
  aggregation: "sum" | "average";
};

export type InstrumentSafetyRule = {
  ruleCode: string;
  itemCode: string;
  operator: "gte";
  threshold: number;
  severity: "HIGH" | "CRITICAL";
  summary: string;
};

export type InstrumentDefinition = {
  code: string;
  versionLabel: string;
  title: string;
  locale: string;
  administration: InstrumentAdministration;
  scoring: "sum" | "average" | "zung_sds" | "cds_dual_sum";
  importPreviousEnabled?: boolean;
  summary: string;
  instructions?: string;
  cutoffNote?: string;
  sections: InstrumentSection[];
  subscales?: InstrumentSubscaleDefinition[];
  safetyRules?: InstrumentSafetyRule[];
};

export type InstrumentLibraryCard = {
  code: string;
  title: string;
  administration: InstrumentAdministration;
  cadence: string;
  summary: string;
  sourcePath?: string;
};

export const PRESET_ADVERSE_EFFECTS = [
  "无不良反应",
  "恶心 / 胃部不适",
  "口干",
  "困倦 / 嗜睡",
  "失眠 / 入睡困难",
  "头晕 / 头痛",
  "心悸 / 出汗",
  "焦虑加重",
  "情绪麻木加重",
  "性功能受影响",
  "体重明显变化",
  "静坐不能 / 坐立不安",
] as const;

export const PRESET_TRIGGER_TAGS = [
  "睡眠不足",
  "强烈情绪 / 焦虑惊恐",
  "商场 / 强光 / 嘈杂环境",
  "工作学习压力",
  "人际冲突",
  "长时间盯屏幕",
  "咖啡因 / 浓茶",
  "漏服或调药",
  "身体疼痛 / 不适",
  "无明显诱因",
] as const;

export const DEFAULT_VISIT_SCHEDULE = [
  { visitCode: "BASELINE", label: "基线入组 (Day 0)", windowDays: 0, requiredScales: ["CDS", "DES-II", "SDS", "HAMA", "HAMD"] },
  { visitCode: "W2", label: "第 2 周随访", windowDays: 14, requiredScales: ["SDS", "HAMA", "HAMD"] },
  { visitCode: "W4", label: "第 4 周随访", windowDays: 28, requiredScales: ["CDS", "DES-II", "SDS", "HAMA", "HAMD"] },
  { visitCode: "W8", label: "第 8 周随访", windowDays: 56, requiredScales: ["CDS", "DES-II", "SDS", "HAMA", "HAMD"] },
  { visitCode: "W12", label: "第 12 周随访", windowDays: 84, requiredScales: ["CDS", "DES-II", "SDS", "HAMA", "HAMD"] },
] as const;

const stateSliderLabels: [string, string] = ["0% 完全没有这种体验", "100% 这种体验严重至极"];

export const dailyInstrumentDefinition: InstrumentDefinition = {
  code: "CDS_STATE_DAILY",
  versionLabel: "v2-zh-state-intl",
  locale: "zh-CN",
  title: "CDS-S 当前状态量表",
  administration: "SELF",
  scoring: "average",
  importPreviousEnabled: true,
  summary: "22 题 0-100 状态滑杆评估；第 14 题已按国际标准 CDS-S 修正（消除历史第 2/14 题重复）。",
  instructions: "请根据您“此时此刻”的真实感受滑动标记每项体验的严重程度（0=完全没有，100=严重至极）。",
  sections: [
    {
      id: "daily-state",
      title: "此时此刻的解体与现实感受",
      items: [
        { code: "cds_s_01", prompt: "我此刻有一种奇怪的感觉，好像自己不真实或与世界隔绝开了。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_02", prompt: "周围的事物此刻看起来就像一幅画，缺乏立体感，或是毫无生机的。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_03", prompt: "我此刻感觉部分身体好像不属于我自己。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_04", prompt: "我此刻感觉就像“旁观者”一样在观察自己。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_05", prompt: "我此刻感觉身体非常轻，好像飘在空中一样。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_06", prompt: "我此刻感受不到任何情绪。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_07", prompt: "当我大声读这句话时，我的声音听起来遥远且不真实。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_08", prompt: "我此刻感觉头脑里空空荡荡，所以我此刻没有任何思维。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_09", prompt: "我此刻感觉我的手或脚变大或变小了。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_10", prompt: "我此刻感觉与周围环境脱节，或感觉周围环境不真实，就像与世界隔着一层纱或雾。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_11", prompt: "此刻看来，我最近做的事情就像发生在很久以前一样。例如，我感觉今早所做的一切都发生在几周前。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_12", prompt: "当我试着回忆人生中的重要事件时，会感觉与这些记忆完全分离，就像我没有参与其中一样。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_13", prompt: "我此刻似乎感受不到任何对家人或好友的情感。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        // International standard CDS-S Item 14 (fixes duplicate wording from legacy jsPsych Item 2)
        { code: "cds_s_14", prompt: "此刻周围的物体看上去变小了，或离我更远了。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_15", prompt: "我不能充分感受到手中的物品，就像不是我在握着它一样。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_16", prompt: "如果我此刻试着想象一个经常见面的亲人或朋友的脸，我似乎无法在脑海中将其描绘出来。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_17", prompt: "如果我此刻掐一下自己的胳膊，会感到与痛觉完全分离，就像这是“别人的疼痛”一样。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_18", prompt: "我此刻感觉自己在身体之外。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_19", prompt: "我此刻对自身动作没有控制感，所以感觉自己是自动的、机械的，就像机器人一样。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_20", prompt: "我此刻感觉与自身思维完全分离，仿佛思维有自己的生命一样。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_21", prompt: "我想触摸自己，以确保躯体或自己真实存在。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
        { code: "cds_s_22", prompt: "此刻仍有和开始回答问卷时一样的奇怪感受。", responseMode: "slider", min: 0, max: 100, step: 1, labels: stateSliderLabels },
      ],
    },
  ],
};

const cdsFreqOptions: ChoiceOption[] = [
  { value: 0, label: "0 = 从不" },
  { value: 1, label: "1 = 几乎不会" },
  { value: 2, label: "2 = 偶尔" },
  { value: 3, label: "3 = 经常" },
  { value: 4, label: "4 = 一直都是" },
];

const cdsDurOptions: ChoiceOption[] = [
  { value: 1, label: "1 = 几秒钟" },
  { value: 2, label: "2 = 几分钟" },
  { value: 3, label: "3 = 几小时" },
  { value: 4, label: "4 = 大约一天" },
  { value: 5, label: "5 = 超过一天" },
  { value: 6, label: "6 = 超过一周" },
];

export const cds29InstrumentDefinition: InstrumentDefinition = {
  code: "CDS",
  versionLabel: "v1-zh-cds29",
  locale: "zh-CN",
  title: "剑桥人格解体量表 (CDS-29)",
  administration: "SELF",
  scoring: "cds_dual_sum",
  summary: "国际金标准基线/阶段复测量表：评估过去 6 个月内 29 项 DPDR 体验的频度（0-4）与持续时间（1-6）。",
  instructions: "请重点关注过去 6 个月内这些体验的频度和每次大约持续多长时间。频度为“0=从不”时该题计 0 分；否则该题得分为“频度 + 持续时间”（总分范围 0–290）。",
  cutoffNote: "临床参考划界值：总分 ≥ 70 提示明显人格解体/现实解体体验（仅供科研参考，不替代临床诊断）。",
  sections: [
    {
      id: "cds-29-items",
      title: "过去 6 个月的体验频度与持续时间",
      items: [
        "感到世界不真实或与世界分离开了",
        "看到事物好像看一幅画一样，是平的，缺乏立体感",
        "感到躯体好像不属于自己",
        "在可怕的环境中不觉得害怕",
        "不再享受特别喜爱的活动",
        "感到自己已分离出来，是一个观察者",
        "对膳食的味道不再有愉快感或厌恶感",
        "感到躯体非常轻，好像是飘在空中一样",
        "哭或笑时感受不到情感",
        "感到根本没有任何思维",
        "听自己发出的声音显得遥远和不真实",
        "感到手或脚好像变大或变小",
        "感到自己与环境分离或周围环境不真实",
        "感到最近经历的事好像是很久以前发生的一样",
        "从外面看自己，好像从镜子里看到自己一样",
        "自己经历的事情回忆起来好像不是真的发生在自己身上",
        "当进入新环境时，好像以前见过一样",
        "感受不到对家人和朋友的情感",
        "物体看上去较小或进一步远离",
        "用手碰东西时不能引起充分的感受",
        "想起某事却不能描述它",
        "感到与躯体疼痛分离",
        "感到（灵魂）在躯体之外",
        "当运动时，感到自己是机械的，像是“机器人”",
        "对东西的气味不再有愉快感或厌恶感",
        "从自己的思维里分离出来，好像另有一个自己一样",
        "反复摸自己，以确保躯体真实存在",
        "感受不到饥饿或口渴",
        "既往熟悉的地方看上去很陌生",
      ].map((prompt, index) => ({
        code: `cds_${String(index + 1).padStart(2, "0")}`,
        prompt,
        responseMode: "dual_choice" as const,
        freqOptions: cdsFreqOptions,
        durOptions: cdsDurOptions,
      })),
    },
  ],
  // Sierra et al. (2005) 4-factor grouping (24 salient items: ABE=9, EN=6, ASR=5, AFS=4)
  subscales: [
    {
      code: "ABE",
      label: "异常躯体体验 (ABE)",
      itemCodes: [3, 8, 12, 15, 20, 22, 23, 24, 27].map((n) => `cds_${String(n).padStart(2, "0")}`),
      aggregation: "sum",
    },
    {
      code: "EN",
      label: "情感麻木 (EN)",
      itemCodes: [4, 5, 7, 9, 18, 25].map((n) => `cds_${String(n).padStart(2, "0")}`),
      aggregation: "sum",
    },
    {
      code: "ASR",
      label: "异常主观回忆 (ASR)",
      itemCodes: [14, 16, 17, 21, 26].map((n) => `cds_${String(n).padStart(2, "0")}`),
      aggregation: "sum",
    },
    {
      code: "AFS",
      label: "环境疏离/现实解体 (AfS)",
      itemCodes: [1, 2, 13, 29].map((n) => `cds_${String(n).padStart(2, "0")}`),
      aggregation: "sum",
    },
  ],
};

const desOptions: ChoiceOption[] = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v) => ({
  value: v,
  label: `${v}%`,
}));

export const desIIInstrumentDefinition: InstrumentDefinition = {
  code: "DES-II",
  versionLabel: "v1-zh-des2",
  locale: "zh-CN",
  title: "分离性体验量表 (DES-II)",
  administration: "SELF",
  scoring: "average",
  summary: "28 题评估广泛分离体验出现频率（0%–100%），自动计算总均值、遗忘/解体/沉浸及 DES-T 病理指数。",
  instructions: "请在未受酒精或药物影响的情况下，回忆您在日常生活中出现以下体验的频率百分比（0%=从未有过，100%=总是这样）。",
  cutoffNote: "临床参考：总均分 ≥ 30 提示高分离体验水平；DES-T ≥ 20 提示需进一步结构化访谈评估。",
  sections: [
    {
      id: "des-ii-items",
      title: "日常生活中的分离体验频率",
      items: [
        "骑着自行车（或开车）走着，突然意识到一点儿也想不起来整个或部分行驶过程中发生了什么。",
        "正在听某人说话时突然意识到，自己对刚才所谈内容的全部或部分好像什么也没听见。",
        "突然发现自己到了某个地方，却不知道怎么来的。",
        "注意到自己身上所穿的衣服，却想不起来自己是怎么穿上这身衣服的。",
        "在自己的东西中发现了新的物品，可是这个物品是怎么来的，却回忆不起来。",
        "并不认识的人朝自己走来，却用另外的名字向这些人打招呼或者自称认识这些人。",
        "觉得自己像是站在自己旁边，或者看着自己正在干着什么，有时产生正在看着陌生人的印象。",
        "被说成是认不出自己的朋友或家人了。",
        "不记得自己生活中的重要事件了（例如婚礼或者毕业典礼）。",
        "自己感觉肯定没有撒谎，但别人却责备自己在撒谎。",
        "在照镜子的时候认不出自己了。",
        "觉得周围的其他人、物和世界不真实。",
        "感觉就好像自己的身体不属于自己了。",
        "在回忆早先经历过的事情时产生很强烈的体验，就好像再次经历了这一事件似的。",
        "分不清有些事情是自己真的经历过，还是自己做的梦。",
        "感觉一个自己熟悉的地方变得陌生和不熟悉。",
        "看电影太投入时，就感觉不到周围其他事物的存在了。",
        "在幻想和做白日梦的时候感觉特别强烈，以至于觉得那些就像是真的一样。",
        "有时候能够感觉不到疼痛。",
        "有时就呆呆地坐在那儿，既没想任何事情，也感觉不到时间的流逝。",
        "在独处时出声地跟自己说话。",
        "发现自己在不同场合的举止差别很大，以至于感觉自己就像两个人。",
        "一些平时感到困难的事情却在特定情景下能够轻松、自如地完成（如运动、工作、应对公众场合）。",
        "记不清某件事情是已经做了，还是只是想过要去做（如投信）。",
        "从身边现象上发现自己一定是做了些什么，但对此却一点儿印象也没有。",
        "在自己的物品中发现小纸片、图画或笔记，肯定出自自己手笔，却想不起来怎么完成的。",
        "有时听到自己头脑中有一个声音，会指示应该做什么，或者对刚做过的事情加以评论。",
        "感觉好像是在透过一层雾在感知这个世界，其他人和物好像离自己很远或不太清晰。",
      ].map((prompt, index) => ({
        code: `des_${String(index + 1).padStart(2, "0")}`,
        prompt,
        responseMode: "choice" as const,
        options: desOptions,
      })),
    },
  ],
  subscales: [
    {
      code: "AMNESIA",
      label: "分离性遗忘",
      itemCodes: [3, 4, 5, 8, 25, 26].map((n) => `des_${String(n).padStart(2, "0")}`),
      aggregation: "average",
    },
    {
      code: "DPDR",
      label: "人格/现实解体",
      itemCodes: [7, 11, 12, 13, 27, 28].map((n) => `des_${String(n).padStart(2, "0")}`),
      aggregation: "average",
    },
    {
      code: "ABSORPTION",
      label: "沉浸与想象卷入",
      itemCodes: [2, 14, 15, 16, 17, 18, 20, 22, 23].map((n) => `des_${String(n).padStart(2, "0")}`),
      aggregation: "average",
    },
    {
      code: "DES_T",
      label: "DES-T 病理分离指数",
      itemCodes: [3, 5, 7, 8, 12, 13, 22, 27].map((n) => `des_${String(n).padStart(2, "0")}`),
      aggregation: "average",
    },
  ],
};

const sdsOptions: ChoiceOption[] = [
  { value: 1, label: "1 = 没有或很少时间（≤1天）" },
  { value: 2, label: "2 = 小部分时间（1–2天）" },
  { value: 3, label: "3 = 相当多时间（3–4天）" },
  { value: 4, label: "4 = 绝大部分/全部时间（5–7天）" },
];

// International standard Zung SDS reverse-scored items (1-based)
export const ZUNG_SDS_REVERSE_ITEMS = new Set([2, 5, 6, 11, 12, 14, 16, 17, 18, 20]);

export const sdsInstrumentDefinition: InstrumentDefinition = {
  code: "SDS",
  versionLabel: "v1-zh-sds20-intl",
  locale: "zh-CN",
  title: "抑郁自评量表 (SDS)",
  administration: "SELF",
  scoring: "zung_sds",
  summary: "Zung 20 题抑郁自评量表（已按国际标准反向计分：第 2、5、6、11、12、14、16、17、18、20 题反向），标准分 = round(粗分 × 1.25)。",
  instructions: "请根据您最近一周的实际情况，选择最符合的频度。系统将自动处理反向计分并计算标准分。",
  cutoffNote: "参考：标准分 < 50 无明显抑郁；50–59 轻度；60–69 中度；≥ 70 重度。第 19 题 ≥ 3 将触发安全预警。",
  sections: [
    {
      id: "sds-20-items",
      title: "过去一周的情绪与躯体感受",
      items: [
        "我觉得闷闷不乐，情绪低沉",
        "我觉得一天之中早晨最好",
        "我一阵阵地哭出来或是想哭",
        "我晚上睡眠不好",
        "我吃的和平时一样多",
        "我与异性接触时和以往一样感到愉快",
        "我发觉我的体重在下降",
        "我有便秘的苦恼",
        "我心跳比平时快",
        "我无缘无故感到疲乏",
        "我的头脑和平时一样清楚",
        "我觉得经常做的事情并没有困难",
        "我觉得不安而平静不下来",
        "我对将来抱有希望",
        "我比平常容易激动",
        "我觉得做出决定是容易的",
        "我觉得自己是个有用的人，有人需要我",
        "我的生活过得很有意思",
        "我认为如果我死了别人会生活的更好些",
        "平常感兴趣的事我仍然照样感兴趣",
      ].map((prompt, index) => ({
        code: `sds_${String(index + 1).padStart(2, "0")}`,
        prompt,
        responseMode: "choice" as const,
        options: sdsOptions,
        reverse: ZUNG_SDS_REVERSE_ITEMS.has(index + 1),
      })),
    },
  ],
  safetyRules: [
    {
      ruleCode: "SDS_SUICIDE_ITEM_19",
      itemCode: "sds_19",
      operator: "gte",
      threshold: 3,
      severity: "CRITICAL",
      summary: "SDS 第 19 题（消极/死亡观念）原始分 ≥ 3，请立即跟进评估自杀风险。",
    },
  ],
};

const hamaOptions: ChoiceOption[] = [
  { value: 0, label: "0 = 无症状" },
  { value: 1, label: "1 = 轻微" },
  { value: 2, label: "2 = 中等" },
  { value: 3, label: "3 = 较重" },
  { value: 4, label: "4 = 严重" },
];

export const hamaInstrumentDefinition: InstrumentDefinition = {
  code: "HAMA",
  versionLabel: "v1-zh-hama14",
  locale: "zh-CN",
  title: "汉密尔顿焦虑量表 (HAMA-14)",
  administration: "CLINICIAN",
  scoring: "sum",
  summary: "由临床医生会谈评定的 14 项焦虑量表（0–4 级），自动计算精神性焦虑与躯体性焦虑两大因子分。",
  instructions: "请依据临床会谈与观察对过去一周症状严重度进行 0–4 分评定。",
  cutoffNote: "总分 < 7 无焦虑；7–13 可能有焦虑；14–20 肯定有焦虑；21–28 明显焦虑；≥ 29 可能为严重焦虑。",
  sections: [
    {
      id: "hama-14-items",
      title: "临床他评项目（0–4 分）",
      items: [
        "焦虑心境：担心、担忧，感到有最坏的事情将要发生，容易激惹。",
        "紧张：紧张感、易疲劳、不能放松，情绪反应，易哭、颤抖、感到不安。",
        "害怕：害怕黑暗、陌生人、一人独处、动物、乘车或旅行及人多的场合。",
        "失眠：难以入睡、易醒、睡得不深、多梦、梦魇、夜惊、醒后感疲倦。",
        "认知功能：记忆或注意障碍，注意力不能集中，记忆力差。",
        "抑郁心境：丧失兴趣、对以往爱好缺乏快感、忧郁、早醒、昼重夜轻。",
        "躯体性焦虑（肌肉系统）：肌肉酸痛、活动不灵活、抽动、牙齿打颤、声音发抖。",
        "躯体性焦虑（感觉系统）：视物模糊、发冷发热、软弱无力感、浑身刺痛。",
        "心血管系统症状：心动过速、心悸、胸痛、血管跳动感、昏倒感、心搏脱漏。",
        "呼吸系统症状：胸闷、窒息感、叹息、呼吸困难。",
        "胃肠道症状：吞咽困难、嗳气、消化不良、腹胀、恶心、腹泻、体重减轻、便秘。",
        "生殖泌尿系统症状：尿意频数、尿急、停经、性欲减退等。",
        "植物神经系统症状：口干、潮红、苍白、易出汗、紧张性头痛、毛发竖起。",
        "会谈时行为表现：紧张、不能松弛、忐忑不安、震颤、出汗、呼吸/心率加快等。",
      ].map((prompt, index) => ({
        code: `hama_${String(index + 1).padStart(2, "0")}`,
        prompt,
        responseMode: "choice" as const,
        options: hamaOptions,
      })),
    },
  ],
  subscales: [
    {
      code: "PSYCHIC",
      label: "精神性焦虑因子",
      itemCodes: [1, 2, 3, 4, 5, 6, 14].map((n) => `hama_${String(n).padStart(2, "0")}`),
      aggregation: "sum",
    },
    {
      code: "SOMATIC",
      label: "躯体性焦虑因子",
      itemCodes: [7, 8, 9, 10, 11, 12, 13].map((n) => `hama_${String(n).padStart(2, "0")}`),
      aggregation: "sum",
    },
  ],
};

function opts(labels: Array<[number, string]>): ChoiceOption[] {
  return labels.map(([value, label]) => ({ value, label }));
}

export const hamdInstrumentDefinition: InstrumentDefinition = {
  code: "HAMD",
  versionLabel: "v1-zh-hamd24",
  locale: "zh-CN",
  title: "汉密尔顿抑郁量表 (HAMD-24)",
  administration: "CLINICIAN",
  scoring: "sum",
  summary: "由临床医生评定的 24 项抑郁量表；第 14 题支持“不适用/不计入总分”，第 3 题 ≥ 2 触发高危自杀预警。",
  instructions: "请依据临床会谈与观察选择最符合受试者现状的评分项。第 14 项无法判定或不适用时请选择 -1（自动不计入总分）。",
  cutoffNote: "HAMD-24 参考：< 8 正常；8–19 轻度抑郁；20–34 中度抑郁；≥ 35 重度抑郁。",
  sections: [
    {
      id: "hamd-24-items",
      title: "临床他评项目",
      items: [
        { code: "hamd_01", prompt: "抑郁情绪", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 只在问到时才诉述"], [2, "2 = 在言语中自发表达"], [3, "3 = 表情/姿势/声音流露"], [4, "4 = 言语及非言语几乎完全表现"]]) },
        { code: "hamd_02", prompt: "有罪感", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 责备自己连累他人"], [2, "2 = 认为犯错/反复思考过失"], [3, "3 = 认为患病是对错误的惩罚/妄想"], [4, "4 = 罪恶妄想伴幻觉"]]) },
        { code: "hamd_03", prompt: "自杀", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 觉得活着没有意义"], [2, "2 = 希望死去/常想到死"], [3, "3 = 消极观念/自杀念头"], [4, "4 = 严重自杀行为"]]) },
        { code: "hamd_04", prompt: "入睡困难", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 有时入睡困难（>30分钟）"], [2, "2 = 每晚均有入睡困难"]]) },
        { code: "hamd_05", prompt: "睡眠不深", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 睡眠浅多恶梦"], [2, "2 = 半夜醒来（不含如厕）"]]) },
        { code: "hamd_06", prompt: "早醒", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 早醒>1h但能再入睡"], [2, "2 = 早醒后无法重新入睡"]]) },
        { code: "hamd_07", prompt: "工作和兴趣", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 提问时才诉述"], [2, "2 = 自发表达丧失兴趣"], [3, "3 = 活动时间不满3小时"], [4, "4 = 因病停止工作/需协助"]]) },
        { code: "hamd_08", prompt: "迟缓（思维/言语缓慢）", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 轻度迟缓"], [2, "2 = 明显迟缓"], [3, "3 = 精神检查困难"], [4, "4 = 木僵"]]) },
        { code: "hamd_09", prompt: "激越", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 有些心神不定"], [2, "2 = 明显心神不定/小动作多"], [3, "3 = 不能静坐"], [4, "4 = 搓手/咬手指/扯头发"]]) },
        { code: "hamd_10", prompt: "精神性焦虑", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 问到时才诉述"], [2, "2 = 自发表达"], [3, "3 = 表情言谈明显忧虑"], [4, "4 = 明显惊恐"]]) },
        { code: "hamd_11", prompt: "躯体性焦虑", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 轻度"], [2, "2 = 中度，肯定症状"], [3, "3 = 重度影响生活"], [4, "4 = 严重影响生活和活动"]]) },
        { code: "hamd_12", prompt: "胃肠道症状", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 食欲减退可自行进食"], [2, "2 = 需催促或用药"]]) },
        { code: "hamd_13", prompt: "全身症状", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 沉重/酸痛/乏力"], [2, "2 = 上述症状明显"]]) },
        { code: "hamd_14", prompt: "性症状（性欲减退、月经紊乱等）", responseMode: "choice", excludeFromTotalValue: -1, options: opts([[-1, "不适用 / 不能肯定（不计入总分）"], [0, "0 = 无"], [1, "1 = 轻度"], [2, "2 = 重度"]]) },
        { code: "hamd_15", prompt: "疑病", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 对身体过分关注"], [2, "2 = 反复考虑健康问题"], [3, "3 = 疑病妄想"], [4, "4 = 伴幻觉疑病妄想"]]) },
        { code: "hamd_16", prompt: "体重减轻", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 一周减轻1斤以上"], [2, "2 = 一周减轻2斤以上"]]) },
        { code: "hamd_17", prompt: "自知力", responseMode: "choice", options: opts([[0, "0 = 知道自己有病"], [1, "1 = 知道有病但归因外界"], [2, "2 = 完全否认有病"]]) },
        { code: "hamd_18", prompt: "日夜变化", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 轻度变化"], [2, "2 = 重度变化"]]) },
        { code: "hamd_19", prompt: "人格解体或现实解体", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 问及时才诉述"], [2, "2 = 自发诉述"], [3, "3 = 有虚无妄想"], [4, "4 = 伴幻觉虚无妄想"]]) },
        { code: "hamd_20", prompt: "偏执症状", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 有猜疑"], [2, "2 = 有关系观念"], [3, "3 = 关系/被害妄想"], [4, "4 = 伴幻觉关系/被害妄想"]]) },
        { code: "hamd_21", prompt: "强迫症状", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 问及时才诉述"], [2, "2 = 自发诉述"]]) },
        { code: "hamd_22", prompt: "能力减退感", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 提问时引出"], [2, "2 = 主动表示减退"], [3, "3 = 需鼓励指导完成日常"], [4, "4 = 均需他人协助"]]) },
        { code: "hamd_23", prompt: "绝望感", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 怀疑能否好转可接受解释"], [2, "2 = 持续没希望可接受解释"], [3, "3 = 灰心悲观解释难排除"], [4, "4 = 反复诉述不会好了"]]) },
        { code: "hamd_24", prompt: "自卑感", responseMode: "choice", options: opts([[0, "0 = 无"], [1, "1 = 询问时诉述自卑"], [2, "2 = 自动诉述自卑"], [3, "3 = 主动诉述一无是处"], [4, "4 = 达妄想程度"]]) },
      ],
    },
  ],
  safetyRules: [
    {
      ruleCode: "HAMD_SUICIDE_ITEM_3",
      itemCode: "hamd_03",
      operator: "gte",
      threshold: 2,
      severity: "CRITICAL",
      summary: "HAMD 第 3 题（自杀）评定 ≥ 2，请立即进行临床安全评估与干预。",
    },
  ],
};

export const structuredInstrumentMap: Record<string, InstrumentDefinition> = {
  CDS_STATE_DAILY: dailyInstrumentDefinition,
  CDS: cds29InstrumentDefinition,
  "DES-II": desIIInstrumentDefinition,
  SDS: sdsInstrumentDefinition,
  HAMA: hamaInstrumentDefinition,
  HAMD: hamdInstrumentDefinition,
};

export const selfRatedScaleDefinitions: InstrumentDefinition[] = [
  cds29InstrumentDefinition,
  desIIInstrumentDefinition,
  sdsInstrumentDefinition,
];

export const clinicianRatedScaleDefinitions: InstrumentDefinition[] = [
  hamaInstrumentDefinition,
  hamdInstrumentDefinition,
];

export const upcomingInstrumentDefinitions: InstrumentLibraryCard[] = [
  {
    code: "SDS",
    title: "抑郁自评量表 (SDS)",
    administration: "SELF",
    cadence: "基线及每 2–4 周",
    summary: sdsInstrumentDefinition.summary,
    sourcePath: "scale/抑郁自评量表.md",
  },
  {
    code: "CDS",
    title: "剑桥人格解体量表 (CDS-29)",
    administration: "SELF",
    cadence: "基线及阶段性复测",
    summary: cds29InstrumentDefinition.summary,
    sourcePath: "scale/剑桥人格解体量表CDS.md",
  },
  {
    code: "DES-II",
    title: "分离性体验量表 (DES-II)",
    administration: "SELF",
    cadence: "基线及阶段性复测",
    summary: desIIInstrumentDefinition.summary,
    sourcePath: "scale/分离体验量表.md",
  },
  {
    code: "HAMA",
    title: "汉密尔顿焦虑量表 (HAMA-14)",
    administration: "CLINICIAN",
    cadence: "医生访视时评定",
    summary: hamaInstrumentDefinition.summary,
    sourcePath: "scale/HAMA.md",
  },
  {
    code: "HAMD",
    title: "汉密尔顿抑郁量表 (HAMD-24)",
    administration: "CLINICIAN",
    cadence: "医生访视时评定",
    summary: hamdInstrumentDefinition.summary,
    sourcePath: "scale/HAMD.md",
  },
];

export const selfRatedScaleCards = upcomingInstrumentDefinitions.filter(
  (item) => item.administration === "SELF",
);

export const clinicianRatedScaleCards = upcomingInstrumentDefinitions.filter(
  (item) => item.administration === "CLINICIAN",
);

export function getInstrumentDefinitionByCode(code: string): InstrumentDefinition | null {
  return structuredInstrumentMap[code] ?? null;
}

export function getInstrumentItemCount(instrument: InstrumentDefinition): number {
  return instrument.sections.reduce((count, section) => count + section.items.length, 0);
}

export function createEmptyInstrumentAnswers(instrument: InstrumentDefinition): Record<string, number> {
  return Object.fromEntries(
    instrument.sections.flatMap((section) =>
      section.items.map((item) => [
        item.code,
        item.responseMode === "slider"
          ? item.min
          : item.responseMode === "dual_choice"
            ? 0
            : (item.options[0]?.value ?? 0),
      ]),
    ),
  ) as Record<string, number>;
}

export function calculateInstrumentScore(
  instrument: InstrumentDefinition,
  answers: Record<string, number>,
): number {
  const values = instrument.sections.flatMap((section) =>
    section.items.map((item) => {
      if (item.responseMode === "dual_choice") {
        const freq = Number(answers[`${item.code}_freq`] ?? 0);
        const dur = Number(answers[`${item.code}_dur`] ?? 0);
        return freq === 0 ? 0 : freq + dur;
      }
      const raw = Number(answers[item.code] ?? 0);
      if (item.responseMode === "choice" && item.excludeFromTotalValue !== undefined && raw === item.excludeFromTotalValue) {
        return null;
      }
      if (item.responseMode === "choice" && item.reverse) {
        return 5 - raw;
      }
      return raw;
    }),
  ).filter((value): value is number => value !== null);

  if (!values.length) {
    return 0;
  }

  const total = values.reduce((sum, value) => sum + value, 0);

  if (instrument.scoring === "average") {
    return total / values.length;
  }

  if (instrument.scoring === "zung_sds") {
    return Math.round(total * 1.25);
  }

  return total;
}
