import {
  LEGACY_PAGE_STATE_KEYS,
  SYNC_CHANNEL_PLUGIN_DATA_KEY,
  SHARED_COLLAB_NAMESPACE,
  SHARED_COLLAB_FEED_KEY,
  SHARED_COLLAB_CHANNEL_KEY,
  DesignerSyncPayload,
  PageTagState,
  FollowUpItem,
  LogItem,
  formatShortTimestamp,
} from './core';

const FULL_WIDTH = 440;
const FULL_HEIGHT = 560;
const MINI_WIDTH = 86;
const MINI_HEIGHT = 40;
const LOCAL_DEV_DONE_STORAGE_KEY = 'ios27_dev_local_done_map_v200';
const LOCAL_DEV_QUESTION_STORAGE_KEY = 'ios27_dev_local_question_map_v200';
const LOCAL_DEV_HIDDEN_STORAGE_KEY = 'ios27_dev_local_hidden_map_v200';
const LOCAL_DESIGNER_SYNC_STORAGE_KEY = 'ios27_dev_local_designer_sync_v200';
const LOCAL_DESIGNER_FEED_STORAGE_KEY = 'ios27_dev_local_designer_feed_v200';

figma.showUI(__html__, {
  width: FULL_WIDTH,
  height: FULL_HEIGHT,
  themeColors: false,
});

let savedWindowSize = { width: FULL_WIDTH, height: FULL_HEIGHT };

interface DevUndoRecord {
  undoId: string;
  prevDoneMapJson: string;
  prevQuestionMapJson: string;
  prevDesignerMapJson: string;
  prevHiddenMapJson?: string;
}

const devUndoStack: DevUndoRecord[] = [];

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

function readSharedPluginDataByKey(holder: BaseNode, namespace: string, key: string): string {
  try {
    const chunkCountStr = holder.getSharedPluginData(namespace, `${key}_chunks`);
    if (chunkCountStr) {
      const count = parseInt(chunkCountStr, 10);
      if (count > 0) {
        let raw = '';
        for (let i = 0; i < count; i++) {
          raw += holder.getSharedPluginData(namespace, `${key}_${i}`);
        }
        return raw;
      }
    }
    return holder.getSharedPluginData(namespace, key) || '';
  } catch (_e) {
    return '';
  }
}

function getSyncChannelId(): string {
  try {
    const existingShared = (
      figma.root.getSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_CHANNEL_KEY) || ''
    ).trim();
    if (existingShared && existingShared.length >= 8) {
      return existingShared;
    }
    const existing = (figma.root.getPluginData(SYNC_CHANNEL_PLUGIN_DATA_KEY) || '').trim();
    if (existing && existing.length >= 8) {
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
  return `qxj_dabiao_v2_${deterministicHex}`;
}

async function loadChannelMap<T>(storageKey: string, channelId: string): Promise<Record<string, T>> {
  try {
    const allMaps = (await figma.clientStorage.getAsync(storageKey)) || {};
    if (allMaps && typeof allMaps === 'object' && allMaps[channelId]) {
      return allMaps[channelId] as Record<string, T>;
    }
  } catch (_e) {}
  return {};
}

async function saveChannelMap<T>(
  storageKey: string,
  channelId: string,
  map: Record<string, T>
): Promise<void> {
  try {
    const allMaps = (await figma.clientStorage.getAsync(storageKey)) || {};
    const nextAll = typeof allMaps === 'object' && allMaps ? { ...allMaps } : {};
    nextAll[channelId] = map;
    await figma.clientStorage.setAsync(storageKey, nextAll);
  } catch (_e) {}
}

/**
 * 只读加载设计师保存在 Figma 文件中的跟进与日志列表，融合：
 * 1) 云端拉取的最近设计师验收/退回状态
 * 2) 前端本机的打勾与疑问留言
 */
async function loadDeveloperViewState(): Promise<{
  state: PageTagState;
  syncChannelId: string;
}> {
  const syncChannelId = getSyncChannelId();
  const localDevMap = await loadChannelMap<boolean>(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
  const localQuestionMap = await loadChannelMap<string>(
    LOCAL_DEV_QUESTION_STORAGE_KEY,
    syncChannelId
  );
  const localHiddenMap = await loadChannelMap<number>(
    LOCAL_DEV_HIDDEN_STORAGE_KEY,
    syncChannelId
  );
  const designerSyncMap = await loadChannelMap<any>(
    LOCAL_DESIGNER_SYNC_STORAGE_KEY,
    syncChannelId
  );

  const mergedFollowUpMap = new Map<string, FollowUpItem>();
  const mergedLogMap = new Map<string, LogItem>();

  const enrichItem = (item: any) => {
    item.timestamp = formatShortTimestamp(item.timestamp);
    if (
      /^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(
        String(item.targetNodeName || '').trim()
      )
    ) {
      item.targetNodeName = '组件元素';
    }
    const cloudSt = designerSyncMap[item.id];
    if (cloudSt && typeof cloudSt === 'object') {
      if (cloudSt.completed) {
        item.completed = true;
      }
      if (cloudSt.rejectReason) {
        item.rejectReason = cloudSt.rejectReason;
        item.rejectedAt = cloudSt.rejectedAt;
        if (!cloudSt.completed) {
          item.devCompleted = false;
        }
      }
    }
    if (!item.completed) {
      if (typeof localDevMap[item.id] === 'boolean') {
        item.devCompleted = localDevMap[item.id];
      }
      if (Object.prototype.hasOwnProperty.call(localQuestionMap, item.id)) {
        item.devQuestion = localQuestionMap[item.id] || undefined;
      }
    }
  };

  const feedSources: any[] = [];

  // 1. 读取跨插件共享区（设计师端 2.0.0 每次打标都会实时写入）
  let sharedFeed: any = null;
  const sharedFeedRaw = readSharedPluginDataByKey(
    figma.root,
    SHARED_COLLAB_NAMESPACE,
    SHARED_COLLAB_FEED_KEY
  );
  if (sharedFeedRaw) {
    try {
      const parsedShared = JSON.parse(sharedFeedRaw);
      if (parsedShared && typeof parsedShared === 'object') {
        sharedFeed = parsedShared;
      }
    } catch (_e) {}
  }

  // 2. 读取从云端频道最近拉取缓存的完整打标列表
  const cloudFeed = await loadChannelMap<any>(LOCAL_DESIGNER_FEED_STORAGE_KEY, syncChannelId);
  const validCloudFeed =
    cloudFeed && (Array.isArray(cloudFeed.followUpItems) || Array.isArray(cloudFeed.logItems))
      ? cloudFeed
      : null;

  // 以更新时间更晚的一方作为唯一主清单，避免旧缓存或旧共享区把已删除/撤回的条目重新带回来
  if (sharedFeed && validCloudFeed) {
    const sharedTs = Number(sharedFeed.updatedAt) || 0;
    const cloudTs = Number(validCloudFeed.updatedAt) || 0;
    feedSources.push(cloudTs >= sharedTs ? validCloudFeed : sharedFeed);
  } else if (sharedFeed) {
    feedSources.push(sharedFeed);
  } else if (validCloudFeed) {
    feedSources.push(validCloudFeed);
  }

  // 3. 仅当前两处都为空时，兼容读取同 pluginId 下的旧存储键
  if (feedSources.length === 0) {
    for (const key of LEGACY_PAGE_STATE_KEYS) {
      const raw =
        readPluginDataByKey(figma.root, key) || readPluginDataByKey(figma.currentPage, key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          feedSources.push(parsed);
        }
      } catch (_err) {}
    }
  }

  for (const parsed of feedSources) {
    if (Array.isArray(parsed.followUpItems)) {
      for (const item of parsed.followUpItems) {
        if (item && item.id && !mergedFollowUpMap.has(item.id)) {
          const hiddenAt = Number(localHiddenMap[item.id]) || 0;
          const itemCreatedAt = Number(item.createdAt) || 0;
          if (hiddenAt > 0 && (!itemCreatedAt || itemCreatedAt <= hiddenAt)) {
            continue;
          }
          const copy = { ...item };
          enrichItem(copy);
          mergedFollowUpMap.set(copy.id, copy);
        }
      }
    }

    if (Array.isArray(parsed.logItems)) {
      for (const item of parsed.logItems) {
        if (item && item.id && !mergedLogMap.has(item.id)) {
          const copy = { ...item };
          enrichItem(copy);
          mergedLogMap.set(copy.id, copy);
        }
      }
    }
  }

  return {
    state: {
      pendingItems: [],
      followUpItems: Array.from(mergedFollowUpMap.values()),
      logItems: Array.from(mergedLogMap.values()),
    },
    syncChannelId,
  };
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

async function sendInitToDeveloperUI(toastMessage?: string) {
  const { state, syncChannelId } = await loadDeveloperViewState();
  figma.ui.postMessage({
    type: 'DEV_INIT_READY',
    currentPageId: figma.currentPage.id,
    currentPageName: figma.currentPage.name,
    state,
    syncChannelId,
    toastMessage,
  });
}

figma.on('currentpagechange', async () => {
  await sendInitToDeveloperUI();
});

figma.ui.onmessage = async (msg: any) => {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'INIT' || msg.type === 'REFRESH_DEV_LIST') {
    await sendInitToDeveloperUI(msg.type === 'REFRESH_DEV_LIST' ? '已刷新最新跟进列表' : undefined);
    return;
  }

  if (msg.type === 'TOGGLE_DEV_ITEM_DONE') {
    const itemId = String(msg.itemId || '');
    const devCompleted = Boolean(msg.devCompleted);
    if (!itemId) return;

    const syncChannelId = getSyncChannelId();
    const localDoneMap = await loadChannelMap<boolean>(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
    const localQMap = await loadChannelMap<string>(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId);
    const designerMap = await loadChannelMap<any>(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);

    const undoId = `DEV_UNDO_${Date.now()}`;
    devUndoStack.push({
      undoId,
      prevDoneMapJson: JSON.stringify(localDoneMap),
      prevQuestionMapJson: JSON.stringify(localQMap),
      prevDesignerMapJson: JSON.stringify(designerMap),
    });
    if (devUndoStack.length > 15) devUndoStack.shift();

    localDoneMap[itemId] = devCompleted;
    await saveChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId, localDoneMap);

    // 若前端重新勾选了“已改完”，清除旧的本地退回锁标记
    if (devCompleted && designerMap[itemId]) {
      delete designerMap[itemId].rejectReason;
      await saveChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId, designerMap);
    }

    const { state } = await loadDeveloperViewState();
    const toastMessage = devCompleted ? '已标为改完，正在自动同步' : '已恢复为待改';
    figma.ui.postMessage({
      type: 'DEV_STATE_UPDATED',
      state,
      syncChannelId,
      toastMessage,
      undoAction: { undoId },
      triggerAutoUpload: true,
    });
    return;
  }

  if (msg.type === 'TOGGLE_DEV_GROUP_DONE') {
    const itemIds: string[] = Array.isArray(msg.itemIds) ? msg.itemIds : [];
    const devCompleted = Boolean(msg.devCompleted);
    if (itemIds.length === 0) return;

    const syncChannelId = getSyncChannelId();
    const localDoneMap = await loadChannelMap<boolean>(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
    const localQMap = await loadChannelMap<string>(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId);
    const designerMap = await loadChannelMap<any>(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);

    const undoId = `DEV_UNDO_${Date.now()}`;
    devUndoStack.push({
      undoId,
      prevDoneMapJson: JSON.stringify(localDoneMap),
      prevQuestionMapJson: JSON.stringify(localQMap),
      prevDesignerMapJson: JSON.stringify(designerMap),
    });
    if (devUndoStack.length > 15) devUndoStack.shift();

    let designerChanged = false;
    for (const id of itemIds) {
      localDoneMap[id] = devCompleted;
      if (devCompleted && designerMap[id]?.rejectReason) {
        delete designerMap[id].rejectReason;
        designerChanged = true;
      }
    }
    await saveChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId, localDoneMap);
    if (designerChanged) {
      await saveChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId, designerMap);
    }

    const { state } = await loadDeveloperViewState();
    const toastMessage = devCompleted
      ? `整组已标为改完 (${itemIds.length}项)`
      : `整组已恢复待改 (${itemIds.length}项)`;
    figma.ui.postMessage({
      type: 'DEV_STATE_UPDATED',
      state,
      syncChannelId,
      toastMessage,
      undoAction: { undoId },
      triggerAutoUpload: true,
    });
    return;
  }

  if (msg.type === 'SET_DEV_QUESTION') {
    const itemId = String(msg.itemId || '');
    const question = String(msg.question || '').trim();
    if (!itemId) return;

    const syncChannelId = getSyncChannelId();
    const localDoneMap = await loadChannelMap<boolean>(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
    const localQMap = await loadChannelMap<string>(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId);
    const designerMap = await loadChannelMap<any>(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);

    const undoId = `DEV_UNDO_${Date.now()}`;
    devUndoStack.push({
      undoId,
      prevDoneMapJson: JSON.stringify(localDoneMap),
      prevQuestionMapJson: JSON.stringify(localQMap),
      prevDesignerMapJson: JSON.stringify(designerMap),
    });
    if (devUndoStack.length > 15) devUndoStack.shift();

    if (question) {
      localQMap[itemId] = question;
    } else {
      delete localQMap[itemId];
    }
    await saveChannelMap(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId, localQMap);

    const { state } = await loadDeveloperViewState();
    const toastMessage = question ? '疑问已记录并同步给设计师' : '已清除疑问留言';
    figma.ui.postMessage({
      type: 'DEV_STATE_UPDATED',
      state,
      syncChannelId,
      toastMessage,
      undoAction: { undoId },
      triggerAutoUpload: true,
    });
    return;
  }

  if (msg.type === 'UNDO_DEV_ACTION') {
    const undoId = String(msg.undoId || '');
    const idx = undoId
      ? devUndoStack.findIndex((u) => u.undoId === undoId)
      : devUndoStack.length - 1;
    if (idx === -1) return;

    const [rec] = devUndoStack.splice(idx, 1);
    const syncChannelId = getSyncChannelId();
    try {
      const doneMap = JSON.parse(rec.prevDoneMapJson);
      const qMap = JSON.parse(rec.prevQuestionMapJson);
      const dMap = JSON.parse(rec.prevDesignerMapJson);
      await saveChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId, doneMap);
      await saveChannelMap(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId, qMap);
      await saveChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId, dMap);
      if (typeof rec.prevHiddenMapJson === 'string') {
        const hMap = JSON.parse(rec.prevHiddenMapJson);
        await saveChannelMap(LOCAL_DEV_HIDDEN_STORAGE_KEY, syncChannelId, hMap);
      }
    } catch (_e) {}

    const { state } = await loadDeveloperViewState();
    figma.ui.postMessage({
      type: 'DEV_STATE_UPDATED',
      state,
      syncChannelId,
      toastMessage: '已撤回上一步操作',
      triggerAutoUpload: true,
    });
    return;
  }

  if (msg.type === 'APPLY_DESIGNER_SYNC_PAYLOAD') {
    const payload = msg.payload as DesignerSyncPayload;
    if (!payload || !Array.isArray(payload.items)) return;

    const syncChannelId = getSyncChannelId();
    const designerMap = await loadChannelMap<any>(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);
    const localDoneMap = await loadChannelMap<boolean>(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);

    if (Array.isArray(payload.followUpItems) || Array.isArray(payload.logItems)) {
      const existingFeed = await loadChannelMap<any>(LOCAL_DESIGNER_FEED_STORAGE_KEY, syncChannelId);
      const existingTs = Number(existingFeed?.updatedAt) || 0;
      const incomingTs = Number(payload.sentAt) || Date.now();
      if (incomingTs >= existingTs) {
        await saveChannelMap(LOCAL_DESIGNER_FEED_STORAGE_KEY, syncChannelId, {
          updatedAt: incomingTs,
          followUpItems: Array.isArray(payload.followUpItems) ? payload.followUpItems : [],
          logItems: Array.isArray(payload.logItems) ? payload.logItems : [],
        });
      }
    }

    let rejectedCount = 0;
    let acceptedCount = 0;
    for (const sItem of payload.items) {
      if (!sItem || !sItem.id) continue;
      designerMap[sItem.id] = sItem;
      if (sItem.completed) {
        acceptedCount++;
      } else if (sItem.rejectReason && !sItem.devCompleted) {
        if (localDoneMap[sItem.id]) {
          localDoneMap[sItem.id] = false;
          rejectedCount++;
        }
      }
    }
    await saveChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId, designerMap);
    await saveChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId, localDoneMap);

    const { state } = await loadDeveloperViewState();
    const parts: string[] = [];
    if (rejectedCount > 0) parts.push(`${rejectedCount} 项被退回重改`);
    if (acceptedCount > 0) parts.push(`累计 ${acceptedCount} 项已验收`);
    const toastMessage = msg.silent
      ? ''
      : parts.length > 0
      ? `已同步设计师最新状态（${parts.join('，')}）`
      : '已同步最新状态';

    figma.ui.postMessage({
      type: 'DEV_DESIGNER_SYNC_APPLIED',
      state,
      syncChannelId,
      toastMessage,
    });
    return;
  }

  if (msg.type === 'DELETE_DEV_FOLLOWUP_ITEM') {
    const itemId = String(msg.itemId || '');
    if (!itemId) return;

    const syncChannelId = getSyncChannelId();
    const localDoneMap = await loadChannelMap<boolean>(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
    const localQMap = await loadChannelMap<string>(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId);
    const designerMap = await loadChannelMap<any>(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);
    const localHiddenMap = await loadChannelMap<number>(LOCAL_DEV_HIDDEN_STORAGE_KEY, syncChannelId);

    const undoId = `DEV_UNDO_${Date.now()}`;
    devUndoStack.push({
      undoId,
      prevDoneMapJson: JSON.stringify(localDoneMap),
      prevQuestionMapJson: JSON.stringify(localQMap),
      prevDesignerMapJson: JSON.stringify(designerMap),
      prevHiddenMapJson: JSON.stringify(localHiddenMap),
    });
    if (devUndoStack.length > 15) devUndoStack.shift();

    localHiddenMap[itemId] = Date.now();
    await saveChannelMap(LOCAL_DEV_HIDDEN_STORAGE_KEY, syncChannelId, localHiddenMap);

    const { state } = await loadDeveloperViewState();
    figma.ui.postMessage({
      type: 'DEV_STATE_UPDATED',
      state,
      syncChannelId,
      toastMessage: '已删除此条跟进',
      undoAction: { undoId },
    });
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
    const w = Math.max(360, Math.min(1200, Math.round(Number(msg.width) || FULL_WIDTH)));
    const h = Math.max(360, Math.min(1050, Math.round(Number(msg.height) || FULL_HEIGHT)));
    if (savedWindowSize.width === w && savedWindowSize.height === h) return;
    savedWindowSize = { width: w, height: h };
    figma.ui.resize(w, h);
    return;
  }

  if (msg.type === 'NOTIFY_MSG') {
    if (msg.message) {
      notifyShort(String(msg.message));
    }
    return;
  }
};
