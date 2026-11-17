/**
 * 「设计稿改动自动打标」核心业务引擎 (src/core.ts)
 *
 * v2.1 核心能力：
 * 1. 彻底取消所有「尺寸宽高（W×H）」描述，绝不输出宽高数字噪音。
 * 2. 拆分复合改动为 8 大详细分类（文字内容、字号大小、字体粗细、颜色与透明度、圆角、边框与阴影、间距与排版、组件状态与增删）。
 * 3. 自动溯源识别「页面大模块（moduleId / moduleName）」，支持外层按大模块折叠归拢 + 内部展开查看各分类细项。
 * 4. 彻底净化图层与模块名称（自动截取 `/` 末段、替换 Frame 48097042 / bg / image 168 等机器名为内部文案或中文名），
 *    所有数值统一带 `px`，字重转为自然中文（常规/中等/半粗/加粗/细体），杜绝 mixed 等英文詞汇。
 */

export const BASELINE_PLUGIN_DATA_KEY = 'ios27_screen_baseline_v120';
export const LEGACY_BASELINE_KEYS = [
  'ios27_screen_baseline_v120',
  'ios27_screen_baseline_v2',
  'ios27_screen_baseline_v3',
  'ios27_screen_baseline_v1',
];

export const PAGE_STATE_PLUGIN_DATA_KEY = 'ios27_page_tag_state_v120';
export const LEGACY_PAGE_STATE_KEYS = [
  'ios27_page_tag_state_v120',
];

export const FILTER_RULES_PLUGIN_DATA_KEY = 'ios27_filter_rules_v120';
export const USER_PHRASE_MEMORY_KEY = 'ios27_user_phrase_memory_v120';
export const SYNC_CHANNEL_PLUGIN_DATA_KEY = 'ios27_collab_sync_channel_v200';
export const SHARED_COLLAB_NAMESPACE = 'zidongdabiao_collab';
export const SHARED_COLLAB_FEED_KEY = 'collab_feed_v200';
export const SHARED_COLLAB_CHANNEL_KEY = 'collab_channel_v200';

export interface FrontendSyncPayload {
  v: 2;
  role?: 'dev';
  channelId: string;
  sentAt: number;
  devDoneIds: string[];
  activeIds?: string[];
  devQuestions?: Record<string, string>;
}

export interface DesignerSyncItemStatus {
  id: string;
  completed: boolean;
  devCompleted?: boolean;
  rejectReason?: string;
  rejectedAt?: number;
}

export interface DesignerSyncPayload {
  v: 2;
  role: 'designer';
  channelId: string;
  sentAt: number;
  items: DesignerSyncItemStatus[];
  followUpItems?: FollowUpItem[];
  logItems?: LogItem[];
}

export interface UserPhraseMemory {
  /** 学习到的用户词汇替换映射（如 "背景颜色改为" -> "底色换成"、"文案改为" -> "文字改成"） */
  prefixReplacements: Record<string, string>;
  /** 用户手动打标或手动输入的高频原话（点击输入框时可直接点选复用） */
  recentManualPhrases: string[];
}

export const DEFAULT_USER_PHRASE_MEMORY: UserPhraseMemory = {
  prefixReplacements: {},
  recentManualPhrases: [
    '要与高保真保持一致',
    '按最新组件规范替换',
    '对齐视觉间距与字号',
  ],
};

export interface CustomFilterRule {
  id: string;
  /** 规则短说明（展示在过滤面板标签中） */
  label: string;
  /** 限定范围词（匹配图层名、模块名、画板名；留空表示全局） */
  scopeKeyword?: string;
  /** 限定改动分类（留空表示全部分类） */
  category?: DiffCategory;
  /** 限定动作类型：新增 / 删除 / 替换 / 修改 */
  actionKind?: 'add' | 'delete' | 'replace' | 'modify';
  /** 限定描述包含词 */
  descKeyword?: string;
  /** 数值微调忽略上限（单位 px，变化幅度 <= 该值时跳过） */
  maxPxThreshold?: number;
}

export interface SmartRuleProposal {
  badge: string;
  title: string;
  desc: string;
  kind: 'custom_rule' | 'block_keyword' | 'disable_category' | 'enable_switch';
  rule?: Omit<CustomFilterRule, 'id'>;
  keyword?: string;
  categoryToggleKey?: keyof FilterRulesConfig;
  toggleValue?: boolean;
}

export interface FilterRulesConfig {
  blockedKeywords: string[];
  customRules?: CustomFilterRule[];
  enableText: boolean;
  enableFontSize: boolean;
  enableFontWeight: boolean;
  enableColor: boolean;
  enableCornerRadius: boolean;
  enableBorder: boolean;
  enableSpacing: boolean;
  enableComponentState: boolean;
  enablePositionAndSize?: boolean;
  checkInstanceInternalStyle: boolean;
  filterDemoMockText: boolean;
  filterMicroSpacing: boolean;
}

export const DEFAULT_FILTER_RULES: FilterRulesConfig = {
  blockedKeywords: [
    '状态栏',
    'Home指示器',
    '底部TabBar',
    '底部tabbar',
    '顶部导航栏',
    '导航栏',
    '导航条',
    '遮罩',
    '背景遮罩',
    '键盘',
  ],
  customRules: [],
  enableText: true,
  enableFontSize: true,
  enableFontWeight: true,
  enableColor: true,
  enableCornerRadius: true,
  enableBorder: true,
  enableSpacing: true,
  enableComponentState: true,
  enablePositionAndSize: false,
  checkInstanceInternalStyle: true,
  filterDemoMockText: true,
  filterMicroSpacing: true,
};

export const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
export const ONE_DAY_MS = 1 * 24 * 60 * 60 * 1000;
export const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export type DiffCategory =
  | '文字内容'
  | '字号大小'
  | '字体粗细'
  | '颜色与透明度'
  | '圆角'
  | '边框与阴影'
  | '间距与排版'
  | '组件状态与增删';

export const ALL_DIFF_CATEGORIES: DiffCategory[] = [
  '文字内容',
  '字号大小',
  '字体粗细',
  '颜色与透明度',
  '圆角',
  '边框与阴影',
  '间距与排版',
  '组件状态与增删',
];

export interface ElementSnapshot {
  id: string;
  /** 原始图层名 */
  rawName?: string;
  /** 净化后的自然中文名称 */
  name: string;
  type: string;
  parentId: string;
  parentIsAutoLayout: boolean;
  isAutoLayout: boolean;
  childIndex: number;
  width: number;
  height: number;
  relX: number;
  relY: number;

  /** 所属页面一级大模块 ID 与名称 */
  moduleId?: string;
  moduleName?: string;

  // 自动布局属性
  layoutMode?: string;
  alignItemsSummary?: string;
  itemSpacing?: number;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;

  // 文本专属属性
  characters?: string;
  fontSize?: number;
  fontFamily?: string;
  fontStyle?: string;

  // 样式属性
  fillsSummary?: string;
  strokesSummary?: string;
  strokeWeight?: number;
  effectsSummary?: string;
  cornerRadiusSummary?: string;
  opacity?: number;

  // 组件与变体状态属性
  componentPropertiesSummary?: string;
  componentLinkKey?: string;
  /** 是否处于组件实例 (INSTANCE) 内部或本身是组件实例 */
  insideInstance?: boolean;
}

export interface ScreenBaselineData {
  screenId: string;
  screenName: string;
  updatedAt: number;
  elements: Record<string, ElementSnapshot>;
}

export interface CandidateTarget {
  nodeId: string;
  nodeName: string;
  screenId: string;
  screenName: string;
  pageName?: string;
  moduleId?: string;
  moduleName?: string;
}

export interface PendingTagItem {
  id: string;
  targetNodeId: string;
  targetNodeName: string;
  screenId: string;
  screenName: string;
  pageName?: string;
  /** 所属页面大模块 ID 与名称 */
  moduleId: string;
  moduleName: string;
  /** 8 大详细分类 */
  category: DiffCategory;
  /** 对应 Figma 原生备注「+ 属性」列表中的属性类型（如 itemSpacing、cornerRadius、fills 等） */
  pinnedProperties?: string[];
  /** 自然中文完整描述（如：「视角卡片」圆角由 12px 调整为 27px） */
  description: string;
  /** 用于模块汇总备注的简短描述（如：圆角统一调整为 27px） */
  unifiedSummary?: string;
  userEdited?: boolean;
  checked: boolean;
  detectedAt: number;
  timestamp: string;
  /** 是否属于最近一次分析新检出的改动（true: 新改动，false: 历史待打标） */
  isNewBatch?: boolean;
  /** 前后数值变化幅度（单位 px，用于自定义阈值过滤） */
  deltaPx?: number;
  candidates: CandidateTarget[];
  componentLinkKey?: string;
}

export interface FollowUpItem {
  id: string;
  targetNodeId: string;
  targetNodeName: string;
  screenId: string;
  screenName: string;
  pageName?: string;
  moduleId?: string;
  moduleName?: string;
  category?: DiffCategory;
  description: string;
  timestamp: string;
  createdAt: number;
  completed: boolean;
  completedAt?: number;
  /** 前端开发是否已标记改完（true 时在设计师端进入「待验收」档位，待设计师最终核对打勾） */
  devCompleted?: boolean;
  devCompletedAt?: number;
  /** 前端开发的疑问留言 */
  devQuestion?: string;
  devQuestionAt?: number;
  /** 设计师退回重改原因 */
  rejectReason?: string;
  rejectedAt?: number;
}

export interface LogItem {
  id: string;
  targetNodeId: string;
  targetNodeName: string;
  screenId: string;
  screenName: string;
  pageName?: string;
  moduleId?: string;
  moduleName?: string;
  category?: DiffCategory;
  description: string;
  timestamp: string;
  createdAt: number;
  completed: boolean;
  completedAt?: number;
  devCompleted?: boolean;
  devCompletedAt?: number;
  devQuestion?: string;
  devQuestionAt?: number;
  rejectReason?: string;
  rejectedAt?: number;
}

export interface PageTagState {
  pendingItems: PendingTagItem[];
  followUpItems: FollowUpItem[];
  logItems: LogItem[];
  /** 已点击 × 忽略或清空的特征签名集合（确保刷新或重开插件绝不再弹出来） */
  ignoredSignatures?: string[];
  lastSelectedScreenIds?: string[];
  /** 用户是否在「区域」弹层中主动自定义勾选了特定画板子集（false 时默认自动跟随当前页全部画板） */
  hasCustomAreaSelection?: boolean;
  lastAnalysisSummary?: {
    timestamp: string;
    totalScreens: number;
    newlyBaselinesCount: number;
    diffsFoundCount: number;
  };
}

export interface AreaScreenNode {
  id: string;
  name: string;
  pageId: string;
  pageName: string;
  sectionId: string;
  sectionName: string;
}

export interface AreaSectionGroup {
  id: string;
  name: string;
  screens: AreaScreenNode[];
}

export interface AreaPageGroup {
  id: string;
  name: string;
  isLoaded: boolean;
  sections: AreaSectionGroup[];
}

export function formatTimestampToMinute(ms: number): string {
  const d = new Date(ms);
  const year = String(d.getFullYear()).slice(-2);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}.${month}.${day} ${hours}:${minutes}`;
}

export function formatShortTimestamp(raw?: string | number): string {
  if (typeof raw === 'number' && !isNaN(raw)) {
    return formatTimestampToMinute(raw);
  }
  const s = String(raw ?? '').trim();
  if (!s) return formatTimestampToMinute(Date.now());
  const m = s.match(/^(?:20)?(\d{2})[-./](\d{1,2})[-./](\d{1,2})\s+(\d{1,2}:\d{2})/);
  if (m) {
    const yy = m[1];
    const mm = m[2].padStart(2, '0');
    const dd = m[3].padStart(2, '0');
    return `${yy}.${mm}.${dd} ${m[4]}`;
  }
  return s;
}

/**
 * 将显示时间（如 `26.11.16 10:14` / `2026-11-16 10:14`）解析为毫秒时间戳；
 * 若 fallbackMs（如 createdAt）与解析出的分钟处于同一分钟内，保留 fallbackMs 以保持秒级精确顺序。
 */
export function parseDisplayTimestampMs(timestamp?: string, fallbackMs?: number): number {
  const s = String(timestamp ?? '').trim();
  const m = s.match(/^(?:(20\d{2})|(\d{2}))[-./](\d{1,2})[-./](\d{1,2})\s+(\d{1,2}):(\d{2})/);
  if (m) {
    const year = m[1] ? parseInt(m[1], 10) : 2000 + parseInt(m[2], 10);
    const month = parseInt(m[3], 10) - 1;
    const day = parseInt(m[4], 10);
    const hour = parseInt(m[5], 10);
    const minute = parseInt(m[6], 10);
    const parsedMs = new Date(year, month, day, hour, minute, 0, 0).getTime();
    if (!isNaN(parsedMs)) {
      if (typeof fallbackMs === 'number' && !isNaN(fallbackMs) && Math.abs(fallbackMs - parsedMs) < 60000) {
        return fallbackMs;
      }
      return parsedMs;
    }
  }
  return typeof fallbackMs === 'number' && !isNaN(fallbackMs) ? fallbackMs : 0;
}

export function compareFollowUpByModifiedTimeDesc(
  a: { timestamp?: string; createdAt?: number },
  b: { timestamp?: string; createdAt?: number }
): number {
  return (
    parseDisplayTimestampMs(b?.timestamp, b?.createdAt) -
    parseDisplayTimestampMs(a?.timestamp, a?.createdAt)
  );
}

export function roundNum(val: any): number {
  if (typeof val !== 'number' || isNaN(val)) return 0;
  return Math.round(val * 10) / 10;
}

export function formatPx(val: any): string {
  if (val === null || val === undefined || val === '') return '0px';
  if (typeof val === 'number') return `${roundNum(val)}px`;
  const str = String(val).trim();
  if (str.toLowerCase() === 'mixed') return '分角圆角';
  if (/^\d+(\.\d+)?(\/\d+(\.\d+)?){3}$/.test(str)) {
    return str
      .split('/')
      .map((s) => `${roundNum(Number(s))}px`)
      .join('/');
  }
  if (str.endsWith('px') || str.endsWith('%')) return str;
  const num = Number(str);
  if (!isNaN(num)) return `${roundNum(num)}px`;
  return str;
}

/**
 * 将英文字重样式名转为自然中文
 */
export function translateFontWeightToChinese(style?: string): string {
  if (!style) return '常规';
  const s = style.toLowerCase().trim();
  if (s.includes('semibold') || s.includes('demibold') || s.includes('semi bold')) return '半粗';
  if (s.includes('extrabold') || s.includes('ultrabold') || s.includes('heavy') || s.includes('black') || s.includes('bold')) return '加粗';
  if (s.includes('medium')) return '中等';
  if (s.includes('extralight') || s.includes('ultralight') || s.includes('thin') || s.includes('light')) return '细体';
  if (s.includes('regular') || s.includes('normal') || s.includes('book') || s.includes('roman')) return '常规';
  return style;
}

/**
 * 判断图层名称是否为系统默认的无意义机器名（如 Frame 48097042、bg、image 168、Rectangle 12 等）
 */
export function isMachineLayerName(rawName: string): boolean {
  const trimmed = (rawName || '').trim();
  if (!trimmed) return true;
  // 若包含中文汉字，优先视为有意义名称
  if (/[\u4e00-\u9fa5]/.test(trimmed)) return false;

  const machinePattern =
    /^(frame|group|rectangle|rect|vector|ellipse|line|polygon|star|component|instance|section|bg|background|img|image|pic|picture|icon|ic|shape|mask|container|box|item|card|row|col|column|wrapper|layer|node|union|subtract|intersect|exclude|path|combined\s*shape|auto\s*layout|button|btn|tag|badge|avatar|header|footer|content|list|cell|bar|nav|tab)[\s_\-#\d.:/]*$/i;
  if (machinePattern.test(trimmed)) return true;

  // 纯数字或符号
  if (/^[\d\s_\-#.:/]+$/.test(trimmed)) return true;

  return false;
}

/**
 * 在节点子树中快速提取第一段非空中文/可见文字（最多取前 8 个字）
 */
function findFirstTextSnippetInNode(node: any, maxDepth: number = 4): string {
  if (!node || maxDepth < 0 || node.visible === false) return '';
  if (node.type === 'TEXT' && typeof node.characters === 'string') {
    const clean = node.characters.trim().replace(/\s+/g, ' ');
    if (clean) {
      return clean.length > 8 ? `${clean.slice(0, 8)}…` : clean;
    }
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      const found = findFirstTextSnippetInNode(child, maxDepth - 1);
      if (found) return found;
    }
  }
  return '';
}

/**
 * 净化图层与模块名称：
 * 1. 若含 `/` 路径（如 `展示/卡片/活动卡片/视角卡片`），自动取最后一段有意义的名称 `视角卡片`；
 * 2. 若是 `Frame 48097042`、`bg`、`image 168` 等默认英文+数字编号，自动提取其内部第一段文本或向上取中文父容器名。
 */
export function cleanNaturalLayerName(node: any, fallbackAncestorChineseName?: string): string {
  const raw = typeof node?.name === 'string' ? node.name.trim() : '';

  // 1. 拆分 `/` 路径，从后往前找第一个非机器名片段
  if (raw.includes('/')) {
    const parts = raw
      .split('/')
      .map((p: string) => p.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (!isMachineLayerName(parts[i])) {
        return parts[i];
      }
    }
  }

  // 2. 若本身不是机器名，直接返回（同时去掉多余尾部纯数字编号如 "顶部统计 48097"）
  if (raw && !isMachineLayerName(raw)) {
    const stripped = raw.replace(/\s+\d{4,}$/, '').trim();
    return stripped || raw;
  }

  // 3. 若本身是文本节点，直接用其文字内容命名
  if (node?.type === 'TEXT' && typeof node.characters === 'string') {
    const txt = node.characters.trim().replace(/\s+/g, ' ');
    if (txt) {
      const shortTxt = txt.length > 8 ? `${txt.slice(0, 8)}…` : txt;
      return `${shortTxt}文字`;
    }
    return '文字';
  }

  // 4. 查找内部第一个文本图层的前 8 个字
  const innerText = findFirstTextSnippetInNode(node, 4);
  if (innerText) {
    if (raw.toLowerCase().startsWith('bg') || raw.toLowerCase().includes('background')) {
      return `“${innerText}”底板`;
    }
    return `“${innerText}”区域`;
  }

  // 5. 根据特定语义前缀转换成自然中文（结合最近一级中文父容器名）
  const lower = raw.toLowerCase();
  const prefix = fallbackAncestorChineseName ? `${fallbackAncestorChineseName}` : '';

  if (lower.startsWith('bg') || lower.includes('background') || node?.type === 'RECTANGLE') {
    return prefix ? `${prefix}背景框` : '背景底板';
  }
  if (lower.startsWith('img') || lower.startsWith('image') || lower.startsWith('pic') || lower.includes('avatar')) {
    return prefix ? `${prefix}配图` : '配图';
  }
  if (lower.includes('icon') || lower.startsWith('ic_') || isVectorOrShapeType(node?.type || '')) {
    return prefix ? `${prefix}图标` : '图标';
  }
  if (lower.includes('btn') || lower.includes('button')) {
    return prefix ? `${prefix}按钮` : '按钮';
  }
  if (lower.includes('card')) {
    return prefix ? `${prefix}卡片` : '卡片区域';
  }

  if (fallbackAncestorChineseName) {
    return `${fallbackAncestorChineseName}子项`;
  }

  switch (node?.type) {
    case 'INSTANCE':
    case 'COMPONENT':
      return '组件模块';
    case 'FRAME':
    case 'GROUP':
    case 'SECTION':
      return '内容模块';
    default:
      return '页面元素';
  }
}

/**
 * 提取圆角自然中文摘要（统一带 px，四角不同时显示具体圆角值，绝不出现 mixed）
 */
export function summarizeCornerRadius(node: any): string {
  if (!node) return '0px';
  try {
    const cr = node.cornerRadius;
    if (typeof cr === 'number') {
      return `${roundNum(cr)}px`;
    }
    const tl = typeof node.topLeftRadius === 'number' ? roundNum(node.topLeftRadius) : null;
    const tr = typeof node.topRightRadius === 'number' ? roundNum(node.topRightRadius) : null;
    const br = typeof node.bottomRightRadius === 'number' ? roundNum(node.bottomRightRadius) : null;
    const bl = typeof node.bottomLeftRadius === 'number' ? roundNum(node.bottomLeftRadius) : null;
    if (tl !== null || tr !== null || br !== null || bl !== null) {
      const a = tl ?? 0;
      const b = tr ?? 0;
      const c = br ?? 0;
      const d = bl ?? 0;
      if (a === b && b === c && c === d) {
        return `${a}px`;
      }
      return `${a}/${b}/${c}/${d}px`;
    }
    if (typeof cr === 'symbol') {
      return '分角圆角';
    }
  } catch (_e) {}
  return '0px';
}

export function safeToString(val: any): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'symbol') return '多样式';
  if (typeof val === 'number') return String(roundNum(val));
  if (typeof val === 'string') return val;
  try {
    return String(val);
  } catch (_err) {
    return '';
  }
}

export function isVectorOrShapeType(type: string): boolean {
  return (
    type === 'VECTOR' ||
    type === 'BOOLEAN_OPERATION' ||
    type === 'LINE' ||
    type === 'ELLIPSE' ||
    type === 'POLYGON' ||
    type === 'STAR'
  );
}

export function shouldAggregateAsVectorIcon(node: any): boolean {
  if (!node) return false;
  if (isVectorOrShapeType(node.type)) return true;

  const nameLower = (node.name || '').toLowerCase();
  const isLikelyIconByName =
    nameLower.includes('icon') ||
    nameLower.includes('ic_') ||
    nameLower.includes('图标') ||
    nameLower.includes('arrow') ||
    nameLower.includes('chevron') ||
    nameLower.includes('logo');

  if (Array.isArray(node.children) && node.children.length > 0) {
    const allChildrenAreVectors = node.children.every(
      (c: any) => c && isVectorOrShapeType(c.type)
    );
    if (allChildrenAreVectors) {
      return true;
    }
    if (isLikelyIconByName && node.width <= 96 && node.height <= 96) {
      return true;
    }
  }

  return false;
}

/**
 * 提取组件变体与布尔属性的自然中文摘要（彻底过滤 TEXT 文字属性，防止把组件内文字背诵成状态！）
 */
export function summarizeComponentProperties(node: any): string {
  if (!node || node.type !== 'INSTANCE') return '';
  try {
    if (node.componentProperties && typeof node.componentProperties === 'object') {
      const parts: string[] = [];
      const keys = Object.keys(node.componentProperties).sort();
      for (const k of keys) {
        const prop = node.componentProperties[k];
        if (!prop || prop.value === undefined) continue;
        // 严禁把 TEXT 类型的文字属性当成组件状态！只保留 VARIANT 和 BOOLEAN
        if (prop.type === 'TEXT' || prop.type === 'INSTANCE_SWAP') continue;
        const cleanKey = k.split('#')[0].trim();
        const valStr = safeToString(prop.value).trim();
        const lowerVal = valStr.toLowerCase();
        const zhVal =
          lowerVal === 'true' || lowerVal === 'on' || lowerVal === 'yes'
            ? '开启'
            : lowerVal === 'false' || lowerVal === 'off' || lowerVal === 'no'
            ? '关闭'
            : lowerVal === 'default' || lowerVal === 'normal'
            ? '默认'
            : lowerVal === 'selected' || lowerVal === 'active' || lowerVal === 'checked'
            ? '选中'
            : lowerVal === 'unselected' || lowerVal === 'unchecked'
            ? '未选中'
            : lowerVal === 'disabled'
            ? '禁用'
            : valStr;
        parts.push(`${cleanKey}:${zhVal}`);
      }
      return parts.join('，');
    }
  } catch (_err) {}
  return '';
}

/**
 * 判断图层或模块是否命中用户的「屏蔽词」（如：状态栏、底部TabBar、顶部导航栏、导航条、遮罩）
 */
export function isBlockedByKeyword(
  nodeName: string,
  moduleName: string,
  rawName: string | undefined,
  blockedKeywords: string[]
): boolean {
  if (!Array.isArray(blockedKeywords) || blockedKeywords.length === 0) return false;
  const targets = [nodeName || '', moduleName || '', rawName || '']
    .map((s) => s.toLowerCase())
    .filter(Boolean);
  for (const kw of blockedKeywords) {
    const cleanKw = (kw || '').trim().toLowerCase();
    if (!cleanKw) continue;
    for (const t of targets) {
      if (t.includes(cleanKw)) return true;
    }
  }
  return false;
}

/**
 * 判断当前画板是否属于「组件库 / 图标库」（若是组件库才查母组件样式；若是普通业务页面则默认不钻进子组件实例查内部样式）
 */
export function isComponentLibraryScreen(screenNode: any, pageName?: string): boolean {
  if (!screenNode) return false;
  if (screenNode.type === 'COMPONENT' || screenNode.type === 'COMPONENT_SET') {
    return true;
  }
  const sName = String(screenNode.name || '').toLowerCase();
  const pName = String(pageName || '').toLowerCase();
  const libKeywords = ['组件', '图标', 'icon', 'component', '基础库', '规范'];
  for (const kw of libKeywords) {
    if (sName.includes(kw) || pName.includes(kw)) return true;
  }
  return false;
}

/**
 * 判断文字变化是否属于「演示假数据」（时间、日期、纯数字、金额、手机号、超 12 字长句描述）
 */
export function isDemoMockTextChange(newText?: string, oldText?: string): boolean {
  const n = (newText || '').trim();
  const o = (oldText || '').trim();
  if (!n && !o) return true;

  // 1. 超过 12 个字的长段落描述属于演示文案，不报
  if (n.length > 12 || o.length > 12) return true;

  // 2. 纯数字、金额、百分比、加减计数（如 128、¥99.00、+12、98%）
  const numPattern = /^[¥￥$€+\-]?\d+([.,:/\-]\d+)*[%人个条次万kmKMwW元折]?$/;
  if (numPattern.test(n) && numPattern.test(o)) return true;

  // 3. 时间或日期格式（如 06:55、09:41、2026-11-09、11月09日）
  const timePattern = /^(\d{1,2}:\d{2}(:\d{2})?|\d{4}[\-./年]\d{1,2}[\-./月]\d{1,2}日?|\d{1,2}月\d{1,2}日)$/;
  if (timePattern.test(n) || timePattern.test(o)) return true;

  // 4. 手机号（含脱敏手机号 138****1234）
  const phonePattern = /^1[3-9]\d[\d*]{4}\d{4}$/;
  if (phonePattern.test(n) || phonePattern.test(o)) return true;

  return false;
}

export function getSafeComponentLinkKey(
  node: any,
  inheritedComponentRootKey: string,
  pathInComponent: string
): { currentCompKey: string; currentPath: string; linkKey?: string } {
  if (typeof node.id === 'string' && node.id.includes(';')) {
    const parts = node.id.split(';');
    const sourceSubId = parts.slice(1).join(';');
    return {
      currentCompKey: inheritedComponentRootKey || `SOURCE:${sourceSubId}`,
      currentPath: pathInComponent,
      linkKey: `COMP_SUB::${sourceSubId}`,
    };
  }

  let currentCompKey = inheritedComponentRootKey;
  let currentPath = pathInComponent;

  if (!currentCompKey) {
    if (node.type === 'COMPONENT') {
      currentCompKey = `COMP:${node.id}`;
      currentPath = 'ROOT';
    } else if (node.type === 'INSTANCE') {
      let mainId = '';
      try {
        if (node.mainComponent && typeof node.mainComponent.id === 'string') {
          mainId = node.mainComponent.id;
        }
      } catch (_err) {
        mainId = '';
      }
      if (mainId) {
        currentCompKey = `COMP:${mainId}`;
        currentPath = 'ROOT';
      }
    }
  }

  return {
    currentCompKey,
    currentPath,
    linkKey: currentCompKey ? `${currentCompKey}::${currentPath}` : undefined,
  };
}

export function summarizePaints(paints: any): string {
  if (typeof paints === 'symbol') return '多色混合';
  if (!Array.isArray(paints)) return '无';
  const visiblePaints = paints.filter(
    (p) =>
      p &&
      p.visible !== false &&
      (typeof p.opacity !== 'number' || Math.round(p.opacity * 100) > 0)
  );
  if (visiblePaints.length === 0) return '无';
  return visiblePaints
    .map((p) => {
      if (p.type === 'SOLID' && p.color) {
        const r = Math.round((p.color.r ?? 0) * 255)
          .toString(16)
          .padStart(2, '0')
          .toUpperCase();
        const g = Math.round((p.color.g ?? 0) * 255)
          .toString(16)
          .padStart(2, '0')
          .toUpperCase();
        const b = Math.round((p.color.b ?? 0) * 255)
          .toString(16)
          .padStart(2, '0')
          .toUpperCase();
        const a = typeof p.opacity === 'number' ? Math.round(p.opacity * 100) : 100;
        return a < 100 ? `#${r}${g}${b}（透明度${a}%）` : `#${r}${g}${b}`;
      }
      if (p.type && String(p.type).includes('GRADIENT')) return '渐变色';
      if (p.type === 'IMAGE') return '图片填充';
      return '自定义样式';
    })
    .join('、');
}

export function summarizeEffects(effects: any): string {
  if (!Array.isArray(effects)) return '无';
  const visibleEffects = effects.filter((e) => e && e.visible !== false);
  if (visibleEffects.length === 0) return '无';
  return visibleEffects
    .map((e) => {
      if (e.type === 'DROP_SHADOW') return '投影';
      if (e.type === 'INNER_SHADOW') return '内阴影';
      if (e.type === 'BACKGROUND_BLUR') return '背景模糊';
      if (e.type === 'LAYER_BLUR') return '图层模糊';
      return '样式效果';
    })
    .join('、');
}

export function isScreenLikeNode(node: any): boolean {
  if (!node || node.visible === false) return false;
  return (
    node.type === 'FRAME' ||
    node.type === 'COMPONENT' ||
    node.type === 'COMPONENT_SET' ||
    node.type === 'INSTANCE'
  );
}

export function collectTopLevelScreens(page: any): any[] {
  const screens: any[] = [];
  if (!page || !Array.isArray(page.children)) return screens;

  const stack: any[] = [];
  for (let i = page.children.length - 1; i >= 0; i--) {
    stack.push(page.children[i]);
  }

  while (stack.length > 0) {
    const node = stack.pop()!;
    if (!node || node.visible === false) continue;

    if (node.type === 'SECTION' && Array.isArray(node.children)) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        stack.push(node.children[i]);
      }
      continue;
    }

    if (isScreenLikeNode(node)) {
      screens.push(node);
    }
  }

  return screens;
}

export function extractSectionsForPage(page: any): {
  sections: AreaSectionGroup[];
  screenNodeMap: Map<string, any>;
} {
  const sections: AreaSectionGroup[] = [];
  const screenNodeMap = new Map<string, any>();
  if (!page || !Array.isArray(page.children)) {
    return { sections, screenNodeMap };
  }

  const pageId = page.id || 'page';
  const pageName = page.name || '未命名页面';
  const unsectionedScreens: AreaScreenNode[] = [];

  for (const child of page.children) {
    if (!child || child.visible === false) continue;

    if (isScreenLikeNode(child)) {
      const sNode: AreaScreenNode = {
        id: child.id,
        name: child.name || '未命名画板',
        pageId,
        pageName,
        sectionId: `${pageId}__unsectioned`,
        sectionName: '未分区画板',
      };
      unsectionedScreens.push(sNode);
      screenNodeMap.set(child.id, child);
      continue;
    }

    if (child.type === 'SECTION' && Array.isArray(child.children)) {
      const secId = child.id;
      const secName = child.name || '未命名分区';
      const screensInSec: AreaScreenNode[] = [];

      const stack: Array<{ item: any; prefix: string }> = [];
      for (let i = child.children.length - 1; i >= 0; i--) {
        stack.push({ item: child.children[i], prefix: '' });
      }

      while (stack.length > 0) {
        const { item, prefix } = stack.pop()!;
        if (!item || item.visible === false) continue;

        if (isScreenLikeNode(item)) {
          const displayName = prefix
            ? `${prefix} / ${item.name || '未命名画板'}`
            : item.name || '未命名画板';
          screensInSec.push({
            id: item.id,
            name: displayName,
            pageId,
            pageName,
            sectionId: secId,
            sectionName: secName,
          });
          screenNodeMap.set(item.id, item);
        } else if (item.type === 'SECTION' && Array.isArray(item.children)) {
          const nextPrefix = prefix ? `${prefix} / ${item.name}` : item.name || '子分区';
          for (let i = item.children.length - 1; i >= 0; i--) {
            stack.push({ item: item.children[i], prefix: nextPrefix });
          }
        }
      }

      if (screensInSec.length > 0) {
        sections.push({
          id: secId,
          name: secName,
          screens: screensInSec,
        });
      }
    }
  }

  if (unsectionedScreens.length > 0) {
    sections.push({
      id: `${pageId}__unsectioned`,
      name: sections.length > 0 ? '未分区画板' : '全部画板',
      screens: unsectionedScreens,
    });
  }

  return { sections, screenNodeMap };
}

export function resolveScreensFromSelection(selection: readonly any[]): any[] {
  if (!selection || selection.length === 0) return [];
  const screenMap = new Map<string, any>();

  for (const item of selection) {
    if (!item || item.visible === false) continue;

    if (item.type === 'SECTION' && Array.isArray(item.children)) {
      const stack: any[] = [...item.children].reverse();
      while (stack.length > 0) {
        const sub = stack.pop()!;
        if (!sub || sub.visible === false) continue;
        if (isScreenLikeNode(sub)) {
          screenMap.set(sub.id, sub);
        } else if (sub.type === 'SECTION' && Array.isArray(sub.children)) {
          for (let i = sub.children.length - 1; i >= 0; i--) {
            stack.push(sub.children[i]);
          }
        }
      }
      continue;
    }

    let curr: any = item;
    let topScreen: any = null;
    while (curr && curr.type !== 'PAGE' && curr.type !== 'DOCUMENT') {
      if (isScreenLikeNode(curr)) {
        topScreen = curr;
      }
      curr = curr.parent;
    }
    if (topScreen) {
      screenMap.set(topScreen.id, topScreen);
    }
  }

  return Array.from(screenMap.values());
}

/**
 * 抽取单个节点的快照对象
 */
function extractSingleNodeSnapshot(
  node: any,
  parent: any,
  childIndex: number,
  componentRootKey: string,
  pathInComponent: string,
  inheritedChineseName: string,
  moduleId: string,
  moduleName: string,
  insideInstance: boolean = false
): {
  snapshot: ElementSnapshot;
  currentCompKey: string;
  currentPath: string;
  nextChineseName: string;
  nextInsideInstance: boolean;
} {
  let parentIsAutoLayout = false;
  let isAutoLayout = false;
  let layoutMode: string | undefined;
  let alignItemsSummary: string | undefined;
  let itemSpacing: number | undefined;
  let paddingTop: number | undefined;
  let paddingBottom: number | undefined;
  let paddingLeft: number | undefined;
  let paddingRight: number | undefined;

  try {
    parentIsAutoLayout = Boolean(parent.layoutMode && parent.layoutMode !== 'NONE');
    isAutoLayout = Boolean(node.layoutMode && node.layoutMode !== 'NONE');
    if (isAutoLayout) {
      layoutMode = String(node.layoutMode);
      const pAlign = safeToString(node.primaryAxisAlignItems) || 'MIN';
      const cAlign = safeToString(node.counterAxisAlignItems) || 'MIN';
      alignItemsSummary = `${pAlign}_${cAlign}`;
      if (typeof node.itemSpacing === 'number') itemSpacing = roundNum(node.itemSpacing);
      if (typeof node.paddingTop === 'number') paddingTop = roundNum(node.paddingTop);
      if (typeof node.paddingBottom === 'number') paddingBottom = roundNum(node.paddingBottom);
      if (typeof node.paddingLeft === 'number') paddingLeft = roundNum(node.paddingLeft);
      if (typeof node.paddingRight === 'number') paddingRight = roundNum(node.paddingRight);
    }
  } catch (_err) {}

  const compInfo = getSafeComponentLinkKey(node, componentRootKey, pathInComponent);
  const currentCompKey = compInfo.currentCompKey;
  const currentPath = compInfo.currentPath;

  const isNodeInsideInstance =
    insideInstance ||
    parent?.type === 'INSTANCE' ||
    (typeof node.id === 'string' && node.id.includes(';'));
  const nextInsideInstance = isNodeInsideInstance || node.type === 'INSTANCE';

  const relX =
    parent.type === 'GROUP' && typeof parent.x === 'number'
      ? roundNum((node.x ?? 0) - parent.x)
      : roundNum(node.x ?? 0);
  const relY =
    parent.type === 'GROUP' && typeof parent.y === 'number'
      ? roundNum((node.y ?? 0) - parent.y)
      : roundNum(node.y ?? 0);

  let fillsSummary = '无';
  let strokesSummary = '无';
  let strokeWeight: number | undefined;
  let effectsSummary = '无';
  let cornerRadiusSummary = '0px';
  let opacityVal = 1;

  try {
    fillsSummary = summarizePaints(node.fills);
  } catch (_e) {}
  try {
    strokesSummary = summarizePaints(node.strokes);
    if (strokesSummary !== '无' && typeof node.strokeWeight === 'number') {
      strokeWeight = roundNum(node.strokeWeight);
    }
  } catch (_e) {}
  try {
    effectsSummary = summarizeEffects(node.effects);
  } catch (_e) {}
  try {
    cornerRadiusSummary = summarizeCornerRadius(node);
  } catch (_e) {}
  try {
    opacityVal = typeof node.opacity === 'number' ? roundNum(node.opacity) : 1;
  } catch (_e) {}

  const cleanName = cleanNaturalLayerName(node, inheritedChineseName || moduleName);
  const nextChineseName = !isMachineLayerName(node.name || '') ? cleanName : inheritedChineseName || cleanName;

  const snapshot: ElementSnapshot = {
    id: node.id,
    rawName: node.name || '',
    name: cleanName,
    type: node.type,
    parentId: parent.id,
    parentIsAutoLayout,
    isAutoLayout,
    childIndex,
    width: roundNum(node.width),
    height: roundNum(node.height),
    relX,
    relY,
    moduleId,
    moduleName,
    layoutMode,
    alignItemsSummary,
    itemSpacing,
    paddingTop,
    paddingBottom,
    paddingLeft,
    paddingRight,
    fillsSummary,
    strokesSummary,
    strokeWeight,
    effectsSummary,
    cornerRadiusSummary,
    opacity: opacityVal,
    componentPropertiesSummary: summarizeComponentProperties(node),
    componentLinkKey: compInfo.linkKey,
    insideInstance: isNodeInsideInstance,
  };

  if (node.type === 'TEXT') {
    try {
      snapshot.characters = typeof node.characters === 'string' ? node.characters : '';
      if (typeof node.fontSize === 'number') {
        snapshot.fontSize = roundNum(node.fontSize);
      }
      if (node.fontName && typeof node.fontName === 'object' && 'family' in node.fontName) {
        snapshot.fontFamily = node.fontName.family;
        snapshot.fontStyle = node.fontName.style;
      }
    } catch (_e) {}
  }

  return {
    snapshot,
    currentCompKey,
    currentPath,
    nextChineseName,
    nextInsideInstance,
  };
}

/**
 * 判断画板的一级子节点是否只是一个全屏包裹壳（若是，则取二级子节点作为页面大模块）
 */
function isFullScreenWrapperChild(child: any, screenNode: any): boolean {
  if (!child || !Array.isArray(child.children) || child.children.length <= 1) return false;
  const sw = Number(screenNode.width) || 375;
  const sh = Number(screenNode.height) || 812;
  const cw = Number(child.width) || 0;
  const ch = Number(child.height) || 0;
  // 若该一级容器宽高均达到画板 75% 以上，且包含多个子模块容器，则视作全屏包裹层
  if (cw >= sw * 0.75 && ch >= sh * 0.7) {
    const containerChildren = child.children.filter(
      (c: any) => c && c.visible !== false && (c.type === 'FRAME' || c.type === 'GROUP' || c.type === 'INSTANCE' || c.type === 'COMPONENT')
    );
    return containerChildren.length >= 2;
  }
  return false;
}

/**
 * 同步构建设计图快照
 */
export function buildScreenSnapshot(screenNode: any): ScreenBaselineData {
  const elements: Record<string, ElementSnapshot> = {};

  interface TraversalEntry {
    node: any;
    parent: any;
    childIndex: number;
    depth: number;
    componentRootKey: string;
    pathInComponent: string;
    inheritedChineseName: string;
    moduleId: string;
    moduleName: string;
    insideInstance: boolean;
  }

  const rootIsAutoLayout = Boolean(
    screenNode.layoutMode && screenNode.layoutMode !== 'NONE'
  );
  const rootCompInfo = getSafeComponentLinkKey(screenNode, '', '');
  const rootComponentKey = rootCompInfo.currentCompKey;
  const cleanScreenName = cleanNaturalLayerName(screenNode) || screenNode.name || '未命名设计图';

  elements[screenNode.id] = {
    id: screenNode.id,
    rawName: screenNode.name || '',
    name: cleanScreenName,
    type: screenNode.type,
    parentId: '',
    parentIsAutoLayout: false,
    isAutoLayout: rootIsAutoLayout,
    childIndex: 0,
    width: roundNum(screenNode.width),
    height: roundNum(screenNode.height),
    relX: 0,
    relY: 0,
    moduleId: screenNode.id,
    moduleName: cleanScreenName,
    fillsSummary: summarizePaints(screenNode.fills),
    strokesSummary: summarizePaints(screenNode.strokes),
    cornerRadiusSummary: summarizeCornerRadius(screenNode),
    opacity: typeof screenNode.opacity === 'number' ? roundNum(screenNode.opacity) : 1,
    componentLinkKey: rootCompInfo.linkKey,
    insideInstance: false,
  };

  const stack: TraversalEntry[] = [];
  if (Array.isArray(screenNode.children)) {
    for (let i = screenNode.children.length - 1; i >= 0; i--) {
      const child = screenNode.children[i];
      if (!child || child.visible === false) continue;
      const modName = cleanNaturalLayerName(child, cleanScreenName);
      stack.push({
        node: child,
        parent: screenNode,
        childIndex: i,
        depth: 1,
        componentRootKey: rootComponentKey,
        pathInComponent: rootComponentKey ? `/${child.name || i}` : '',
        inheritedChineseName: !isMachineLayerName(child.name || '') ? modName : '',
        moduleId: child.id,
        moduleName: modName,
        insideInstance: false,
      });
    }
  }

  while (stack.length > 0) {
    const entry = stack.pop()!;
    const { node, parent, childIndex, depth, componentRootKey, pathInComponent, inheritedChineseName, insideInstance } = entry;
    if (!node || !node.id || node.visible === false) continue;

    let currentModuleId = entry.moduleId;
    let currentModuleName = entry.moduleName;

    // 如果 depth===2 且父级（depth===1）是全屏包裹容器，则提升当前二级容器为所属页面大模块
    if (depth === 2 && isFullScreenWrapperChild(parent, screenNode)) {
      currentModuleId = node.id;
      currentModuleName = cleanNaturalLayerName(node, cleanScreenName);
    }

    const snap = extractSingleNodeSnapshot(
      node,
      parent,
      childIndex,
      componentRootKey,
      pathInComponent,
      inheritedChineseName,
      currentModuleId,
      currentModuleName,
      insideInstance
    );
    elements[node.id] = snap.snapshot;

    if (shouldAggregateAsVectorIcon(node)) {
      continue;
    }

    if (Array.isArray(node.children)) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        const child = node.children[i];
        stack.push({
          node: child,
          parent: node,
          childIndex: i,
          depth: depth + 1,
          componentRootKey: snap.currentCompKey,
          pathInComponent: snap.currentCompKey
            ? `${snap.currentPath}/${child.name || i}`
            : '',
          inheritedChineseName: snap.nextChineseName,
          moduleId: currentModuleId,
          moduleName: currentModuleName,
          insideInstance: snap.nextInsideInstance,
        });
      }
    }
  }

  return {
    screenId: screenNode.id,
    screenName: screenNode.name || '未命名设计图',
    updatedAt: Date.now(),
    elements,
  };
}

/**
 * 极速局部并入单个节点（及其新增子树）到已有画板基准，无需重新遍历整张大图
 */
export function mergeSingleNodeIntoBaseline(
  baseline: ScreenBaselineData,
  screenNode: any,
  targetNode: any,
  nodeId: string
): void {
  if (!baseline || !baseline.elements) return;
  if (!targetNode || targetNode.removed || targetNode.visible === false) {
    delete baseline.elements[nodeId];
    return;
  }

  const prevSnap = baseline.elements[targetNode.id];
  const parent = targetNode.parent || screenNode;
  let childIndex = prevSnap?.childIndex ?? 0;
  if (parent && Array.isArray(parent.children)) {
    const idx = parent.children.findIndex((c: any) => c && c.id === targetNode.id);
    if (idx !== -1) childIndex = idx;
  }

  const moduleId = prevSnap?.moduleId || screenNode.id;
  const moduleName = prevSnap?.moduleName || screenNode.name || '页面模块';

  const snap = extractSingleNodeSnapshot(
    targetNode,
    parent,
    childIndex,
    '',
    '',
    moduleName,
    moduleId,
    moduleName
  );
  if (prevSnap?.componentLinkKey && !snap.snapshot.componentLinkKey) {
    snap.snapshot.componentLinkKey = prevSnap.componentLinkKey;
  }
  baseline.elements[targetNode.id] = snap.snapshot;

  // 若该节点是新加入的容器（原先不在基准里），顺带记录其子孙节点
  if (!prevSnap && Array.isArray(targetNode.children) && !shouldAggregateAsVectorIcon(targetNode)) {
    const stack: Array<{ node: any; parent: any; idx: number }> = [];
    for (let i = targetNode.children.length - 1; i >= 0; i--) {
      stack.push({ node: targetNode.children[i], parent: targetNode, idx: i });
    }
    while (stack.length > 0) {
      const item = stack.pop()!;
      const cNode = item.node;
      if (!cNode || !cNode.id || cNode.visible === false) continue;
      const cSnap = extractSingleNodeSnapshot(
        cNode,
        item.parent,
        item.idx,
        snap.currentCompKey,
        '',
        snap.nextChineseName,
        moduleId,
        moduleName
      );
      baseline.elements[cNode.id] = cSnap.snapshot;
      if (Array.isArray(cNode.children) && !shouldAggregateAsVectorIcon(cNode)) {
        for (let i = cNode.children.length - 1; i >= 0; i--) {
          stack.push({ node: cNode.children[i], parent: cNode, idx: i });
        }
      }
    }
  }
}

/**
 * 异步微切片构建设计图快照（支持暂停等待与取消中断）
 */
export async function buildScreenSnapshotAsync(
  screenNode: any,
  onNodeSlice?: (processedNodes: number) => void,
  checkPauseOrCancel?: () => Promise<boolean>,
  customYield?: () => Promise<void>
): Promise<ScreenBaselineData> {
  const elements: Record<string, ElementSnapshot> = {};

  interface TraversalEntry {
    node: any;
    parent: any;
    childIndex: number;
    depth: number;
    componentRootKey: string;
    pathInComponent: string;
    inheritedChineseName: string;
    moduleId: string;
    moduleName: string;
    insideInstance: boolean;
  }

  const rootIsAutoLayout = Boolean(
    screenNode.layoutMode && screenNode.layoutMode !== 'NONE'
  );
  const rootCompInfo = getSafeComponentLinkKey(screenNode, '', '');
  const rootComponentKey = rootCompInfo.currentCompKey;
  const cleanScreenName = cleanNaturalLayerName(screenNode) || screenNode.name || '未命名设计图';

  elements[screenNode.id] = {
    id: screenNode.id,
    rawName: screenNode.name || '',
    name: cleanScreenName,
    type: screenNode.type,
    parentId: '',
    parentIsAutoLayout: false,
    isAutoLayout: rootIsAutoLayout,
    childIndex: 0,
    width: roundNum(screenNode.width),
    height: roundNum(screenNode.height),
    relX: 0,
    relY: 0,
    moduleId: screenNode.id,
    moduleName: cleanScreenName,
    fillsSummary: summarizePaints(screenNode.fills),
    strokesSummary: summarizePaints(screenNode.strokes),
    cornerRadiusSummary: summarizeCornerRadius(screenNode),
    opacity: typeof screenNode.opacity === 'number' ? roundNum(screenNode.opacity) : 1,
    componentLinkKey: rootCompInfo.linkKey,
    insideInstance: false,
  };

  const stack: TraversalEntry[] = [];
  if (Array.isArray(screenNode.children)) {
    for (let i = screenNode.children.length - 1; i >= 0; i--) {
      const child = screenNode.children[i];
      if (!child || child.visible === false) continue;
      const modName = cleanNaturalLayerName(child, cleanScreenName);
      stack.push({
        node: child,
        parent: screenNode,
        childIndex: i,
        depth: 1,
        componentRootKey: rootComponentKey,
        pathInComponent: rootComponentKey ? `/${child.name || i}` : '',
        inheritedChineseName: !isMachineLayerName(child.name || '') ? modName : '',
        moduleId: child.id,
        moduleName: modName,
        insideInstance: false,
      });
    }
  }

  let processedCount = 0;
  let lastMacroYieldMs = Date.now();
  const yieldFn =
    customYield || (() => new Promise<void>((resolve) => setTimeout(resolve, 4)));

  while (stack.length > 0) {
    const entry = stack.pop()!;
    const { node, parent, childIndex, depth, componentRootKey, pathInComponent, inheritedChineseName, insideInstance } = entry;
    if (!node || !node.id || node.visible === false) continue;

    processedCount++;
    if (processedCount % 12 === 0) {
      if (onNodeSlice) onNodeSlice(processedCount);
      const nowMs = Date.now();
      if (nowMs - lastMacroYieldMs >= 10) {
        await yieldFn();
        lastMacroYieldMs = Date.now();
      }
      if (checkPauseOrCancel) {
        const cancelled = await checkPauseOrCancel();
        if (cancelled) {
          throw new Error('ANALYSIS_CANCELLED');
        }
      }
    }

    let currentModuleId = entry.moduleId;
    let currentModuleName = entry.moduleName;

    if (depth === 2 && isFullScreenWrapperChild(parent, screenNode)) {
      currentModuleId = node.id;
      currentModuleName = cleanNaturalLayerName(node, cleanScreenName);
    }

    const snap = extractSingleNodeSnapshot(
      node,
      parent,
      childIndex,
      componentRootKey,
      pathInComponent,
      inheritedChineseName,
      currentModuleId,
      currentModuleName,
      insideInstance
    );
    elements[node.id] = snap.snapshot;

    if (shouldAggregateAsVectorIcon(node)) {
      continue;
    }

    if (Array.isArray(node.children)) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        const child = node.children[i];
        stack.push({
          node: child,
          parent: node,
          childIndex: i,
          depth: depth + 1,
          componentRootKey: snap.currentCompKey,
          pathInComponent: snap.currentCompKey
            ? `${snap.currentPath}/${child.name || i}`
            : '',
          inheritedChineseName: snap.nextChineseName,
          moduleId: currentModuleId,
          moduleName: currentModuleName,
          insideInstance: snap.nextInsideInstance,
        });
      }
    }
  }

  return {
    screenId: screenNode.id,
    screenName: screenNode.name || '未命名设计图',
    updatedAt: Date.now(),
    elements,
  };
}

export interface RawElementDiff {
  nodeId: string;
  nodeName: string;
  screenId: string;
  screenName: string;
  pageName?: string;
  moduleId: string;
  moduleName: string;
  parentId: string;
  parentIsAutoLayout: boolean;
  isAutoLayout: boolean;
  category: DiffCategory;
  /** 对应 Figma 原生备注「+ 属性」中的属性类型 */
  pinnedProperties?: string[];
  changedText: boolean;
  changedStyle: boolean;
  changedPosition: boolean;
  changedStructure: boolean;
  description: string;
  /** 用于多处合并或模块汇总时的自然中文描述（如：圆角统一调整为 27px） */
  unifiedDescription: string;
  /** 用于模块内部列表简短展示（如：「视角卡片」圆角统一调整为 27px） */
  newValueSummary: string;
  /** 前后数值变化幅度（单位 px） */
  deltaPx?: number;
  componentLinkKey?: string;
}

export function inferActionKindFromDesc(desc?: string): 'add' | 'delete' | 'replace' | 'modify' {
  const s = String(desc || '').trim();
  if (/^(?:统一)?新增/.test(s)) return 'add';
  if (/^(?:统一)?(?:移除|删除)/.test(s)) return 'delete';
  if (/^(?:统一)?替换/.test(s)) return 'replace';
  return 'modify';
}

export function isMatchedByCustomRules(
  info: {
    nodeName?: string;
    rawName?: string;
    moduleName?: string;
    screenName?: string;
    category?: DiffCategory;
    description?: string;
    deltaPx?: number;
  },
  customRules?: CustomFilterRule[]
): boolean {
  if (!Array.isArray(customRules) || customRules.length === 0) return false;
  const n1 = (info.nodeName || '').toLowerCase();
  const n2 = (info.rawName || '').toLowerCase();
  const m1 = (info.moduleName || '').toLowerCase();
  const s1 = (info.screenName || '').toLowerCase();
  const desc = (info.description || '').toLowerCase();
  const act = inferActionKindFromDesc(info.description);

  for (const rule of customRules) {
    if (!rule) continue;
    if (rule.scopeKeyword) {
      const kw = rule.scopeKeyword.trim().toLowerCase();
      if (kw && !n1.includes(kw) && !n2.includes(kw) && !m1.includes(kw) && !s1.includes(kw)) {
        continue;
      }
    }
    if (rule.category && info.category && rule.category !== info.category) {
      continue;
    }
    if (rule.actionKind && rule.actionKind !== act) {
      continue;
    }
    if (rule.descKeyword) {
      const dkw = rule.descKeyword.trim().toLowerCase();
      if (dkw && !desc.includes(dkw)) {
        continue;
      }
    }
    if (typeof rule.maxPxThreshold === 'number' && rule.maxPxThreshold >= 0) {
      if (typeof info.deltaPx === 'number') {
        if (info.deltaPx > rule.maxPxThreshold) continue;
      } else {
        const mNum = desc.match(/(\d+(?:\.\d+)?)\s*px/);
        if (!mNum || Number(mNum[1]) > rule.maxPxThreshold) {
          continue;
        }
      }
    }
    return true;
  }
  return false;
}

/**
 * 本地离线自然语言规则解析器：输入大白话（如“评论里的文字不要管”、“小于4的间距忽略”），生成 2~3 个不同力度的推荐过滤方案
 */
export function recommendSmartFilterProposals(rawInput: string): SmartRuleProposal[] {
  const text = String(rawInput || '').trim();
  if (!text) return [];

  const catDefs: Array<{
    cat: DiffCategory;
    shortLabel: string;
    toggleKey: keyof FilterRulesConfig;
    re: RegExp;
  }> = [
    { cat: '文字内容', shortLabel: '文字文案', toggleKey: 'enableText', re: /文字|文案|标题|昵称|文本|数字|假数据|内容/ },
    { cat: '字号大小', shortLabel: '字号大小', toggleKey: 'enableFontSize', re: /字号|字体大小|字大/ },
    { cat: '字体粗细', shortLabel: '字体粗细', toggleKey: 'enableFontWeight', re: /字重|粗细|加粗|常规体|字体/ },
    { cat: '颜色与透明度', shortLabel: '颜色与透明度', toggleKey: 'enableColor', re: /颜色|底色|背景色|色值|透明度|不透明度|变色|改色|填充/ },
    { cat: '圆角', shortLabel: '圆角', toggleKey: 'enableCornerRadius', re: /圆角|弧度/ },
    { cat: '边框与阴影', shortLabel: '边框与阴影', toggleKey: 'enableBorder', re: /边框|描边|阴影|投影|模糊/ },
    { cat: '间距与排版', shortLabel: '间距与内边距', toggleKey: 'enableSpacing', re: /间距|边距|内边距|外边距|留白|排版|对齐|距离/ },
    { cat: '组件状态与增删', shortLabel: '组件增删与状态', toggleKey: 'enableComponentState', re: /组件|实例|变体|状态|增删/ },
  ];

  let matchedCat = catDefs.find((d) => d.re.test(text));

  let actionKind: 'add' | 'delete' | 'replace' | undefined;
  let actionLabel = '';
  if (/新增|多出|新加/.test(text) && !/增删/.test(text)) {
    actionKind = 'add';
    actionLabel = '新增';
  } else if (/删除|移除|删掉|去掉/.test(text) && !/增删/.test(text)) {
    actionKind = 'delete';
    actionLabel = '删除';
  } else if (/替换|换成/.test(text)) {
    actionKind = 'replace';
    actionLabel = '替换';
  }

  let thresholdPx: number | undefined;
  const numMatch =
    text.match(/(?:小于等于|不超过|小于|低于|<=?|以内|以下)\s*(\d+(?:\.\d+)?)\s*(?:px|像素)?/i) ||
    text.match(/(\d+(?:\.\d+)?)\s*(?:px|像素)?\s*(?:以内|以下|及以下|的?微调|的?误差|以下)/i);
  if (numMatch) {
    thresholdPx = Number(numMatch[1]);
  } else if (/微调|手抖|小误差|轻微/.test(text)) {
    thresholdPx = 2;
  }

  if (thresholdPx !== undefined && !matchedCat) {
    matchedCat = catDefs.find((d) => d.cat === '间距与排版');
  }

  // 提取范围/模块/图层名称
  let scopeKeyword = '';
  const quoted = text.match(/[「“"『【]([^」”"』】]+)[」”"』】]/);
  if (quoted && quoted[1]) {
    scopeKeyword = quoted[1].trim();
  } else {
    const locMatch = text.match(/^(.+?)(?:里|里面|中|内|下|区域|模块)的/);
    if (locMatch && locMatch[1]) {
      scopeKeyword = locMatch[1]
        .replace(/^(?:所有|全部|把|将|如果|凡是|任何)\s*/, '')
        .trim();
    } else {
      let cleaned = text
        .replace(/(?:小于等于|不超过|小于|低于|<=?)\s*\d+(?:\.\d+)?\s*(?:px|像素)?/gi, '')
        .replace(/\d+(?:\.\d+)?\s*(?:px|像素)?\s*(?:以内|以下|及以下|的?微调|的?误差)?/gi, '')
        .replace(/不要管|不用管|不要检测|不检测|不要识别|不识别|别识别|别管|别报|不报|忽略掉?|跳过|屏蔽掉?|过滤掉?|不要看|不看|算了/g, '')
        .replace(/文字|文案|标题|字号|字体大小|字重|粗细|颜色|底色|背景色|透明度|圆角|边框|描边|阴影|间距|内边距|边距|留白|排版|对齐|组件|实例|状态|新增|删除|移除|替换|增删/g, '')
        .replace(/里面的|里的|中的|内的|所有|全部|改动|变化|修改|调整|微调|手抖|误差|吧|呢|了|的|和|与|或|[，。！？,.!?]/g, '')
        .trim();
      if (cleaned.length >= 1 && cleaned.length <= 14) {
        scopeKeyword = cleaned;
      }
    }
  }

  const proposals: SmartRuleProposal[] = [];

  if (scopeKeyword && matchedCat) {
    if (thresholdPx !== undefined) {
      proposals.push({
        badge: '推荐 · 最精准',
        title: `跳过「${scopeKeyword}」内 <= ${thresholdPx}px 的${matchedCat.shortLabel}变化`,
        desc: `仅忽略该范围内不超过 ${thresholdPx}px 的微调，幅度更大的改动照常提醒`,
        kind: 'custom_rule',
        rule: {
          label: `跳过「${scopeKeyword}」<=${thresholdPx}px ${matchedCat.shortLabel}`,
          scopeKeyword,
          category: matchedCat.cat,
          maxPxThreshold: thresholdPx,
        },
      });
    }
    proposals.push({
      badge: thresholdPx !== undefined ? '范围适中' : '推荐 · 精准',
      title: `仅跳过「${scopeKeyword}」内的${matchedCat.shortLabel}改动`,
      desc: `「${scopeKeyword}」的其他属性改动（如增删或样式）仍会正常提醒`,
      kind: 'custom_rule',
      rule: {
        label: `跳过「${scopeKeyword}」的${matchedCat.shortLabel}`,
        scopeKeyword,
        category: matchedCat.cat,
      },
    });
    proposals.push({
      badge: '整块屏蔽',
      title: `彻底跳过包含「${scopeKeyword}」的模块与图层`,
      desc: `加入屏蔽词列表，以后所有含「${scopeKeyword}」的内容都不再检测`,
      kind: 'block_keyword',
      keyword: scopeKeyword,
    });
    if (proposals.length < 3) {
      proposals.push({
        badge: '全局开关',
        title: `全局关闭「${matchedCat.shortLabel}」检测`,
        desc: `所有画板都不再检测${matchedCat.shortLabel}`,
        kind: 'disable_category',
        categoryToggleKey: matchedCat.toggleKey,
        toggleValue: false,
      });
    }
    return proposals.slice(0, 3);
  }

  if (thresholdPx !== undefined && matchedCat) {
    proposals.push({
      badge: '推荐 · 精准',
      title: `跳过所有 <= ${thresholdPx}px 的${matchedCat.shortLabel}变化`,
      desc: `只忽略 ${thresholdPx}px 以内的轻微变动，超过 ${thresholdPx}px 的调整正常提醒`,
      kind: 'custom_rule',
      rule: {
        label: `跳过 <=${thresholdPx}px 的${matchedCat.shortLabel}`,
        category: matchedCat.cat,
        maxPxThreshold: thresholdPx,
      },
    });
    proposals.push({
      badge: '全局开关',
      title: `全局关闭「${matchedCat.shortLabel}」检测`,
      desc: `不管变化多大，所有画板都不再检测${matchedCat.shortLabel}`,
      kind: 'disable_category',
      categoryToggleKey: matchedCat.toggleKey,
      toggleValue: false,
    });
    return proposals;
  }

  if (scopeKeyword && actionKind) {
    proposals.push({
      badge: '推荐 · 精准',
      title: `仅跳过「${scopeKeyword}」内的${actionLabel}项`,
      desc: `只忽略「${scopeKeyword}」里的${actionLabel}提示，其他修改照常提醒`,
      kind: 'custom_rule',
      rule: {
        label: `跳过「${scopeKeyword}」的${actionLabel}`,
        scopeKeyword,
        actionKind,
      },
    });
    proposals.push({
      badge: '整块屏蔽',
      title: `彻底跳过包含「${scopeKeyword}」的模块与图层`,
      desc: `将「${scopeKeyword}」加入屏蔽词，不再检测它的任何改动`,
      kind: 'block_keyword',
      keyword: scopeKeyword,
    });
    return proposals;
  }

  if (scopeKeyword) {
    proposals.push({
      badge: '推荐 · 整块屏蔽',
      title: `跳过包含「${scopeKeyword}」的所有模块与图层`,
      desc: `加入屏蔽词列表，后续对比自动跳过所有含「${scopeKeyword}」的内容`,
      kind: 'block_keyword',
      keyword: scopeKeyword,
    });
    proposals.push({
      badge: '仅跳过文案',
      title: `仅跳过「${scopeKeyword}」内的文字改动`,
      desc: `忽略里面的假数据或文字变化，但保留颜色、间距和组件增删检测`,
      kind: 'custom_rule',
      rule: {
        label: `跳过「${scopeKeyword}」的文字`,
        scopeKeyword,
        category: '文字内容',
      },
    });
    proposals.push({
      badge: '仅跳过微调',
      title: `仅跳过「${scopeKeyword}」内的间距与排版调整`,
      desc: `保留该模块的文字、颜色与增删提醒`,
      kind: 'custom_rule',
      rule: {
        label: `跳过「${scopeKeyword}」的间距`,
        scopeKeyword,
        category: '间距与排版',
      },
    });
    return proposals;
  }

  if (actionKind) {
    proposals.push({
      badge: '推荐 · 按动作过滤',
      title: `跳过所有「${actionLabel}」类改动提醒`,
      desc: `只忽略${actionLabel}操作，其他文字与样式修改正常检测`,
      kind: 'custom_rule',
      rule: {
        label: `跳过所有${actionLabel}项`,
        actionKind,
      },
    });
    proposals.push({
      badge: '全局开关',
      title: '全局关闭「组件增删与状态」检测',
      desc: '不再检测任何组件的新增、删除、替换与变体切换',
      kind: 'disable_category',
      categoryToggleKey: 'enableComponentState',
      toggleValue: false,
    });
    return proposals;
  }

  if (matchedCat) {
    proposals.push({
      badge: '推荐 · 全局开关',
      title: `关闭「${matchedCat.shortLabel}」检测`,
      desc: `后续对比不再检测${matchedCat.shortLabel}变化，随时可重新开启`,
      kind: 'disable_category',
      categoryToggleKey: matchedCat.toggleKey,
      toggleValue: false,
    });
    if (matchedCat.cat === '文字内容') {
      proposals.push({
        badge: '防误报推荐',
        title: '仅过滤长段落与测试假数据文字',
        desc: '保留按钮、标题等短文案检测，只跳过超 12 字段落、金额、时间等假数据',
        kind: 'enable_switch',
        categoryToggleKey: 'filterDemoMockText',
        toggleValue: true,
      });
    } else if (matchedCat.cat === '间距与排版' || matchedCat.cat === '圆角' || matchedCat.cat === '字号大小') {
      proposals.push({
        badge: '防误报推荐',
        title: `仅跳过 <= 2px 的${matchedCat.shortLabel}轻微调整`,
        desc: `保留大于 2px 的明显调整，只忽略细微误差`,
        kind: 'custom_rule',
        rule: {
          label: `跳过 <=2px 的${matchedCat.shortLabel}`,
          category: matchedCat.cat,
          maxPxThreshold: 2,
        },
      });
    }
    return proposals;
  }

  return [];
}

/**
 * 将历史版本快照的填充/描边文案统一归一化为最新中文格式（彻底兼容 GRADIENT_LINEAR / IMAGE / 0% 透明描边）
 */
export function normalizeLegacyPaintSummary(raw?: string): string {
  if (!raw || raw === 'none' || raw === '无') return '无';
  if (raw === 'mixed' || raw === '多色混合') return '多色混合';

  const parts = raw
    .split(/[、,，]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const normalizedParts: string[] = [];
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === 'none' || part === '无') continue;
    if (lower.includes('gradient') || part === '渐变色') {
      normalizedParts.push('渐变色');
      continue;
    }
    if (lower === 'image' || part === '图片填充') {
      normalizedParts.push('图片填充');
      continue;
    }
    if (lower === 'other' || part === '自定义样式') {
      normalizedParts.push('自定义样式');
      continue;
    }
    // 过滤 0% 透明度的无效颜色（如 #000000(0%) 或 #000000（透明度0%））
    if (/\(\s*0%\s*\)|（透明度\s*0%\s*）/.test(part)) {
      continue;
    }
    // 将旧版 #RRGGBB(50%) 归一化为 #RRGGBB（透明度50%）
    const converted = part.replace(/\(\s*(\d+)%\s*\)/g, '（透明度$1%）');
    normalizedParts.push(converted);
  }

  return normalizedParts.length > 0 ? normalizedParts.join('、') : '无';
}

/**
 * 将历史版本快照的组件属性摘要归一化为最新中文格式，并只提取真正发生改变的那个属性值
 */
export function normalizeLegacyComponentProps(raw?: string): string | undefined {
  if (raw === undefined) return undefined;
  if (!raw) return '';
  const items = raw
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const item of items) {
    const sepIdx = item.indexOf(':') !== -1 ? item.indexOf(':') : item.indexOf('=');
    if (sepIdx === -1) {
      out.push(item);
      continue;
    }
    const cleanKey = item.slice(0, sepIdx).split('#')[0].trim();
    const valStr = item.slice(sepIdx + 1).trim();
    const lowerVal = valStr.toLowerCase();
    const zhVal =
      lowerVal === 'true' || lowerVal === 'on' || lowerVal === 'yes'
        ? '开启'
        : lowerVal === 'false' || lowerVal === 'off' || lowerVal === 'no'
        ? '关闭'
        : lowerVal === 'default' || lowerVal === 'normal'
        ? '默认'
        : lowerVal === 'selected' || lowerVal === 'active' || lowerVal === 'checked'
        ? '选中'
        : lowerVal === 'unselected' || lowerVal === 'unchecked'
        ? '未选中'
        : lowerVal === 'disabled'
        ? '禁用'
        : valStr;
    out.push(`${cleanKey}:${zhVal}`);
  }
  return out.join('，');
}

/**
 * 对比前后组件属性，仅提取真正发生变化的项（绝不把未改变的参数或旧版空记录报出来）
 */
export function extractChangedComponentStateOnly(prevRaw?: string, currRaw?: string): string {
  const prevNorm = normalizeLegacyComponentProps(prevRaw);
  const currNorm = normalizeLegacyComponentProps(currRaw);
  // 若旧版基准没有记录组件属性（undefined 或空字符串），绝不误报！
  if (!prevNorm || !currNorm || prevNorm === currNorm) return '';

  const parseMap = (str: string) => {
    const map = new Map<string, string>();
    for (const part of str.split('，')) {
      const idx = part.indexOf(':');
      if (idx !== -1) {
        map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
      }
    }
    return map;
  };

  const prevMap = parseMap(prevNorm);
  const currMap = parseMap(currNorm);
  const changedParts: string[] = [];

  for (const [k, currVal] of currMap.entries()) {
    const prevVal = prevMap.get(k);
    // 只有当旧版也存在该属性且值确实发生变化时才报出
    if (prevVal !== undefined && prevVal !== currVal) {
      changedParts.push(`${k}:${currVal}`);
    }
  }

  return changedParts.join('，');
}

/**
 * 生成待打标项的唯一忽略签名（用于点击 × 或清空后永久排除，刷新/重开绝不再弹出来）
 */
export function getItemIgnoreSignature(item: {
  targetNodeId: string;
  category: string;
  description?: string;
  unifiedSummary?: string;
}): string {
  return `${item.targetNodeId}:::${item.category}:::${item.unifiedSummary || item.description || ''}`;
}

/**
 * 将单个元素的改动拆分为细项（v1.2.0：短平快人话短句 + 组件库/业务页面分家 + 智能过滤规则 + 100% 兼容历史基准）
 */
export function diffElementSnapshotsToItems(
  prev: ElementSnapshot,
  curr: ElementSnapshot,
  screenId: string,
  screenName: string,
  filterRules: FilterRulesConfig = DEFAULT_FILTER_RULES,
  isComponentLib: boolean = false
): RawElementDiff[] {
  const diffs: RawElementDiff[] = [];
  const objName = curr.name || '元素';
  const moduleId = curr.moduleId || screenId;
  const moduleName = curr.moduleName || screenName;

  // 1. 屏蔽词过滤（如：状态栏、Home指示器、底部TabBar、顶部导航栏、导航条、遮罩）
  if (isBlockedByKeyword(objName, moduleName, curr.rawName, filterRules.blockedKeywords)) {
    return diffs;
  }

  // 2. 「业务页面 vs 组件库」智能分家：
  // 在业务页面中，若未勾选「检查子组件内部样式」，则子组件（INSTANCE）及其内部元素的样式变化（圆角/颜色/字号/粗细/边框/间距）归属母组件，业务页面一律跳过不报！
  const isInsideSubComponent = Boolean(curr.insideInstance || curr.type === 'INSTANCE');
  const skipStyleBecauseOfInstance =
    !isComponentLib && !filterRules.checkInstanceInternalStyle && isInsideSubComponent;

  const pushDiff = (
    category: DiffCategory,
    description: string,
    unifiedDescription: string,
    newValueSummary: string,
    flags: {
      changedText?: boolean;
      changedStyle?: boolean;
      changedPosition?: boolean;
      changedStructure?: boolean;
    },
    pinnedProperties: string[] = [],
    deltaPx?: number
  ) => {
    if (
      isMatchedByCustomRules(
        {
          nodeName: objName,
          rawName: curr.rawName,
          moduleName,
          screenName,
          category,
          description,
          deltaPx,
        },
        filterRules.customRules
      )
    ) {
      return;
    }
    diffs.push({
      nodeId: curr.id,
      nodeName: objName,
      screenId,
      screenName,
      moduleId,
      moduleName,
      parentId: curr.parentId,
      parentIsAutoLayout: curr.parentIsAutoLayout,
      isAutoLayout: curr.isAutoLayout,
      category,
      pinnedProperties,
      changedText: Boolean(flags.changedText),
      changedStyle: Boolean(flags.changedStyle),
      changedPosition: Boolean(flags.changedPosition),
      changedStructure: Boolean(flags.changedStructure),
      description,
      unifiedDescription,
      newValueSummary,
      deltaPx,
      componentLinkKey: curr.componentLinkKey,
    });
  };

  // ① 文字内容（极简短句：文案改为“...”；业务页面中组件实例内专门修改过的有效界面短文案照常检测，假数据自动过滤）
  if (filterRules.enableText && curr.type === 'TEXT' && prev.characters !== curr.characters) {
    const skipMock =
      filterRules.filterDemoMockText &&
      !isComponentLib &&
      isDemoMockTextChange(curr.characters, prev.characters);
    if (!skipMock) {
      const newTxt =
        (curr.characters || '').length > 20
          ? (curr.characters || '').slice(0, 20) + '…'
          : curr.characters || '空';
      pushDiff(
        '文字内容',
        `文案改为“${newTxt}”`,
        `文案统一改为“${newTxt}”`,
        `文案改为“${newTxt}”`,
        { changedText: true },
        []
      );
    }
  }

  if (skipStyleBecauseOfInstance) {
    return diffs;
  }

  // ② 字号大小（极简短句：字号改为 16px）
  if (
    filterRules.enableFontSize &&
    curr.type === 'TEXT' &&
    prev.fontSize !== undefined &&
    curr.fontSize !== undefined &&
    prev.fontSize !== curr.fontSize
  ) {
    const newPx = `${curr.fontSize}px`;
    const fontDelta = Math.abs(curr.fontSize - prev.fontSize);
    pushDiff(
      '字号大小',
      `字号改为 ${newPx}`,
      `字号统一改为 ${newPx}`,
      `字号改为 ${newPx}`,
      { changedStyle: true },
      ['fontSize'],
      fontDelta
    );
  }

  // ③ 字体粗细（极简短句：字重改为加粗）
  if (
    filterRules.enableFontWeight &&
    curr.type === 'TEXT' &&
    (prev.fontStyle !== curr.fontStyle || prev.fontFamily !== curr.fontFamily) &&
    (curr.fontStyle || curr.fontFamily)
  ) {
    const oldWeight = translateFontWeightToChinese(prev.fontStyle);
    const newWeight = translateFontWeightToChinese(curr.fontStyle);
    if (
      prev.fontStyle &&
      curr.fontStyle &&
      prev.fontStyle !== curr.fontStyle &&
      oldWeight !== newWeight
    ) {
      pushDiff(
        '字体粗细',
        `字重改为${newWeight}`,
        `字重统一改为${newWeight}`,
        `字重改为${newWeight}`,
        { changedStyle: true },
        ['fontWeight', 'fontStyle']
      );
    } else if (prev.fontFamily && curr.fontFamily && prev.fontFamily !== curr.fontFamily) {
      pushDiff(
        '字体粗细',
        `字体改为 ${curr.fontFamily}（${newWeight}）`,
        `字体统一改为 ${curr.fontFamily}（${newWeight}）`,
        `字体改为 ${curr.fontFamily}（${newWeight}）`,
        { changedStyle: true },
        ['fontFamily', 'fontStyle']
      );
    }
  }

  // ④ 颜色与透明度（永远不报图片填充变化，自动兼容 GRADIENT_LINEAR -> 渐变色）
  if (filterRules.enableColor) {
    const prevFill = normalizeLegacyPaintSummary(prev.fillsSummary);
    const currFill = normalizeLegacyPaintSummary(curr.fillsSummary);
    const involvesImageFill =
      prevFill.includes('图片填充') || currFill.includes('图片填充');

    if (curr.type !== 'GROUP' && !involvesImageFill && prevFill !== currFill) {
      const colorKind = curr.type === 'TEXT' ? '文字颜色' : '背景颜色';
      if (currFill === '无') {
        pushDiff(
          '颜色与透明度',
          `移除了${colorKind}`,
          `统一移除了${colorKind}`,
          `移除了${colorKind}`,
          { changedStyle: true },
          ['fills']
        );
      } else {
        pushDiff(
          '颜色与透明度',
          `${colorKind}改为 ${currFill}`,
          `${colorKind}统一改为 ${currFill}`,
          `${colorKind}改为 ${currFill}`,
          { changedStyle: true },
          ['fills']
        );
      }
    }

    if (prev.opacity !== undefined && curr.opacity !== undefined && prev.opacity !== curr.opacity) {
      const newOp = `${Math.round((curr.opacity ?? 1) * 100)}%`;
      pushDiff(
        '颜色与透明度',
        `不透明度改为 ${newOp}`,
        `不透明度统一改为 ${newOp}`,
        `不透明度改为 ${newOp}`,
        { changedStyle: true },
        ['opacity']
      );
    }
  }

  // ⑤ 圆角（兼容旧版 分角圆角 vs 26/26/44.5/44.5px，零误报）
  if (filterRules.enableCornerRadius && curr.type !== 'GROUP') {
    const prevCr = formatPx(prev.cornerRadiusSummary || '0px');
    const currCr = formatPx(curr.cornerRadiusSummary || '0px');
    const isLegacyMixedRadiusEquiv =
      (prevCr === '分角圆角' && currCr.includes('/')) ||
      (currCr === '分角圆角' && prevCr.includes('/'));

    if (prevCr !== currCr && !isLegacyMixedRadiusEquiv) {
      const pNum = parseFloat(prevCr);
      const cNum = parseFloat(currCr);
      const crDelta = !isNaN(pNum) && !isNaN(cNum) ? Math.abs(cNum - pNum) : undefined;
      pushDiff(
        '圆角',
        `圆角改为 ${currCr}`,
        `圆角统一改为 ${currCr}`,
        `圆角改为 ${currCr}`,
        { changedStyle: true },
        ['cornerRadius'],
        crDelta
      );
    }
  }

  // ⑥ 边框与阴影（极简短句：边框改为 1px #E5E5EA）
  if (filterRules.enableBorder && curr.type !== 'GROUP') {
    const prevStroke = normalizeLegacyPaintSummary(prev.strokesSummary);
    const currStroke = normalizeLegacyPaintSummary(curr.strokesSummary);
    const strokeWeightChanged =
      currStroke !== '无' &&
      prev.strokeWeight !== undefined &&
      curr.strokeWeight !== undefined &&
      prev.strokeWeight !== curr.strokeWeight;

    if (prevStroke !== currStroke || strokeWeightChanged) {
      if (currStroke === '无') {
        pushDiff(
          '边框与阴影',
          `移除了边框`,
          `统一移除了边框`,
          `移除了边框`,
          { changedStyle: true },
          ['strokes']
        );
      } else {
        const weightStr = curr.strokeWeight ? `${curr.strokeWeight}px ` : '';
        const strokeProps = curr.strokeWeight ? ['strokes', 'strokeWeight'] : ['strokes'];
        pushDiff(
          '边框与阴影',
          `边框改为 ${weightStr}${currStroke}`,
          `边框统一改为 ${weightStr}${currStroke}`,
          `边框改为 ${weightStr}${currStroke}`,
          { changedStyle: true },
          strokeProps
        );
      }
    }

    if (
      prev.effectsSummary !== undefined &&
      curr.effectsSummary !== undefined &&
      prev.effectsSummary !== curr.effectsSummary
    ) {
      if (curr.effectsSummary === '无') {
        pushDiff(
          '边框与阴影',
          `移除了阴影效果`,
          `统一移除了阴影效果`,
          `移除了阴影效果`,
          { changedStyle: true },
          ['effects']
        );
      } else {
        pushDiff(
          '边框与阴影',
          `效果改为 ${curr.effectsSummary}`,
          `效果统一改为 ${curr.effectsSummary}`,
          `效果改为 ${curr.effectsSummary}`,
          { changedStyle: true },
          ['effects']
        );
      }
    }
  }

  // ⑦ 间距与排版（只报实打实的间距与内边距，自动忽略 <= 1px 的手抖拖拽误差）
  if (filterRules.enableSpacing && curr.isAutoLayout && prev.isAutoLayout) {
    if (
      prev.itemSpacing !== undefined &&
      curr.itemSpacing !== undefined &&
      prev.itemSpacing !== curr.itemSpacing
    ) {
      const diffSp = Math.abs(prev.itemSpacing - curr.itemSpacing);
      if (!filterRules.filterMicroSpacing || diffSp > 1) {
        const newSp = `${curr.itemSpacing}px`;
        pushDiff(
          '间距与排版',
          `间距改为 ${newSp}`,
          `间距统一改为 ${newSp}`,
          `间距改为 ${newSp}`,
          { changedStructure: true },
          ['itemSpacing'],
          diffSp
        );
      }
    }

    if (
      prev.paddingTop !== undefined &&
      (prev.paddingTop !== curr.paddingTop ||
        prev.paddingBottom !== curr.paddingBottom ||
        prev.paddingLeft !== curr.paddingLeft ||
        prev.paddingRight !== curr.paddingRight)
    ) {
      const pt = curr.paddingTop ?? 0;
      const pb = curr.paddingBottom ?? 0;
      const pl = curr.paddingLeft ?? 0;
      const pr = curr.paddingRight ?? 0;
      const maxPadDiff = Math.max(
        Math.abs((prev.paddingTop ?? 0) - pt),
        Math.abs((prev.paddingBottom ?? 0) - pb),
        Math.abs((prev.paddingLeft ?? 0) - pl),
        Math.abs((prev.paddingRight ?? 0) - pr)
      );
      if (!filterRules.filterMicroSpacing || maxPadDiff > 1) {
        const padDesc =
          pt === pb && pl === pr
            ? pt === pl
              ? `${pt}px`
              : `上下${pt}px、左右${pl}px`
            : `上${pt}px/下${pb}px/左${pl}px/右${pr}px`;
        pushDiff(
          '间距与排版',
          `内边距改为 ${padDesc}`,
          `内边距统一改为 ${padDesc}`,
          `内边距改为 ${padDesc}`,
          { changedStructure: true },
          ['padding'],
          maxPadDiff
        );
      }
    }
  }

  // 可选：位置与尺寸（默认关闭，仅当用户在过滤面板手动开启「位置与尺寸」时检测）
  if (
    filterRules.enablePositionAndSize &&
    curr.type !== 'TEXT' &&
    curr.type !== 'GROUP' &&
    (Math.abs(prev.width - curr.width) > 1 || Math.abs(prev.height - curr.height) > 1)
  ) {
    const sizeStr = `${curr.width}×${curr.height}px`;
    const sizeDelta = Math.max(Math.abs(prev.width - curr.width), Math.abs(prev.height - curr.height));
    pushDiff(
      '间距与排版',
      `尺寸改为 ${sizeStr}`,
      `尺寸统一改为 ${sizeStr}`,
      `尺寸改为 ${sizeStr}`,
      { changedStructure: true },
      ['width', 'height'],
      sizeDelta
    );
  }

  // ⑧ 组件状态与增删（在组件库或开启子组件内部样式时检测状态切换）
  if (filterRules.enableComponentState && curr.type === 'INSTANCE') {
    const changedState = extractChangedComponentStateOnly(
      prev.componentPropertiesSummary,
      curr.componentPropertiesSummary
    );
    if (changedState) {
      pushDiff(
        '组件状态与增删',
        `状态改为“${changedState}”`,
        `状态统一改为“${changedState}”`,
        `状态改为“${changedState}”`,
        { changedStyle: true },
        ['mainComponent']
      );
    }
  }

  return diffs;
}

/**
 * 兼容旧单返回接口（返回第一条或合并）
 */
export function diffElementSnapshots(
  prev: ElementSnapshot,
  curr: ElementSnapshot,
  screenId: string,
  screenName: string
): RawElementDiff | null {
  const items = diffElementSnapshotsToItems(prev, curr, screenId, screenName);
  return items.length > 0 ? items[0] : null;
}

/**
 * 对比当前设计图与基准（v1.2.0：支持过滤规则、屏蔽词、组件库/业务页面分家、100%只读对比）
 */
export function compareScreenWithBaseline(
  baseline: ScreenBaselineData,
  current: ScreenBaselineData,
  filterRules: FilterRulesConfig = DEFAULT_FILTER_RULES,
  isComponentLib: boolean = false
): {
  validDiffs: RawElementDiff[];
} {
  const allRawDiffs: RawElementDiff[] = [];

  // 1. 找出新增的元素 ID（后续常规对比时跳过新增节点）
  const addedNodeIds = new Set<string>();
  for (const currId of Object.keys(current.elements)) {
    if (!baseline.elements[currId]) {
      addedNodeIds.add(currId);
    }
  }

  // 2. 检测主动新增或移除的整个组件实例/模块（在业务页面中自动跳过组件实例内部的孙子节点增删，只报顶层组件实例或模块的增删）
  if (filterRules.enableComponentState !== false) {
    const parentsWithChildrenInCurrent = new Set<string>();
    for (const el of Object.values(current.elements)) {
      if (el.parentId) {
        parentsWithChildrenInCurrent.add(el.parentId);
      }
    }

    const deletedNodeIds = new Set<string>();
    for (const prevId of Object.keys(baseline.elements)) {
      if (!current.elements[prevId]) {
        const prevSnap = baseline.elements[prevId];
        // 业务页面中跳过组件实例内部子节点的删除（那是母组件内部结构变化，不应在业务页面报警）
        if (!isComponentLib && prevSnap?.insideInstance) {
          continue;
        }
        if (prevSnap && prevSnap.parentId) {
          let anc = prevSnap.parentId;
          let collapsedIntoAtomicIcon = false;
          while (anc) {
            if (current.elements[anc] && !parentsWithChildrenInCurrent.has(anc)) {
              collapsedIntoAtomicIcon = true;
              break;
            }
            anc = baseline.elements[anc]?.parentId || '';
          }
          if (collapsedIntoAtomicIcon) {
            continue;
          }
        }
        deletedNodeIds.add(prevId);
      }
    }

    const topDeletedIds = new Set<string>();
    for (const delId of deletedNodeIds) {
      const prevSnap = baseline.elements[delId];
      let parentIsAlsoDeleted = false;
      let p = prevSnap ? prevSnap.parentId : '';
      while (p) {
        if (deletedNodeIds.has(p)) {
          parentIsAlsoDeleted = true;
          break;
        }
        const parentSnap = baseline.elements[p];
        p = parentSnap ? parentSnap.parentId : '';
      }
      if (!parentIsAlsoDeleted && prevSnap) {
        topDeletedIds.add(delId);
      }
    }

    const topAddedIds = new Set<string>();
    for (const addId of addedNodeIds) {
      const currSnap = current.elements[addId];
      if (!currSnap) continue;
      // 业务页面中跳过组件实例内部子节点的新增（只检测页面上主动新增的整个组件实例或模块）
      if (!isComponentLib && currSnap.insideInstance) {
        continue;
      }
      let parentIsAlsoAdded = false;
      let p = currSnap ? currSnap.parentId : '';
      while (p) {
        if (addedNodeIds.has(p)) {
          parentIsAlsoAdded = true;
          break;
        }
        const parentSnap = current.elements[p];
        p = parentSnap ? parentSnap.parentId : '';
      }
      if (!parentIsAlsoAdded && currSnap) {
        topAddedIds.add(addId);
      }
    }

    const consumedAddedIds = new Set<string>();
    const consumedDeletedIds = new Set<string>();

    for (const delId of topDeletedIds) {
      const delSnap = baseline.elements[delId];
      if (!delSnap) continue;
      if (isBlockedByKeyword(delSnap.name, delSnap.moduleName || '', delSnap.rawName, filterRules.blockedKeywords)) {
        consumedDeletedIds.add(delId);
        continue;
      }

      for (const addId of topAddedIds) {
        if (consumedAddedIds.has(addId)) continue;
        const addSnap = current.elements[addId];
        if (!addSnap) continue;
        if (isBlockedByKeyword(addSnap.name, addSnap.moduleName || '', addSnap.rawName, filterRules.blockedKeywords)) {
          consumedAddedIds.add(addId);
          continue;
        }

        if (
          delSnap.parentId === addSnap.parentId &&
          delSnap.parentId !== '' &&
          (delSnap.type === addSnap.type ||
            (delSnap.width > 0 && Math.abs(delSnap.width - addSnap.width) <= 40))
        ) {
          consumedDeletedIds.add(delId);
          consumedAddedIds.add(addId);

          allRawDiffs.push({
            nodeId: addSnap.id,
            nodeName: addSnap.name,
            screenId: current.screenId,
            screenName: current.screenName,
            moduleId: addSnap.moduleId || current.screenId,
            moduleName: addSnap.moduleName || current.screenName,
            parentId: addSnap.parentId,
            parentIsAutoLayout: addSnap.parentIsAutoLayout,
            isAutoLayout: addSnap.isAutoLayout,
            category: '组件状态与增删',
            changedText: false,
            changedStyle: true,
            changedPosition: false,
            changedStructure: true,
            description: `替换为「${addSnap.name}」`,
            unifiedDescription: `统一替换为「${addSnap.name}」`,
            newValueSummary: `替换为「${addSnap.name}」`,
            componentLinkKey: addSnap.componentLinkKey,
          });
          break;
        }
      }
    }

    for (const delId of topDeletedIds) {
      if (consumedDeletedIds.has(delId)) continue;
      const delSnap = baseline.elements[delId];
      if (!delSnap) continue;
      if (isBlockedByKeyword(delSnap.name, delSnap.moduleName || '', delSnap.rawName, filterRules.blockedKeywords)) {
        continue;
      }

      const fallbackTargetId = current.elements[delSnap.parentId]
        ? delSnap.parentId
        : current.screenId;
      const fallbackTarget = current.elements[fallbackTargetId];
      const fallbackTargetName = fallbackTarget?.name || current.screenName;

      allRawDiffs.push({
        nodeId: fallbackTargetId,
        nodeName: fallbackTargetName,
        screenId: current.screenId,
        screenName: current.screenName,
        moduleId: delSnap.moduleId || fallbackTarget?.moduleId || current.screenId,
        moduleName: delSnap.moduleName || fallbackTarget?.moduleName || current.screenName,
        parentId: delSnap.parentId,
        parentIsAutoLayout: delSnap.parentIsAutoLayout,
        isAutoLayout: false,
        category: '组件状态与增删',
        changedText: false,
        changedStyle: false,
        changedPosition: false,
        changedStructure: true,
        description: `移除「${delSnap.name}」`,
        unifiedDescription: `统一移除「${delSnap.name}」`,
        newValueSummary: `移除「${delSnap.name}」`,
        componentLinkKey: delSnap.componentLinkKey,
      });
    }

    for (const addId of topAddedIds) {
      if (consumedAddedIds.has(addId)) continue;
      const addSnap = current.elements[addId];
      if (!addSnap) continue;
      if (isBlockedByKeyword(addSnap.name, addSnap.moduleName || '', addSnap.rawName, filterRules.blockedKeywords)) {
        continue;
      }

      allRawDiffs.push({
        nodeId: addSnap.id,
        nodeName: addSnap.name,
        screenId: current.screenId,
        screenName: current.screenName,
        moduleId: addSnap.moduleId || current.screenId,
        moduleName: addSnap.moduleName || current.screenName,
        parentId: addSnap.parentId,
        parentIsAutoLayout: addSnap.parentIsAutoLayout,
        isAutoLayout: addSnap.isAutoLayout,
        category: '组件状态与增删',
        changedText: addSnap.type === 'TEXT',
        changedStyle: true,
        changedPosition: false,
        changedStructure: true,
        description: `新增「${addSnap.name}」`,
        unifiedDescription: `统一新增「${addSnap.name}」`,
        newValueSummary: `新增「${addSnap.name}」`,
        componentLinkKey: addSnap.componentLinkKey,
      });
    }
  }

  // 3. 对比两者均存在的常规属性（拆分为详细分类细项）
  for (const [currId, currSnap] of Object.entries(current.elements)) {
    if (addedNodeIds.has(currId)) continue;
    const prevSnap = baseline.elements[currId];
    if (!prevSnap) continue;

    const itemDiffs = diffElementSnapshotsToItems(
      prevSnap,
      currSnap,
      current.screenId,
      current.screenName,
      filterRules,
      isComponentLib
    );
    for (const d of itemDiffs) {
      allRawDiffs.push(d);
    }
  }

  const filteredRawDiffs =
    filterRules.customRules && filterRules.customRules.length > 0
      ? allRawDiffs.filter(
          (d) =>
            !isMatchedByCustomRules(
              {
                nodeName: d.nodeName,
                moduleName: d.moduleName,
                screenName: d.screenName,
                category: d.category,
                description: d.description,
                deltaPx: d.deltaPx,
              },
              filterRules.customRules
            )
        )
      : allRawDiffs;

  if (filteredRawDiffs.length <= 1) {
    return { validDiffs: filteredRawDiffs };
  }

  // 4. 因果过滤（防自动布局内被动位移）
  const parentsWithSourceChanges = new Set<string>();
  for (const diff of filteredRawDiffs) {
    if (diff.changedText || diff.changedStyle || diff.changedStructure) {
      if (diff.parentId) {
        parentsWithSourceChanges.add(diff.parentId);
      }
    }
  }

  const validDiffs: RawElementDiff[] = [];
  for (const diff of filteredRawDiffs) {
    if (
      diff.parentIsAutoLayout &&
      diff.changedPosition &&
      !diff.changedText &&
      !diff.changedStyle &&
      !diff.changedStructure &&
      parentsWithSourceChanges.has(diff.parentId)
    ) {
      continue;
    }
    validDiffs.push(diff);
  }

  return { validDiffs };
}

/**
 * 累加合并待打标记录（自动过滤已点 × 或已清空的签名，以及命中屏蔽词的项）
 */
export function mergeDiffsIntoPendingItems(
  allDiffs: RawElementDiff[],
  existingPending: PendingTagItem[],
  nowMs: number = Date.now(),
  _analyzedScreenIds?: Set<string>,
  ignoredSignatures: string[] = [],
  filterRules: FilterRulesConfig = DEFAULT_FILTER_RULES
): PendingTagItem[] {
  const ignoredSet = new Set(ignoredSignatures);
  const existingById = new Map<string, PendingTagItem>();
  const existingByNodeAndCategory = new Map<string, PendingTagItem>();
  const consumedOldItemIds = new Set<string>();

  for (const item of existingPending) {
    existingById.set(item.id, item);
    if (item.targetNodeId && item.category) {
      existingByNodeAndCategory.set(`${item.targetNodeId}:::${item.category}`, item);
    }
  }

  const groupedMap = new Map<
    string,
    {
      groupKey: string;
      diffs: RawElementDiff[];
    }
  >();

  for (const diff of allDiffs) {
    // 若该元素或模块命中屏蔽词或自定义规则，直接跳过
    if (isBlockedByKeyword(diff.nodeName, diff.moduleName, undefined, filterRules.blockedKeywords)) {
      continue;
    }
    if (
      isMatchedByCustomRules(
        {
          nodeName: diff.nodeName,
          moduleName: diff.moduleName,
          screenName: diff.screenName,
          category: diff.category,
          description: diff.description,
          deltaPx: diff.deltaPx,
        },
        filterRules.customRules
      )
    ) {
      continue;
    }
    // 若该条改动已被用户点过 × 或清空，直接永久跳过（直到它的数值又变成新的值）
    const diffSig = getItemIgnoreSignature({
      targetNodeId: diff.nodeId,
      category: diff.category,
      description: diff.description,
      unifiedSummary: diff.newValueSummary,
    });
    if (ignoredSet.has(diffSig)) {
      continue;
    }

    let groupKey: string;
    if (diff.componentLinkKey && diff.componentLinkKey.startsWith('COMP:')) {
      groupKey = `COMP_LINK:::${diff.componentLinkKey}:::${diff.category}:::${diff.unifiedDescription}`;
    } else {
      // 同模块下不同元素各自保留独立待打标项，避免将「用户名」与「正文」等不同图层误合并成同一个标
      groupKey = `MOD_ITEM:::${diff.screenId}:::${diff.nodeId}:::${diff.category}:::${diff.unifiedDescription}`;
    }

    let group = groupedMap.get(groupKey);
    if (!group) {
      group = { groupKey, diffs: [] };
      groupedMap.set(groupKey, group);
    }
    group.diffs.push(diff);
  }

  const newAnalyzedItems: PendingTagItem[] = [];

  for (const { groupKey, diffs } of groupedMap.values()) {
    const first = diffs[0];
    const isMulti = diffs.length > 1;
    const candidates: CandidateTarget[] = diffs.map((d) => ({
      nodeId: d.nodeId,
      nodeName: d.nodeName,
      screenId: d.screenId,
      screenName: d.screenName,
      pageName: d.pageName,
      moduleId: d.moduleId,
      moduleName: d.moduleName,
    }));

    const prevItem =
      existingById.get(groupKey) ||
      existingByNodeAndCategory.get(`${first.nodeId}:::${first.category}`);
    if (prevItem) {
      consumedOldItemIds.add(prevItem.id);
    }
    for (const d of diffs) {
      const candPrev = existingByNodeAndCategory.get(`${d.nodeId}:::${d.category}`);
      if (candPrev) {
        consumedOldItemIds.add(candPrev.id);
      }
    }

    const autoDescription = isMulti ? first.unifiedDescription : first.description;
    const isUnchangedFromPrev =
      Boolean(prevItem) &&
      (prevItem!.unifiedSummary === (first.newValueSummary || autoDescription) ||
        prevItem!.description === autoDescription);

    const detectedAt = isUnchangedFromPrev ? prevItem!.detectedAt : nowMs;
    const timestamp = isUnchangedFromPrev
      ? formatShortTimestamp(prevItem!.timestamp)
      : formatTimestampToMinute(detectedAt);
    // 任务六：新扫描出的待打标列表项默认全部处于「未勾选」状态（防止误触一次性全打标）
    const checked = prevItem ? Boolean(prevItem.checked) : false;
    // 若之前已存在且内容未发生新变化，则归入「历史待打标」；若是本次全新发现或数值又发生新变化的，归入「新改动」
    const isNewBatch = !isUnchangedFromPrev;

    let selectedCandidate = candidates[0];
    if (prevItem) {
      const matched = candidates.find((c) => c.nodeId === prevItem.targetNodeId);
      if (matched) {
        selectedCandidate = matched;
      }
    }

    const description =
      prevItem && prevItem.userEdited && isUnchangedFromPrev
        ? prevItem.description
        : autoDescription;

    const newItem: PendingTagItem = {
      id: groupKey,
      targetNodeId: selectedCandidate.nodeId,
      targetNodeName: selectedCandidate.nodeName,
      screenId: selectedCandidate.screenId,
      screenName: selectedCandidate.screenName,
      pageName: selectedCandidate.pageName,
      moduleId: first.moduleId || selectedCandidate.screenId,
      moduleName: first.moduleName || selectedCandidate.screenName,
      category: first.category,
      pinnedProperties: first.pinnedProperties || [],
      description,
      unifiedSummary: first.newValueSummary || description,
      userEdited: isUnchangedFromPrev ? prevItem?.userEdited : false,
      checked,
      detectedAt,
      timestamp,
      isNewBatch,
      deltaPx: first.deltaPx,
      candidates,
      componentLinkKey: first.componentLinkKey,
    };

    if (ignoredSet.has(getItemIgnoreSignature(newItem))) {
      continue;
    }

    newAnalyzedItems.push(newItem);
  }

  const retainedOldItems: PendingTagItem[] = [];
  for (const item of existingPending) {
    if (consumedOldItemIds.has(item.id)) continue;
    const desc = item.description || '';
    if (
      desc.includes('透明度0%') ||
      desc.includes('(0%)') ||
      desc.includes('尺寸由') ||
      desc.includes('GRADIENT_') ||
      desc.includes('IMAGE') ||
      desc.includes('分角圆角 调整为')
    ) {
      continue;
    }
    if (isBlockedByKeyword(item.targetNodeName, item.moduleName, undefined, filterRules.blockedKeywords)) {
      continue;
    }
    if (ignoredSet.has(getItemIgnoreSignature(item))) {
      continue;
    }
    retainedOldItems.push({
      ...item,
      timestamp: formatShortTimestamp(item.timestamp),
      isNewBatch: false,
    });
  }

  const combined = [...newAnalyzedItems, ...retainedOldItems];
  combined.sort((a, b) => {
    const aNew = a.isNewBatch ? 1 : 0;
    const bNew = b.isNewBatch ? 1 : 0;
    if (aNew !== bNew) return bNew - aNew;
    return b.detectedAt - a.detectedAt;
  });
  return combined;
}

/**
 * 根据改动项或备注文字，解析对应的 Figma 原生「+ 属性」(AnnotationPropertyType) 列表
 * 覆盖图 2 全部属性：高度、宽度、圆角半径、方向、对齐、间距、边距、填充、描边、Stroke width、效果、组件，以及字号、字体、字重、不透明度
 */
export function resolveAnnotationPropertiesForTag(
  items: Array<{
    pinnedProperties?: string[];
    description?: string;
    category?: string;
  }>
): string[] {
  const propSet = new Set<string>();

  for (const item of items) {
    if (Array.isArray(item.pinnedProperties)) {
      for (const p of item.pinnedProperties) {
        if (p) propSet.add(p);
      }
    }

    const desc = (item.description || '').trim();
    const cat = item.category || '';

    // 结合文案与分类补充推导（兼容用户手动修改文案或「＋ 手动打标」）
    if (desc.includes('间距') || cat === '间距与排版') {
      if (desc.includes('间距') && !desc.includes('内边距')) {
        propSet.add('itemSpacing');
      }
      if (desc.includes('内边距') || desc.includes('边距')) {
        propSet.add('padding');
      }
      if (desc.includes('方向')) {
        propSet.add('layoutMode');
      }
      if (desc.includes('对齐')) {
        propSet.add('alignItems');
      }
    }

    if (desc.includes('圆角') || cat === '圆角') {
      propSet.add('cornerRadius');
    }

    if (desc.includes('字号') || cat === '字号大小') {
      propSet.add('fontSize');
    }

    if (desc.includes('粗细') || desc.includes('字重') || cat === '字体粗细') {
      propSet.add('fontWeight');
      propSet.add('fontStyle');
    }

    if (desc.includes('字体')) {
      propSet.add('fontFamily');
      propSet.add('fontStyle');
    }

    if (desc.includes('行高')) {
      propSet.add('lineHeight');
    }

    if (desc.includes('字距')) {
      propSet.add('letterSpacing');
    }

    if (
      desc.includes('背景颜色') ||
      desc.includes('文字颜色') ||
      desc.includes('填充') ||
      (cat === '颜色与透明度' && !desc.includes('不透明度'))
    ) {
      propSet.add('fills');
    }

    if (desc.includes('不透明度')) {
      propSet.add('opacity');
    }

    if (desc.includes('边框') || desc.includes('描边')) {
      propSet.add('strokes');
      if (desc.includes('px') || desc.includes('粗细')) {
        propSet.add('strokeWeight');
      }
    }

    if (
      desc.includes('效果') ||
      desc.includes('阴影') ||
      desc.includes('投影') ||
      desc.includes('模糊')
    ) {
      propSet.add('effects');
    }

    if (desc.includes('状态切换') || desc.includes('组件')) {
      propSet.add('mainComponent');
    }

    if (desc.includes('宽度') || desc.includes('宽由') || desc.includes('宽改')) {
      propSet.add('width');
    }

    if (desc.includes('高度') || desc.includes('高由') || desc.includes('高改')) {
      propSet.add('height');
    }
  }

  return Array.from(propSet);
}

/**
 * 生成页面大模块汇总打标文案（当一个大模块下勾选了多项改动时，只在该大模块上挂 1 个汇总备注）
 */
export function buildModuleSummaryDescription(
  moduleName: string,
  items: PendingTagItem[]
): string {
  if (items.length === 1) {
    return items[0].description;
  }
  const cleanMod = moduleName.replace(/^[「“]|['”」]$/g, '');
  const lines: string[] = [`「${cleanMod}」调整：`];
  const seen = new Set<string>();

  for (const item of items) {
    const detail = item.userEdited
      ? item.description
      : item.unifiedSummary || item.description;
    const line = `• [${item.category}] ${detail}`;
    if (!seen.has(line)) {
      seen.add(line);
      lines.push(line);
    }
  }
  return lines.join('\n');
}

export function runAutoCleanupOnState(
  state: PageTagState,
  nowMs: number = Date.now()
): {
  cleanedState: PageTagState;
  expiredPendingItems: PendingTagItem[];
  hasChanges: boolean;
} {
  const validPending: PendingTagItem[] = [];
  const expiredPendingItems: PendingTagItem[] = [];

  for (const item of state.pendingItems) {
    if (nowMs - item.detectedAt >= THREE_DAYS_MS) {
      expiredPendingItems.push(item);
    } else {
      validPending.push(item);
    }
  }

  const validFollowUp = state.followUpItems.filter((item) => {
    if (item.completed && item.completedAt && nowMs - item.completedAt >= ONE_DAY_MS) {
      return false;
    }
    return true;
  });

  const validLogs = state.logItems.filter((item) => {
    if (!item || !item.completed) {
      return false;
    }
    if (item.completedAt && nowMs - item.completedAt >= FOURTEEN_DAYS_MS) {
      return false;
    }
    return true;
  });

  const hasChanges =
    expiredPendingItems.length > 0 ||
    validFollowUp.length !== state.followUpItems.length ||
    validLogs.length !== state.logItems.length;

  return {
    cleanedState: {
      ...state,
      pendingItems: validPending,
      followUpItems: validFollowUp,
      logItems: validLogs,
    },
    expiredPendingItems,
    hasChanges,
  };
}

/**
 * 任务七：同一对象二次打标时，将新打标的改动内容智能合并追加到已有未完成备注中（去重且不叠罗汉）
 */
export function mergeAnnotationDescriptions(
  existingCleanDesc: string,
  newCleanDesc: string,
  targetName: string = ''
): string {
  const oldTrim = (existingCleanDesc || '').trim();
  const newTrim = (newCleanDesc || '').trim();
  if (!oldTrim) return newTrim;
  if (!newTrim || oldTrim === newTrim) return oldTrim;

  const extractBullets = (text: string): string[] => {
    const rawLines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const items: string[] = [];
    for (const line of rawLines) {
      if (/^「.+」调整[:：]$/.test(line) || /^「.+」[:：]$/.test(line)) {
        continue;
      }
      const cleaned = line.replace(/^[•·\-*]\s*/, '').trim();
      if (cleaned) items.push(cleaned);
    }
    return items;
  };

  const mergedSet = new Set<string>();
  for (const b of extractBullets(oldTrim)) mergedSet.add(b);
  for (const b of extractBullets(newTrim)) mergedSet.add(b);

  const allBullets = Array.from(mergedSet);
  if (allBullets.length === 1) {
    return allBullets[0];
  }

  const cleanMod = (targetName || '元素').replace(/^[「“]|['”」]$/g, '');
  return [`「${cleanMod}」调整：`, ...allBullets.map((b) => `• ${b}`)].join('\n');
}

export function formatAnnotationLabel(timestamp: string, description: string): string {
  const cleanDesc = extractCleanDescriptionFromAnnotation(description);
  const shortTs = formatShortTimestamp(timestamp);
  return `${cleanDesc}  ${shortTs}`;
}

export function extractCleanDescriptionFromAnnotation(rawText: string): string {
  const trimmed = (rawText || '').trim();
  const prefixRegex = /^(?:\d{4}|\d{2})[-./]\d{1,2}[-./]\d{1,2}\s+\d{1,2}:\d{2}\s*[·\-｜|]\s*/;
  const suffixRegex = /\s*(?:[·\-｜|]\s*)?(?:\d{4}|\d{2})[-./]\d{1,2}[-./]\d{1,2}\s+\d{1,2}:\d{2}$/;
  return trimmed.replace(prefixRegex, '').replace(suffixRegex, '').trim();
}

/**
 * 识别画布上的原生 Annotation 是否属于本插件打出的标（跨版本升级/孤立标注自动找回依据）：
 * - 命中插件专属分类（「开发_待修改」或「前端已改_待验收」）
 * - 或备注首尾带有本插件标准时间戳（如 `26.11.17 12:30` / `2026-11-17 12:30`）
 */
export function parsePluginCanvasAnnotation(
  rawText: string,
  categoryId?: string,
  pluginCategoryStageMap?: Map<string, 'todo' | 'verify'>
): {
  matched: boolean;
  stage: 'todo' | 'verify';
  cleanDesc: string;
  timestamp: string;
} {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { matched: false, stage: 'todo', cleanDesc: '', timestamp: '' };
  }

  let matchedByCategory = false;
  let stage: 'todo' | 'verify' = 'todo';
  if (categoryId && pluginCategoryStageMap && pluginCategoryStageMap.has(categoryId)) {
    matchedByCategory = true;
    stage = pluginCategoryStageMap.get(categoryId)!;
  }

  const prefixRegex = /^((?:\d{4}|\d{2})[-./]\d{1,2}[-./]\d{1,2}\s+\d{1,2}:\d{2})(?:\s*[·\-｜|]\s*|\s+)/;
  const suffixRegex = /(?:\s*(?:[·\-｜|]\s*)?|\s+)((?:\d{4}|\d{2})[-./]\d{1,2}[-./]\d{1,2}\s+\d{1,2}:\d{2})$/;
  const prefixMatch = trimmed.match(prefixRegex);
  const suffixMatch = trimmed.match(suffixRegex);
  const matchedByTimestamp = Boolean(prefixMatch || suffixMatch);

  if (!matchedByCategory && !matchedByTimestamp) {
    return { matched: false, stage: 'todo', cleanDesc: '', timestamp: '' };
  }

  const rawTs = (suffixMatch && suffixMatch[1]) || (prefixMatch && prefixMatch[1]) || '';
  const cleanDesc = extractCleanDescriptionFromAnnotation(trimmed) || trimmed;
  return {
    matched: true,
    stage,
    cleanDesc,
    timestamp: rawTs ? formatShortTimestamp(rawTs) : formatTimestampToMinute(Date.now()),
  };
}

/**
 * 从用户的「手动打标」或「手动改字」中自动分析并学习用户的个人语言习惯
 */
export function learnFromUserPhrase(
  memory: UserPhraseMemory | undefined,
  userPhrase: string,
  previousAutoPhrase?: string
): UserPhraseMemory {
  const next: UserPhraseMemory = {
    prefixReplacements: { ...(memory?.prefixReplacements || {}) },
    recentManualPhrases: [...(memory?.recentManualPhrases || DEFAULT_USER_PHRASE_MEMORY.recentManualPhrases)],
  };

  const cleanUser = extractCleanDescriptionFromAnnotation(userPhrase);
  if (!cleanUser) return next;

  // 1. 若是从系统生成的短句改写而来，自动对比提取用户的动词/前缀偏好
  if (previousAutoPhrase) {
    const cleanAuto = extractCleanDescriptionFromAnnotation(previousAutoPhrase);
    const standardPrefixes = [
      '文案改为',
      '文案统一改为',
      '字号改为',
      '字号统一改为',
      '字重改为',
      '字重统一改为',
      '背景颜色改为',
      '背景颜色统一改为',
      '文字颜色改为',
      '文字颜色统一改为',
      '圆角改为',
      '圆角统一改为',
      '边框改为',
      '边框统一改为',
      '间距改为',
      '间距统一改为',
      '内边距改为',
      '内边距统一改为',
      '替换为',
      '新增',
      '移除',
    ];
    for (const std of standardPrefixes) {
      if (cleanAuto.startsWith(std)) {
        const tailVal = cleanAuto.slice(std.length).trim();
        if (tailVal && cleanUser.endsWith(tailVal) && cleanUser !== cleanAuto) {
          const userCustomPrefix = cleanUser.slice(0, cleanUser.length - tailVal.length).trim();
          if (userCustomPrefix && userCustomPrefix.length <= 12) {
            next.prefixReplacements[std] = userCustomPrefix;
          }
        }
        break;
      }
    }
  }

  // 2. 将用户手动打标或高频手写的表达收录进个人常用短语库（去重并置顶，最多保留 10 条）
  if (cleanUser.length >= 3 && cleanUser.length <= 36) {
    next.recentManualPhrases = [
      cleanUser,
      ...next.recentManualPhrases.filter((p) => p !== cleanUser),
    ].slice(0, 10);
  }

  return next;
}

/**
 * 将已学习的个人语言习惯自动应用到新生成的改动描述上
 */
export function applyUserLearnedStyleToText(
  description: string,
  memory?: UserPhraseMemory
): string {
  if (!description || !memory || !memory.prefixReplacements) return description;
  for (const [stdPrefix, userPrefix] of Object.entries(memory.prefixReplacements)) {
    if (description.startsWith(stdPrefix) && userPrefix) {
      return `${userPrefix}${description.slice(stdPrefix.length)}`;
    }
  }
  return description;
}

/**
 * 2.0.0 双端协同：将前端开发勾选的「已改完」进度与「有疑问」留言应用到跟进与日志列表
 * - 前端标记已改完的未结项条目自动进入「待验收」(devCompleted = true, completed = false)
 * - 前端取消勾选的条目恢复为「待改」(devCompleted = false)
 * - 同步应用前端提交的疑问留言，返回变更的条目 ID 列表供画布备注颜色联动
 */
export function applyFrontendSyncPayloadToState(
  state: PageTagState,
  payload: FrontendSyncPayload,
  nowMs: number = Date.now()
): {
  updatedCount: number;
  revertedCount: number;
  questionCount: number;
  statusChangedItemIds: string[];
} {
  if (!payload || !Array.isArray(payload.devDoneIds)) {
    return { updatedCount: 0, revertedCount: 0, questionCount: 0, statusChangedItemIds: [] };
  }
  const doneSet = new Set<string>(payload.devDoneIds.map((id) => String(id || '').trim()).filter(Boolean));
  const activeSet = new Set<string>(
    Array.isArray(payload.activeIds)
      ? payload.activeIds.map((id) => String(id || '').trim()).filter(Boolean)
      : []
  );
  const questionsMap =
    payload.devQuestions && typeof payload.devQuestions === 'object' ? payload.devQuestions : {};

  let updatedCount = 0;
  let revertedCount = 0;
  let questionCount = 0;
  const statusChangedItemIds: string[] = [];

  for (const item of state.followUpItems) {
    if (!item || item.completed) continue;
    const logItem = state.logItems.find((l) => l.id === item.id);

    if (doneSet.has(item.id)) {
      if (!item.devCompleted) {
        item.devCompleted = true;
        item.devCompletedAt = payload.sentAt || nowMs;
        item.rejectReason = undefined;
        item.rejectedAt = undefined;
        updatedCount++;
        statusChangedItemIds.push(item.id);
      }
      if (logItem) {
        logItem.devCompleted = true;
        logItem.devCompletedAt = item.devCompletedAt;
        logItem.rejectReason = undefined;
        logItem.rejectedAt = undefined;
      }
    } else if (activeSet.has(item.id) && item.devCompleted) {
      // 如果是在设计师明确退回之后发生的旧心跳（sentAt <= rejectedAt），忽略旧状态避免误恢复
      if (!item.rejectedAt || (payload.sentAt && payload.sentAt > item.rejectedAt)) {
        item.devCompleted = false;
        item.devCompletedAt = undefined;
        revertedCount++;
        statusChangedItemIds.push(item.id);
        if (logItem) {
          logItem.devCompleted = false;
          logItem.devCompletedAt = undefined;
        }
      }
    }

    if (Object.prototype.hasOwnProperty.call(questionsMap, item.id)) {
      const nextQ = String(questionsMap[item.id] || '').trim();
      if (nextQ && item.devQuestion !== nextQ) {
        item.devQuestion = nextQ;
        item.devQuestionAt = payload.sentAt || nowMs;
        questionCount++;
      } else if (!nextQ && item.devQuestion) {
        item.devQuestion = undefined;
        item.devQuestionAt = undefined;
      }
      if (logItem) {
        logItem.devQuestion = item.devQuestion;
        logItem.devQuestionAt = item.devQuestionAt;
      }
    }
  }

  return { updatedCount, revertedCount, questionCount, statusChangedItemIds };
}
