import {
  BASELINE_PLUGIN_DATA_KEY,
  LEGACY_BASELINE_KEYS,
  PAGE_STATE_PLUGIN_DATA_KEY,
  LEGACY_PAGE_STATE_KEYS,
  FILTER_RULES_PLUGIN_DATA_KEY,
  USER_PHRASE_MEMORY_KEY,
  UserPhraseMemory,
  DEFAULT_USER_PHRASE_MEMORY,
  learnFromUserPhrase,
  applyUserLearnedStyleToText,
  cleanNaturalLayerName,
  FilterRulesConfig,
  DEFAULT_FILTER_RULES,
  ScreenBaselineData,
  PageTagState,
  PendingTagItem,
  FollowUpItem,
  LogItem,
  AreaPageGroup,
  extractSectionsForPage,
  resolveScreensFromSelection,
  buildScreenSnapshotAsync,
  mergeSingleNodeIntoBaseline,
  compareScreenWithBaseline,
  mergeDiffsIntoPendingItems,
  buildModuleSummaryDescription,
  resolveAnnotationPropertiesForTag,
  runAutoCleanupOnState,
  formatTimestampToMinute,
  formatShortTimestamp,
  formatAnnotationLabel,
  extractCleanDescriptionFromAnnotation,
  mergeAnnotationDescriptions,
  isComponentLibraryScreen,
  getItemIgnoreSignature,
  isBlockedByKeyword,
  RawElementDiff,
} from './core';

const FULL_WIDTH = 440;
const FULL_HEIGHT = 560;
const MINI_WIDTH = 86;
const MINI_HEIGHT = 40;

figma.showUI(__html__, {
  width: FULL_WIDTH,
  height: FULL_HEIGHT,
  themeColors: false,
});

let isAnalyzing = false;
let isAnalysisPaused = false;
let isAnalysisCancelled = false;
let savedWindowSize = { width: FULL_WIDTH, height: FULL_HEIGHT };

async function checkPauseOrCancel(): Promise<boolean> {
  while (isAnalysisPaused && !isAnalysisCancelled) {
    await new Promise((r) => setTimeout(r, 80));
  }
  return isAnalysisCancelled;
}

function readPluginDataByKey(holder: BaseNode, key: string): string {
  try {
    const chunkCountStr = holder.getPluginData(`${key}_chunks`);
    if (chunkCountStr) {
      const count = parseInt(chunkCountStr, 10);
      if (count > 0) {
        let raw = '';
        for (let i = 0; i < count; i++) {
          raw += holder.getPluginData(`${key}_${i}`);
        }
        return raw;
      }
    }
    return holder.getPluginData(key) || '';
  } catch (_e) {
    return '';
  }
}

function isLegacyPollutedPendingItem(item: PendingTagItem): boolean {
  if (!item || typeof item.description !== 'string') return true;
  const d = item.description;
  if (
    d.includes('透明度0%') ||
    d.includes('(0%)') ||
    d.includes('尺寸由') ||
    d.includes('图片填充') ||
    d.includes('GRADIENT_') ||
    d.includes('IMAGE')
  ) {
    return true;
  }
  return false;
}

function loadFilterRules(): FilterRulesConfig {
  try {
    const raw = readPluginDataByKey(figma.root, FILTER_RULES_PLUGIN_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const checkInstanceInternalStyle =
          parsed._userExplicitInstanceToggle === true
            ? Boolean(parsed.checkInstanceInternalStyle)
            : true;
        return {
          ...DEFAULT_FILTER_RULES,
          ...parsed,
          checkInstanceInternalStyle,
          blockedKeywords: Array.isArray(parsed.blockedKeywords)
            ? parsed.blockedKeywords
            : [...DEFAULT_FILTER_RULES.blockedKeywords],
        };
      }
    }
  } catch (_e) {}
  return {
    ...DEFAULT_FILTER_RULES,
    blockedKeywords: [...DEFAULT_FILTER_RULES.blockedKeywords],
  };
}

function saveFilterRules(rules: FilterRulesConfig): void {
  try {
    figma.root.setPluginData(FILTER_RULES_PLUGIN_DATA_KEY, JSON.stringify(rules));
  } catch (_e) {}
}

function loadUserPhraseMemory(): UserPhraseMemory {
  try {
    const raw = readPluginDataByKey(figma.root, USER_PHRASE_MEMORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          prefixReplacements:
            parsed.prefixReplacements && typeof parsed.prefixReplacements === 'object'
              ? parsed.prefixReplacements
              : {},
          recentManualPhrases: Array.isArray(parsed.recentManualPhrases)
            ? parsed.recentManualPhrases
            : [...DEFAULT_USER_PHRASE_MEMORY.recentManualPhrases],
        };
      }
    }
  } catch (_e) {}
  return {
    prefixReplacements: {},
    recentManualPhrases: [...DEFAULT_USER_PHRASE_MEMORY.recentManualPhrases],
  };
}

function saveUserPhraseMemory(memory: UserPhraseMemory): void {
  try {
    figma.root.setPluginData(USER_PHRASE_MEMORY_KEY, JSON.stringify(memory));
  } catch (_e) {}
}

function isPendingItemAllowedByFilterRules(
  item: PendingTagItem,
  rules: FilterRulesConfig,
  ignoredSet: Set<string>
): boolean {
  if (!item) return false;
  const sig = getItemIgnoreSignature(item);
  if (ignoredSet.has(sig)) return false;

  if (
    isBlockedByKeyword(item.targetNodeName, item.moduleName || '', item.screenName, rules.blockedKeywords)
  ) {
    return false;
  }

  const cat = item.category;
  if (cat === '文字内容' && !rules.enableText) return false;
  if (cat === '字号大小' && !rules.enableFontSize) return false;
  if (cat === '字体粗细' && !rules.enableFontWeight) return false;
  if (cat === '颜色与透明度' && !rules.enableColor) return false;
  if (cat === '圆角' && !rules.enableCornerRadius) return false;
  if (cat === '边框与阴影' && !rules.enableBorder) return false;
  if (cat === '间距与排版' && !rules.enableSpacing && !rules.enablePositionAndSize) return false;
  if (cat === '组件状态与增删' && rules.enableComponentState === false) return false;

  return true;
}

/**
 * 加载 v1.2.0 独立打标状态（待打标仅从 v1.2.0 专属键读取，跟进与日志支持平滑继承，且严格过滤已忽略项）
 */
function loadGlobalTagState(): PageTagState {
  const mergedPendingMap = new Map<string, PendingTagItem>();
  const mergedFollowUpMap = new Map<string, FollowUpItem>();
  const mergedLogMap = new Map<string, LogItem>();
  const ignoredSigSet = new Set<string>();
  let lastSelectedScreenIds: string[] | undefined;
  let lastAnalysisSummary: PageTagState['lastAnalysisSummary'] | undefined;
  const filterRules = loadFilterRules();

  for (const key of LEGACY_PAGE_STATE_KEYS) {
    const raw =
      readPluginDataByKey(figma.root, key) || readPluginDataByKey(figma.currentPage, key);
    if (!raw) continue;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') continue;

      if (Array.isArray(parsed.ignoredSignatures)) {
        for (const sig of parsed.ignoredSignatures) {
          if (typeof sig === 'string' && sig) ignoredSigSet.add(sig);
        }
      }

      if (
        !lastSelectedScreenIds &&
        Array.isArray(parsed.lastSelectedScreenIds) &&
        parsed.lastSelectedScreenIds.length > 0
      ) {
        lastSelectedScreenIds = parsed.lastSelectedScreenIds;
      }
      if (!lastAnalysisSummary && parsed.lastAnalysisSummary) {
        lastAnalysisSummary = parsed.lastAnalysisSummary;
      }

      if (Array.isArray(parsed.followUpItems)) {
        for (const item of parsed.followUpItems) {
          if (item && item.id && !mergedFollowUpMap.has(item.id)) {
            item.timestamp = formatShortTimestamp(item.timestamp);
            if (/^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(String(item.targetNodeName || '').trim())) {
              item.targetNodeName = '组件元素';
            }
            mergedFollowUpMap.set(item.id, item);
          }
        }
      }

      if (Array.isArray(parsed.logItems)) {
        for (const item of parsed.logItems) {
          if (item && item.id && !mergedLogMap.has(item.id)) {
            item.timestamp = formatShortTimestamp(item.timestamp);
            if (/^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(String(item.targetNodeName || '').trim())) {
              item.targetNodeName = '组件元素';
            }
            mergedLogMap.set(item.id, item);
          }
        }
      }

      // 仅从 v1.2.0 专属存储键恢复待打标项，避免旧版 v1/v2 几千条未过滤噪音污染新插件
      if (key === PAGE_STATE_PLUGIN_DATA_KEY && Array.isArray(parsed.pendingItems)) {
        for (const item of parsed.pendingItems) {
          if (!item || !item.id || isLegacyPollutedPendingItem(item)) continue;
          if (!isPendingItemAllowedByFilterRules(item, filterRules, ignoredSigSet)) continue;
          item.timestamp = formatShortTimestamp(item.timestamp);
          const dedupKey = `${item.targetNodeId || item.id}:::${item.category || ''}`;
          if (!mergedPendingMap.has(dedupKey)) {
            mergedPendingMap.set(dedupKey, item);
          }
        }
      }
    } catch (_err) {}
  }

  return {
    pendingItems: Array.from(mergedPendingMap.values()),
    followUpItems: Array.from(mergedFollowUpMap.values()),
    logItems: Array.from(mergedLogMap.values()),
    lastSelectedScreenIds,
    lastAnalysisSummary,
    ignoredSignatures: Array.from(ignoredSigSet).slice(-2000),
  };
}

function saveGlobalTagState(state: PageTagState): void {
  try {
    const json = JSON.stringify(state);
    const CHUNK_SIZE = 24000;
    if (json.length <= CHUNK_SIZE) {
      figma.root.setPluginData(PAGE_STATE_PLUGIN_DATA_KEY, json);
      figma.root.setPluginData(`${PAGE_STATE_PLUGIN_DATA_KEY}_chunks`, '');
    } else {
      const totalChunks = Math.ceil(json.length / CHUNK_SIZE);
      figma.root.setPluginData(PAGE_STATE_PLUGIN_DATA_KEY, '');
      figma.root.setPluginData(`${PAGE_STATE_PLUGIN_DATA_KEY}_chunks`, String(totalChunks));
      for (let i = 0; i < totalChunks; i++) {
        figma.root.setPluginData(
          `${PAGE_STATE_PLUGIN_DATA_KEY}_${i}`,
          json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
        );
      }
    }
  } catch (_err) {}
}

/**
 * 读取画板基准（自动跨版本兼容读取 v2 / v3 / v1 历史基准，无需重新从头分析画板）
 */
function loadScreenBaseline(screenNode: BaseNode): ScreenBaselineData | null {
  for (const key of LEGACY_BASELINE_KEYS) {
    const fullJson = readPluginDataByKey(screenNode, key);
    if (!fullJson) continue;
    try {
      const parsed = JSON.parse(fullJson);
      if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
        return parsed as ScreenBaselineData;
      }
    } catch (_err) {}
  }
  return null;
}

/**
 * 读取画板上保存的所有历史版本基准候选（用于在某版本基准被意外覆盖时找回最早的有效改动对比）
 */
function loadAllScreenBaselineCandidates(
  screenNode: BaseNode
): Array<{ key: string; baseline: ScreenBaselineData }> {
  const candidates: Array<{ key: string; baseline: ScreenBaselineData }> = [];
  for (const key of LEGACY_BASELINE_KEYS) {
    const fullJson = readPluginDataByKey(screenNode, key);
    if (!fullJson) continue;
    try {
      const parsed = JSON.parse(fullJson);
      if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
        candidates.push({ key, baseline: parsed as ScreenBaselineData });
      }
    } catch (_err) {}
  }
  return candidates;
}

/**
 * 存储画板基准（采用 24000 字符分片，并清理旧版残留备份键，确保删除/清空后当前状态成为唯一新起点）
 */
function saveScreenBaseline(
  screenNode: BaseNode,
  baseline: ScreenBaselineData,
  purgeLegacyKeys: boolean = false
): void {
  try {
    baseline.screenId = screenNode.id;
    const json = JSON.stringify(baseline);
    const CHUNK_SIZE = 24000;

    if (json.length <= CHUNK_SIZE) {
      screenNode.setPluginData(BASELINE_PLUGIN_DATA_KEY, json);
      screenNode.setPluginData(`${BASELINE_PLUGIN_DATA_KEY}_chunks`, '');
    } else {
      const totalChunks = Math.ceil(json.length / CHUNK_SIZE);
      screenNode.setPluginData(BASELINE_PLUGIN_DATA_KEY, '');
      screenNode.setPluginData(`${BASELINE_PLUGIN_DATA_KEY}_chunks`, String(totalChunks));
      for (let i = 0; i < totalChunks; i++) {
        screenNode.setPluginData(
          `${BASELINE_PLUGIN_DATA_KEY}_${i}`,
          json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
        );
      }
    }

    if (purgeLegacyKeys) {
      for (const k of LEGACY_BASELINE_KEYS) {
        if (k === BASELINE_PLUGIN_DATA_KEY) continue;
        try {
          screenNode.setPluginData(k, '');
          screenNode.setPluginData(`${k}_chunks`, '');
        } catch (_e) {}
      }
    }
  } catch (_err) {}
}

async function mergePendingItemsIntoBaseline(
  items: PendingTagItem[],
  rebuildFullScreenSnapshot: boolean = false
): Promise<void> {
  if (!items || items.length === 0) return;

  // 先让出 30ms 给浏览器完成界面刷新，确保点击叉号/清空/打标时画面零卡顿
  await new Promise((resolve) => setTimeout(resolve, 30));

  const screenGroups = new Map<string, Set<string>>();
  for (const item of items) {
    if (item.screenId) {
      let set = screenGroups.get(item.screenId);
      if (!set) {
        set = new Set<string>();
        screenGroups.set(item.screenId, set);
      }
      if (item.targetNodeId) set.add(item.targetNodeId);
      if (item.moduleId) set.add(item.moduleId);
    }
    for (const cand of item.candidates || []) {
      let set = screenGroups.get(cand.screenId);
      if (!set) {
        set = new Set<string>();
        screenGroups.set(cand.screenId, set);
      }
      set.add(cand.nodeId);
      if (cand.moduleId) set.add(cand.moduleId);
    }
  }

  let screenCounter = 0;
  for (const [screenId, nodeIdSet] of screenGroups.entries()) {
    screenCounter++;
    if (screenCounter % 3 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    const screenNode = await figma.getNodeByIdAsync(screenId);
    if (!screenNode || (screenNode as any).removed) continue;

    if (rebuildFullScreenSnapshot) {
      const currentSnap = await buildScreenSnapshotAsync(screenNode);
      saveScreenBaseline(screenNode, currentSnap, true);
      continue;
    }

    const baseline = loadScreenBaseline(screenNode);
    if (!baseline) {
      const currentSnap = await buildScreenSnapshotAsync(screenNode);
      saveScreenBaseline(screenNode, currentSnap, true);
      continue;
    }

    for (const nid of nodeIdSet) {
      const targetNode = await figma.getNodeByIdAsync(nid);
      mergeSingleNodeIntoBaseline(baseline, screenNode, targetNode, nid);
    }
    baseline.updatedAt = Date.now();
    saveScreenBaseline(screenNode, baseline, true);
  }
}

const TARGET_ANNOTATION_CATEGORY_LABEL = '开发_待修改';
let cachedDevModifyCategoryId: string | undefined;

/**
 * 获取或自动创建图 1 中的「开发_待修改」（红色）备注分类
 */
async function resolveDevModifyCategoryId(): Promise<string | undefined> {
  try {
    const annsApi = (figma as any).annotations;
    if (!annsApi || typeof annsApi.getAnnotationCategoriesAsync !== 'function') {
      return cachedDevModifyCategoryId;
    }
    const categories = await annsApi.getAnnotationCategoriesAsync();
    if (Array.isArray(categories)) {
      const exact = categories.find(
        (c: any) =>
          c &&
          typeof c.label === 'string' &&
          c.label.trim() === TARGET_ANNOTATION_CATEGORY_LABEL
      );
      if (exact && exact.id) {
        cachedDevModifyCategoryId = exact.id;
        return exact.id;
      }
      const fuzzy = categories.find(
        (c: any) =>
          c &&
          typeof c.label === 'string' &&
          c.label.includes('开发') &&
          c.label.includes('待修改')
      );
      if (fuzzy && fuzzy.id) {
        cachedDevModifyCategoryId = fuzzy.id;
        return fuzzy.id;
      }
    }
    if (typeof annsApi.addAnnotationCategoryAsync === 'function') {
      const created = await annsApi.addAnnotationCategoryAsync({
        label: TARGET_ANNOTATION_CATEGORY_LABEL,
        color: 'red',
      });
      if (created && created.id) {
        cachedDevModifyCategoryId = created.id;
        return created.id;
      }
    }
  } catch (_err) {}
  return cachedDevModifyCategoryId;
}

/**
 * 校验目标节点实际支持挂载哪些 Figma 原生「+ 属性」(AnnotationPropertyType)
 */
function filterSupportedPropertiesForNode(target: any, propTypes: string[]): string[] {
  if (!target || !Array.isArray(propTypes) || propTypes.length === 0) return [];
  const isText = target.type === 'TEXT';
  const isAutoLayout = Boolean(target.layoutMode && target.layoutMode !== 'NONE');
  const isCompOrInst = target.type === 'INSTANCE' || target.type === 'COMPONENT';

  const result: string[] = [];
  const seen = new Set<string>();

  for (const pt of propTypes) {
    if (!pt || seen.has(pt)) continue;

    if (
      pt === 'fontSize' ||
      pt === 'fontFamily' ||
      pt === 'fontWeight' ||
      pt === 'fontStyle' ||
      pt === 'lineHeight' ||
      pt === 'letterSpacing' ||
      pt === 'textAlignHorizontal' ||
      pt === 'textStyleId'
    ) {
      if (!isText) continue;
    } else if (
      pt === 'itemSpacing' ||
      pt === 'padding' ||
      pt === 'layoutMode' ||
      pt === 'alignItems'
    ) {
      if (!isAutoLayout) continue;
    } else if (pt === 'mainComponent') {
      if (!isCompOrInst) continue;
    } else if (pt === 'cornerRadius') {
      if (!('cornerRadius' in target)) continue;
    } else if (pt === 'strokeWeight') {
      if (!('strokeWeight' in target)) continue;
    }

    seen.add(pt);
    result.push(pt);
  }

  return result;
}

async function setNodeAnnotationSafe(
  nodeId: string,
  labelText: string | null,
  explicitPropertyTypes?: string[],
  categoryHint?: string
): Promise<boolean> {
  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node || (node as any).removed) return false;

  let target: any = node;
  while (target && target.type !== 'PAGE' && target.type !== 'DOCUMENT') {
    if ('annotations' in target) {
      break;
    }
    target = target.parent;
  }

  if (!target || !('annotations' in target)) {
    return false;
  }

  try {
    if (labelText === null || labelText.trim() === '') {
      target.annotations = [];
      return true;
    }

    const categoryId = await resolveDevModifyCategoryId();

    // 合并节点已有的挂载属性 + 本次改动对应的挂载属性（图 2「+ 属性」）
    const mergedProps = new Set<string>();
    try {
      const existingAnns = target.annotations;
      if (
        Array.isArray(existingAnns) &&
        existingAnns.length > 0 &&
        Array.isArray(existingAnns[0].properties)
      ) {
        for (const p of existingAnns[0].properties) {
          if (p && typeof p.type === 'string') {
            mergedProps.add(p.type);
          }
        }
      }
    } catch (_e) {}

    const inferredProps = resolveAnnotationPropertiesForTag([
      {
        pinnedProperties: explicitPropertyTypes,
        description: labelText,
        category: categoryHint,
      },
    ]);
    for (const p of inferredProps) {
      mergedProps.add(p);
    }

    const validProps = filterSupportedPropertiesForNode(target, Array.from(mergedProps));

    const baseAnnotation: any = {
      label: labelText,
    };
    if (categoryId) {
      baseAnnotation.categoryId = categoryId;
    }

    // 1. 优先一次性写入「开发_待修改」分类 + 全部对应的「+ 属性」
    if (validProps.length > 0) {
      try {
        target.annotations = [
          {
            ...baseAnnotation,
            properties: validProps.map((t) => ({ type: t })),
          },
        ];
        return true;
      } catch (_batchErr) {
        // 2. 若个别属性受节点当前状态限制，逐项探测并保留所有可用属性
        const accepted: Array<{ type: string }> = [];
        for (const pt of validProps) {
          try {
            const nextList = [...accepted, { type: pt }];
            target.annotations = [
              {
                ...baseAnnotation,
                properties: nextList,
              },
            ];
            accepted.push({ type: pt });
          } catch (_singleErr) {}
        }
        if (accepted.length > 0) {
          return true;
        }
      }
    }

    // 3. 兜底写入「开发_待修改」分类 + 备注文字
    try {
      target.annotations = [baseAnnotation];
      return true;
    } catch (_catErr) {
      target.annotations = [{ label: labelText }];
      return true;
    }
  } catch (_err) {
    return false;
  }
}

function findOwningScreen(node: BaseNode): SceneNode | null {
  let curr: BaseNode | null = node;
  let lastValidScreen: SceneNode | null = null;
  while (curr && curr.type !== 'PAGE' && curr.type !== 'DOCUMENT') {
    if (
      curr.type === 'FRAME' ||
      curr.type === 'COMPONENT' ||
      curr.type === 'COMPONENT_SET' ||
      curr.type === 'INSTANCE'
    ) {
      lastValidScreen = curr as SceneNode;
    }
    curr = curr.parent;
  }
  return lastValidScreen;
}

function findOwningPage(node: BaseNode): PageNode | null {
  let curr: BaseNode | null = node;
  while (curr) {
    if (curr.type === 'PAGE') return curr as PageNode;
    curr = curr.parent;
  }
  return null;
}

function buildQuickAreaCatalog(): {
  pages: AreaPageGroup[];
  currentPageScreenIds: string[];
  selectionScreens: Array<{ id: string; name: string }>;
} {
  const pages: AreaPageGroup[] = [];
  let currentPageScreenIds: string[] = [];

  for (const page of figma.root.children) {
    if (page.id === figma.currentPage.id) {
      const { sections } = extractSectionsForPage(page);
      const ids: string[] = [];
      for (const sec of sections) {
        for (const s of sec.screens) {
          ids.push(s.id);
        }
      }
      currentPageScreenIds = ids;
      pages.push({
        id: page.id,
        name: page.name,
        isLoaded: true,
        sections,
      });
    } else {
      pages.push({
        id: page.id,
        name: page.name,
        isLoaded: false,
        sections: [],
      });
    }
  }

  const selScreens = resolveScreensFromSelection(figma.currentPage.selection).map((s) => ({
    id: s.id,
    name: s.name || '未命名画板',
  }));

  return {
    pages,
    currentPageScreenIds,
    selectionScreens: selScreens,
  };
}

function getSelectionSummaryForMini(): {
  count: number;
  firstNodeName: string;
} {
  const sel = figma.currentPage.selection || [];
  if (sel.length === 0) {
    return { count: 0, firstNodeName: '' };
  }
  const cleanName = cleanNaturalLayerName(sel[0]) || sel[0].name || '选中区域';
  return {
    count: sel.length,
    firstNodeName: cleanName,
  };
}

/**
 * 任务七.2：当切换到【开发跟进】或点击刷新时，自动校验跟进列表中各条记录对应的画布节点备注是否仍存在；
 * 若已在 Figma 画布上手工删除了该备注，自动将该条跟进记录标记为已完成（打勾）。
 */
async function syncFollowUpWithCanvasAnnotations(state: PageTagState): Promise<boolean> {
  let changed = false;
  const nowMs = Date.now();

  for (const item of state.followUpItems) {
    if (item.completed) continue;
    const node = await figma.getNodeByIdAsync(item.targetNodeId);
    if (!node || (node as any).removed) {
      item.completed = true;
      item.completedAt = nowMs;
      const logItem = state.logItems.find((l) => l.id === item.id);
      if (logItem) {
        logItem.completed = true;
        logItem.completedAt = nowMs;
      }
      changed = true;
      continue;
    }

    let target: any = node;
    while (target && target.type !== 'PAGE' && target.type !== 'DOCUMENT') {
      if ('annotations' in target) break;
      target = target.parent;
    }

    if (target && 'annotations' in target) {
      const anns = target.annotations;
      const hasValidNote =
        Array.isArray(anns) &&
        anns.length > 0 &&
        anns.some((a: any) => String(a?.label || a?.labelMarkdown || '').trim() !== '');

      if (!hasValidNote) {
        item.completed = true;
        item.completedAt = nowMs;
        const logItem = state.logItems.find((l) => l.id === item.id);
        if (logItem) {
          logItem.completed = true;
          logItem.completedAt = nowMs;
        }
        changed = true;
      }
    }
  }

  return changed;
}

/**
 * 检查某个节点在画布上是否仍然挂着有效备注（用于任务七.1 二次打标自动合并判断）
 */
async function nodeStillHasAnnotationOnCanvas(nodeId: string): Promise<boolean> {
  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node || (node as any).removed) return false;
  let target: any = node;
  while (target && target.type !== 'PAGE' && target.type !== 'DOCUMENT') {
    if ('annotations' in target) break;
    target = target.parent;
  }
  if (!target || !('annotations' in target)) return false;
  const anns = target.annotations;
  return (
    Array.isArray(anns) &&
    anns.length > 0 &&
    anns.some((a: any) => String(a?.label || a?.labelMarkdown || '').trim() !== '')
  );
}

async function sendInitialStateToUI() {
  let state = loadGlobalTagState();
  const nowMs = Date.now();

  const cleanupRes = runAutoCleanupOnState(state, nowMs);
  state = cleanupRes.cleanedState;

  if (cleanupRes.expiredPendingItems.length > 0) {
    await mergePendingItemsIntoBaseline(cleanupRes.expiredPendingItems);
  }

  await syncFollowUpWithCanvasAnnotations(state);

  const catalog = buildQuickAreaCatalog();

  if (!state.lastSelectedScreenIds || state.lastSelectedScreenIds.length === 0) {
    state.lastSelectedScreenIds = catalog.currentPageScreenIds;
  }

  saveGlobalTagState(state);
  const filterRules = loadFilterRules();
  const phraseMemory = loadUserPhraseMemory();

  figma.ui.postMessage({
    type: 'INIT_READY',
    currentPageId: figma.currentPage.id,
    currentPageName: figma.currentPage.name,
    catalog,
    state,
    filterRules,
    phraseMemory,
    selectionSummary: getSelectionSummaryForMini(),
  });
}

async function runBackgroundAnalysisOnScreenIds(
  targetScreenIds: string[],
  allowedSubtreeNodeIds?: Set<string>,
  fromMiniMode: boolean = false
) {
  if (isAnalyzing) return;
  const uniqueIds = Array.from(new Set(targetScreenIds)).filter(Boolean);
  if (uniqueIds.length === 0) {
    figma.notify('请先在区域选择器中勾选至少一张设计图');
    figma.ui.postMessage({
      type: 'TOAST_HINT',
      message: '请先在区域选择器中勾选至少一张设计图',
    });
    return;
  }

  const analysisStartMs = Date.now();
  isAnalyzing = true;
  isAnalysisPaused = false;
  isAnalysisCancelled = false;
  let state = loadGlobalTagState();
  const filterRules = loadFilterRules();
  const ignoredSet = new Set<string>(state.ignoredSignatures || []);
  if (!allowedSubtreeNodeIds) {
    state.lastSelectedScreenIds = uniqueIds;
    saveGlobalTagState(state);
  }

  figma.ui.postMessage({
    type: 'ANALYSIS_STARTED',
    totalScreens: uniqueIds.length,
  });

  try {
    const allDiffs: RawElementDiff[] = [];
    const analyzedScreenIdSet = new Set<string>();
    let newlyBaselinesCount = 0;

    for (let i = 0; i < uniqueIds.length; i++) {
      if (await checkPauseOrCancel()) {
        break;
      }

      const screenId = uniqueIds[i];
      const basePercent = Math.round((i / uniqueIds.length) * 100);

      const node = await figma.getNodeByIdAsync(screenId);
      if (!node || (node as any).removed || (node as any).visible === false) {
        continue;
      }

      const owningPage = findOwningPage(node);
      const pageName = owningPage ? owningPage.name : figma.currentPage.name;
      const isCompLib = isComponentLibraryScreen(node, pageName);

      figma.ui.postMessage({
        type: 'ANALYSIS_PROGRESS',
        percent: Math.max(5, basePercent),
        currentIndex: i + 1,
        totalScreens: uniqueIds.length,
        screenName: node.name || '设计图',
      });

      await new Promise((resolve) => setTimeout(resolve, 8));
      if (await checkPauseOrCancel()) {
        break;
      }

      try {
        const currentSnapshot = await buildScreenSnapshotAsync(
          node,
          (processedNodes) => {
            const subProgress = Math.min(
              99,
              basePercent + Math.round((1 / uniqueIds.length) * Math.min(80, processedNodes / 8))
            );
            figma.ui.postMessage({
              type: 'ANALYSIS_PROGRESS',
              percent: Math.max(8, subProgress),
              currentIndex: i + 1,
              totalScreens: uniqueIds.length,
              screenName: node.name || '设计图',
            });
          },
          checkPauseOrCancel
        );

        const baselineCandidates = loadAllScreenBaselineCandidates(node);

        if (baselineCandidates.length === 0) {
          saveScreenBaseline(node, currentSnapshot, true);
          newlyBaselinesCount++;
          continue;
        }

        analyzedScreenIdSet.add(screenId);

        let chosenBaseline = baselineCandidates[0].baseline;
        let chosenKey = baselineCandidates[0].key;
        let { validDiffs } = compareScreenWithBaseline(
          chosenBaseline,
          currentSnapshot,
          filterRules,
          isCompLib
        );

        // 仅当当前画板尚未建立 v1.2.0 专属基准（首次从旧版迁移）且首选基准为 0 改动时，才回溯其他旧版基准；
        // 一旦画板已有 v1.2.0 基准（包括用户点过 × 或清空设为新起点后），严格以 v1.2.0 基准为准，绝不回溯旧基准导致死灰复燃！
        if (
          chosenKey !== BASELINE_PLUGIN_DATA_KEY &&
          validDiffs.length === 0 &&
          baselineCandidates.length > 1
        ) {
          for (let cIdx = 1; cIdx < baselineCandidates.length; cIdx++) {
            const alt = baselineCandidates[cIdx];
            const altRes = compareScreenWithBaseline(
              alt.baseline,
              currentSnapshot,
              filterRules,
              isCompLib
            );
            if (altRes.validDiffs.length > 0 && altRes.validDiffs.length <= 80) {
              chosenBaseline = alt.baseline;
              chosenKey = alt.key;
              validDiffs = altRes.validDiffs;
              break;
            }
          }
        }

        // 将匹配到的历史基准平滑同步到 v1.2.0 专属主键
        if (chosenKey !== BASELINE_PLUGIN_DATA_KEY) {
          saveScreenBaseline(node, chosenBaseline, true);
        }

        for (const d of validDiffs) {
          if (
            allowedSubtreeNodeIds &&
            !allowedSubtreeNodeIds.has(d.nodeId) &&
            !allowedSubtreeNodeIds.has(d.moduleId) &&
            !allowedSubtreeNodeIds.has(d.screenId)
          ) {
            continue;
          }
          d.pageName = pageName;
          allDiffs.push(d);
        }
      } catch (screenErr: any) {
        if (screenErr && screenErr.message === 'ANALYSIS_CANCELLED') {
          break;
        }
        continue;
      }
    }

    const nowMs = Date.now();
    await syncFollowUpWithCanvasAnnotations(state);
    const phraseMemory = loadUserPhraseMemory();
    for (const d of allDiffs) {
      d.description = applyUserLearnedStyleToText(d.description, phraseMemory);
      d.unifiedDescription = applyUserLearnedStyleToText(d.unifiedDescription, phraseMemory);
      d.newValueSummary = applyUserLearnedStyleToText(d.newValueSummary, phraseMemory);
    }
    state.pendingItems = mergeDiffsIntoPendingItems(
      allDiffs,
      state.pendingItems,
      nowMs,
      analyzedScreenIdSet,
      Array.from(ignoredSet),
      filterRules
    );

    state.lastAnalysisSummary = {
      timestamp: formatTimestampToMinute(nowMs),
      totalScreens: analyzedScreenIdSet.size,
      newlyBaselinesCount,
      diffsFoundCount: allDiffs.length,
    };

    saveGlobalTagState(state);

    if (fromMiniMode) {
      const elapsed = Date.now() - analysisStartMs;
      if (elapsed < 460) {
        await new Promise((r) => setTimeout(r, 460 - elapsed));
      }
      figma.ui.resize(savedWindowSize.width, savedWindowSize.height);
    }

    if (isAnalysisCancelled) {
      const cancelHint =
        allDiffs.length > 0
          ? `已取消继续扫描，为您保留已检出的 ${state.pendingItems.length} 项改动`
          : '已取消分析';
      figma.notify(cancelHint);
      figma.ui.postMessage({
        type: 'ANALYSIS_CANCELLED',
        state,
        hint: cancelHint,
        autoExpandFromMini: fromMiniMode,
      });
      return;
    }

    let finishHint = '';
    if (newlyBaselinesCount > 0 && allDiffs.length === 0) {
      finishHint = `已完成 ${newlyBaselinesCount} 张新设计图的首次全量分析并记录初始状态，后续修改后点刷新即可识别`;
    } else if (allDiffs.length > 0) {
      finishHint = `分析完成，发现 ${state.pendingItems.length} 项待打标改动`;
    } else {
      finishHint = `分析完成，所选范围暂无新改动`;
    }

    figma.notify(finishHint);
    figma.ui.postMessage({
      type: 'ANALYSIS_FINISHED',
      state,
      hint: finishHint,
      autoExpandFromMini: fromMiniMode,
    });
  } catch (_err) {
    if (fromMiniMode) {
      figma.ui.resize(savedWindowSize.width, savedWindowSize.height);
    }
    figma.ui.postMessage({
      type: 'ANALYSIS_ERROR',
      message: '后台分析过程中遇到问题，请重试',
      autoExpandFromMini: fromMiniMode,
    });
  } finally {
    isAnalyzing = false;
    isAnalysisPaused = false;
    isAnalysisCancelled = false;
  }
}

/**
 * 任务五：最小化胶囊按钮「一点即查」——优先针对当前选中的对象快速对比，未选中时自动对比上次区域，期间展示圆形顺时针发光进度圈，完成后自动展开主窗口
 */
async function runTargetedMiniSelectionAnalysis() {
  if (isAnalyzing) return;
  const sel = figma.currentPage.selection || [];
  if (sel.length === 0) {
    const state = loadGlobalTagState();
    const fallbackIds =
      state.lastSelectedScreenIds && state.lastSelectedScreenIds.length > 0
        ? state.lastSelectedScreenIds
        : buildQuickAreaCatalog().currentPageScreenIds;
    if (fallbackIds.length === 0) {
      figma.notify('当前页面没有可分析的设计图画板');
      return;
    }
    await runBackgroundAnalysisOnScreenIds(fallbackIds, undefined, true);
    return;
  }

  const owningScreenIds: string[] = [];
  const allowedNodeIds = new Set<string>();

  const collectSubtreeIds = (rootNode: any) => {
    const stack: any[] = [rootNode];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (!curr || !curr.id) continue;
      allowedNodeIds.add(curr.id);
      if (Array.isArray(curr.children)) {
        for (const child of curr.children) {
          stack.push(child);
        }
      }
    }
  };

  for (const item of sel) {
    if (!item || (item as any).visible === false) continue;
    if (item.type === 'SECTION') {
      const screens = resolveScreensFromSelection([item]);
      for (const s of screens) {
        owningScreenIds.push(s.id);
        allowedNodeIds.add(s.id);
      }
      continue;
    }
    const screen = findOwningScreen(item);
    if (screen) {
      owningScreenIds.push(screen.id);
      collectSubtreeIds(item);
    }
  }

  if (owningScreenIds.length === 0) {
    figma.notify('选中的对象不在任何设计图画板内');
    return;
  }

  await runBackgroundAnalysisOnScreenIds(owningScreenIds, allowedNodeIds, true);
}

/**
 * 任务六 & 任务七.1：统一的打标执行引擎
 * - 支持：单行子项一键「打标」、大模块卡片一键「打标」（汇总挂在大模块外框）、底部多选「提交并打标」；
 * - 支持：同一对象重复打标自动合并（若该节点在【开发跟进】中有未完成记录且画布上仍有备注，自动合并文案与属性并更新时间，绝不叠罗汉）；
 * - 打标完成后：立即从【待打标】移除，弹出「打标成功」Toast，并异步将最新状态写入画板对比基准。
 */
async function executeTaggingForPendingItems(
  itemsToSubmit: PendingTagItem[],
  forceModuleSummary: boolean = false
) {
  if (!itemsToSubmit || itemsToSubmit.length === 0) {
    figma.notify('请先选择需要打标的改动项');
    return;
  }

  const state = loadGlobalTagState();
  await syncFollowUpWithCanvasAnnotations(state);

  const nowMs = Date.now();
  const nowFormatted = formatTimestampToMinute(nowMs);

  const targetGroups = new Map<string, PendingTagItem[]>();
  for (const item of itemsToSubmit) {
    let groupTargetId: string;
    if (forceModuleSummary) {
      groupTargetId = item.moduleId || item.targetNodeId;
    } else {
      const itemProps = resolveAnnotationPropertiesForTag([item]);
      groupTargetId =
        itemProps.length > 0 ? item.targetNodeId : item.moduleId || item.targetNodeId;
    }
    const gKey = `${item.screenId}:::${groupTargetId}`;
    let list = targetGroups.get(gKey);
    if (!list) {
      list = [];
      targetGroups.set(gKey, list);
    }
    list.push(item);
  }

  for (const itemsInGroup of targetGroups.values()) {
    const first = itemsInGroup[0];
    const allSameTargetNode =
      !forceModuleSummary &&
      itemsInGroup.every((i) => i.targetNodeId === first.targetNodeId);

    const finalTargetId = allSameTargetNode
      ? first.targetNodeId
      : first.moduleId || first.targetNodeId;
    const finalTargetName = allSameTargetNode
      ? first.targetNodeName
      : first.moduleName || first.targetNodeName;

    const propTypes = resolveAnnotationPropertiesForTag(itemsInGroup);
    const rawNewDesc =
      itemsInGroup.length >= 2 || forceModuleSummary
        ? buildModuleSummaryDescription(finalTargetName, itemsInGroup)
        : first.description;

    // 任务七.1：检查该节点是否已有未完成的跟进记录且画布备注仍存在 -> 自动合并追加！
    const existingActiveFollowUpIdx = state.followUpItems.findIndex(
      (f) => !f.completed && f.targetNodeId === finalTargetId
    );
    const canvasStillHasNote =
      existingActiveFollowUpIdx !== -1
        ? await nodeStillHasAnnotationOnCanvas(finalTargetId)
        : false;

    if (existingActiveFollowUpIdx !== -1 && canvasStillHasNote) {
      const existingFollowUp = state.followUpItems[existingActiveFollowUpIdx];
      const mergedDesc = mergeAnnotationDescriptions(
        existingFollowUp.description,
        rawNewDesc,
        finalTargetName
      );
      const labelText = formatAnnotationLabel(nowFormatted, mergedDesc);

      const ok = await setNodeAnnotationSafe(
        finalTargetId,
        labelText,
        propTypes,
        itemsInGroup.length === 1 ? first.category : undefined
      );
      if (!ok && finalTargetId !== first.targetNodeId) {
        await setNodeAnnotationSafe(first.targetNodeId, labelText, propTypes);
      }

      // 更新原跟进记录并移到最前
      state.followUpItems.splice(existingActiveFollowUpIdx, 1);
      const updatedFollowUp: FollowUpItem = {
        ...existingFollowUp,
        description: mergedDesc,
        timestamp: nowFormatted,
        createdAt: nowMs,
        completed: false,
      };
      state.followUpItems.unshift(updatedFollowUp);

      const existingLogIdx = state.logItems.findIndex((l) => l.id === existingFollowUp.id);
      if (existingLogIdx !== -1) {
        const existingLog = state.logItems[existingLogIdx];
        state.logItems.splice(existingLogIdx, 1);
        state.logItems.unshift({
          ...existingLog,
          description: mergedDesc,
          timestamp: nowFormatted,
          createdAt: nowMs,
          completed: false,
        });
      }
    } else {
      const labelText = formatAnnotationLabel(nowFormatted, rawNewDesc);
      const ok = await setNodeAnnotationSafe(
        finalTargetId,
        labelText,
        propTypes,
        itemsInGroup.length === 1 ? first.category : undefined
      );
      if (!ok && finalTargetId !== first.targetNodeId) {
        await setNodeAnnotationSafe(first.targetNodeId, labelText, propTypes);
      }

      const recordId = `REC_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

      state.followUpItems = state.followUpItems.filter(
        (f) => f.targetNodeId !== finalTargetId || f.completed
      );

      const newFollowUp: FollowUpItem = {
        id: recordId,
        targetNodeId: finalTargetId,
        targetNodeName: finalTargetName,
        screenId: first.screenId,
        screenName: first.screenName,
        pageName: first.pageName,
        moduleId: first.moduleId || finalTargetId,
        moduleName: first.moduleName || finalTargetName,
        category: itemsInGroup.length === 1 ? first.category : undefined,
        description: rawNewDesc,
        timestamp: nowFormatted,
        createdAt: nowMs,
        completed: false,
      };

      const newLog: LogItem = {
        id: recordId,
        targetNodeId: finalTargetId,
        targetNodeName: finalTargetName,
        screenId: first.screenId,
        screenName: first.screenName,
        pageName: first.pageName,
        moduleId: first.moduleId || finalTargetId,
        moduleName: first.moduleName || finalTargetName,
        category: itemsInGroup.length === 1 ? first.category : undefined,
        description: rawNewDesc,
        timestamp: nowFormatted,
        createdAt: nowMs,
        completed: false,
      };

      state.followUpItems.unshift(newFollowUp);
      state.logItems.unshift(newLog);
    }
  }

  // 立即从【待打标】列表中移除所有已打标项，并记入已处理签名
  const submittedIdSet = new Set(itemsToSubmit.map((i) => i.id));
  const sigs = new Set<string>(state.ignoredSignatures || []);
  for (const item of itemsToSubmit) {
    sigs.add(getItemIgnoreSignature(item));
  }
  state.ignoredSignatures = Array.from(sigs).slice(-2000);
  state.pendingItems = state.pendingItems.filter((i) => !submittedIdSet.has(i.id));
  saveGlobalTagState(state);

  try {
    figma.commitUndo();
  } catch (_ignore) {}

  figma.notify('打标成功');
  figma.ui.postMessage({
    type: 'TAG_SUBMIT_SUCCESS',
    state,
    toastMessage: '打标成功',
  });

  // 异步将所有已打标项的最新状态并入各自画板基准
  await mergePendingItemsIntoBaseline(itemsToSubmit);
}

figma.on('selectionchange', () => {
  const selScreens = resolveScreensFromSelection(figma.currentPage.selection).map((s) => ({
    id: s.id,
    name: s.name || '未命名画板',
  }));
  figma.ui.postMessage({
    type: 'SELECTION_SCREENS_UPDATED',
    selectionScreens: selScreens,
    selectionSummary: getSelectionSummaryForMini(),
  });
});

figma.on('currentpagechange', () => {
  const catalog = buildQuickAreaCatalog();
  figma.ui.postMessage({
    type: 'CATALOG_UPDATED',
    currentPageId: figma.currentPage.id,
    currentPageName: figma.currentPage.name,
    catalog,
  });
});

figma.ui.onmessage = async (msg: any) => {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'INIT') {
    await sendInitialStateToUI();
    return;
  }

  if (msg.type === 'LOAD_PAGE_SECTIONS') {
    const pageId = String(msg.pageId || '');
    const pageNode = figma.root.children.find((p) => p.id === pageId);
    if (!pageNode) return;
    try {
      if (typeof (pageNode as any).loadAsync === 'function') {
        await (pageNode as any).loadAsync();
      }
      const { sections } = extractSectionsForPage(pageNode);
      figma.ui.postMessage({
        type: 'PAGE_SECTIONS_LOADED',
        pageId,
        sections,
      });
    } catch (_err) {}
    return;
  }

  if (msg.type === 'REFRESH_CATALOG') {
    const catalog = buildQuickAreaCatalog();
    figma.ui.postMessage({
      type: 'CATALOG_UPDATED',
      currentPageId: figma.currentPage.id,
      currentPageName: figma.currentPage.name,
      catalog,
    });
    return;
  }

  if (msg.type === 'PAUSE_ANALYSIS') {
    if (isAnalyzing) {
      isAnalysisPaused = true;
      figma.ui.postMessage({ type: 'ANALYSIS_PAUSED_STATE', paused: true });
    }
    return;
  }

  if (msg.type === 'RESUME_ANALYSIS') {
    if (isAnalyzing) {
      isAnalysisPaused = false;
      figma.ui.postMessage({ type: 'ANALYSIS_PAUSED_STATE', paused: false });
    }
    return;
  }

  if (msg.type === 'CANCEL_ANALYSIS') {
    if (isAnalyzing) {
      isAnalysisCancelled = true;
      isAnalysisPaused = false;
    }
    return;
  }

  if (msg.type === 'ANALYZE_MINI_SELECTION') {
    await runTargetedMiniSelectionAnalysis();
    return;
  }

  if (msg.type === 'SYNC_FOLLOWUP_STATUS') {
    const state = loadGlobalTagState();
    const changed = await syncFollowUpWithCanvasAnnotations(state);
    if (changed) {
      saveGlobalTagState(state);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state });
    }
    return;
  }

  if (msg.type === 'TOGGLE_SELECT_ALL_PENDING') {
    const checked = Boolean(msg.checked);
    const state = loadGlobalTagState();
    for (const item of state.pendingItems) {
      item.checked = checked;
    }
    saveGlobalTagState(state);
    figma.ui.postMessage({ type: 'STATE_UPDATED', state });
    return;
  }

  if (msg.type === 'ANALYZE_CURRENT_SELECTION') {
    const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
    if (selScreens.length === 0) {
      figma.notify('当前鼠标选中的对象不包含可分析的设计图画板');
      figma.ui.postMessage({
        type: 'TOAST_HINT',
        message: '当前鼠标选中的对象不包含可分析的设计图画板',
      });
      return;
    }
    const ids = selScreens.map((s) => s.id);
    await runBackgroundAnalysisOnScreenIds(ids);
    return;
  }

  if (msg.type === 'ANALYZE_SELECTED_SCREENS') {
    const screenIds: string[] = Array.isArray(msg.screenIds) ? msg.screenIds : [];
    await runBackgroundAnalysisOnScreenIds(screenIds);
    return;
  }

  if (msg.type === 'REFRESH_LAST_AREA') {
    const state = loadGlobalTagState();
    const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
    let targetIds =
      selScreens.length > 0
        ? selScreens.map((s) => s.id)
        : state.lastSelectedScreenIds || [];
    if (targetIds.length === 0) {
      const catalog = buildQuickAreaCatalog();
      targetIds = catalog.currentPageScreenIds;
    }
    await runBackgroundAnalysisOnScreenIds(targetIds);
    return;
  }

  if (msg.type === 'SET_MINI_MODE') {
    const isMini = Boolean(msg.mini);
    if (isMini) {
      figma.ui.resize(MINI_WIDTH, MINI_HEIGHT);
    } else {
      figma.ui.resize(savedWindowSize.width, savedWindowSize.height);
    }
    return;
  }

  if (msg.type === 'RESIZE_WINDOW') {
    const w = Math.max(380, Math.min(1200, Math.round(Number(msg.width) || FULL_WIDTH)));
    const h = Math.max(380, Math.min(1050, Math.round(Number(msg.height) || FULL_HEIGHT)));
    if (savedWindowSize.width === w && savedWindowSize.height === h) return;
    savedWindowSize = { width: w, height: h };
    figma.ui.resize(w, h);
    return;
  }

  if (msg.type === 'LOCATE_NODE') {
    const nodeId = String(msg.nodeId || '');
    if (!nodeId) return;
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node || (node as any).removed || !('visible' in node)) {
      figma.notify('该对象在画布上已不存在');
      return;
    }
    const owningPage = findOwningPage(node);
    if (owningPage && owningPage.id !== figma.currentPage.id) {
      await figma.setCurrentPageAsync(owningPage);
    }
    figma.currentPage.selection = [node as SceneNode];
    figma.viewport.scrollAndZoomIntoView([node as SceneNode]);
    return;
  }

  if (msg.type === 'TOGGLE_PENDING_CHECK') {
    const state = loadGlobalTagState();
    const target = state.pendingItems.find((i) => i.id === msg.itemId);
    if (target) {
      target.checked = Boolean(msg.checked);
      saveGlobalTagState(state);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state });
    }
    return;
  }

  // 整组（按大模块或按属性分类）批量切换勾选
  if (msg.type === 'TOGGLE_GROUP_CHECK') {
    const itemIds: string[] = Array.isArray(msg.itemIds) ? msg.itemIds : [];
    const idSet = new Set(itemIds);
    const checked = Boolean(msg.checked);
    const state = loadGlobalTagState();
    for (const item of state.pendingItems) {
      if (idSet.has(item.id)) {
        item.checked = checked;
      }
    }
    saveGlobalTagState(state);
    figma.ui.postMessage({ type: 'STATE_UPDATED', state });
    return;
  }

  if (msg.type === 'EDIT_PENDING_DESC') {
    const state = loadGlobalTagState();
    const target = state.pendingItems.find((i) => i.id === msg.itemId);
    const newDesc = String(msg.description || '').trim();
    if (target && newDesc) {
      const prevDesc = target.description;
      target.description = newDesc;
      target.userEdited = true;
      saveGlobalTagState(state);
      const nextMem = learnFromUserPhrase(loadUserPhraseMemory(), newDesc, prevDesc);
      saveUserPhraseMemory(nextMem);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state, phraseMemory: nextMem });
    }
    return;
  }

  if (msg.type === 'SELECT_PENDING_CANDIDATE') {
    const state = loadGlobalTagState();
    const target = state.pendingItems.find((i) => i.id === msg.itemId);
    if (target) {
      const cand = target.candidates.find((c) => c.nodeId === msg.nodeId);
      if (cand) {
        target.targetNodeId = cand.nodeId;
        target.targetNodeName = cand.nodeName;
        target.screenId = cand.screenId;
        target.screenName = cand.screenName;
        target.pageName = cand.pageName;
        if (cand.moduleId) target.moduleId = cand.moduleId;
        if (cand.moduleName) target.moduleName = cand.moduleName;
        saveGlobalTagState(state);
        figma.ui.postMessage({ type: 'STATE_UPDATED', state });
      }
    }
    return;
  }

  if (msg.type === 'IGNORE_PENDING_ITEM') {
    const state = loadGlobalTagState();
    const idx = state.pendingItems.findIndex((i) => i.id === msg.itemId);
    if (idx !== -1) {
      const [ignoredItem] = state.pendingItems.splice(idx, 1);
      const sigs = new Set<string>(state.ignoredSignatures || []);
      sigs.add(getItemIgnoreSignature(ignoredItem));
      state.ignoredSignatures = Array.from(sigs).slice(-2000);
      saveGlobalTagState(state);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state });
      figma.notify('已忽略该项改动并永久记入基准');
      await mergePendingItemsIntoBaseline([ignoredItem]);
    }
    return;
  }

  // 整组（大模块或分类）批量忽略
  if (msg.type === 'IGNORE_GROUP_ITEMS') {
    const itemIds: string[] = Array.isArray(msg.itemIds) ? msg.itemIds : [];
    const idSet = new Set(itemIds);
    const state = loadGlobalTagState();
    const toIgnore = state.pendingItems.filter((i) => idSet.has(i.id));
    if (toIgnore.length > 0) {
      state.pendingItems = state.pendingItems.filter((i) => !idSet.has(i.id));
      const sigs = new Set<string>(state.ignoredSignatures || []);
      for (const item of toIgnore) {
        sigs.add(getItemIgnoreSignature(item));
      }
      state.ignoredSignatures = Array.from(sigs).slice(-2000);
      saveGlobalTagState(state);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state });
      figma.notify(`已忽略该组 ${toIgnore.length} 项改动并永久记入基准`);
      await mergePendingItemsIntoBaseline(toIgnore);
    }
    return;
  }

  if (msg.type === 'CLEAR_PENDING_ITEMS') {
    const state = loadGlobalTagState();
    const toClear = [...state.pendingItems];
    const count = toClear.length;
    if (count > 0) {
      state.pendingItems = [];
      const sigs = new Set<string>(state.ignoredSignatures || []);
      for (const item of toClear) {
        sigs.add(getItemIgnoreSignature(item));
      }
      state.ignoredSignatures = Array.from(sigs).slice(-2000);
      saveGlobalTagState(state);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state });
      figma.notify(`已清空 ${count} 项待打标记录，当前画板状态已存为最新起点`);
      await mergePendingItemsIntoBaseline(toClear, true);
    }
    return;
  }

  // 一键将所选区域画板当前状态「设为起点」（若当前画布有鼠标选中对象，优先把当前选中的画板设为起点）
  if (msg.type === 'RESET_BASELINE_TO_CURRENT') {
    if (isAnalyzing) return;
    const state = loadGlobalTagState();
    const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
    let targetIds: string[] =
      selScreens.length > 0
        ? selScreens.map((s) => s.id)
        : Array.isArray(msg.screenIds) && msg.screenIds.length > 0
        ? msg.screenIds
        : state.lastSelectedScreenIds || [];
    if (targetIds.length === 0) {
      const catalog = buildQuickAreaCatalog();
      targetIds = catalog.currentPageScreenIds;
    }
    const uniqueIds = Array.from(new Set(targetIds)).filter(Boolean);
    if (uniqueIds.length === 0) {
      figma.notify('请先在画布上选中或勾选需要设为起点的设计图');
      return;
    }

    isAnalyzing = true;
    figma.ui.postMessage({
      type: 'ANALYSIS_STARTED',
      totalScreens: uniqueIds.length,
    });

    try {
      let resetCount = 0;
      const resetIdSet = new Set<string>(uniqueIds);

      for (let i = 0; i < uniqueIds.length; i++) {
        const sid = uniqueIds[i];
        const node = await figma.getNodeByIdAsync(sid);
        if (!node || (node as any).removed || (node as any).visible === false) continue;

        const pct = Math.max(5, Math.round(((i + 1) / uniqueIds.length) * 100));
        figma.ui.postMessage({
          type: 'ANALYSIS_PROGRESS',
          percent: pct,
          currentIndex: i + 1,
          totalScreens: uniqueIds.length,
          screenName: node.name || '设计图',
        });

        await new Promise((resolve) => setTimeout(resolve, 10));
        const snap = await buildScreenSnapshotAsync(node);
        saveScreenBaseline(node, snap, true);
        resetCount++;
      }

      state.lastSelectedScreenIds = uniqueIds;
      state.pendingItems = state.pendingItems.filter((item) => !resetIdSet.has(item.screenId));
      state.ignoredSignatures = [];
      state.lastAnalysisSummary = {
        timestamp: formatTimestampToMinute(Date.now()),
        totalScreens: resetCount,
        newlyBaselinesCount: resetCount,
        diffsFoundCount: 0,
      };
      saveGlobalTagState(state);

      const hint = `已将 ${resetCount} 张设计图当前状态设为新起点，接下来修改后点刷新即可识别`;
      figma.notify(hint);
      figma.ui.postMessage({
        type: 'ANALYSIS_FINISHED',
        state,
        hint,
      });
    } catch (_e) {
      figma.ui.postMessage({
        type: 'ANALYSIS_ERROR',
        message: '设为起点时遇到问题，请重试',
      });
    } finally {
      isAnalyzing = false;
    }
    return;
  }

  // 更新过滤规则配置
  if (msg.type === 'UPDATE_FILTER_RULES') {
    const currentRules = loadFilterRules();
    const incoming = msg.filterRules || {};
    const nextRules: FilterRulesConfig = {
      ...currentRules,
      ...incoming,
      blockedKeywords: Array.isArray(incoming.blockedKeywords)
        ? incoming.blockedKeywords.map((k: any) => String(k || '').trim()).filter(Boolean)
        : currentRules.blockedKeywords,
    };
    saveFilterRules(nextRules);

    const state = loadGlobalTagState();
    const ignoredSet = new Set<string>(state.ignoredSignatures || []);
    state.pendingItems = state.pendingItems.filter((item) =>
      isPendingItemAllowedByFilterRules(item, nextRules, ignoredSet)
    );
    saveGlobalTagState(state);

    figma.ui.postMessage({
      type: 'FILTER_RULES_UPDATED',
      filterRules: nextRules,
      state,
    });
    figma.notify('过滤规则已保存并生效');
    return;
  }

  // 行内一键「屏蔽同类」模块或图层关键词
  if (msg.type === 'BLOCK_KEYWORD_QUICK') {
    const kw = String(msg.keyword || '').trim();
    if (!kw) return;
    const rules = loadFilterRules();
    if (!rules.blockedKeywords.includes(kw)) {
      rules.blockedKeywords.push(kw);
      saveFilterRules(rules);
    }
    const state = loadGlobalTagState();
    const ignoredSet = new Set<string>(state.ignoredSignatures || []);
    const removedItems = state.pendingItems.filter(
      (item) => !isPendingItemAllowedByFilterRules(item, rules, ignoredSet)
    );
    state.pendingItems = state.pendingItems.filter((item) =>
      isPendingItemAllowedByFilterRules(item, rules, ignoredSet)
    );
    saveGlobalTagState(state);

    figma.ui.postMessage({
      type: 'FILTER_RULES_UPDATED',
      filterRules: rules,
      state,
      toastMessage: `已屏蔽「${kw}」`,
    });
    figma.notify(`已屏蔽「${kw}」`);
    if (removedItems.length > 0) {
      await mergePendingItemsIntoBaseline(removedItems);
    }
    return;
  }

  // 单条子项一键「打标」
  if (msg.type === 'SUBMIT_SINGLE_PENDING_ITEM') {
    const state = loadGlobalTagState();
    const target = state.pendingItems.find((i) => i.id === msg.itemId);
    if (target) {
      await executeTaggingForPendingItems([target], false);
    }
    return;
  }

  // 大模块卡片整组一键「打标」（汇总挂到该大模块外框上）
  if (msg.type === 'SUBMIT_GROUP_PENDING_ITEMS') {
    const itemIds: string[] = Array.isArray(msg.itemIds) ? msg.itemIds : [];
    const idSet = new Set(itemIds);
    const state = loadGlobalTagState();
    const groupItems = state.pendingItems.filter((i) => idSet.has(i.id));
    if (groupItems.length > 0) {
      await executeTaggingForPendingItems(groupItems, true);
    }
    return;
  }

  // 底部批量「提交并打标 (已选 X 项)」
  if (msg.type === 'SUBMIT_PENDING_ITEMS') {
    const state = loadGlobalTagState();
    const toSubmit = state.pendingItems.filter((i) => i.checked);
    await executeTaggingForPendingItems(toSubmit, false);
    return;
  }

  if (msg.type === 'MANUAL_TAG_FROM_SELECTION') {
    const selection = figma.currentPage.selection;
    if (!selection || selection.length === 0) {
      figma.notify('请先在画布上选中已添加备注的对象');
      figma.ui.postMessage({
        type: 'TOAST_HINT',
        message: '请先在画布上选中已添加备注的对象',
      });
      return;
    }

    const annotatedNodes: SceneNode[] = [];
    const visited = new Set<string>();
    const stack: SceneNode[] = [...selection];

    while (stack.length > 0) {
      const node = stack.pop()!;
      if (!node || visited.has(node.id)) continue;
      visited.add(node.id);

      const anns = (node as any).annotations;
      if (Array.isArray(anns) && anns.length > 0) {
        const rawNote = anns[0].label || anns[0].labelMarkdown || '';
        if (String(rawNote).trim() !== '') {
          annotatedNodes.push(node);
        }
      }

      if ('children' in node && Array.isArray((node as any).children)) {
        for (const child of (node as any).children) {
          stack.push(child);
        }
      }
    }

    if (annotatedNodes.length === 0) {
      figma.notify('选中的对象还没有添加 Figma 备注，请先添加备注后再点手动打标');
      figma.ui.postMessage({
        type: 'TOAST_HINT',
        message: '选中的对象还没有添加 Figma 备注，请先添加备注后再点手动打标',
      });
      return;
    }

    const page = figma.currentPage;
    const state = loadGlobalTagState();
    let phraseMemory = loadUserPhraseMemory();
    const nowMs = Date.now();
    const nowFormatted = formatShortTimestamp(nowMs);

    for (const node of annotatedNodes) {
      const anns = (node as any).annotations;
      const rawNote = anns[0].label || anns[0].labelMarkdown || '';
      const cleanDesc = extractCleanDescriptionFromAnnotation(rawNote) || '手动打标备注';
      const cleanNodeName = cleanNaturalLayerName(node) || '组件元素';
      phraseMemory = learnFromUserPhrase(phraseMemory, cleanDesc);
      const formattedLabel = formatAnnotationLabel(nowFormatted, cleanDesc);

      await setNodeAnnotationSafe(node.id, formattedLabel);

      const owningScreen = findOwningScreen(node);
      const screenId = owningScreen ? owningScreen.id : page.id;
      const screenName = owningScreen ? owningScreen.name : page.name;

      if (owningScreen) {
        const snap = await buildScreenSnapshotAsync(owningScreen);
        const base = loadScreenBaseline(owningScreen) || snap;
        if (snap.elements[node.id]) {
          base.elements[node.id] = snap.elements[node.id];
          saveScreenBaseline(owningScreen, base);
        }
      }

      state.pendingItems = state.pendingItems.filter((p) => p.targetNodeId !== node.id);
      state.followUpItems = state.followUpItems.filter(
        (f) => f.targetNodeId !== node.id || f.completed
      );

      const recordId = `MANUAL_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
      state.followUpItems.unshift({
        id: recordId,
        targetNodeId: node.id,
        targetNodeName: cleanNodeName,
        screenId,
        screenName,
        pageName: page.name,
        description: cleanDesc,
        timestamp: nowFormatted,
        createdAt: nowMs,
        completed: false,
      });

      state.logItems.unshift({
        id: recordId,
        targetNodeId: node.id,
        targetNodeName: cleanNodeName,
        screenId,
        screenName,
        pageName: page.name,
        description: cleanDesc,
        timestamp: nowFormatted,
        createdAt: nowMs,
        completed: false,
      });
    }

    saveGlobalTagState(state);
    saveUserPhraseMemory(phraseMemory);
    figma.notify(`已将 ${annotatedNodes.length} 个对象的备注加入【开发跟进】与【修改日志】`);
    figma.ui.postMessage({
      type: 'MANUAL_TAG_SUCCESS',
      state,
      phraseMemory,
    });
    return;
  }

  // 右键菜单：将指定画板单独设为新对比起点
  if (msg.type === 'RESET_SINGLE_SCREEN_BASELINE') {
    const screenId = String(msg.screenId || '');
    if (!screenId) return;
    const node = await figma.getNodeByIdAsync(screenId);
    if (!node || (node as any).removed) return;
    const snap = await buildScreenSnapshotAsync(node);
    saveScreenBaseline(node, snap, true);
    const state = loadGlobalTagState();
    state.pendingItems = state.pendingItems.filter((item) => item.screenId !== screenId);
    saveGlobalTagState(state);
    const sName = node.name || '该画板';
    figma.notify(`已将「${sName}」设为新起点`);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      state,
      toastMessage: `已将「${sName}」设为新起点`,
    });
    return;
  }

  if (msg.type === 'TOGGLE_FOLLOWUP_COMPLETED') {
    const state = loadGlobalTagState();
    const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
    if (!followItem) return;

    const nextCompleted = Boolean(msg.completed);
    const nowMs = Date.now();
    followItem.completed = nextCompleted;
    followItem.completedAt = nextCompleted ? nowMs : undefined;

    const logItem = state.logItems.find((l) => l.id === msg.itemId);
    if (logItem) {
      logItem.completed = nextCompleted;
      logItem.completedAt = nextCompleted ? nowMs : undefined;
    }

    if (nextCompleted) {
      await setNodeAnnotationSafe(followItem.targetNodeId, null);
      figma.notify('已标记完成，并自动撤除画布上的对应备注');
    } else {
      const restoredLabel = formatAnnotationLabel(followItem.timestamp, followItem.description);
      await setNodeAnnotationSafe(followItem.targetNodeId, restoredLabel);
      figma.notify('已恢复为待跟进，并重新挂回画布备注');
    }

    saveGlobalTagState(state);
    figma.ui.postMessage({ type: 'STATE_UPDATED', state });
    return;
  }

  if (msg.type === 'EDIT_FOLLOWUP_DESC') {
    const state = loadGlobalTagState();
    const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
    const newDesc = String(msg.description || '').trim();
    if (!followItem || !newDesc) return;

    const prevDesc = followItem.description;
    followItem.description = newDesc;

    const logItem = state.logItems.find((l) => l.id === msg.itemId);
    if (logItem) {
      logItem.description = newDesc;
    }

    if (!followItem.completed) {
      const updatedLabel = formatAnnotationLabel(followItem.timestamp, newDesc);
      await setNodeAnnotationSafe(followItem.targetNodeId, updatedLabel);
    }

    saveGlobalTagState(state);
    const nextMem = learnFromUserPhrase(loadUserPhraseMemory(), newDesc, prevDesc);
    saveUserPhraseMemory(nextMem);
    figma.ui.postMessage({ type: 'STATE_UPDATED', state, phraseMemory: nextMem });
    return;
  }
};
