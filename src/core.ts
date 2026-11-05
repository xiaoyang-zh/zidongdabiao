/**
 * 「设计稿改动自动打标」核心业务引擎 (src/core.ts)
 *
 * 严格实现三大视图与四条防 Bug 过滤死规矩：
 * 1. 分片存储防卡顿：每张设计图的对比基准快照各自存储在画板节点自身的 pluginData (KEY: BASELINE_PLUGIN_DATA_KEY)，
 *    待打标队列、开发跟进与修改日志存储在当前页面节点的 pluginData (KEY: PAGE_STATE_PLUGIN_DATA_KEY)。
 * 2. 单纯平移整张设计图不误报：顶层设计图自身的画布坐标 (x, y) 不参与对比；子元素使用相对于直接父容器的相对坐标 (relX, relY)。
 * 3. 防 Bug 死规矩①【自动布局父子连坐去重】：子元素改动导致外层容器被连带撑大或同级兄弟元素被推挤位移时，只报源头改动的那 1 个具体元素。
 * 4. 防 Bug 死规矩②【公共组件多图联动只留 1 条】：改了公共组件导致多张设计图跟着变时，合并只留 1 条，并支持手动点选指定打在哪一处位置上。
 * 5. 防 Bug 死规矩③【删掉元素或删旧贴新不报错】：删除元素或删旧贴新直接按误触忽略并静默并入基准，不在列表报错。
 * 6. 防 Bug 死规矩④【未上传内容手动忽略 + 3天自动清理】：支持点击轻量忽略图标并入基准；满 3 天未提交自动静默并入基准清除，不入日志。
 * 7. 【开发跟进】打勾立撤画布备注、取消对勾恢复备注、原位改字同步更新画布备注与日志、已打勾满 1 天自动清除。
 * 8. 【修改日志】精确到分钟 (YYYY-MM-DD HH:mm)，已打勾确认改完的内容存满 7 天（1周）自动彻底清除。
 */

export const BASELINE_PLUGIN_DATA_KEY = 'ios27_screen_baseline_v1';
export const PAGE_STATE_PLUGIN_DATA_KEY = 'ios27_page_tag_state_v1';

export const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
export const ONE_DAY_MS = 1 * 24 * 60 * 60 * 1000;
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface ElementSnapshot {
  id: string;
  name: string;
  type: string;
  parentId: string;
  parentIsAutoLayout: boolean;
  isAutoLayout: boolean;
  width: number;
  height: number;
  relX: number;
  relY: number;
  characters?: string;
  fontSize?: number;
  fontFamily?: string;
  fontStyle?: string;
  fillsSummary?: string;
  strokesSummary?: string;
  cornerRadiusSummary?: string;
  opacity?: number;
  /** 若属于组件实例或内部子节点，标识其关联的主组件及相对路径，用于公共组件多图联动合并 */
  componentLinkKey?: string;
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
}

export interface PendingTagItem {
  id: string;
  /** 当前选定要挂载备注的目标节点 ID（支持公共组件联动时手动切换） */
  targetNodeId: string;
  targetNodeName: string;
  screenId: string;
  screenName: string;
  description: string;
  /** 用户是否手动编辑过该说明（若手动编辑过，后续增量扫描覆盖时保留用户改过的文字） */
  userEdited?: boolean;
  checked: boolean;
  detectedAt: number;
  timestamp: string;
  /** 若是公共组件多图联动，包含所有联动位置候选列表 */
  candidates: CandidateTarget[];
  componentLinkKey?: string;
}

export interface FollowUpItem {
  id: string;
  targetNodeId: string;
  targetNodeName: string;
  screenId: string;
  screenName: string;
  description: string;
  timestamp: string;
  createdAt: number;
  completed: boolean;
  completedAt?: number;
}

export interface LogItem {
  id: string;
  targetNodeId: string;
  targetNodeName: string;
  screenId: string;
  screenName: string;
  description: string;
  timestamp: string;
  createdAt: number;
  completed: boolean;
  completedAt?: number;
}

export interface PageTagState {
  pendingItems: PendingTagItem[];
  followUpItems: FollowUpItem[];
  logItems: LogItem[];
}

/**
 * 格式化时间戳为精确到分钟的 YYYY-MM-DD HH:mm（等宽数字对齐）
 */
export function formatTimestampToMinute(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

export function roundNum(val: any): number {
  if (typeof val !== 'number' || isNaN(val)) return 0;
  return Math.round(val * 10) / 10;
}

/**
 * 安全将任意属性值转为字符串（防止 Figma 的 Symbol(figma.mixed) 在转字符串时抛出 TypeError）
 */
export function safeToString(val: any): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'symbol') return 'mixed';
  if (typeof val === 'number') return String(roundNum(val));
  if (typeof val === 'string') return val;
  try {
    return String(val);
  } catch (_err) {
    return 'mixed';
  }
}

/**
 * 安全提取组件联动标识（兼容 dynamic-page 模式，严禁裸调同步 node.mainComponent 导致抛错）
 * 原理：
 * 1. 在 Figma 中，任何组件实例（INSTANCE）内部的子节点 ID 格式均为 "I<实例ID>;<源组件节点ID>"，
 *    不同设计图中的同一个公共组件实例，其内部子节点的 ";<源组件节点ID>" 完全相同！
 * 2. 对于 INSTANCE 自身，用 try/catch 安全尝试读取或回退到组件名称标识。
 */
export function getSafeComponentLinkKey(
  node: any,
  inheritedComponentRootKey: string,
  pathInComponent: string
): { currentCompKey: string; currentPath: string; linkKey?: string } {
  // 1. 若节点 ID 原生带有 ";"（Figma 实例内部子节点标准格式），直接提取源组件子路径 ID
  if (typeof node.id === 'string' && node.id.includes(';')) {
    const sourceSubId = node.id.split(';').slice(1).join(';');
    return {
      currentCompKey: inheritedComponentRootKey || 'INST_SUB',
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
        // 在 dynamic-page 模式下直接访问 node.mainComponent 会抛异常，必须用 try/catch 保护
        if (node.mainComponent && typeof node.mainComponent.id === 'string') {
          mainId = node.mainComponent.id;
        }
      } catch (_err) {
        // dynamic-page 模式下回退使用实例名称作为联动键
        mainId = '';
      }
      currentCompKey = mainId ? `COMP:${mainId}` : `INST_NAME:${node.name || 'instance'}`;
      currentPath = 'ROOT';
    }
  }

  return {
    currentCompKey,
    currentPath,
    linkKey: currentCompKey ? `${currentCompKey}::${currentPath}` : undefined,
  };
}

/**
 * 提取颜色填充的简明十六进制摘要
 */
export function summarizePaints(paints: any): string {
  if (!Array.isArray(paints)) return 'mixed';
  const visiblePaints = paints.filter((p) => p && p.visible !== false);
  if (visiblePaints.length === 0) return 'none';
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
        return a < 100 ? `#${r}${g}${b}(${a}%)` : `#${r}${g}${b}`;
      }
      return p.type || 'paint';
    })
    .join(',');
}

/**
 * 收集当前大页面（含根部及各级 Section 分区内部）的所有顶层设计图画板
 * 自动忽略隐藏图层（visible === false）
 */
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

    if (
      node.type === 'FRAME' ||
      node.type === 'COMPONENT' ||
      node.type === 'COMPONENT_SET' ||
      node.type === 'INSTANCE'
    ) {
      screens.push(node);
    }
  }

  return screens;
}

/**
 * 为单张设计图构建内部所有可见元素的快照表
 * 注意：顶层设计图自身的 (x, y) 设为 (0, 0)，从而保证单纯平移整张设计图位置绝不误报改动
 */
export function buildScreenSnapshot(screenNode: any): ScreenBaselineData {
  const elements: Record<string, ElementSnapshot> = {};

  interface TraversalEntry {
    node: any;
    parent: any;
    componentRootKey: string;
    pathInComponent: string;
  }

  const rootIsAutoLayout = Boolean(
    screenNode.layoutMode && screenNode.layoutMode !== 'NONE'
  );
  const rootCompInfo = getSafeComponentLinkKey(screenNode, '', '');
  const rootComponentKey = rootCompInfo.currentCompKey;

  // 记录顶层画板自身（relX/relY 固定为 0，忽略画布平移）
  elements[screenNode.id] = {
    id: screenNode.id,
    name: screenNode.name || '未命名画板',
    type: screenNode.type,
    parentId: '',
    parentIsAutoLayout: false,
    isAutoLayout: rootIsAutoLayout,
    width: roundNum(screenNode.width),
    height: roundNum(screenNode.height),
    relX: 0,
    relY: 0,
    fillsSummary: summarizePaints(screenNode.fills),
    strokesSummary: summarizePaints(screenNode.strokes),
    cornerRadiusSummary: safeToString(screenNode.cornerRadius),
    opacity: typeof screenNode.opacity === 'number' ? roundNum(screenNode.opacity) : 1,
    componentLinkKey: rootCompInfo.linkKey,
  };

  const stack: TraversalEntry[] = [];
  if (Array.isArray(screenNode.children)) {
    for (let i = screenNode.children.length - 1; i >= 0; i--) {
      stack.push({
        node: screenNode.children[i],
        parent: screenNode,
        componentRootKey: rootComponentKey,
        pathInComponent: rootComponentKey ? `/${screenNode.children[i].name || i}` : '',
      });
    }
  }

  while (stack.length > 0) {
    const { node, parent, componentRootKey, pathInComponent } = stack.pop()!;
    if (!node || !node.id || node.visible === false) continue;

    let parentIsAutoLayout = false;
    let isAutoLayout = false;
    try {
      parentIsAutoLayout = Boolean(parent.layoutMode && parent.layoutMode !== 'NONE');
      isAutoLayout = Boolean(node.layoutMode && node.layoutMode !== 'NONE');
    } catch (_err) {
      // 忽略不支持 layoutMode 的节点
    }

    const compInfo = getSafeComponentLinkKey(node, componentRootKey, pathInComponent);
    const currentCompKey = compInfo.currentCompKey;
    const currentPath = compInfo.currentPath;

    const relX =
      parent.type === 'GROUP' && typeof parent.x === 'number'
        ? roundNum((node.x ?? 0) - parent.x)
        : roundNum(node.x ?? 0);
    const relY =
      parent.type === 'GROUP' && typeof parent.y === 'number'
        ? roundNum((node.y ?? 0) - parent.y)
        : roundNum(node.y ?? 0);

    let fillsSummary = 'none';
    let strokesSummary = 'none';
    let cornerRadiusSummary = '';
    let opacityVal = 1;

    try {
      fillsSummary = summarizePaints(node.fills);
    } catch (_e) {}
    try {
      strokesSummary = summarizePaints(node.strokes);
    } catch (_e) {}
    try {
      cornerRadiusSummary = safeToString(node.cornerRadius);
    } catch (_e) {}
    try {
      opacityVal = typeof node.opacity === 'number' ? roundNum(node.opacity) : 1;
    } catch (_e) {}

    const snap: ElementSnapshot = {
      id: node.id,
      name: node.name || node.type,
      type: node.type,
      parentId: parent.id,
      parentIsAutoLayout,
      isAutoLayout,
      width: roundNum(node.width),
      height: roundNum(node.height),
      relX,
      relY,
      fillsSummary,
      strokesSummary,
      cornerRadiusSummary,
      opacity: opacityVal,
      componentLinkKey: compInfo.linkKey,
    };

    if (node.type === 'TEXT') {
      try {
        snap.characters = typeof node.characters === 'string' ? node.characters : '';
        if (typeof node.fontSize === 'number') {
          snap.fontSize = roundNum(node.fontSize);
        }
        if (
          node.fontName &&
          typeof node.fontName === 'object' &&
          'family' in node.fontName
        ) {
          snap.fontFamily = node.fontName.family;
          snap.fontStyle = node.fontName.style;
        }
      } catch (_e) {
        // 忽略混合文本属性读取异常
      }
    }

    elements[node.id] = snap;

    if (Array.isArray(node.children)) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        const child = node.children[i];
        stack.push({
          node: child,
          parent: node,
          componentRootKey: currentCompKey,
          pathInComponent: currentCompKey ? `${currentPath}/${child.name || i}` : '',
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
  parentId: string;
  parentIsAutoLayout: boolean;
  isAutoLayout: boolean;
  changedText: boolean;
  changedStyle: boolean;
  changedSize: boolean;
  changedPosition: boolean;
  description: string;
  componentLinkKey?: string;
}

/**
 * 对比单个元素在基准快照与当前快照之间的差异
 */
export function diffElementSnapshots(
  prev: ElementSnapshot,
  curr: ElementSnapshot,
  screenId: string,
  screenName: string
): RawElementDiff | null {
  const reasons: string[] = [];
  let changedText = false;
  let changedStyle = false;
  let changedSize = false;
  let changedPosition = false;

  // 1. 文本内容变化
  if (curr.type === 'TEXT' && prev.characters !== curr.characters) {
    changedText = true;
    const previewText =
      (curr.characters || '').length > 18
        ? (curr.characters || '').slice(0, 18) + '...'
        : curr.characters || '';
    reasons.push(`文案改为「${previewText}」`);
  }

  // 2. 字号或字体变化
  if (curr.type === 'TEXT') {
    if (prev.fontSize !== curr.fontSize && curr.fontSize !== undefined) {
      changedStyle = true;
      reasons.push(`字号由 ${prev.fontSize ?? '原值'} 改为 ${curr.fontSize}`);
    }
    if (
      (prev.fontFamily !== curr.fontFamily || prev.fontStyle !== curr.fontStyle) &&
      curr.fontFamily
    ) {
      changedStyle = true;
      reasons.push(`字体改为 ${curr.fontFamily} ${curr.fontStyle || ''}`.trim());
    }
  }

  // 3. 颜色/描边/圆角/透明度变化
  if (prev.fillsSummary !== curr.fillsSummary) {
    changedStyle = true;
    if (curr.fillsSummary === 'none') {
      reasons.push('移除了填充颜色');
    } else if (curr.fillsSummary && curr.fillsSummary.startsWith('#')) {
      reasons.push(
        `${curr.type === 'TEXT' ? '文字颜色' : '填充颜色'}改为 ${curr.fillsSummary}`
      );
    } else {
      reasons.push('调整了填充样式');
    }
  }

  if (prev.strokesSummary !== curr.strokesSummary) {
    changedStyle = true;
    reasons.push('调整了描边样式');
  }

  if (prev.cornerRadiusSummary !== curr.cornerRadiusSummary) {
    changedStyle = true;
    reasons.push(`圆角改为 ${curr.cornerRadiusSummary}`);
  }

  if (prev.opacity !== curr.opacity) {
    changedStyle = true;
    reasons.push(`透明度改为 ${Math.round((curr.opacity ?? 1) * 100)}%`);
  }

  // 4. 尺寸变化（容差 0.5px）
  if (
    Math.abs(prev.width - curr.width) >= 0.5 ||
    Math.abs(prev.height - curr.height) >= 0.5
  ) {
    changedSize = true;
    // 如果是文本因改字导致宽高变化，不重复啰嗦尺寸变化
    if (!changedText) {
      reasons.push(`尺寸由 ${prev.width}×${prev.height} 改为 ${curr.width}×${curr.height}`);
    }
  }

  // 5. 位置变化（容差 0.5px，且顶层画板自身 relX/relY 恒为 0 不会触发）
  if (
    prev.parentId !== '' &&
    (Math.abs(prev.relX - curr.relX) >= 0.5 || Math.abs(prev.relY - curr.relY) >= 0.5)
  ) {
    changedPosition = true;
    if (!changedText && !changedSize && !changedStyle) {
      reasons.push('调整了位置布局');
    }
  }

  if (!changedText && !changedStyle && !changedSize && !changedPosition) {
    return null;
  }

  return {
    nodeId: curr.id,
    nodeName: curr.name,
    screenId,
    screenName,
    parentId: curr.parentId,
    parentIsAutoLayout: curr.parentIsAutoLayout,
    isAutoLayout: curr.isAutoLayout,
    changedText,
    changedStyle,
    changedSize,
    changedPosition,
    description: reasons.join('，') || '调整了元素样式',
    componentLinkKey: curr.componentLinkKey,
  };
}

/**
 *对比单张设计图，并执行：
 * - 死规矩③：删掉元素或删旧贴新不报错（返回 needSilentBaselineMergeIds 供静默并入基准）
 * - 死规矩①：自动布局父子连坐去重（子元素改动导致外层框被撑大，或同级兄弟被自动推挤位移时，只报源头改动的子元素）
 */
export function compareScreenWithBaseline(
  baseline: ScreenBaselineData,
  current: ScreenBaselineData
): {
  validDiffs: RawElementDiff[];
  silentMergeUpdatedBaseline: ScreenBaselineData;
  hasSilentMerge: boolean;
} {
  const rawDiffMap = new Map<string, RawElementDiff>();
  const updatedElements: Record<string, ElementSnapshot> = { ...baseline.elements };
  let hasSilentMerge = false;

  // 死规矩③：如果基准里的元素被删掉了，直接从基准里移除，不报错
  for (const prevId of Object.keys(baseline.elements)) {
    if (!current.elements[prevId]) {
      delete updatedElements[prevId];
      hasSilentMerge = true;
    }
  }

  // 遍历当前所有元素
  for (const [currId, currSnap] of Object.entries(current.elements)) {
    const prevSnap = baseline.elements[currId];
    if (!prevSnap) {
      // 死规矩③：新粘贴或新增的元素（删旧贴新），直接静默并入基准，不在列表报错
      updatedElements[currId] = currSnap;
      hasSilentMerge = true;
      continue;
    }

    const diff = diffElementSnapshots(prevSnap, currSnap, current.screenId, current.screenName);
    if (diff) {
      rawDiffMap.set(currId, diff);
    }
  }

  if (rawDiffMap.size <= 1) {
    return {
      validDiffs: Array.from(rawDiffMap.values()),
      silentMergeUpdatedBaseline: {
        ...baseline,
        updatedAt: hasSilentMerge ? Date.now() : baseline.updatedAt,
        elements: updatedElements,
      },
      hasSilentMerge,
    };
  }

  // 死规矩①：【自动布局父子连坐去重】
  // 1) 构建拥有发生改动后代的祖先集合 ancestorsOfChangedNodes
  const ancestorsOfChangedNodes = new Set<string>();
  // 2) 构建在同一自动布局父容器内发生“内容/尺寸/样式”主动变化的父容器集合
  const parentsWithSizeOrContentChange = new Set<string>();

  for (const diff of rawDiffMap.values()) {
    if (diff.changedText || diff.changedSize || diff.changedStyle) {
      if (diff.parentId) {
        parentsWithSizeOrContentChange.add(diff.parentId);
      }
    }

    let pId = diff.parentId;
    while (pId) {
      ancestorsOfChangedNodes.add(pId);
      // 如果祖先发生连带尺寸变化，它的父容器也可能会推挤同级兄弟
      const pSnap = current.elements[pId];
      if (pSnap && pSnap.parentId) {
        parentsWithSizeOrContentChange.add(pSnap.parentId);
      }
      pId = pSnap ? pSnap.parentId : '';
    }
  }

  const validDiffs: RawElementDiff[] = [];
  for (const diff of rawDiffMap.values()) {
    // 情况A：如果该节点内部有子孙节点发生了改动，且该节点自身没有改颜色/描边/文案，只是被连带撑大了尺寸或偏移了位置 -> 过滤掉该外层框！
    if (
      ancestorsOfChangedNodes.has(diff.nodeId) &&
      !diff.changedText &&
      !diff.changedStyle
    ) {
      updatedElements[diff.nodeId] = current.elements[diff.nodeId];
      hasSilentMerge = true;
      continue;
    }

    // 情况B：如果该节点处于自动布局父容器内，自身只发生了位置变化（relX/relY），且同级兄弟发生了尺寸/内容变化推挤了它 -> 过滤掉被推挤的兄弟！
    if (
      diff.parentIsAutoLayout &&
      diff.changedPosition &&
      !diff.changedText &&
      !diff.changedStyle &&
      !diff.changedSize &&
      parentsWithSizeOrContentChange.has(diff.parentId)
    ) {
      updatedElements[diff.nodeId] = current.elements[diff.nodeId];
      hasSilentMerge = true;
      continue;
    }

    validDiffs.push(diff);
  }

  return {
    validDiffs,
    silentMergeUpdatedBaseline: {
      ...baseline,
      updatedAt: hasSilentMerge ? Date.now() : baseline.updatedAt,
      elements: updatedElements,
    },
    hasSilentMerge,
  };
}

/**
 * 死规矩②：【公共组件多图联动只留 1 条】
 * 将当前页面所有设计图检测到的 validDiffs 进行汇总，若是同一公共组件同部位发生相同修改，合并为 1 条待打标项
 */
export function mergeDiffsIntoPendingItems(
  allDiffs: RawElementDiff[],
  existingPending: PendingTagItem[],
  nowMs: number = Date.now()
): PendingTagItem[] {
  const existingById = new Map<string, PendingTagItem>();
  for (const item of existingPending) {
    existingById.set(item.id, item);
  }

  // 按联动 key 或单节点 key 聚合
  const groupedMap = new Map<
    string,
    {
      groupKey: string;
      diffs: RawElementDiff[];
    }
  >();

  for (const diff of allDiffs) {
    const groupKey = diff.componentLinkKey
      ? `COMP_LINK:::${diff.componentLinkKey}:::${diff.description}`
      : `NODE:::${diff.nodeId}`;

    let group = groupedMap.get(groupKey);
    if (!group) {
      group = { groupKey, diffs: [] };
      groupedMap.set(groupKey, group);
    }
    group.diffs.push(diff);
  }

  const nextPending: PendingTagItem[] = [];

  for (const { groupKey, diffs } of groupedMap.values()) {
    const first = diffs[0];
    const candidates: CandidateTarget[] = diffs.map((d) => ({
      nodeId: d.nodeId,
      nodeName: d.nodeName,
      screenId: d.screenId,
      screenName: d.screenName,
    }));

    const prevItem = existingById.get(groupKey);
    // 如果之前已经存在该待打标项，保留它的首次检测时间、勾选状态、用户手动选定的打标位置与用户原位修改过的文字
    const detectedAt = prevItem ? prevItem.detectedAt : nowMs;
    const timestamp = prevItem ? prevItem.timestamp : formatTimestampToMinute(detectedAt);
    const checked = prevItem ? prevItem.checked : true;

    let selectedCandidate = candidates[0];
    if (prevItem) {
      const matched = candidates.find((c) => c.nodeId === prevItem.targetNodeId);
      if (matched) {
        selectedCandidate = matched;
      }
    }

    const description =
      prevItem && prevItem.userEdited ? prevItem.description : first.description;

    nextPending.push({
      id: groupKey,
      targetNodeId: selectedCandidate.nodeId,
      targetNodeName: selectedCandidate.nodeName,
      screenId: selectedCandidate.screenId,
      screenName: selectedCandidate.screenName,
      description,
      userEdited: prevItem?.userEdited,
      checked,
      detectedAt,
      timestamp,
      candidates,
      componentLinkKey: first.componentLinkKey,
    });
  }

  // 按时间倒序（最新改动的排在前面）
  nextPending.sort((a, b) => b.detectedAt - a.detectedAt);
  return nextPending;
}

/**
 * 执行三项自动过期清理规则：
 * 1. 【待打标】停留超过 3 天未提交的内容 -> 返回 expiredPendingItems 供静默并入基准并从列表清除（不入日志）
 * 2. 【开发跟进】已打对勾确认改完满 1 天的内容 -> 自动从开发跟进列表清除
 * 3. 【修改日志】已打对勾确认改完满 7 天（1周）的内容 -> 自动从修改日志彻底清除
 */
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
    if (item.completed && item.completedAt && nowMs - item.completedAt >= SEVEN_DAYS_MS) {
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
      pendingItems: validPending,
      followUpItems: validFollowUp,
      logItems: validLogs,
    },
    expiredPendingItems,
    hasChanges,
  };
}

/**
 * 构造写入 Figma 节点备注 (node.annotations) 的标准格式文本
 * 格式：YYYY-MM-DD HH:mm · 修改说明
 */
export function formatAnnotationLabel(timestamp: string, description: string): string {
  return `${timestamp} · ${description.trim()}`;
}

/**
 * 解析节点上已有的 Figma 备注（用于「＋ 手动打标」）
 * 若备注文本本身已包含 YYYY-MM-DD HH:mm 前缀则剥离前缀提取纯说明文字
 */
export function extractCleanDescriptionFromAnnotation(rawText: string): string {
  const trimmed = (rawText || '').trim();
  const prefixRegex = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s*[·\-｜|]\s*/;
  return trimmed.replace(prefixRegex, '').trim();
}
