"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      if (__hasOwnProp.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b)) {
        if (__propIsEnum.call(b, prop))
          __defNormalProp(a, prop, b[prop]);
      }
    return a;
  };

  // 2.0.0(协同版)/前端开发端/src/core.ts
  var LEGACY_PAGE_STATE_KEYS = [
    "ios27_page_tag_state_v120"
  ];
  var SYNC_CHANNEL_PLUGIN_DATA_KEY = "ios27_collab_sync_channel_v200";
  var THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1e3;
  var ONE_DAY_MS = 1 * 24 * 60 * 60 * 1e3;
  var SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1e3;
  function formatTimestampToMinute(ms) {
    const d = new Date(ms);
    const year = String(d.getFullYear()).slice(-2);
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const hours = String(d.getHours()).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");
    return `${year}.${month}.${day} ${hours}:${minutes}`;
  }
  function formatShortTimestamp(raw) {
    if (typeof raw === "number" && !isNaN(raw)) {
      return formatTimestampToMinute(raw);
    }
    const s = String(raw != null ? raw : "").trim();
    if (!s) return formatTimestampToMinute(Date.now());
    const m = s.match(/^(?:20)?(\d{2})[-./](\d{1,2})[-./](\d{1,2})\s+(\d{1,2}:\d{2})/);
    if (m) {
      const yy = m[1];
      const mm = m[2].padStart(2, "0");
      const dd = m[3].padStart(2, "0");
      return `${yy}.${mm}.${dd} ${m[4]}`;
    }
    return s;
  }

  // 2.0.0(协同版)/前端开发端/src/code.ts
  var FULL_WIDTH = 440;
  var FULL_HEIGHT = 560;
  var MINI_WIDTH = 86;
  var MINI_HEIGHT = 40;
  var LOCAL_DEV_DONE_STORAGE_KEY = "ios27_dev_local_done_map_v200";
  figma.showUI(__html__, {
    width: FULL_WIDTH,
    height: FULL_HEIGHT,
    themeColors: false
  });
  var savedWindowSize = { width: FULL_WIDTH, height: FULL_HEIGHT };
  function readPluginDataByKey(holder, key) {
    try {
      const chunkCountStr = holder.getPluginData(`${key}_chunks`);
      if (chunkCountStr) {
        const count = parseInt(chunkCountStr, 10);
        if (count > 0) {
          let raw = "";
          for (let i = 0; i < count; i++) {
            raw += holder.getPluginData(`${key}_${i}`);
          }
          return raw;
        }
      }
      return holder.getPluginData(key) || "";
    } catch (_e) {
      return "";
    }
  }
  function getSyncChannelId() {
    try {
      const existing = (figma.root.getPluginData(SYNC_CHANNEL_PLUGIN_DATA_KEY) || "").trim();
      if (existing && existing.length >= 8) {
        return existing;
      }
    } catch (_e) {
    }
    const rootName = String(figma.root.name || "figma").replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, "");
    let hash = 2166136261;
    const seedStr = `${rootName}_${figma.root.children.map((p) => p.id).join("_")}`;
    for (let i = 0; i < seedStr.length; i++) {
      hash ^= seedStr.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const deterministicHex = (hash >>> 0).toString(16).padStart(8, "0");
    return `qxj_dabiao_v2_${deterministicHex}`;
  }
  async function loadLocalDevDoneMap(channelId) {
    try {
      const allMaps = await figma.clientStorage.getAsync(LOCAL_DEV_DONE_STORAGE_KEY) || {};
      if (allMaps && typeof allMaps === "object" && allMaps[channelId]) {
        return allMaps[channelId];
      }
    } catch (_e) {
    }
    return {};
  }
  async function saveLocalDevDoneMap(channelId, map) {
    try {
      const allMaps = await figma.clientStorage.getAsync(LOCAL_DEV_DONE_STORAGE_KEY) || {};
      const nextAll = typeof allMaps === "object" && allMaps ? __spreadValues({}, allMaps) : {};
      nextAll[channelId] = map;
      await figma.clientStorage.setAsync(LOCAL_DEV_DONE_STORAGE_KEY, nextAll);
    } catch (_e) {
    }
  }
  async function loadDeveloperViewState() {
    const syncChannelId = getSyncChannelId();
    const localDevMap = await loadLocalDevDoneMap(syncChannelId);
    const mergedFollowUpMap = /* @__PURE__ */ new Map();
    const mergedLogMap = /* @__PURE__ */ new Map();
    for (const key of LEGACY_PAGE_STATE_KEYS) {
      const raw = readPluginDataByKey(figma.root, key) || readPluginDataByKey(figma.currentPage, key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") continue;
        if (Array.isArray(parsed.followUpItems)) {
          for (const item of parsed.followUpItems) {
            if (item && item.id && !mergedFollowUpMap.has(item.id)) {
              item.timestamp = formatShortTimestamp(item.timestamp);
              if (/^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(
                String(item.targetNodeName || "").trim()
              )) {
                item.targetNodeName = "\u7EC4\u4EF6\u5143\u7D20";
              }
              if (!item.completed && typeof localDevMap[item.id] === "boolean") {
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
              if (/^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(
                String(item.targetNodeName || "").trim()
              )) {
                item.targetNodeName = "\u7EC4\u4EF6\u5143\u7D20";
              }
              if (!item.completed && typeof localDevMap[item.id] === "boolean") {
                item.devCompleted = localDevMap[item.id];
              }
              mergedLogMap.set(item.id, item);
            }
          }
        }
      } catch (_err) {
      }
    }
    return {
      state: {
        pendingItems: [],
        followUpItems: Array.from(mergedFollowUpMap.values()),
        logItems: Array.from(mergedLogMap.values())
      },
      syncChannelId
    };
  }
  function findOwningPage(node) {
    let curr = node;
    while (curr) {
      if (curr.type === "PAGE") return curr;
      curr = curr.parent;
    }
    return null;
  }
  async function sendInitToDeveloperUI(toastMessage) {
    const { state, syncChannelId } = await loadDeveloperViewState();
    figma.ui.postMessage({
      type: "DEV_INIT_READY",
      currentPageId: figma.currentPage.id,
      currentPageName: figma.currentPage.name,
      state,
      syncChannelId,
      toastMessage
    });
  }
  figma.on("currentpagechange", async () => {
    await sendInitToDeveloperUI();
  });
  figma.ui.onmessage = async (msg) => {
    if (!msg || typeof msg.type !== "string") return;
    if (msg.type === "INIT" || msg.type === "REFRESH_DEV_LIST") {
      await sendInitToDeveloperUI(msg.type === "REFRESH_DEV_LIST" ? "\u5DF2\u5237\u65B0\u6700\u65B0\u8DDF\u8FDB\u5217\u8868" : void 0);
      return;
    }
    if (msg.type === "TOGGLE_DEV_ITEM_DONE") {
      const itemId = String(msg.itemId || "");
      const devCompleted = Boolean(msg.devCompleted);
      if (!itemId) return;
      const syncChannelId = getSyncChannelId();
      const localMap = await loadLocalDevDoneMap(syncChannelId);
      localMap[itemId] = devCompleted;
      await saveLocalDevDoneMap(syncChannelId, localMap);
      const { state } = await loadDeveloperViewState();
      figma.ui.postMessage({
        type: "DEV_STATE_UPDATED",
        state,
        syncChannelId
      });
      return;
    }
    if (msg.type === "LOCATE_NODE") {
      const nodeId = String(msg.nodeId || "");
      if (!nodeId) return;
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node || node.removed || !("visible" in node)) {
        figma.notify("\u8BE5\u56FE\u5C42\u5728\u753B\u5E03\u4E2D\u5DF2\u88AB\u5220\u9664");
        return;
      }
      const owningPage = findOwningPage(node);
      if (owningPage && owningPage.id !== figma.currentPage.id) {
        await figma.setCurrentPageAsync(owningPage);
      }
      figma.currentPage.selection = [node];
      figma.viewport.scrollAndZoomIntoView([node]);
      return;
    }
    if (msg.type === "SET_MINI_MODE") {
      const isMini = Boolean(msg.mini);
      if (isMini) {
        figma.ui.resize(MINI_WIDTH, MINI_HEIGHT);
      } else {
        figma.ui.resize(savedWindowSize.width, savedWindowSize.height);
      }
      return;
    }
    if (msg.type === "RESIZE_WINDOW") {
      const w = Math.max(360, Math.min(1200, Math.round(Number(msg.width) || FULL_WIDTH)));
      const h = Math.max(360, Math.min(1050, Math.round(Number(msg.height) || FULL_HEIGHT)));
      if (savedWindowSize.width === w && savedWindowSize.height === h) return;
      savedWindowSize = { width: w, height: h };
      figma.ui.resize(w, h);
      return;
    }
    if (msg.type === "NOTIFY_MSG") {
      if (msg.message) {
        figma.notify(String(msg.message));
      }
      return;
    }
  };
})();
