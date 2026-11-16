import {
  LEGACY_PAGE_STATE_KEYS,
  SYNC_CHANNEL_PLUGIN_DATA_KEY,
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

figma.showUI(__html__, {
  width: FULL_WIDTH,
  height: FULL_HEIGHT,
  themeColors: false,
});

let savedWindowSize = { width: FULL_WIDTH, height: FULL_HEIGHT };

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

function getSyncChannelId(): string {
  try {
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

async function loadLocalDevDoneMap(channelId: string): Promise<Record<string, boolean>> {
  try {
    const allMaps = (await figma.clientStorage.getAsync(LOCAL_DEV_DONE_STORAGE_KEY)) || {};
    if (allMaps && typeof allMaps === 'object' && allMaps[channelId]) {
      return allMaps[channelId] as Record<string, boolean>;
    }
  } catch (_e) {}
  return {};
}

async function saveLocalDevDoneMap(
  channelId: string,
  map: Record<string, boolean>
): Promise<void> {
  try {
    const allMaps = (await figma.clientStorage.getAsync(LOCAL_DEV_DONE_STORAGE_KEY)) || {};
    const nextAll = typeof allMaps === 'object' && allMaps ? { ...allMaps } : {};
    nextAll[channelId] = map;
    await figma.clientStorage.setAsync(LOCAL_DEV_DONE_STORAGE_KEY, nextAll);
  } catch (_e) {}
}

/**
 * 只读加载设计师保存在 Figma 文件中的跟进与日志列表，并融合前端本机勾选状态
 */
async function loadDeveloperViewState(): Promise<{
  state: PageTagState;
  syncChannelId: string;
}> {
  const syncChannelId = getSyncChannelId();
  const localDevMap = await loadLocalDevDoneMap(syncChannelId);

  const mergedFollowUpMap = new Map<string, FollowUpItem>();
  const mergedLogMap = new Map<string, LogItem>();

  for (const key of LEGACY_PAGE_STATE_KEYS) {
    const raw =
      readPluginDataByKey(figma.root, key) || readPluginDataByKey(figma.currentPage, key);
    if (!raw) continue;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') continue;

      if (Array.isArray(parsed.followUpItems)) {
        for (const item of parsed.followUpItems) {
          if (item && item.id && !mergedFollowUpMap.has(item.id)) {
            item.timestamp = formatShortTimestamp(item.timestamp);
            if (
              /^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(
                String(item.targetNodeName || '').trim()
              )
            ) {
              item.targetNodeName = '组件元素';
            }
            if (!item.completed && typeof localDevMap[item.id] === 'boolean') {
              item.devCompleted = localDevMap[item.id];
            }
            mergedFollowUpMap.set(item.id, item);
          }
        }
      }

      if (Array.isArray(parsed.logItems)) {
        for (const item of parsed.logItems) {
          if (item && item.id && !mergedLogMap.has(item.id)) {
            item.timestamp = formatShortTimestamp(item.timestamp);
            if (
              /^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(
                String(item.targetNodeName || '').trim()
              )
            ) {
              item.targetNodeName = '组件元素';
            }
            if (!item.completed && typeof localDevMap[item.id] === 'boolean') {
              item.devCompleted = localDevMap[item.id];
            }
            mergedLogMap.set(item.id, item);
          }
        }
      }
    } catch (_err) {}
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
    const localMap = await loadLocalDevDoneMap(syncChannelId);
    localMap[itemId] = devCompleted;
    await saveLocalDevDoneMap(syncChannelId, localMap);

    const { state } = await loadDeveloperViewState();
    figma.ui.postMessage({
      type: 'DEV_STATE_UPDATED',
      state,
      syncChannelId,
    });
    return;
  }

  if (msg.type === 'LOCATE_NODE') {
    const nodeId = String(msg.nodeId || '');
    if (!nodeId) return;
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node || (node as any).removed || !('visible' in node)) {
      figma.notify('该图层在画布中已被删除');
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
      figma.notify(String(msg.message));
    }
    return;
  }
};
