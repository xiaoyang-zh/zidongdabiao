import {
  BASELINE_PLUGIN_DATA_KEY,
  LEGACY_BASELINE_KEYS,
  PAGE_STATE_PLUGIN_DATA_KEY,
  LEGACY_PAGE_STATE_KEYS,
  FILTER_RULES_PLUGIN_DATA_KEY,
  USER_PHRASE_MEMORY_KEY,
  SYNC_CHANNEL_PLUGIN_DATA_KEY,
  SHARED_COLLAB_NAMESPACE,
  SHARED_COLLAB_FEED_KEY,
  SHARED_COLLAB_CHANNEL_KEY,
  FrontendSyncPayload,
  DesignerSyncPayload,
  applyFrontendSyncPayloadToState,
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
  parseDisplayTimestampMs,
  formatAnnotationLabel,
  extractCleanDescriptionFromAnnotation,
  parsePluginCanvasAnnotation,
  mergeAnnotationDescriptions,
  isComponentLibraryScreen,
  getItemIgnoreSignature,
  isBlockedByKeyword,
  isMatchedByCustomRules,
  CustomFilterRule,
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
let isUiTabHidden = false;
let isTimerThrottled = false;
let lastRealYieldEndMs = Date.now();
let pendingYieldResolvers: Array<() => void> = [];
let savedWindowSize = { width: FULL_WIDTH, height: FULL_HEIGHT };

function flushPendingYields() {
  if (pendingYieldResolvers.length === 0) return;
  const list = pendingYieldResolvers;
  pendingYieldResolvers = [];
  for (const r of list) {
    try {
      r();
    } catch (_e) {}
  }
}

/**
 * 专门用于前台交互动画帧让出（如刚开始分析、首次打开插件、加载重型页面前后），
 * 确保 Figma 主线程和插件 UI 有充足时间完成首帧绘制与输入事件响应。
 */
async function yieldForUiPaint(ms: number = 24): Promise<void> {
  if (isUiTabHidden) {
    await Promise.resolve();
    return;
  }
  await new Promise<void>((resolve) => {
    setTimeout(() => {
      lastRealYieldEndMs = Date.now();
      resolve();
    }, ms);
  });
}

/**
 * 智能让出调度器：
 * 1. 前台可见（!isUiTabHidden）时，每满 10ms CPU 计算强制通过 setTimeout(16ms) 让出完整一帧给 Figma 事件循环，确保画布平移缩放、点选图层以及「暂停/停止」按钮全程流畅可操作，绝不被微任务或 Ping/Pong 抢回主线程；
 * 2. 仅当明确切换到后台标签页（isUiTabHidden === true）时，启用后台全速微任务/Worker 调度，避免后台标签页被 Chromium 定时器冻结。
 */
async function yieldToHost(): Promise<void> {
  if (isUiTabHidden) {
    if (isTimerThrottled) {
      await Promise.resolve();
      return;
    }
    const waitStartMs = Date.now();
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        if (Date.now() - waitStartMs > 45) {
          isTimerThrottled = true;
        }
        lastRealYieldEndMs = Date.now();
        resolve();
      };
      pendingYieldResolvers.push(done);
      try {
        figma.ui.postMessage({ type: '__YIELD_PING__' });
      } catch (_e) {}
      setTimeout(done, 4);
    });
    return;
  }

  const now = Date.now();
  if (now - lastRealYieldEndMs < 10) {
    return;
  }

  await new Promise<void>((resolve) => {
    setTimeout(() => {
      lastRealYieldEndMs = Date.now();
      resolve();
    }, 16);
  });
}

async function checkPauseOrCancel(): Promise<boolean> {
  while (isAnalysisPaused && !isAnalysisCancelled) {
    await new Promise<void>((r) => {
      pendingYieldResolvers.push(r);
      setTimeout(r, 80);
    });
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
          customRules: Array.isArray(parsed.customRules) ? parsed.customRules : [],
        };
      }
    }
  } catch (_e) {}
  return {
    ...DEFAULT_FILTER_RULES,
    blockedKeywords: [...DEFAULT_FILTER_RULES.blockedKeywords],
    customRules: [],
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

/**
 * 获取或生成当前 Figma 文件的唯一协同频道 ID（写入 figma.root.pluginData，前端开发在只读模式下也能直接读取到同一频道号）
 */
function ensureSyncChannelId(): string {
  try {
    const existingShared = (
      figma.root.getSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_CHANNEL_KEY) || ''
    ).trim();
    if (existingShared && existingShared.length >= 8) {
      return existingShared;
    }
    const existing = (figma.root.getPluginData(SYNC_CHANNEL_PLUGIN_DATA_KEY) || '').trim();
    if (existing && existing.length >= 8) {
      try {
        figma.root.setSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_CHANNEL_KEY, existing);
      } catch (_e) {}
      return existing;
    }
  } catch (_e) {}

  const rootName = String(figma.root.name || 'figma').replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '');
  let hash = 2166136261;
  const seedStr = `${rootName}_${figma.root.children.map((p) => p.id).join('_')}`;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const deterministicHex = (hash >>> 0).toString(16).padStart(8, '0');
  const channelId = `qxj_dabiao_v2_${deterministicHex}`;
  try {
    figma.root.setPluginData(SYNC_CHANNEL_PLUGIN_DATA_KEY, channelId);
    figma.root.setSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_CHANNEL_KEY, channelId);
  } catch (_e) {}
  return channelId;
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

  if (
    isMatchedByCustomRules(
      {
        nodeName: item.targetNodeName,
        moduleName: item.moduleName,
        screenName: item.screenName,
        category: item.category,
        description: item.description,
        deltaPx: item.deltaPx,
      },
      rules.customRules
    )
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
  let hasCustomAreaSelection = false;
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
        hasCustomAreaSelection = Boolean(parsed.hasCustomAreaSelection);
      }
      if (!lastAnalysisSummary && parsed.lastAnalysisSummary) {
        lastAnalysisSummary = parsed.lastAnalysisSummary;
      }

      if (Array.isArray(parsed.followUpItems)) {
        for (const item of parsed.followUpItems) {
          if (item && item.id && !mergedFollowUpMap.has(item.id)) {
            item.timestamp = formatShortTimestamp(item.timestamp);
            item.createdAt = parseDisplayTimestampMs(item.timestamp, item.createdAt);
            if (/^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(String(item.targetNodeName || '').trim())) {
              item.targetNodeName = '组件元素';
            }
            mergedFollowUpMap.set(item.id, item);
          }
        }
      }

      if (Array.isArray(parsed.logItems)) {
        for (const item of parsed.logItems) {
          if (item && item.id && item.completed && !mergedLogMap.has(item.id)) {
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
    hasCustomAreaSelection,
    lastAnalysisSummary,
    ignoredSignatures: Array.from(ignoredSigSet).slice(-2000),
  };
}

function writeSharedCollabFeed(state: PageTagState): void {
  try {
    const feedJson = JSON.stringify({
      updatedAt: Date.now(),
      followUpItems: state.followUpItems || [],
      logItems: state.logItems || [],
    });
    const CHUNK_SIZE = 24000;
    if (feedJson.length <= CHUNK_SIZE) {
      figma.root.setSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_FEED_KEY, feedJson);
      figma.root.setSharedPluginData(
        SHARED_COLLAB_NAMESPACE,
        `${SHARED_COLLAB_FEED_KEY}_chunks`,
        ''
      );
    } else {
      const totalChunks = Math.ceil(feedJson.length / CHUNK_SIZE);
      figma.root.setSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_FEED_KEY, '');
      figma.root.setSharedPluginData(
        SHARED_COLLAB_NAMESPACE,
        `${SHARED_COLLAB_FEED_KEY}_chunks`,
        String(totalChunks)
      );
      for (let i = 0; i < totalChunks; i++) {
        figma.root.setSharedPluginData(
          SHARED_COLLAB_NAMESPACE,
          `${SHARED_COLLAB_FEED_KEY}_${i}`,
          feedJson.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
        );
      }
    }
  } catch (_err) {}
}

function syncCompletedItemToLogs(state: PageTagState, followItem: FollowUpItem): void {
  if (!state || !followItem || !followItem.id) return;
  if (followItem.completed) {
    const idx = state.logItems.findIndex((l) => l.id === followItem.id);
    const entry: LogItem = {
      id: followItem.id,
      targetNodeId: followItem.targetNodeId,
      targetNodeName: followItem.targetNodeName,
      screenId: followItem.screenId,
      screenName: followItem.screenName,
      pageName: followItem.pageName,
      moduleId: followItem.moduleId,
      moduleName: followItem.moduleName,
      category: followItem.category,
      description: followItem.description,
      timestamp: followItem.timestamp,
      createdAt: followItem.createdAt,
      completed: true,
      completedAt: followItem.completedAt || Date.now(),
      devCompleted: followItem.devCompleted,
      devCompletedAt: followItem.devCompletedAt,
    };
    if (idx !== -1) {
      state.logItems[idx] = entry;
    } else {
      state.logItems.unshift(entry);
    }
  } else {
    state.logItems = state.logItems.filter((l) => l.id !== followItem.id);
  }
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
  // 同步写入跨插件共享区（供不同 pluginId 的前端开发端直接从 Figma 文件读取）
  writeSharedCollabFeed(state);
}

/**
 * 将画板基准统一存放在所属 PageNode（兜底 figma.root），绝不直接向 COMPONENT / COMPONENT_SET 等节点写入 pluginData，
 * 避免在组件库文件中扫描分析时触发全量组件“待发布变更 (changes)”提示。
 */
function getBaselinePageHolder(screenNode: BaseNode): BaseNode {
  return findOwningPage(screenNode) || figma.root;
}

function getScopedBaselineKey(baseKey: string, screenId: string): string {
  return `${baseKey}::${screenId}`;
}

/**
 * 读取画板基准（优先读取页面级只读存储区，兼容回退历史节点级存储，只读不写回组件节点）
 */
function loadScreenBaseline(screenNode: BaseNode): ScreenBaselineData | null {
  const holder = getBaselinePageHolder(screenNode);
  const readHolders: BaseNode[] = holder === figma.root ? [figma.root] : [holder, figma.root];

  for (const key of LEGACY_BASELINE_KEYS) {
    const scopedKey = getScopedBaselineKey(key, screenNode.id);
    for (const h of readHolders) {
      const fullJson = readPluginDataByKey(h, scopedKey);
      if (!fullJson) continue;
      try {
        const parsed = JSON.parse(fullJson);
        if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
          return parsed as ScreenBaselineData;
        }
      } catch (_err) {}
    }
  }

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
 * 读取画板上保存的所有历史版本基准候选（只读排查页面级存储，缺失时只读回溯旧节点级备份）
 */
function loadAllScreenBaselineCandidates(
  screenNode: BaseNode
): Array<{ key: string; baseline: ScreenBaselineData }> {
  const candidates: Array<{ key: string; baseline: ScreenBaselineData }> = [];
  const holder = getBaselinePageHolder(screenNode);
  const readHolders: BaseNode[] = holder === figma.root ? [figma.root] : [holder, figma.root];

  for (const key of LEGACY_BASELINE_KEYS) {
    const scopedKey = getScopedBaselineKey(key, screenNode.id);
    for (const h of readHolders) {
      const fullJson = readPluginDataByKey(h, scopedKey);
      if (!fullJson) continue;
      try {
        const parsed = JSON.parse(fullJson);
        if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
          candidates.push({ key, baseline: parsed as ScreenBaselineData });
          if (key === BASELINE_PLUGIN_DATA_KEY) {
            return candidates;
          }
        }
      } catch (_err) {}
    }
  }

  for (const key of LEGACY_BASELINE_KEYS) {
    const fullJson = readPluginDataByKey(screenNode, key);
    if (!fullJson) continue;
    try {
      const parsed = JSON.parse(fullJson);
      if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
        candidates.push({ key, baseline: parsed as ScreenBaselineData });
        if (key === BASELINE_PLUGIN_DATA_KEY) {
          return candidates;
        }
      }
    } catch (_err) {}
  }
  return candidates;
}

/**
 * 存储画板基准到所属 PageNode（绝不修改 COMPONENT 自身属性，避免触发团队组件库全量更新）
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
    const holder = getBaselinePageHolder(screenNode);
    const primaryKey = getScopedBaselineKey(BASELINE_PLUGIN_DATA_KEY, screenNode.id);

    if (json.length <= CHUNK_SIZE) {
      holder.setPluginData(primaryKey, json);
      holder.setPluginData(`${primaryKey}_chunks`, '');
    } else {
      const totalChunks = Math.ceil(json.length / CHUNK_SIZE);
      holder.setPluginData(primaryKey, '');
      holder.setPluginData(`${primaryKey}_chunks`, String(totalChunks));
      for (let i = 0; i < totalChunks; i++) {
        holder.setPluginData(
          `${primaryKey}_${i}`,
          json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
        );
      }
    }

    if (purgeLegacyKeys) {
      for (const k of LEGACY_BASELINE_KEYS) {
        if (k === BASELINE_PLUGIN_DATA_KEY) continue;
        const oldScoped = getScopedBaselineKey(k, screenNode.id);
        try {
          holder.setPluginData(oldScoped, '');
          holder.setPluginData(`${oldScoped}_chunks`, '');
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
const VERIFY_ANNOTATION_CATEGORY_LABEL = '前端已改_待验收';
let cachedDevModifyCategoryId: string | undefined;
let cachedVerifyCategoryId: string | undefined;

interface UndoCanvasSnapshot {
  nodeId: string;
  hadAnnotation: boolean;
  prevAnnotations: any[];
}

interface PluginUndoRecord {
  undoId: string;
  description: string;
  prevStateJson: string;
  canvasSnapshots: UndoCanvasSnapshot[];
}

const pluginUndoStack: PluginUndoRecord[] = [];

async function captureCanvasAnnotations(nodeIds: string[]): Promise<UndoCanvasSnapshot[]> {
  const res: UndoCanvasSnapshot[] = [];
  const seen = new Set<string>();
  for (const nid of nodeIds) {
    if (!nid || seen.has(nid)) continue;
    seen.add(nid);
    try {
      const node = await figma.getNodeByIdAsync(nid);
      if (!node || (node as any).removed) continue;
      let target: any = node;
      while (target && target.type !== 'PAGE' && target.type !== 'DOCUMENT') {
        if ('annotations' in target) break;
        target = target.parent;
      }
      if (!target || !('annotations' in target)) continue;
      const rawAnns = Array.isArray(target.annotations)
        ? target.annotations.map((a: any) => ({
            label: a.label,
            labelMarkdown: a.labelMarkdown,
            categoryId: a.categoryId,
            properties: Array.isArray(a.properties)
              ? a.properties.map((p: any) => ({ type: p.type }))
              : undefined,
          }))
        : [];
      res.push({
        nodeId: target.id,
        hadAnnotation: rawAnns.length > 0,
        prevAnnotations: rawAnns,
      });
    } catch (_e) {}
  }
  return res;
}

function pushPluginUndoRecord(
  description: string,
  prevState: PageTagState,
  canvasSnapshots: UndoCanvasSnapshot[]
): { undoId: string; message: string } {
  const undoId = `UNDO_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  pluginUndoStack.push({
    undoId,
    description,
    prevStateJson: JSON.stringify(prevState),
    canvasSnapshots,
  });
  if (pluginUndoStack.length > 15) {
    pluginUndoStack.shift();
  }
  return { undoId, message: description };
}

function buildDesignerSyncPayload(state: PageTagState, channelId: string): DesignerSyncPayload {
  return {
    v: 2,
    role: 'designer',
    channelId,
    sentAt: Date.now(),
    items: (state.followUpItems || []).map((i) => ({
      id: i.id,
      completed: Boolean(i.completed),
      devCompleted: Boolean(i.devCompleted),
      rejectReason: i.rejectReason,
      rejectedAt: i.rejectedAt,
    })),
    followUpItems: state.followUpItems || [],
    logItems: (state.logItems || []).slice(0, 40),
  };
}

/**
 * 获取或自动创建指定阶段的 Figma 原生备注分类（待改: 红色；待验收: 紫色）
 */
async function resolveAnnotationCategoryIdByStage(
  stage: 'todo' | 'verify' = 'todo'
): Promise<string | undefined> {
  const targetLabel =
    stage === 'verify' ? VERIFY_ANNOTATION_CATEGORY_LABEL : TARGET_ANNOTATION_CATEGORY_LABEL;
  const cached = stage === 'verify' ? cachedVerifyCategoryId : cachedDevModifyCategoryId;
  if (cached) return cached;

  try {
    const annsApi = (figma as any).annotations;
    if (!annsApi || typeof annsApi.getAnnotationCategoriesAsync !== 'function') {
      return cached;
    }
    const categories = await annsApi.getAnnotationCategoriesAsync();
    if (Array.isArray(categories)) {
      const exact = categories.find(
        (c: any) => c && typeof c.label === 'string' && c.label.trim() === targetLabel
      );
      if (exact && exact.id) {
        if (stage === 'verify') cachedVerifyCategoryId = exact.id;
        else cachedDevModifyCategoryId = exact.id;
        return exact.id;
      }
      const fuzzy = categories.find((c: any) => {
        if (!c || typeof c.label !== 'string') return false;
        if (stage === 'verify') return c.label.includes('待验收');
        return c.label.includes('开发') && c.label.includes('待修改');
      });
      if (fuzzy && fuzzy.id) {
        if (stage === 'verify') cachedVerifyCategoryId = fuzzy.id;
        else cachedDevModifyCategoryId = fuzzy.id;
        return fuzzy.id;
      }
    }
    if (typeof annsApi.addAnnotationCategoryAsync === 'function') {
      const created = await annsApi.addAnnotationCategoryAsync({
        label: targetLabel,
        color: stage === 'verify' ? 'violet' : 'red',
      });
      if (created && created.id) {
        if (stage === 'verify') cachedVerifyCategoryId = created.id;
        else cachedDevModifyCategoryId = created.id;
        return created.id;
      }
    }
  } catch (_err) {}
  return stage === 'verify' ? cachedVerifyCategoryId : cachedDevModifyCategoryId;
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

function findAnnotationHostNode(node: BaseNode | null): any {
  let target: any = node;
  while (target && target.type !== 'PAGE' && target.type !== 'DOCUMENT') {
    if ('annotations' in target) {
      return target;
    }
    target = target.parent;
  }
  return null;
}

async function resolveAnnotationTargetNode(nodeId: string): Promise<any> {
  try {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node || (node as any).removed) return null;
    return findAnnotationHostNode(node);
  } catch (_e) {
    return null;
  }
}

async function setNodeAnnotationSafe(
  nodeId: string,
  labelText: string | null,
  explicitPropertyTypes?: string[],
  categoryHint?: string,
  annotationStage: 'todo' | 'verify' = 'todo'
): Promise<boolean> {
  const target = await resolveAnnotationTargetNode(nodeId);
  if (!target || !('annotations' in target)) {
    return false;
  }

  try {
    if (labelText === null || labelText.trim() === '') {
      target.annotations = [];
      return true;
    }

    let existingFallbackCategoryId: string | undefined;
    try {
      const prevAnns = target.annotations;
      if (Array.isArray(prevAnns) && prevAnns.length > 0 && typeof prevAnns[0]?.categoryId === 'string') {
        existingFallbackCategoryId = prevAnns[0].categoryId;
      }
    } catch (_e) {}

    const categoryId =
      (await resolveAnnotationCategoryIdByStage(annotationStage)) || existingFallbackCategoryId;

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

function notifyShort(message: string, timeoutMs: number = 1200): void {
  const text = String(message || '').trim();
  if (!text) return;
  try {
    figma['notify'](text, { timeout: timeoutMs });
  } catch (_e) {}
}

function isNodeChainVisible(node: BaseNode | null): boolean {
  let curr: BaseNode | null = node;
  while (curr && curr.type !== 'PAGE' && curr.type !== 'DOCUMENT') {
    if ('visible' in curr && (curr as any).visible === false) {
      return false;
    }
    curr = curr.parent;
  }
  return true;
}

function trySelectNearestAncestor(startNode: BaseNode | null): SceneNode | null {
  let curr: BaseNode | null = startNode;
  while (curr && curr.type !== 'PAGE' && curr.type !== 'DOCUMENT') {
    if ('visible' in curr) {
      try {
        figma.currentPage.selection = [curr as SceneNode];
        return curr as SceneNode;
      } catch (_selErr) {}
    }
    curr = curr.parent;
  }
  return null;
}

async function resolveVisibleNodeCandidate(
  rawId: string
): Promise<{ node: SceneNode; visible: boolean } | null> {
  if (!rawId) return null;
  try {
    const node = await figma.getNodeByIdAsync(rawId);
    if (!node || (node as any).removed || !('visible' in node)) return null;
    return { node: node as SceneNode, visible: isNodeChainVisible(node) };
  } catch (_e) {
    return null;
  }
}

async function locateCanvasNodeSafe(primaryId: string, fallbackIds: string[] = []): Promise<void> {
  const uniqueIds: string[] = [];
  for (const id of [primaryId, ...fallbackIds]) {
    const clean = String(id || '').trim();
    if (clean && uniqueIds.indexOf(clean) === -1) uniqueIds.push(clean);
  }
  if (uniqueIds.length === 0) return;

  let chosen: { node: SceneNode; visible: boolean } | null = null;
  let usedFallback = false;

  const primary = await resolveVisibleNodeCandidate(uniqueIds[0]);
  if (primary && primary.visible) {
    chosen = primary;
  } else {
    for (let i = 1; i < uniqueIds.length; i++) {
      const fb = await resolveVisibleNodeCandidate(uniqueIds[i]);
      if (fb && fb.visible) {
        chosen = fb;
        usedFallback = true;
        break;
      }
    }
    if (!chosen && primary) {
      let curr: BaseNode | null = primary.node.parent;
      while (curr && curr.type !== 'PAGE' && curr.type !== 'DOCUMENT') {
        if ('visible' in curr && isNodeChainVisible(curr)) {
          chosen = { node: curr as SceneNode, visible: true };
          usedFallback = true;
          break;
        }
        curr = curr.parent;
      }
    }
  }

  if (!chosen) {
    notifyShort('该图层在画布中已被删除');
    return;
  }

  try {
    const owningPage = findOwningPage(chosen.node);
    if (owningPage && owningPage.id !== figma.currentPage.id) {
      await figma.setCurrentPageAsync(owningPage);
    }
    const selectedNode = trySelectNearestAncestor(chosen.node);
    const zoomTarget = selectedNode || chosen.node;
    figma.viewport.scrollAndZoomIntoView([zoomTarget]);
    if (usedFallback) {
      notifyShort('原图层已隐藏或移除，已定位到所属区域');
    }
  } catch (_e) {
    notifyShort('无法定位该图层，可能已被删除');
  }
}

const loadedPageSectionsCache = new Map<string, AreaPageGroup['sections']>();

function buildQuickAreaCatalog(): {
  pages: AreaPageGroup[];
  currentPageScreenIds: string[];
  selectionScreens: Array<{ id: string; name: string }>;
} {
  const pages: AreaPageGroup[] = [];
  let currentPageScreenIds: string[] = [];

  for (const page of figma.root.children) {
    if (page.id === figma.currentPage.id) {
      let sections: AreaPageGroup['sections'] = [];
      try {
        sections = extractSectionsForPage(page).sections;
        loadedPageSectionsCache.set(page.id, sections);
      } catch (_e) {}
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
    } else if (loadedPageSectionsCache.has(page.id)) {
      pages.push({
        id: page.id,
        name: page.name,
        isLoaded: true,
        sections: loadedPageSectionsCache.get(page.id) || [],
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

  let selScreens: Array<{ id: string; name: string }> = [];
  try {
    selScreens = resolveScreensFromSelection(figma.currentPage.selection).map((s) => ({
      id: s.id,
      name: s.name || '未命名画板',
    }));
  } catch (_e) {}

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

function findOwningModuleForNode(node: BaseNode, owningScreen: SceneNode | null): SceneNode | null {
  if (!owningScreen) return null;
  let curr: BaseNode | null = node;
  while (curr && curr.parent && curr.parent.id !== owningScreen.id) {
    curr = curr.parent;
  }
  if (curr && curr.id !== owningScreen.id && 'visible' in curr) {
    return curr as SceneNode;
  }
  return owningScreen;
}

async function buildPluginAnnotationCategoryStageMap(): Promise<Map<string, 'todo' | 'verify'>> {
  const stageMap = new Map<string, 'todo' | 'verify'>();
  try {
    const annsApi = (figma as any).annotations;
    if (!annsApi || typeof annsApi.getAnnotationCategoriesAsync !== 'function') {
      return stageMap;
    }
    const categories = await annsApi.getAnnotationCategoriesAsync();
    if (!Array.isArray(categories)) return stageMap;
    for (const c of categories) {
      if (!c || !c.id || typeof c.label !== 'string') continue;
      const lbl = c.label.trim();
      if (lbl === VERIFY_ANNOTATION_CATEGORY_LABEL || lbl.includes('待验收')) {
        stageMap.set(c.id, 'verify');
      } else if (lbl === TARGET_ANNOTATION_CATEGORY_LABEL || (lbl.includes('开发') && lbl.includes('待修改'))) {
        stageMap.set(c.id, 'todo');
      }
    }
  } catch (_e) {}
  return stageMap;
}

/**
 * 找回画布上仍挂着本插件标注但「跟进」列表缺失的记录（如旧版 1.2.0 打的标、跨版本升级或误清理记录）。
 * 仅遍历当前页及内存中已加载页面，分片让出主线程，避免大模型文件卡顿。
 */
async function recoverCanvasAnnotationsIntoState(
  state: PageTagState,
  recentlyCompletedGuardMs: number = 15000
): Promise<boolean> {
  const nowMs = Date.now();
  const catStageMap = await buildPluginAnnotationCategoryStageMap();

  const activeTargetIds = new Set<string>();
  const recentCompletedIds = new Set<string>();
  const completedByTargetId = new Map<string, FollowUpItem>();

  for (const item of state.followUpItems) {
    if (!item || !item.targetNodeId) continue;
    if (!item.completed) {
      activeTargetIds.add(item.targetNodeId);
      const host = await resolveAnnotationTargetNode(item.targetNodeId);
      if (host && host.id) {
        activeTargetIds.add(host.id);
      }
    } else {
      if (item.completedAt && nowMs - item.completedAt < recentlyCompletedGuardMs) {
        recentCompletedIds.add(item.targetNodeId);
      }
      if (!completedByTargetId.has(item.targetNodeId)) {
        completedByTargetId.set(item.targetNodeId, item);
      }
    }
  }

  let recoveredCount = 0;
  let scannedNodes = 0;

  for (const page of figma.root.children) {
    let pageChildren: readonly SceneNode[] = [];
    try {
      pageChildren = (page as any).children || [];
    } catch (_unloadedPageErr) {
      continue;
    }
    if (!Array.isArray(pageChildren) || pageChildren.length === 0) continue;

    const stack: SceneNode[] = [...pageChildren];
    while (stack.length > 0) {
      if (isAnalyzing) return recoveredCount > 0;
      const node = stack.pop()!;
      if (!node || (node as any).removed) continue;

      scannedNodes++;
      if (scannedNodes % 150 === 0) {
        await yieldToHost();
      }

      if ('annotations' in node) {
        try {
          const anns = (node as any).annotations;
          if (Array.isArray(anns) && anns.length > 0) {
            let matchedInfo: ReturnType<typeof parsePluginCanvasAnnotation> | null = null;
            for (const ann of anns) {
              const rawText = String(ann?.label || ann?.labelMarkdown || '').trim();
              if (!rawText) continue;
              const parsed = parsePluginCanvasAnnotation(rawText, ann?.categoryId, catStageMap);
              if (parsed.matched) {
                matchedInfo = parsed;
                break;
              }
            }

            if (
              matchedInfo &&
              matchedInfo.matched &&
              !activeTargetIds.has(node.id) &&
              !recentCompletedIds.has(node.id)
            ) {
              activeTargetIds.add(node.id);
              const existingCompleted = completedByTargetId.get(node.id);
              if (existingCompleted) {
                existingCompleted.completed = false;
                existingCompleted.completedAt = undefined;
                existingCompleted.devCompleted = matchedInfo.stage === 'verify';
                existingCompleted.description = matchedInfo.cleanDesc || existingCompleted.description;
                existingCompleted.timestamp = matchedInfo.timestamp || existingCompleted.timestamp;
                syncCompletedItemToLogs(state, existingCompleted);
                recoveredCount++;
              } else {
                const owningScreen = findOwningScreen(node);
                const owningModule = findOwningModuleForNode(node, owningScreen);
                const cleanTargetName = cleanNaturalLayerName(node) || '组件元素';
                const cleanModName = owningModule
                  ? cleanNaturalLayerName(owningModule) || owningModule.name || cleanTargetName
                  : cleanTargetName;
                const recId = `RECOVER_${node.id}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
                const parsedCreatedAt = parseDisplayTimestampMs(matchedInfo.timestamp, nowMs);
                state.followUpItems.unshift({
                  id: recId,
                  targetNodeId: node.id,
                  targetNodeName: cleanTargetName,
                  screenId: owningScreen ? owningScreen.id : page.id,
                  screenName: owningScreen ? owningScreen.name || '未命名画板' : page.name,
                  pageName: page.name,
                  moduleId: owningModule ? owningModule.id : node.id,
                  moduleName: cleanModName,
                  description: matchedInfo.cleanDesc,
                  timestamp: matchedInfo.timestamp,
                  createdAt: parsedCreatedAt,
                  completed: false,
                  devCompleted: matchedInfo.stage === 'verify',
                });
                recoveredCount++;
              }
            }
          }
        } catch (_annErr) {}
      }

      if ('children' in node && Array.isArray((node as any).children)) {
        const children = (node as any).children;
        for (let idx = children.length - 1; idx >= 0; idx--) {
          stack.push(children[idx]);
        }
      }
    }
  }

  return recoveredCount > 0;
}

/**
 * 任务七.2：当切换到【开发跟进】或点击刷新时，自动校验跟进列表中各条记录对应的画布节点备注是否仍存在；
 * 若已在 Figma 画布上手工删除了该备注，自动将该条跟进记录标记为已完成（打勾）。
 */
async function syncFollowUpWithCanvasAnnotations(state: PageTagState): Promise<boolean> {
  let changed = false;
  const nowMs = Date.now();
  let checkedCount = 0;

  for (const item of state.followUpItems) {
    if (item.completed) continue;
    checkedCount++;
    if (checkedCount % 12 === 0) {
      await yieldToHost();
    }
    const node = await figma.getNodeByIdAsync(item.targetNodeId);
    if (!node || (node as any).removed) {
      item.completed = true;
      item.completedAt = nowMs;
      syncCompletedItemToLogs(state, item);
      changed = true;
      continue;
    }

    const target = findAnnotationHostNode(node);
    if (target && 'annotations' in target) {
      if (target.id && item.targetNodeId !== target.id) {
        item.targetNodeId = target.id;
        changed = true;
      }
      const anns = target.annotations;
      const hasValidNote =
        Array.isArray(anns) &&
        anns.length > 0 &&
        anns.some((a: any) => String(a?.label || a?.labelMarkdown || '').trim() !== '');

      if (!hasValidNote) {
        item.completed = true;
        item.completedAt = nowMs;
        syncCompletedItemToLogs(state, item);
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
  // 1. 先让出 16ms 给插件窗口完成首帧显示，避免刚点开插件时画面卡顿
  await yieldForUiPaint(16);

  if (typeof (figma.currentPage as any).loadAsync === 'function') {
    try {
      await (figma.currentPage as any).loadAsync();
      await yieldForUiPaint(12);
    } catch (_e) {}
  }

  let state = loadGlobalTagState();
  const nowMs = Date.now();

  const cleanupRes = runAutoCleanupOnState(state, nowMs);
  state = cleanupRes.cleanedState;

  const catalog = buildQuickAreaCatalog();

  if (
    !state.hasCustomAreaSelection ||
    !state.lastSelectedScreenIds ||
    state.lastSelectedScreenIds.length === 0
  ) {
    state.lastSelectedScreenIds = catalog.currentPageScreenIds;
    state.hasCustomAreaSelection = false;
  }

  saveGlobalTagState(state);
  const filterRules = loadFilterRules();
  const phraseMemory = loadUserPhraseMemory();
  const syncChannelId = ensureSyncChannelId();

  // 2. 立即向 UI 发送初始状态并渲染界面，绝不阻塞等待画布节点逐个校验
  figma.ui.postMessage({
    type: 'INIT_READY',
    currentPageId: figma.currentPage.id,
    currentPageName: figma.currentPage.name,
    catalog,
    state,
    filterRules,
    phraseMemory,
    syncChannelId,
    designerSyncPayload: buildDesignerSyncPayload(state, syncChannelId),
    selectionSummary: getSelectionSummaryForMini(),
  });

  // 3. 将过期清理合入、画布现存标注校验与旧版丢失标注找回放到首屏渲染之后分片异步执行
  setTimeout(async () => {
    try {
      if (isAnalyzing) return;
      if (cleanupRes.expiredPendingItems.length > 0) {
        await mergePendingItemsIntoBaseline(cleanupRes.expiredPendingItems);
      }
      if (isAnalyzing) return;
      const latestState = loadGlobalTagState();
      const syncChanged = await syncFollowUpWithCanvasAnnotations(latestState);
      if (isAnalyzing) return;
      const recoverChanged = await recoverCanvasAnnotationsIntoState(latestState);
      if ((syncChanged || recoverChanged) && !isAnalyzing) {
        saveGlobalTagState(latestState);
        figma.ui.postMessage({
          type: 'STATE_UPDATED',
          state: latestState,
          designerSyncPayload: buildDesignerSyncPayload(latestState, syncChannelId),
        });
      }
    } catch (_e) {}
  }, 120);
}

let lastProgressPayload: any = null;

async function runBackgroundAnalysisOnScreenIds(
  targetScreenIds: string[],
  allowedSubtreeNodeIds?: Set<string>,
  fromMiniMode: boolean = false,
  scopePersistence: 'keep' | 'custom_area' = 'keep'
) {
  if (isAnalyzing) return;
  const uniqueIds = Array.from(new Set(targetScreenIds)).filter(Boolean);
  if (uniqueIds.length === 0) {
    notifyShort('请先选择至少一张画板');
    figma.ui.postMessage({
      type: 'TOAST_HINT',
      message: '请先选择至少一张画板',
    });
    return;
  }

  const analysisStartMs = Date.now();
  isAnalyzing = true;
  isAnalysisPaused = false;
  isAnalysisCancelled = false;
  lastRealYieldEndMs = Date.now();

  // 1. 第一时间向 UI 发送 ANALYSIS_STARTED 并立刻让出 28ms，让进度条卡片瞬间上屏，避免在 (0 / 528) 准备中假死
  lastProgressPayload = {
    type: 'ANALYSIS_PROGRESS',
    percent: 5,
    currentIndex: 1,
    totalScreens: uniqueIds.length,
    screenName: '准备中...',
  };

  figma.ui.postMessage({
    type: 'ANALYSIS_STARTED',
    totalScreens: uniqueIds.length,
  });

  await yieldForUiPaint(28);

  let state = loadGlobalTagState();
  const filterRules = loadFilterRules();
  const ignoredSet = new Set<string>(state.ignoredSignatures || []);

  if (scopePersistence === 'custom_area') {
    const currentPageIds = buildQuickAreaCatalog().currentPageScreenIds;
    const isExactCurrentPage =
      uniqueIds.length === currentPageIds.length &&
      uniqueIds.every((id) => currentPageIds.includes(id));
    state.lastSelectedScreenIds = uniqueIds;
    state.hasCustomAreaSelection = !isExactCurrentPage;
    saveGlobalTagState(state);
  }

  await yieldToHost();

  try {
    const allDiffs: RawElementDiff[] = [];
    const analyzedScreenIdSet = new Set<string>();
    const ensuredPageIds = new Set<string>();
    let newlyBaselinesCount = 0;
    let lastScreenMacroYieldMs = Date.now();
    let lastProgressPostMs = 0;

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
      if (owningPage && !ensuredPageIds.has(owningPage.id)) {
        ensuredPageIds.add(owningPage.id);
        if (typeof (owningPage as any).loadAsync === 'function') {
          try {
            await (owningPage as any).loadAsync();
            // 页面首次加载完底层图树后立即让出 24ms，释放主线程，彻底解决第一次进页面卡死 Figma 的问题
            await yieldForUiPaint(24);
          } catch (_e) {}
        }
      }
      const pageName = owningPage ? owningPage.name : figma.currentPage.name;
      const isCompLib = isComponentLibraryScreen(node, pageName);

      lastProgressPayload = {
        type: 'ANALYSIS_PROGRESS',
        percent: Math.max(5, basePercent),
        currentIndex: i + 1,
        totalScreens: uniqueIds.length,
        screenName: node.name || '未命名画板',
      };
      const nowScreenMs = Date.now();
      if (i === 0 || i === uniqueIds.length - 1 || nowScreenMs - lastProgressPostMs >= 45) {
        lastProgressPostMs = nowScreenMs;
        try {
          figma.ui.postMessage(lastProgressPayload);
        } catch (_e) {}
      }

      if (i === 0 || nowScreenMs - lastScreenMacroYieldMs >= 24) {
        await yieldToHost();
        lastScreenMacroYieldMs = Date.now();
      }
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
            lastProgressPayload = {
              type: 'ANALYSIS_PROGRESS',
              percent: Math.max(8, subProgress),
              currentIndex: i + 1,
              totalScreens: uniqueIds.length,
              screenName: node.name || '未命名画板',
            };
            const sliceNowMs = Date.now();
            if (sliceNowMs - lastProgressPostMs >= 45) {
              lastProgressPostMs = sliceNowMs;
              try {
                figma.ui.postMessage(lastProgressPayload);
              } catch (_e) {}
            }
          },
          checkPauseOrCancel,
          yieldToHost
        );

        const baselineCandidates = loadAllScreenBaselineCandidates(node);
        await yieldToHost();

        if (baselineCandidates.length === 0) {
          saveScreenBaseline(node, currentSnapshot, true);
          newlyBaselinesCount++;
          await yieldToHost();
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
        await yieldToHost();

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
          await yieldToHost();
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
      if (elapsed < 460 && !isUiTabHidden && !isTimerThrottled) {
        await new Promise((r) => setTimeout(r, 460 - elapsed));
      }
      figma.ui.resize(savedWindowSize.width, savedWindowSize.height);
    }

    if (isAnalysisCancelled) {
      const cancelHint =
        allDiffs.length > 0
          ? `已停止对比，保留已发现的 ${state.pendingItems.length} 处改动`
          : '已停止对比';
      notifyShort(cancelHint);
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
      finishHint = `已记录 ${newlyBaselinesCount} 张画板的当前状态，修改后点「刷新」即可查看变化`;
    } else if (allDiffs.length > 0) {
      finishHint = `对比完成，共 ${state.pendingItems.length} 处待打标改动`;
    } else {
      finishHint = '没有发现新改动';
    }

    notifyShort(finishHint);
    figma.ui.postMessage({
      type: 'ANALYSIS_FINISHED',
      state,
      hint: finishHint,
      diffsFoundCount: allDiffs.length,
      newlyBaselinesCount,
      autoExpandFromMini: fromMiniMode,
    });
  } catch (_err) {
    if (fromMiniMode) {
      figma.ui.resize(savedWindowSize.width, savedWindowSize.height);
    }
    figma.ui.postMessage({
      type: 'ANALYSIS_ERROR',
      message: '对比未完成，请重试',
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
      state.hasCustomAreaSelection &&
      state.lastSelectedScreenIds &&
      state.lastSelectedScreenIds.length > 0
        ? state.lastSelectedScreenIds
        : buildQuickAreaCatalog().currentPageScreenIds;
    if (fallbackIds.length === 0) {
      notifyShort('当前页面没有可对比的画板');
      return;
    }
    await runBackgroundAnalysisOnScreenIds(fallbackIds, undefined, true, 'keep');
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
    notifyShort('选中的图层不在画板内');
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
    notifyShort('请先勾选要打标的改动');
    return;
  }

  const state = loadGlobalTagState();
  const prevStateSnapshot: PageTagState = JSON.parse(JSON.stringify(state));
  await syncFollowUpWithCanvasAnnotations(state);

  const nowMs = Date.now();
  const nowFormatted = formatTimestampToMinute(nowMs);

  const targetGroups = new Map<string, PendingTagItem[]>();
  const affectedNodeIds: string[] = [];
  for (const item of itemsToSubmit) {
    let groupTargetId: string;
    if (forceModuleSummary) {
      groupTargetId = item.moduleId || item.targetNodeId;
    } else {
      const itemProps = resolveAnnotationPropertiesForTag([item]);
      groupTargetId =
        itemProps.length > 0 ? item.targetNodeId : item.moduleId || item.targetNodeId;
    }
    affectedNodeIds.push(groupTargetId, item.targetNodeId);
    const gKey = `${item.screenId}:::${groupTargetId}`;
    let list = targetGroups.get(gKey);
    if (!list) {
      list = [];
      targetGroups.set(gKey, list);
    }
    list.push(item);
  }
  const canvasSnapshots = await captureCanvasAnnotations(affectedNodeIds);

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

    let effectiveTargetId = finalTargetId;
    let effectiveTargetName = finalTargetName;
    const primaryHost = await resolveAnnotationTargetNode(finalTargetId);
    if (primaryHost && primaryHost.id) {
      effectiveTargetId = primaryHost.id;
      effectiveTargetName = cleanNaturalLayerName(primaryHost) || finalTargetName;
    } else if (finalTargetId !== first.targetNodeId) {
      const fallbackHost = await resolveAnnotationTargetNode(first.targetNodeId);
      if (fallbackHost && fallbackHost.id) {
        effectiveTargetId = fallbackHost.id;
        effectiveTargetName = cleanNaturalLayerName(fallbackHost) || first.targetNodeName;
      }
    }

    const propTypes = resolveAnnotationPropertiesForTag(itemsInGroup);
    const rawNewDesc =
      itemsInGroup.length >= 2 || forceModuleSummary
        ? buildModuleSummaryDescription(effectiveTargetName, itemsInGroup)
        : first.description;

    // 任务七.1：检查该节点是否已有未完成的跟进记录且画布备注仍存在 -> 自动合并追加！
    const existingActiveFollowUpIdx = state.followUpItems.findIndex(
      (f) => !f.completed && f.targetNodeId === effectiveTargetId
    );
    const canvasStillHasNote =
      existingActiveFollowUpIdx !== -1
        ? await nodeStillHasAnnotationOnCanvas(effectiveTargetId)
        : false;

    if (existingActiveFollowUpIdx !== -1 && canvasStillHasNote) {
      const existingFollowUp = state.followUpItems[existingActiveFollowUpIdx];
      const mergedDesc = mergeAnnotationDescriptions(
        existingFollowUp.description,
        rawNewDesc,
        effectiveTargetName
      );
      const labelText = formatAnnotationLabel(nowFormatted, mergedDesc);

      const ok = await setNodeAnnotationSafe(
        effectiveTargetId,
        labelText,
        propTypes,
        itemsInGroup.length === 1 ? first.category : undefined
      );
      if (!ok && effectiveTargetId !== first.targetNodeId) {
        const fbHost = await resolveAnnotationTargetNode(first.targetNodeId);
        const fbOk = await setNodeAnnotationSafe(first.targetNodeId, labelText, propTypes);
        if (fbOk && fbHost && fbHost.id) {
          effectiveTargetId = fbHost.id;
          effectiveTargetName = cleanNaturalLayerName(fbHost) || first.targetNodeName;
        }
      }

      // 更新原跟进记录并移到最前（重新打标后重置前端待验收标记为待改）
      state.followUpItems.splice(existingActiveFollowUpIdx, 1);
      const updatedFollowUp: FollowUpItem = {
        ...existingFollowUp,
        targetNodeId: effectiveTargetId,
        targetNodeName: effectiveTargetName,
        description: mergedDesc,
        timestamp: nowFormatted,
        createdAt: nowMs,
        completed: false,
        devCompleted: false,
        devCompletedAt: undefined,
      };
      state.followUpItems.unshift(updatedFollowUp);
      syncCompletedItemToLogs(state, updatedFollowUp);
    } else {
      const labelText = formatAnnotationLabel(nowFormatted, rawNewDesc);
      const ok = await setNodeAnnotationSafe(
        effectiveTargetId,
        labelText,
        propTypes,
        itemsInGroup.length === 1 ? first.category : undefined
      );
      if (!ok && effectiveTargetId !== first.targetNodeId) {
        const fbHost = await resolveAnnotationTargetNode(first.targetNodeId);
        const fbOk = await setNodeAnnotationSafe(first.targetNodeId, labelText, propTypes);
        if (fbOk && fbHost && fbHost.id) {
          effectiveTargetId = fbHost.id;
          effectiveTargetName = cleanNaturalLayerName(fbHost) || first.targetNodeName;
        }
      }

      const recordId = `REC_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

      state.followUpItems = state.followUpItems.filter(
        (f) => f.targetNodeId !== effectiveTargetId || f.completed
      );

      const newFollowUp: FollowUpItem = {
        id: recordId,
        targetNodeId: effectiveTargetId,
        targetNodeName: effectiveTargetName,
        screenId: first.screenId,
        screenName: first.screenName,
        pageName: first.pageName,
        moduleId: first.moduleId || effectiveTargetId,
        moduleName: first.moduleName || effectiveTargetName,
        category: itemsInGroup.length === 1 ? first.category : undefined,
        description: rawNewDesc,
        timestamp: nowFormatted,
        createdAt: nowMs,
        completed: false,
      };

      state.followUpItems.unshift(newFollowUp);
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

  const doneToast = `已打标 ${itemsToSubmit.length} 处改动`;
  const undoAction = pushPluginUndoRecord(doneToast, prevStateSnapshot, canvasSnapshots);
  const channelId = ensureSyncChannelId();
  notifyShort(doneToast);
  figma.ui.postMessage({
    type: 'TAG_SUBMIT_SUCCESS',
    state,
    toastMessage: doneToast,
    undoAction,
    designerSyncPayload: buildDesignerSyncPayload(state, channelId),
  });

  // 异步将所有已打标项的最新状态并入各自画板基准
  await mergePendingItemsIntoBaseline(itemsToSubmit);
}

figma.on('selectionchange', () => {
  try {
    const selScreens = resolveScreensFromSelection(figma.currentPage.selection).map((s) => ({
      id: s.id,
      name: s.name || '未命名画板',
    }));
    figma.ui.postMessage({
      type: 'SELECTION_SCREENS_UPDATED',
      selectionScreens: selScreens,
      selectionSummary: getSelectionSummaryForMini(),
    });
  } catch (_e) {}
});

figma.on('currentpagechange', async () => {
  try {
    if (typeof (figma.currentPage as any).loadAsync === 'function') {
      await (figma.currentPage as any).loadAsync();
    }
    const catalog = buildQuickAreaCatalog();
    const state = loadGlobalTagState();
    if (!state.hasCustomAreaSelection) {
      state.lastSelectedScreenIds = catalog.currentPageScreenIds;
      saveGlobalTagState(state);
    }
    figma.ui.postMessage({
      type: 'CATALOG_UPDATED',
      currentPageId: figma.currentPage.id,
      currentPageName: figma.currentPage.name,
      catalog,
      state,
    });
  } catch (_e) {}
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
      loadedPageSectionsCache.set(pageId, sections);
      figma.ui.postMessage({
        type: 'PAGE_SECTIONS_LOADED',
        pageId,
        sections,
      });
    } catch (_err) {}
    return;
  }

  if (msg.type === 'PRELOAD_ALL_PAGES_SECTIONS') {
    for (const pageNode of figma.root.children) {
      if (isAnalyzing) break;
      if (loadedPageSectionsCache.has(pageNode.id)) continue;
      try {
        await yieldForUiPaint(16);
        if (isAnalyzing) break;
        if (typeof (pageNode as any).loadAsync === 'function') {
          await (pageNode as any).loadAsync();
          await yieldForUiPaint(16);
        }
        const { sections } = extractSectionsForPage(pageNode);
        loadedPageSectionsCache.set(pageNode.id, sections);
        figma.ui.postMessage({
          type: 'PAGE_SECTIONS_LOADED',
          pageId: pageNode.id,
          sections,
        });
      } catch (_err) {}
    }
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
    const syncChanged = await syncFollowUpWithCanvasAnnotations(state);
    const recoverChanged = await recoverCanvasAnnotationsIntoState(state);
    if (syncChanged || recoverChanged) {
      saveGlobalTagState(state);
      const channelId = ensureSyncChannelId();
      figma.ui.postMessage({
        type: 'STATE_UPDATED',
        state,
        designerSyncPayload: buildDesignerSyncPayload(state, channelId),
      });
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

  if (msg.type === '__YIELD_PONG__') {
    if (typeof msg.hidden === 'boolean') {
      isUiTabHidden = msg.hidden;
      if (!msg.hidden) {
        isTimerThrottled = false;
      }
    }
    flushPendingYields();
    return;
  }

  if (msg.type === 'UI_TAB_VISIBILITY_CHANGED') {
    isUiTabHidden = Boolean(msg.hidden);
    if (!isUiTabHidden) {
      isTimerThrottled = false;
    }
    flushPendingYields();
    return;
  }

  if (msg.type === 'UI_TAB_VISIBLE_PING') {
    isUiTabHidden = false;
    isTimerThrottled = false;
    flushPendingYields();
    if (isAnalyzing && lastProgressPayload) {
      try {
        figma.ui.postMessage({
          ...lastProgressPayload,
          paused: isAnalysisPaused,
        });
      } catch (_e) {}
    } else {
      const state = loadGlobalTagState();
      const catalog = buildQuickAreaCatalog();
      figma.ui.postMessage({
        type: 'CATALOG_UPDATED',
        currentPageId: figma.currentPage.id,
        currentPageName: figma.currentPage.name,
        catalog,
        state,
        isAnalyzing: false,
      });
    }
    return;
  }

  if (msg.type === 'ANALYZE_CURRENT_SELECTION') {
    const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
    if (selScreens.length === 0) {
      notifyShort('请先在画布中选中画板或图层');
      figma.ui.postMessage({
        type: 'TOAST_HINT',
        message: '请先在画布中选中画板或图层',
      });
      return;
    }
    const ids = selScreens.map((s) => s.id);
    // 临时对比当前画布选中项，绝不覆盖默认的「当前页全部画板」范围
    await runBackgroundAnalysisOnScreenIds(ids, undefined, false, 'keep');
    return;
  }

  if (msg.type === 'ANALYZE_SELECTED_SCREENS') {
    const screenIds: string[] = Array.isArray(msg.screenIds) ? msg.screenIds : [];
    await runBackgroundAnalysisOnScreenIds(screenIds, undefined, false, 'custom_area');
    return;
  }

  if (msg.type === 'REFRESH_LAST_AREA') {
    const state = loadGlobalTagState();
    const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
    const catalog = buildQuickAreaCatalog();
    let targetIds =
      selScreens.length > 0
        ? selScreens.map((s) => s.id)
        : state.hasCustomAreaSelection &&
          state.lastSelectedScreenIds &&
          state.lastSelectedScreenIds.length > 0
        ? state.lastSelectedScreenIds
        : catalog.currentPageScreenIds;
    if (targetIds.length === 0) {
      targetIds = catalog.currentPageScreenIds;
    }
    await runBackgroundAnalysisOnScreenIds(targetIds, undefined, false, 'keep');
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
    const fallbackNodeIds = Array.isArray(msg.fallbackNodeIds)
      ? msg.fallbackNodeIds.map((id: any) => String(id || '')).filter(Boolean)
      : [];
    await locateCanvasNodeSafe(nodeId, fallbackNodeIds);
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
    const prevStateSnapshot: PageTagState = JSON.parse(JSON.stringify(state));
    const idx = state.pendingItems.findIndex((i) => i.id === msg.itemId);
    if (idx !== -1) {
      const [ignoredItem] = state.pendingItems.splice(idx, 1);
      const sigs = new Set<string>(state.ignoredSignatures || []);
      sigs.add(getItemIgnoreSignature(ignoredItem));
      state.ignoredSignatures = Array.from(sigs).slice(-2000);
      saveGlobalTagState(state);
      const undoMsg = '已移除此条改动';
      const undoAction = pushPluginUndoRecord(undoMsg, prevStateSnapshot, []);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state, toastMessage: undoMsg, undoAction });
      await mergePendingItemsIntoBaseline([ignoredItem]);
    }
    return;
  }

  // 整组（大模块或分类）批量忽略
  if (msg.type === 'IGNORE_GROUP_ITEMS') {
    const itemIds: string[] = Array.isArray(msg.itemIds) ? msg.itemIds : [];
    const idSet = new Set(itemIds);
    const state = loadGlobalTagState();
    const prevStateSnapshot: PageTagState = JSON.parse(JSON.stringify(state));
    const toIgnore = state.pendingItems.filter((i) => idSet.has(i.id));
    if (toIgnore.length > 0) {
      state.pendingItems = state.pendingItems.filter((i) => !idSet.has(i.id));
      const sigs = new Set<string>(state.ignoredSignatures || []);
      for (const item of toIgnore) {
        sigs.add(getItemIgnoreSignature(item));
      }
      state.ignoredSignatures = Array.from(sigs).slice(-2000);
      saveGlobalTagState(state);
      const undoMsg = `已移除 ${toIgnore.length} 处改动`;
      const undoAction = pushPluginUndoRecord(undoMsg, prevStateSnapshot, []);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state, toastMessage: undoMsg, undoAction });
      await mergePendingItemsIntoBaseline(toIgnore);
    }
    return;
  }

  if (msg.type === 'CLEAR_PENDING_ITEMS') {
    const state = loadGlobalTagState();
    const prevStateSnapshot: PageTagState = JSON.parse(JSON.stringify(state));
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
      const undoMsg = `已清空 ${count} 处改动`;
      const undoAction = pushPluginUndoRecord(undoMsg, prevStateSnapshot, []);
      figma.ui.postMessage({ type: 'STATE_UPDATED', state, toastMessage: undoMsg, undoAction });
      notifyShort(`已清空 ${count} 处改动，后续从当前画面重新算起`);
      await mergePendingItemsIntoBaseline(toClear, true);
    }
    return;
  }

  if (msg.type === 'SAVE_SELECTED_SCOPE') {
    const screenIds: string[] = Array.isArray(msg.screenIds) ? msg.screenIds : [];
    const uniqueIds = Array.from(new Set(screenIds)).filter(Boolean);
    if (uniqueIds.length === 0) return;
    const state = loadGlobalTagState();
    const currentPageIds = buildQuickAreaCatalog().currentPageScreenIds;
    const isExactCurrentPage =
      uniqueIds.length === currentPageIds.length &&
      uniqueIds.every((id) => currentPageIds.includes(id));
    state.lastSelectedScreenIds = uniqueIds;
    state.hasCustomAreaSelection = !isExactCurrentPage;
    saveGlobalTagState(state);
    const toastMessage = `已确认范围（${uniqueIds.length} 张画板）`;
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      state,
      toastMessage,
    });
    return;
  }

  // 一键将所选区域画板当前状态「设为起点」（来自范围弹窗时优先按弹窗勾选的画板设为起点）
  if (msg.type === 'RESET_BASELINE_TO_CURRENT') {
    if (isAnalyzing) return;
    const state = loadGlobalTagState();
    const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
    const explicitIds = Array.isArray(msg.screenIds) ? msg.screenIds : [];
    let targetIds: string[] =
      msg.forceScreenIds && explicitIds.length > 0
        ? explicitIds
        : selScreens.length > 0
        ? selScreens.map((s) => s.id)
        : explicitIds.length > 0
        ? explicitIds
        : state.lastSelectedScreenIds || [];
    if (targetIds.length === 0) {
      const catalog = buildQuickAreaCatalog();
      targetIds = catalog.currentPageScreenIds;
    }
    const uniqueIds = Array.from(new Set(targetIds)).filter(Boolean);
    if (uniqueIds.length === 0) {
      notifyShort('请先选择要设为新起点的画板');
      return;
    }

    isAnalyzing = true;
    isAnalysisPaused = false;
    isAnalysisCancelled = false;
    figma.ui.postMessage({
      type: 'ANALYSIS_STARTED',
      totalScreens: uniqueIds.length,
    });

    try {
      let resetCount = 0;
      const resetIdSet = new Set<string>(uniqueIds);
      let lastYieldMs = Date.now();
      let lastProgressPostMs = 0;

      await yieldForUiPaint(24);

      for (let i = 0; i < uniqueIds.length; i++) {
        if (await checkPauseOrCancel()) {
          break;
        }
        const sid = uniqueIds[i];
        const node = await figma.getNodeByIdAsync(sid);
        if (!node || (node as any).removed || (node as any).visible === false) continue;

        const pct = Math.max(5, Math.round(((i + 1) / uniqueIds.length) * 100));
        lastProgressPayload = {
          type: 'ANALYSIS_PROGRESS',
          percent: pct,
          currentIndex: i + 1,
          totalScreens: uniqueIds.length,
          screenName: node.name || '未命名画板',
        };
        const nowMs = Date.now();
        if (i === 0 || i === uniqueIds.length - 1 || nowMs - lastProgressPostMs >= 45) {
          lastProgressPostMs = nowMs;
          figma.ui.postMessage(lastProgressPayload);
        }

        if (i === 0 || nowMs - lastYieldMs >= 24) {
          await yieldToHost();
          lastYieldMs = Date.now();
        }
        if (await checkPauseOrCancel()) {
          break;
        }
        try {
          const snap = await buildScreenSnapshotAsync(
            node,
            undefined,
            checkPauseOrCancel,
            yieldToHost
          );
          saveScreenBaseline(node, snap, true);
          resetCount++;
          await yieldToHost();
        } catch (err: any) {
          if (err && err.message === 'ANALYSIS_CANCELLED') {
            break;
          }
        }
      }

      if (isAnalysisCancelled) {
        saveGlobalTagState(state);
        const cancelHint = `已停止操作（已记录 ${resetCount} 张画板）`;
        notifyShort(cancelHint);
        figma.ui.postMessage({
          type: 'ANALYSIS_CANCELLED',
          state,
          hint: cancelHint,
        });
        return;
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

      const hint = `已将 ${resetCount} 张画板设为新起点，后续修改点「刷新」即可查看变化`;
      notifyShort(hint);
      figma.ui.postMessage({
        type: 'ANALYSIS_FINISHED',
        state,
        hint,
        diffsFoundCount: 0,
        newlyBaselinesCount: resetCount,
      });
    } catch (_e) {
      figma.ui.postMessage({
        type: 'ANALYSIS_ERROR',
        message: '操作未完成，请重试',
      });
    } finally {
      isAnalyzing = false;
      isAnalysisPaused = false;
      isAnalysisCancelled = false;
    }
    return;
  }

  // 更新过滤规则配置
  if (msg.type === 'UPDATE_FILTER_RULES') {
    const currentRules = loadFilterRules();
    const incoming = msg.filterRules || {};
    const nextCustomRules: CustomFilterRule[] = Array.isArray(incoming.customRules)
      ? incoming.customRules.filter((r: any) => r && typeof r.label === 'string')
      : currentRules.customRules || [];
    const nextRules: FilterRulesConfig = {
      ...currentRules,
      ...incoming,
      blockedKeywords: Array.isArray(incoming.blockedKeywords)
        ? incoming.blockedKeywords.map((k: any) => String(k || '').trim()).filter(Boolean)
        : currentRules.blockedKeywords,
      customRules: nextCustomRules,
    };
    saveFilterRules(nextRules);

    const state = loadGlobalTagState();
    const ignoredSet = new Set<string>(state.ignoredSignatures || []);
    const removedByNewRule = state.pendingItems.filter(
      (item) => !isPendingItemAllowedByFilterRules(item, nextRules, ignoredSet)
    );
    state.pendingItems = state.pendingItems.filter((item) =>
      isPendingItemAllowedByFilterRules(item, nextRules, ignoredSet)
    );
    saveGlobalTagState(state);

    const savedMsg =
      removedByNewRule.length > 0
        ? `过滤设置已保存，已自动过滤 ${removedByNewRule.length} 处改动`
        : '过滤设置已保存';
    figma.ui.postMessage({
      type: 'FILTER_RULES_UPDATED',
      filterRules: nextRules,
      state,
      toastMessage: savedMsg,
    });
    notifyShort(savedMsg);
    if (removedByNewRule.length > 0) {
      await mergePendingItemsIntoBaseline(removedByNewRule);
    }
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

    const blockToast = `已屏蔽「${kw}」，可在过滤设置中恢复`;
    figma.ui.postMessage({
      type: 'FILTER_RULES_UPDATED',
      filterRules: rules,
      state,
      toastMessage: blockToast,
    });
    notifyShort(blockToast);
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
    try {
      const selection = figma.currentPage.selection;
      if (!selection || selection.length === 0) {
        notifyShort('请先在画布中选中带有备注的图层');
        figma.ui.postMessage({
          type: 'TOAST_HINT',
          message: '请先在画布中选中带有备注的图层',
        });
        return;
      }

      const annotatedNodes: SceneNode[] = [];
      const annotatedIdSet = new Set<string>();
      const visited = new Set<string>();
      const stack: SceneNode[] = [...selection];

      const hasNonEmptyAnnotation = (n: any): string => {
        try {
          const anns = n?.annotations;
          if (Array.isArray(anns) && anns.length > 0) {
            const rawNote = anns[0].label || anns[0].labelMarkdown || '';
            return String(rawNote).trim();
          }
        } catch (_e) {}
        return '';
      };

      while (stack.length > 0) {
        const node = stack.pop()!;
        if (!node || visited.has(node.id)) continue;
        visited.add(node.id);

        if (hasNonEmptyAnnotation(node) !== '' && !annotatedIdSet.has(node.id)) {
          annotatedIdSet.add(node.id);
          annotatedNodes.push(node);
        }

        if ('children' in node && Array.isArray((node as any).children)) {
          for (const child of (node as any).children) {
            stack.push(child);
          }
        }
      }

      // 若直接选中的内部子图层自身没挂备注，向上查找其所属组件/直接父容器是否挂了备注
      if (annotatedNodes.length === 0) {
        for (const selNode of selection) {
          let curr: BaseNode | null = selNode.parent;
          while (
            curr &&
            curr.type !== 'PAGE' &&
            curr.type !== 'DOCUMENT' &&
            curr.type !== 'SECTION'
          ) {
            if (hasNonEmptyAnnotation(curr) !== '' && !annotatedIdSet.has(curr.id)) {
              annotatedIdSet.add(curr.id);
              annotatedNodes.push(curr as SceneNode);
              break;
            }
            curr = curr.parent;
          }
        }
      }

      if (annotatedNodes.length === 0) {
        notifyShort('选中的图层还没有 Figma 备注，添加备注后再点「手动打标」');
        figma.ui.postMessage({
          type: 'TOAST_HINT',
          message: '选中的图层还没有 Figma 备注，添加备注后再点「手动打标」',
        });
        return;
      }

      const page = figma.currentPage;
      const state = loadGlobalTagState();
      let phraseMemory = loadUserPhraseMemory();
      const nowMs = Date.now();
      const nowFormatted = formatTimestampToMinute(nowMs);
      const updatedScreens = new Map<string, { screen: SceneNode; base: ScreenBaselineData }>();

      for (const node of annotatedNodes) {
        const rawNote = hasNonEmptyAnnotation(node);
        const cleanDesc = extractCleanDescriptionFromAnnotation(rawNote) || '手动打标备注';
        const cleanNodeName = cleanNaturalLayerName(node) || '组件元素';
        phraseMemory = learnFromUserPhrase(phraseMemory, cleanDesc);
        const formattedLabel = formatAnnotationLabel(nowFormatted, cleanDesc);

        await setNodeAnnotationSafe(node.id, formattedLabel);

        const owningScreen = findOwningScreen(node);
        const screenId = owningScreen ? owningScreen.id : page.id;
        const screenName = owningScreen ? owningScreen.name : page.name;

        if (owningScreen) {
          let cached = updatedScreens.get(owningScreen.id);
          if (!cached) {
            const existingBase = loadScreenBaseline(owningScreen);
            const base = existingBase || (await buildScreenSnapshotAsync(owningScreen));
            cached = { screen: owningScreen, base };
            updatedScreens.set(owningScreen.id, cached);
          }
          mergeSingleNodeIntoBaseline(cached.base, owningScreen, node, node.id);
        }

        state.pendingItems = state.pendingItems.filter((p) => p.targetNodeId !== node.id);

        const existingFollow = state.followUpItems.find(
          (f) => f.targetNodeId === node.id && !f.completed
        );
        if (existingFollow && existingFollow.description === cleanDesc) {
          existingFollow.timestamp = nowFormatted;
          existingFollow.targetNodeName = cleanNodeName;
          existingFollow.screenId = screenId;
          existingFollow.screenName = screenName;
          existingFollow.pageName = page.name;
          continue;
        }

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
      }

      for (const [, entry] of updatedScreens) {
        entry.base.updatedAt = nowMs;
        saveScreenBaseline(entry.screen, entry.base);
      }

      saveGlobalTagState(state);
      saveUserPhraseMemory(phraseMemory);
      const channelId = ensureSyncChannelId();
      const manualToast = `已将 ${annotatedNodes.length} 条备注收入「跟进」列表`;
      notifyShort(manualToast);
      figma.ui.postMessage({
        type: 'MANUAL_TAG_SUCCESS',
        state,
        phraseMemory,
        toastMessage: manualToast,
        designerSyncPayload: buildDesignerSyncPayload(state, channelId),
      });
    } catch (_err) {
      notifyShort('手动打标未完成，请重试');
      figma.ui.postMessage({
        type: 'TOAST_HINT',
        message: '手动打标未完成，请重试',
      });
    }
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
    const sName = node.name || '当前画板';
    notifyShort(`已将「${sName}」设为新起点`);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      state,
      toastMessage: `已将「${sName}」设为新起点`,
    });
    return;
  }

  if (msg.type === 'TOGGLE_FOLLOWUP_COMPLETED') {
    const state = loadGlobalTagState();
    const prevStateSnapshot: PageTagState = JSON.parse(JSON.stringify(state));
    const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
    if (!followItem) return;

    const canvasSnapshots = await captureCanvasAnnotations([followItem.targetNodeId]);
    const nextCompleted = Boolean(msg.completed);
    const nowMs = Date.now();
    followItem.completed = nextCompleted;
    followItem.completedAt = nextCompleted ? nowMs : undefined;
    if (nextCompleted) {
      followItem.rejectReason = undefined;
      followItem.rejectedAt = undefined;
    } else {
      followItem.devCompleted = false;
      followItem.devCompletedAt = undefined;
    }

    syncCompletedItemToLogs(state, followItem);

    if (nextCompleted) {
      await setNodeAnnotationSafe(followItem.targetNodeId, null);
    } else {
      const restoredLabel = formatAnnotationLabel(followItem.timestamp, followItem.description);
      await setNodeAnnotationSafe(followItem.targetNodeId, restoredLabel, undefined, undefined, 'todo');
    }

    saveGlobalTagState(state);
    const toastMessage = nextCompleted ? '验收通过，画布备注已移除' : '已恢复为待改，画布备注已挂回';
    const undoAction = pushPluginUndoRecord(toastMessage, prevStateSnapshot, canvasSnapshots);
    const channelId = ensureSyncChannelId();
    notifyShort(toastMessage);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      state,
      toastMessage,
      undoAction,
      designerSyncPayload: buildDesignerSyncPayload(state, channelId),
    });
    return;
  }

  // 一键批量验收通过（批量消掉画布备注）
  if (msg.type === 'BATCH_COMPLETE_FOLLOWUP') {
    const itemIds: string[] = Array.isArray(msg.itemIds) ? msg.itemIds : [];
    const idSet = new Set(itemIds);
    const state = loadGlobalTagState();
    const prevStateSnapshot: PageTagState = JSON.parse(JSON.stringify(state));
    const targets = state.followUpItems.filter((i) => !i.completed && idSet.has(i.id));
    if (targets.length === 0) return;

    const canvasSnapshots = await captureCanvasAnnotations(targets.map((t) => t.targetNodeId));
    const nowMs = Date.now();
    for (const item of targets) {
      item.completed = true;
      item.completedAt = nowMs;
      item.rejectReason = undefined;
      item.rejectedAt = undefined;
      syncCompletedItemToLogs(state, item);
      await setNodeAnnotationSafe(item.targetNodeId, null);
    }

    saveGlobalTagState(state);
    const toastMessage = `已全部验收通过 ${targets.length} 项`;
    const undoAction = pushPluginUndoRecord(toastMessage, prevStateSnapshot, canvasSnapshots);
    const channelId = ensureSyncChannelId();
    notifyShort(toastMessage);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      state,
      toastMessage,
      undoAction,
      designerSyncPayload: buildDesignerSyncPayload(state, channelId),
    });
    return;
  }

  // 设计师将「待验收」事项退回给前端重新修改（支持附带退回原因，并恢复画布备注为红色「开发_待修改」）
  if (msg.type === 'REJECT_DEV_VERIFY_ITEM') {
    const state = loadGlobalTagState();
    const prevStateSnapshot: PageTagState = JSON.parse(JSON.stringify(state));
    const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
    if (!followItem) return;

    const canvasSnapshots = await captureCanvasAnnotations([followItem.targetNodeId]);
    const reason = String(msg.reason || '').trim();
    const nowMs = Date.now();

    followItem.devCompleted = false;
    followItem.devCompletedAt = undefined;
    followItem.completed = false;
    followItem.completedAt = undefined;
    followItem.rejectReason = reason || '未通过验收，请对照画布重改';
    followItem.rejectedAt = nowMs;

    syncCompletedItemToLogs(state, followItem);

    const restoredLabel = formatAnnotationLabel(followItem.timestamp, followItem.description);
    await setNodeAnnotationSafe(followItem.targetNodeId, restoredLabel, undefined, undefined, 'todo');

    saveGlobalTagState(state);
    const toastMessage = reason ? `已退回重改（${reason}）` : '已退回「待改」';
    const undoAction = pushPluginUndoRecord(toastMessage, prevStateSnapshot, canvasSnapshots);
    const channelId = ensureSyncChannelId();
    notifyShort(toastMessage);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      state,
      toastMessage,
      undoAction,
      designerSyncPayload: buildDesignerSyncPayload(state, channelId),
    });
    return;
  }

  // 执行撤回（恢复最近一次打标 / 移除 / 打对勾 / 退回操作及画布备注）
  if (msg.type === 'UNDO_ACTION') {
    const undoId = String(msg.undoId || '');
    const idx = undoId
      ? pluginUndoStack.findIndex((u) => u.undoId === undoId)
      : pluginUndoStack.length - 1;
    if (idx === -1) {
      figma.ui.postMessage({ type: 'TOAST_HINT', message: '该操作已过期或已撤回' });
      return;
    }
    const [rec] = pluginUndoStack.splice(idx, 1);
    try {
      const prevState = JSON.parse(rec.prevStateJson) as PageTagState;
      saveGlobalTagState(prevState);

      for (const snap of rec.canvasSnapshots || []) {
        try {
          const node = await figma.getNodeByIdAsync(snap.nodeId);
          if (!node || (node as any).removed || !('annotations' in node)) continue;
          if (!snap.hadAnnotation) {
            (node as any).annotations = [];
          } else {
            (node as any).annotations = snap.prevAnnotations;
          }
        } catch (_err) {}
      }

      const channelId = ensureSyncChannelId();
      const toastMessage = '已撤回上一步操作';
      notifyShort(toastMessage);
      figma.ui.postMessage({
        type: 'STATE_UPDATED',
        state: prevState,
        toastMessage,
        designerSyncPayload: buildDesignerSyncPayload(prevState, channelId),
      });
    } catch (_err) {
      figma.ui.postMessage({ type: 'TOAST_HINT', message: '撤回失败，请手动检查' });
    }
    return;
  }

  // 设计师端同步前端开发上传的进度（云端一键拉取或粘贴同步码），同时自动将画布备注颜色联动切换为「前端已改_待验收」
  if (msg.type === 'APPLY_FRONTEND_SYNC_PAYLOAD') {
    const payload = msg.payload as FrontendSyncPayload;
    if (!payload || !Array.isArray(payload.devDoneIds)) {
      figma.ui.postMessage({
        type: 'TOAST_HINT',
        message: '未识别到有效的前端进度数据',
      });
      return;
    }

    const state = loadGlobalTagState();
    const { updatedCount, revertedCount, questionCount, statusChangedItemIds } =
      applyFrontendSyncPayloadToState(state, payload, Date.now());

    // 联动更新对应画布节点的原生备注分类颜色（待验收 -> 紫色「前端已改_待验收」；待改 -> 红色「开发_待修改」）
    for (const cid of statusChangedItemIds) {
      const fItem = state.followUpItems.find((i) => i.id === cid);
      if (!fItem || fItem.completed) continue;
      const stage = fItem.devCompleted ? 'verify' : 'todo';
      const labelText = formatAnnotationLabel(fItem.timestamp, fItem.description);
      await setNodeAnnotationSafe(fItem.targetNodeId, labelText, undefined, undefined, stage);
    }

    saveGlobalTagState(state);

    let toastMessage = '';
    const parts: string[] = [];
    if (updatedCount > 0) parts.push(`${updatedCount} 项进入「待验收」`);
    if (revertedCount > 0) parts.push(`${revertedCount} 项恢复「待改」`);
    if (questionCount > 0) parts.push(`${questionCount} 条前端提问`);

    if (parts.length > 0) {
      toastMessage = `已同步：${parts.join('，')}`;
    } else {
      const totalVerify = state.followUpItems.filter((i) => !i.completed && i.devCompleted).length;
      toastMessage = msg.silent
        ? ''
        : totalVerify > 0
        ? `已是最新进度（当前共 ${totalVerify} 项待验收）`
        : '前端暂无新更新';
    }

    if (toastMessage) notifyShort(toastMessage);
    figma.ui.postMessage({
      type: 'FRONTEND_SYNC_APPLIED',
      state,
      updatedCount,
      questionCount,
      silent: Boolean(msg.silent),
      toastMessage,
    });
    return;
  }

  if (msg.type === 'EDIT_FOLLOWUP_DESC') {
    const state = loadGlobalTagState();
    const targetNodeId = typeof msg.targetNodeId === 'string' ? msg.targetNodeId : '';
    const followItem =
      state.followUpItems.find((i) => i.id === msg.itemId) ||
      (targetNodeId
        ? state.followUpItems.find((i) => i.targetNodeId === targetNodeId && !i.completed) ||
          state.followUpItems.find((i) => i.targetNodeId === targetNodeId)
        : undefined);
    const newDesc = String(msg.description || '').trim();
    if (!newDesc) return;
    if (!followItem) {
      notifyShort('未找到对应的跟进记录，请先刷新后重试');
      figma.ui.postMessage({
        type: 'STATE_UPDATED',
        state,
        toastMessage: '未找到对应的跟进记录，已自动刷新',
      });
      return;
    }

    const prevDesc = followItem.description;
    const nowMs = Date.now();
    const nextTimestamp = formatTimestampToMinute(nowMs);
    if (!followItem.completed) {
      const updatedLabel = formatAnnotationLabel(nextTimestamp, newDesc);
      const stage = followItem.devCompleted ? 'verify' : 'todo';
      const canvasOk = await setNodeAnnotationSafe(
        followItem.targetNodeId,
        updatedLabel,
        undefined,
        followItem.category,
        stage
      );
      if (!canvasOk) {
        const failToast = '未能同步到画布备注（该图层可能被锁定或属于组件实例受限子节点）';
        notifyShort(failToast);
        figma.ui.postMessage({
          type: 'STATE_UPDATED',
          state,
          toastMessage: failToast,
        });
        return;
      }
    }

    followItem.description = newDesc;
    followItem.timestamp = nextTimestamp;
    followItem.createdAt = nowMs;
    const idx = state.followUpItems.indexOf(followItem);
    if (idx > 0) {
      state.followUpItems.splice(idx, 1);
      state.followUpItems.unshift(followItem);
    }

    const logItem = state.logItems.find((l) => l.id === followItem.id || l.id === msg.itemId);
    if (logItem) {
      logItem.description = newDesc;
      logItem.timestamp = nextTimestamp;
    }

    saveGlobalTagState(state);
    const nextMem = learnFromUserPhrase(loadUserPhraseMemory(), newDesc, prevDesc);
    saveUserPhraseMemory(nextMem);
    const channelId = ensureSyncChannelId();
    const okToast = !followItem.completed ? '已同步更新画布备注' : '已更新记录';
    notifyShort(okToast);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      state,
      phraseMemory: nextMem,
      toastMessage: okToast,
      designerSyncPayload: buildDesignerSyncPayload(state, channelId),
    });
    return;
  }

  // 从跟进列表删除单条记录（未完事项一并移除画布标注，支持撤回并同步前端）
  if (msg.type === 'DELETE_FOLLOWUP_ITEM') {
    const state = loadGlobalTagState();
    const prevStateSnapshot: PageTagState = JSON.parse(JSON.stringify(state));
    const itemId = String(msg.itemId || '');
    const targetNodeId = String(msg.targetNodeId || '');
    let idx = state.followUpItems.findIndex((i) => i.id === itemId);
    if (idx === -1 && targetNodeId) {
      idx = state.followUpItems.findIndex((i) => i.targetNodeId === targetNodeId);
    }
    if (idx === -1) return;

    const [removedItem] = state.followUpItems.splice(idx, 1);
    const snapIds = Array.from(new Set([removedItem.targetNodeId, targetNodeId].filter(Boolean)));
    const canvasSnapshots = !removedItem.completed ? await captureCanvasAnnotations(snapIds) : [];

    if (!removedItem.completed && removedItem.targetNodeId) {
      await setNodeAnnotationSafe(removedItem.targetNodeId, null);
    }

    saveGlobalTagState(state);
    const toastMessage = '已删除此条跟进';
    const undoAction = pushPluginUndoRecord(toastMessage, prevStateSnapshot, canvasSnapshots);
    const channelId = ensureSyncChannelId();
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      state,
      toastMessage,
      undoAction,
      designerSyncPayload: buildDesignerSyncPayload(state, channelId),
    });
    return;
  }
};
