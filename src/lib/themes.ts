/**
 * 默认主题的设计令牌尺寸表与主题声明文件（src/theme.json）的类型。
 *
 * 约定（D-99）：
 * - 主题配色只是颜色，色板数据在 src/theme.json 的 palettes 里，模板和 Studio 都读那份文件。
 * - 字体、字号、行高、密度、圆角、宽度、阴影、动效是主题自定义项，取值表在这里，
 *   默认值和可选项声明在 src/theme.json 的 properties 里。旧的 sections 和扁平 options 仍能读。
 * - 最终令牌由 lib/config.ts 的 resolveTheme() 合并。
 */

export type ColorSchemeId = 'auto' | 'light' | 'dark';
export type FontId = 'sans' | 'serif' | 'mono' | 'custom';
/** 1.x 遗留值：主题字体允许 mono-heading，作为 mono 的兼容写法保留。 */
export type LegacyFontId = FontId | 'mono-heading';
export type ScaleId = 'compact' | 'normal' | 'spacious';
export type LineHeightId = 'tight' | 'normal' | 'loose';
export type DensityId = 'compact' | 'normal';
export type RadiusId = 'none' | 'sm' | 'md' | 'lg' | 'pill';
export type ContentWidthId = 'narrow' | 'prose' | 'wide' | 'full';
export type ShadowId = 'none' | 'soft' | 'strong';

/** 一套色板。键名与 xiao.config.json 的 theme.colors.light / .dark 一致。 */
export interface Palette {
  accent: string;
  /** 文字级强调。缺省时沿用 accent。亮色小字不能直接用过浅的 accent。 */
  accentInk?: string;
  accentSoft: string;
  onAccent: string;
  bg: string;
  surface: string;
  text: string;
  text2: string;
  text3: string;
  line: string;
  scrim: string;
}

/** 主题声明文件里的一套配色。 */
export interface PaletteDef {
  id: string;
  name: string;
  summary?: string;
  light: Palette;
  dark: Palette;
}

export type OptionValue = string | number | boolean | string[];

/** 主题声明的一个可改控件。分组标题不在这里，它们只出现在 sections。 */
export interface ThemeOptionDef {
  key: string;
  label: string;
  hint?: string;
  placeholder?: string;
  type: 'combo' | 'bool' | 'textinput' | 'color' | 'slider' | 'file';
  default: OptionValue;
  choices?: { value: string; label: string }[];
  /** 只有另一个项等于某值时才显示，比如字体选「自定义」才显示字体栈。 */
  when?: { key: string; value: string };
  min?: number;
  max?: number;
  editable?: boolean;
  extensions?: string[];
}

/** 外观页的一组自定义项。顺序就是页面顺序。 */
export interface ThemeSection {
  id: string;
  title: string;
  items: ThemeOptionDef[];
}

export interface ThemeManifest {
  id: string;
  name: string;
  version: string;
  author?: string;
  summary?: string;
  palettes: { default: string; items: PaletteDef[] };
  sections: ThemeSection[];
  /** 由 sections 摊平。站点配置仍写 theme.options。 */
  options: ThemeOptionDef[];
}

const OTHER_SECTION = '其他';
const PROPERTY_TYPES = ['color', 'slider', 'combo', 'bool', 'textinput', 'file'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function headingText(text: string): string {
  return text.replace(/<\/?h3[^>]*>/gi, '').trim();
}

function stringChoices(value: unknown): { value: string; label: string }[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const choices: { value: string; label: string }[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.value !== 'string' || typeof item.label !== 'string') continue;
    choices.push({ value: item.value, label: item.label });
  }
  return choices;
}

function controlFrom(key: string, raw: Record<string, unknown>): ThemeOptionDef | null {
  const legacy = typeof raw.type === 'string' ? raw.type : '';
  const type =
    legacy === 'select' || legacy === 'segmented' || legacy === 'checks'
      ? 'combo'
      : legacy === 'switch'
        ? 'bool'
        : legacy === 'text' || legacy === 'textarea'
          ? 'textinput'
          : legacy;
  if (!oneOf(type, PROPERTY_TYPES)) return null;
  const labelSource = typeof raw.text === 'string' ? raw.text : typeof raw.label === 'string' ? raw.label : key;
  const multiple = type === 'combo' && (legacy === 'checks' || Array.isArray(raw.value) || Array.isArray(raw.default));
  const stored = raw.value !== undefined ? raw.value : raw.default;
  const fallback: OptionValue = multiple ? [] : type === 'bool' ? false : type === 'slider' ? 0 : '';
  let value: OptionValue = fallback;
  if (type === 'bool') value = typeof stored === 'boolean' ? stored : false;
  else if (type === 'slider') value = typeof stored === 'number' && Number.isFinite(stored) ? stored : 0;
  else if (multiple) value = Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string') : [];
  else if (typeof stored === 'string' || typeof stored === 'number' || typeof stored === 'boolean') value = stored;
  const def: ThemeOptionDef = { key, label: headingText(labelSource) || key, type, default: value };
  const choices = stringChoices(raw.options ?? raw.choices);
  if (choices) def.choices = choices;
  if (typeof raw.hint === 'string') def.hint = raw.hint;
  if (typeof raw.placeholder === 'string') def.placeholder = raw.placeholder;
  if (isRecord(raw.when) && typeof raw.when.key === 'string' && typeof raw.when.value === 'string') {
    def.when = { key: raw.when.key, value: raw.when.value };
  }
  if (typeof raw.min === 'number') def.min = raw.min;
  if (typeof raw.max === 'number') def.max = raw.max;
  if (raw.editable === true) def.editable = true;
  if (Array.isArray(raw.extensions)) {
    const extensions = raw.extensions.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
    if (extensions.length > 0) def.extensions = extensions;
  }
  return def;
}

function pushControl(sections: ThemeSection[], control: ThemeOptionDef): void {
  let section = sections[sections.length - 1];
  if (!section) {
    section = { id: 'other', title: OTHER_SECTION, items: [] };
    sections.push(section);
  }
  section.items.push(control);
}

function sectionsFromProperties(properties: Record<string, unknown>): ThemeSection[] {
  const rows = Object.entries(properties)
    .filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]))
    .map(([key, raw]) => ({
      key,
      order: typeof raw.order === 'number' ? raw.order : Number.MAX_SAFE_INTEGER,
      raw,
    }))
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
  const sections: ThemeSection[] = [];
  for (const row of rows) {
    const type = row.raw.type;
    if (type === undefined || type === 'text') {
      const text = typeof row.raw.text === 'string' ? headingText(row.raw.text) : row.key;
      sections.push({ id: row.key, title: text, items: [] });
      continue;
    }
    const control = controlFrom(row.key, row.raw);
    if (control) pushControl(sections, control);
  }
  return sections;
}

function sectionsFromOptions(options: unknown[]): ThemeSection[] {
  const sections: ThemeSection[] = [];
  for (const option of options) {
    if (!isRecord(option) || typeof option.key !== 'string') continue;
    const title =
      typeof option.group === 'string' && option.group.trim() ? option.group.trim() : OTHER_SECTION;
    let section = sections.find((item) => item.title === title);
    if (!section) {
      section = { id: title === OTHER_SECTION ? 'other' : title, title, items: [] };
      sections.push(section);
    }
    const control = controlFrom(option.key, option);
    if (control) section.items.push(control);
  }
  return sections;
}

function sectionsFromLegacy(list: unknown[]): ThemeSection[] {
  const sections: ThemeSection[] = [];
  for (const section of list) {
    if (!isRecord(section)) continue;
    const built: ThemeSection = {
      id: String(section.id ?? '').trim(),
      title: String(section.title ?? '').trim(),
      items: [],
    };
    for (const option of Array.isArray(section.items) ? section.items : []) {
      if (!isRecord(option) || typeof option.key !== 'string') continue;
      const control = controlFrom(option.key, option);
      if (control) built.items.push(control);
    }
    sections.push(built);
  }
  return sections;
}

/** 新文件读 properties。旧的 sections、扁平 options 仍收成同一组控件。 */
export function normalizeThemeManifest(data: unknown): ThemeManifest {
  if (!isRecord(data) || typeof data.id !== 'string' || typeof data.name !== 'string') {
    throw new Error('src/theme.json 不完整');
  }
  const palettes = isRecord(data.palettes) ? data.palettes : {};
  const items = Array.isArray(palettes.items) ? (palettes.items as PaletteDef[]) : [];
  const sections = isRecord(data.properties)
    ? sectionsFromProperties(data.properties)
    : Array.isArray(data.sections)
      ? sectionsFromLegacy(data.sections)
      : Array.isArray(data.options)
        ? sectionsFromOptions(data.options)
        : [];
  return {
    id: data.id,
    name: data.name,
    version: typeof data.version === 'string' ? data.version : '',
    ...(typeof data.author === 'string' ? { author: data.author } : {}),
    ...(typeof data.summary === 'string' ? { summary: data.summary } : {}),
    palettes: {
      default: typeof palettes.default === 'string' ? palettes.default : '',
      items,
    },
    sections,
    options: sections.flatMap((section) => section.items),
  };
}

/** 字体栈。sans 与 serif 的第 1、2 项与 1.x 完全一致，避免旧站点字形漂移。 */
export const FONT_STACKS: Record<FontId, string> = {
  sans: "system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
  serif: "'Palatino Linotype', 'Songti SC', 'Noto Serif SC', Georgia, serif",
  mono: "ui-monospace, 'Cascadia Code', 'SF Mono', 'JetBrains Mono', Consolas, monospace",
  custom: '',
};

/** 字号倍率：scale 同时作用于字号与间距（验收要求按钮/卡片/正文一起变）。 */
export const SCALE_FACTOR: Record<ScaleId, number> = {
  compact: 0.9,
  normal: 1,
  spacious: 1.12,
};

/** 密度只再压缩间距，不缩字号。 */
export const DENSITY_FACTOR: Record<DensityId, number> = {
  compact: 0.85,
  normal: 1,
};

/** 基准字号（scale=normal 时的像素值，等于 1.x 的取值）。 */
export const BASE_FONT_SIZES = {
  xs: 12,
  sm: 13,
  base: 14,
  md: 16,
  lg: 18,
  xl: 20,
  '2xl': 22,
  '3xl': 30,
  bodySm: 15,
  '3xlMobile': 26,
} as const;

/** 间距刻度 1..8（scale=normal、density=normal 时的像素值）。 */
export const BASE_SPACES = [4, 8, 12, 16, 24, 32, 48, 64] as const;

export const LINE_HEIGHTS: Record<LineHeightId, { body: number; heading: number }> = {
  tight: { body: 1.6, heading: 1.25 },
  normal: { body: 1.8, heading: 1.35 },
  loose: { body: 2, heading: 1.5 },
};

/**
 * 圆角梯度。md 一行必须与 1.x 的取值一致（卡片 12 / 小控件 6 / 中等 8 / 行内码 4 / 胶囊 999），
 * 这样旧配置（radius=md，也是默认值）像素级不变。
 */
export const RADII: Record<
  RadiusId,
  { base: string; xs: string; sm: string; md: string; lg: string; pill: string }
> = {
  none: { base: '0px', xs: '0px', sm: '0px', md: '0px', lg: '0px', pill: '999px' },
  sm: { base: '6px', xs: '3px', sm: '4px', md: '5px', lg: '6px', pill: '999px' },
  md: { base: '12px', xs: '4px', sm: '6px', md: '8px', lg: '12px', pill: '999px' },
  lg: { base: '20px', xs: '6px', sm: '10px', md: '14px', lg: '20px', pill: '999px' },
  pill: { base: '999px', xs: '8px', sm: '12px', md: '16px', lg: '999px', pill: '999px' },
};

export const SHADOWS: Record<ShadowId, { one: string; two: string }> = {
  none: { one: 'none', two: 'none' },
  soft: { one: '0 1px 2px rgb(0 0 0 / 6%)', two: '0 8px 24px rgb(0 0 0 / 8%)' },
  strong: { one: '0 2px 4px rgb(0 0 0 / 14%)', two: '0 16px 40px rgb(0 0 0 / 20%)' },
};

/** contentWidth 对应的正文列宽。full 直接给 1fr，交给 grid 的 minmax() 吸收。 */
export const CONTENT_WIDTHS: Record<ContentWidthId, string> = {
  narrow: '560px',
  prose: '720px',
  wide: '1200px',
  full: '1fr',
};

/** 动效时长。motion=false 时全部归零，prefers-reduced-motion 仍然在 CSS 里兜底。 */
export const DURATIONS = { normal: '150ms', slow: '200ms' };

export const COLOR_KEYS = [
  'accent',
  'accentInk',
  'accentSoft',
  'onAccent',
  'bg',
  'surface',
  'text',
  'text2',
  'text3',
  'line',
  'scrim',
] as const;

/** Palette 键 → CSS 变量名。 */
export const COLOR_VARS: Record<keyof Palette, string> = {
  accent: '--color-accent',
  accentInk: '--color-accent-ink',
  accentSoft: '--color-accent-soft',
  onAccent: '--color-on-accent',
  bg: '--color-bg',
  surface: '--color-surface',
  text: '--color-text',
  text2: '--color-text-2',
  text3: '--color-text-3',
  line: '--color-line',
  scrim: '--color-scrim',
};
