import type { ProfileLanguage, WorkPreferences } from "./types";

export type ProfileOption = { value: string; en: string; zh: string };

export const LANGUAGE_OPTIONS: (ProfileOption & { aliases?: string[] })[] = [
  { value: "zh", en: "Chinese / Mandarin", zh: "中文 / 普通话", aliases: ["Chinese", "Mandarin", "中文", "普通话"] },
  { value: "en", en: "English", zh: "英语", aliases: ["English", "英语", "英文"] },
  { value: "yue", en: "Cantonese", zh: "粤语", aliases: ["Cantonese", "粤语"] },
  { value: "ne", en: "Nepali", zh: "尼泊尔语", aliases: ["Nepali", "尼泊尔语"] },
  { value: "hi", en: "Hindi", zh: "印地语", aliases: ["Hindi", "印地语"] },
  { value: "bn", en: "Bengali", zh: "孟加拉语" },
  { value: "ur", en: "Urdu", zh: "乌尔都语" },
  { value: "pa", en: "Punjabi", zh: "旁遮普语" },
  { value: "ta", en: "Tamil", zh: "泰米尔语" },
  { value: "te", en: "Telugu", zh: "泰卢固语" },
  { value: "mr", en: "Marathi", zh: "马拉地语" },
  { value: "gu", en: "Gujarati", zh: "古吉拉特语" },
  { value: "ml", en: "Malayalam", zh: "马拉雅拉姆语" },
  { value: "kn", en: "Kannada", zh: "卡纳达语" },
  { value: "si", en: "Sinhala", zh: "僧伽罗语" },
  { value: "ja", en: "Japanese", zh: "日语" },
  { value: "ko", en: "Korean", zh: "韩语" },
  { value: "vi", en: "Vietnamese", zh: "越南语" },
  { value: "th", en: "Thai", zh: "泰语" },
  { value: "id", en: "Indonesian", zh: "印度尼西亚语" },
  { value: "ms", en: "Malay", zh: "马来语" },
  { value: "fil", en: "Filipino / Tagalog", zh: "菲律宾语 / 他加禄语" },
  { value: "ar", en: "Arabic", zh: "阿拉伯语" },
  { value: "fr", en: "French", zh: "法语" },
  { value: "de", en: "German", zh: "德语" },
  { value: "es", en: "Spanish", zh: "西班牙语" },
  { value: "pt", en: "Portuguese", zh: "葡萄牙语" },
  { value: "it", en: "Italian", zh: "意大利语" },
  { value: "nl", en: "Dutch", zh: "荷兰语" },
  { value: "ru", en: "Russian", zh: "俄语" },
  { value: "uk", en: "Ukrainian", zh: "乌克兰语" },
  { value: "pl", en: "Polish", zh: "波兰语" },
  { value: "tr", en: "Turkish", zh: "土耳其语" },
  { value: "sw", en: "Swahili", zh: "斯瓦希里语" },
  { value: "am", en: "Amharic", zh: "阿姆哈拉语" },
  { value: "ha", en: "Hausa", zh: "豪萨语" },
  { value: "yo", en: "Yoruba", zh: "约鲁巴语" },
  { value: "other", en: "Other language / dialect", zh: "其他语言 / 方言" },
];

export const LANGUAGE_DIMENSIONS = [
  { value: "reading", en: "Reading", zh: "读", taskEn: "Understand guidelines and text", taskZh: "理解规则与文本" },
  { value: "listening", en: "Listening", zh: "听", taskEn: "Understand speech and transcribe", taskZh: "听辨语音与转写" },
  { value: "speaking", en: "Speaking", zh: "说", taskEn: "Record speech and interview", taskZh: "录音与访谈采集" },
  { value: "writing", en: "Writing", zh: "写", taskEn: "Write labels and quality feedback", taskZh: "撰写标签与反馈" },
] as const;

export const LANGUAGE_LEVELS: ProfileOption[] = [
  { value: "0", en: "0 · Not used", zh: "0 · 暂不具备" },
  { value: "1", en: "1 · Basic", zh: "1 · 基础" },
  { value: "2", en: "2 · Working", zh: "2 · 工作可用" },
  { value: "3", en: "3 · Proficient", zh: "3 · 熟练" },
  { value: "4", en: "4 · Advanced", zh: "4 · 专业" },
];

export const LANGUAGE_GUIDE = [
  {
    level: "0",
    zh: ["暂不能独立阅读。", "暂不能听懂。", "暂不能完成口语采集。", "暂不能用该语言书写。"],
    en: ["Cannot read independently.", "Cannot understand speech.", "Cannot provide spoken recordings.", "Cannot write in this language."],
  },
  {
    level: "1",
    zh: ["借助翻译读懂短句和简单标签。", "反复听辨清晰单词、短句。", "按模板朗读或做简短回答。", "填写简单标签、模板短句。"],
    en: ["Read short text with translation help.", "Recognize clear words after replay.", "Read templates and give short answers.", "Write simple labels and templates."],
  },
  {
    level: "2",
    zh: ["理解常规规则，处理简单文本任务。", "听懂清晰对话，经回放完成基础转写。", "清晰朗读，完成常规录音采集。", "写清楚备注，做常见转写修正。"],
    en: ["Follow routine guidelines and simple text tasks.", "Understand clear conversation and transcribe with replay.", "Read clearly for routine speech collection.", "Write clear notes and routine transcript corrections."],
  },
  {
    level: "3",
    zh: ["独立阅读较长规则，理解常见语境。", "理解自然语速和常见口音，辨认细节。", "自然表达，参与对话或访谈采集。", "独立转写、改写并说明质检问题。"],
    en: ["Read longer guidelines and contextual meaning.", "Understand natural speech, common accents and details.", "Speak naturally in dialogue or interviews.", "Transcribe, rewrite and explain quality issues independently."],
  },
  {
    level: "4",
    zh: ["处理专业、含糊或复杂文本，解释规则边界。", "分析复杂口音、口语和难例中的细微差异。", "完成复杂话术、多风格或专业内容录制。", "撰写准确、细致的专业文本与审核意见。"],
    en: ["Handle specialized or ambiguous text and explain rule boundaries.", "Analyze nuanced difficult speech, accents and colloquialisms.", "Record complex scripts, styles or specialized content.", "Write precise specialized text and detailed review feedback."],
  },
];

export const SKILL_GROUPS: { id: string; en: string; zh: string; skills: ProfileOption[] }[] = [
  { id: "music", en: "Music & sound", zh: "音乐与声音", skills: [
    { value: "music_theory", en: "Music theory & reading scores", zh: "乐理与识谱" },
    { value: "music_performance", en: "Instrument / vocal performance", zh: "乐器演奏 / 声乐" },
    { value: "music_production", en: "Composition & music production", zh: "作曲、编曲与制作" },
    { value: "music_understanding", en: "Music style & emotion analysis", zh: "音乐风格与情绪辨析" },
    { value: "audio_quality", en: "Audio quality evaluation", zh: "音质辨别与评测" },
    { value: "sound_effects", en: "SFX & ambience identification", zh: "音效与环境声辨识" },
    { value: "audio_editing", en: "Recording, editing & mixing", zh: "录音、剪辑与混音" },
  ] },
  { id: "language", en: "Language & text", zh: "语言与文本", skills: [
    { value: "speech_transcription", en: "Speech transcription", zh: "语音转写" },
    { value: "translation", en: "Translation & localization", zh: "翻译与本地化" },
    { value: "linguistic_review", en: "Language review & proofreading", zh: "语言审核与校对" },
    { value: "text_writing", en: "Writing & editing", zh: "文本写作与编辑" },
    { value: "text_evaluation", en: "Text / dialogue evaluation", zh: "文本与对话评测" },
  ] },
  { id: "visual", en: "Image & video", zh: "图像与视频", skills: [
    { value: "image_annotation", en: "Image recognition & annotation", zh: "图像识别与标注" },
    { value: "video_understanding", en: "Video events & action analysis", zh: "视频事件与动作理解" },
    { value: "visual_quality", en: "Image / video quality evaluation", zh: "图像与视频质量评测" },
    { value: "video_editing", en: "Photography, filming & editing", zh: "摄影、拍摄与剪辑" },
    { value: "multimodal_evaluation", en: "Audio-visual consistency review", zh: "音画一致性与多模态评测" },
  ] },
  { id: "collection", en: "Data collection & research", zh: "数据采集与研究", skills: [
    { value: "voice_collection", en: "Voice / dialogue collection", zh: "语音与对话采集" },
    { value: "onsite_collection", en: "On-site image / video collection", zh: "实地图片与视频采集" },
    { value: "interview_research", en: "Interviews & user research", zh: "访谈与用户研究" },
    { value: "participant_recruitment", en: "Participant recruitment", zh: "参与者招募与组织" },
    { value: "data_sourcing", en: "Research & data sourcing", zh: "资料检索与数据搜集" },
  ] },
  { id: "operations", en: "Annotation & delivery", zh: "标注与交付", skills: [
    { value: "data_labeling", en: "Annotation tool experience", zh: "标注工具使用" },
    { value: "annotation_qa", en: "Quality review & rule alignment", zh: "质量审核与规则对齐" },
    { value: "data_processing", en: "Spreadsheets & data processing", zh: "表格与数据处理" },
    { value: "programming", en: "Programming & scripting", zh: "编程与脚本处理" },
    { value: "project_coordination", en: "Project / team coordination", zh: "项目与团队协作" },
  ] },
  { id: "domain", en: "Domain knowledge", zh: "专业领域", skills: [
    { value: "medical", en: "Medicine & healthcare", zh: "医学与健康" },
    { value: "law", en: "Law", zh: "法律" },
    { value: "finance", en: "Finance & economics", zh: "金融与经济" },
    { value: "science_engineering", en: "Science & engineering", zh: "理工与工程" },
    { value: "education", en: "Education & humanities", zh: "教育与人文" },
  ] },
];

export const ENGAGEMENT_OPTIONS: ProfileOption[] = [
  { value: "part_time", en: "Part-time", zh: "兼职" },
  { value: "full_time", en: "Full-time", zh: "全职" },
  { value: "flexible", en: "Either part-time or full-time", zh: "兼职 / 全职均可" },
  { value: "project", en: "Per project", zh: "按项目参与" },
];
export const DAY_OPTIONS: ProfileOption[] = [
  { value: "mon", en: "Mon", zh: "周一" }, { value: "tue", en: "Tue", zh: "周二" },
  { value: "wed", en: "Wed", zh: "周三" }, { value: "thu", en: "Thu", zh: "周四" },
  { value: "fri", en: "Fri", zh: "周五" }, { value: "sat", en: "Sat", zh: "周六" },
  { value: "sun", en: "Sun", zh: "周日" },
];
export const TIME_OPTIONS: ProfileOption[] = [
  { value: "morning", en: "Morning · 06–12", zh: "上午 · 06–12 时" },
  { value: "afternoon", en: "Afternoon · 12–18", zh: "下午 · 12–18 时" },
  { value: "evening", en: "Evening · 18–24", zh: "晚间 · 18–24 时" },
  { value: "night", en: "Night · 00–06", zh: "凌晨 · 00–06 时" },
];
export const START_OPTIONS: ProfileOption[] = [
  { value: "immediately", en: "Immediately", zh: "随时可开始" },
  { value: "week", en: "Within one week", zh: "一周内" },
  { value: "month", en: "Within one month", zh: "一个月内" },
  { value: "date", en: "Choose a date", zh: "指定日期" },
];
export const DURATION_OPTIONS: ProfileOption[] = [
  { value: "under_month", en: "Less than one month", zh: "不足一个月" },
  { value: "one_three", en: "1–3 months", zh: "1–3 个月" },
  { value: "three_six", en: "3–6 months", zh: "3–6 个月" },
  { value: "over_six", en: "More than six months", zh: "半年以上" },
];
export const LOCATION_OPTIONS: ProfileOption[] = [
  { value: "remote", en: "Remote", zh: "远程" },
  { value: "onsite", en: "On-site", zh: "可到场采集 / 工作" },
  { value: "either", en: "Remote or on-site", zh: "远程 / 到场均可" },
];

export function optionLabel(options: readonly ProfileOption[], value: string | undefined, language: "en" | "zh") {
  const option = options.find(item => item.value === value);
  return option ? option[language] : value || "—";
}

export function profileLanguageLabel(item: ProfileLanguage, language: "en" | "zh") {
  return item.code === "other" ? item.name || "" : optionLabel(LANGUAGE_OPTIONS, item.code, language);
}

export function languageSummary(items: ProfileLanguage[]): string {
  return items.map(item => profileLanguageLabel(item, "en")).filter(Boolean).join(", ");
}

export function inferProfileLanguages(legacy: string): ProfileLanguage[] {
  const parts = legacy.split(/[,;；，、\n]|(?:\s+and\s+)|(?:\s*&\s*)/i).map(item => item.trim()).filter(Boolean);
  const items: ProfileLanguage[] = [];
  for (const part of parts) {
    const option = LANGUAGE_OPTIONS.find(item => item.value !== "other"
      && [item.en, item.zh, ...(item.aliases || [])].some(name => name.toLowerCase() === part.toLowerCase()));
    const entry: ProfileLanguage = option ? { code: option.value } : { code: "other", name: part };
    if (!items.some(item => item.code === entry.code && item.name === entry.name)) items.push(entry);
  }
  return items.slice(0, 10);
}

export function availabilitySummary(preferences: WorkPreferences, weeklyHours?: string): string {
  return [
    preferences.engagement && optionLabel(ENGAGEMENT_OPTIONS, preferences.engagement, "en"),
    weeklyHours && `${weeklyHours} h/week`,
    preferences.days?.map(day => optionLabel(DAY_OPTIONS, day, "en")).join("/"),
    preferences.timeSlots?.map(slot => optionLabel(TIME_OPTIONS, slot, "en").split(" · ")[0]).join("/"),
  ].filter(Boolean).join(" · ");
}

export function skillName(value: string, language: "en" | "zh") {
  return optionLabel(SKILL_GROUPS.flatMap(group => group.skills), value, language);
}
