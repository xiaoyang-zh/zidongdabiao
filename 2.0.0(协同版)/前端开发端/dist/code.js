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

  // src/core.ts
  var LEGACY_PAGE_STATE_KEYS = [
    "ios27_page_tag_state_v120"
  ];
  var SYNC_CHANNEL_PLUGIN_DATA_KEY = "ios27_collab_sync_channel_v200";
  var SHARED_COLLAB_NAMESPACE = "zidongdabiao_collab";
  var SHARED_COLLAB_FEED_KEY = "collab_feed_v200";
  var SHARED_COLLAB_CHANNEL_KEY = "collab_channel_v200";
  var THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1e3;
  var ONE_DAY_MS = 1 * 24 * 60 * 60 * 1e3;
  var FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1e3;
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

  // src/code.ts
  var FULL_WIDTH = 440;
  var FULL_HEIGHT = 560;
  var MINI_WIDTH = 86;
  var MINI_HEIGHT = 40;
  var LOCAL_DEV_DONE_STORAGE_KEY = "ios27_dev_local_done_map_v200";
  var LOCAL_DEV_QUESTION_STORAGE_KEY = "ios27_dev_local_question_map_v200";
  var LOCAL_DEV_HIDDEN_STORAGE_KEY = "ios27_dev_local_hidden_map_v200";
  var LOCAL_DESIGNER_SYNC_STORAGE_KEY = "ios27_dev_local_designer_sync_v200";
  var LOCAL_DESIGNER_FEED_STORAGE_KEY = "ios27_dev_local_designer_feed_v200";
  figma.showUI(__html__, {
    width: FULL_WIDTH,
    height: FULL_HEIGHT,
    themeColors: false
  });
  var savedWindowSize = { width: FULL_WIDTH, height: FULL_HEIGHT };
  var devUndoStack = [];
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
  function readSharedPluginDataByKey(holder, namespace, key) {
    try {
      const chunkCountStr = holder.getSharedPluginData(namespace, `${key}_chunks`);
      if (chunkCountStr) {
        const count = parseInt(chunkCountStr, 10);
        if (count > 0) {
          let raw = "";
          for (let i = 0; i < count; i++) {
            raw += holder.getSharedPluginData(namespace, `${key}_${i}`);
          }
          return raw;
        }
      }
      return holder.getSharedPluginData(namespace, key) || "";
    } catch (_e) {
      return "";
    }
  }
  function getSyncChannelId() {
    try {
      const existingShared = (figma.root.getSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_CHANNEL_KEY) || "").trim();
      if (existingShared && existingShared.length >= 8) {
        return existingShared;
      }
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
  async function loadChannelMap(storageKey, channelId) {
    try {
      const allMaps = await figma.clientStorage.getAsync(storageKey) || {};
      if (allMaps && typeof allMaps === "object" && allMaps[channelId]) {
        return allMaps[channelId];
      }
    } catch (_e) {
    }
    return {};
  }
  async function saveChannelMap(storageKey, channelId, map) {
    try {
      const allMaps = await figma.clientStorage.getAsync(storageKey) || {};
      const nextAll = typeof allMaps === "object" && allMaps ? __spreadValues({}, allMaps) : {};
      nextAll[channelId] = map;
      await figma.clientStorage.setAsync(storageKey, nextAll);
    } catch (_e) {
    }
  }
  async function loadDeveloperViewState() {
    const syncChannelId = getSyncChannelId();
    const localDevMap = await loadChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
    const localQuestionMap = await loadChannelMap(
      LOCAL_DEV_QUESTION_STORAGE_KEY,
      syncChannelId
    );
    const localHiddenMap = await loadChannelMap(
      LOCAL_DEV_HIDDEN_STORAGE_KEY,
      syncChannelId
    );
    const designerSyncMap = await loadChannelMap(
      LOCAL_DESIGNER_SYNC_STORAGE_KEY,
      syncChannelId
    );
    const mergedFollowUpMap = /* @__PURE__ */ new Map();
    const mergedLogMap = /* @__PURE__ */ new Map();
    const enrichItem = (item) => {
      item.timestamp = formatShortTimestamp(item.timestamp);
      if (/^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(
        String(item.targetNodeName || "").trim()
      )) {
        item.targetNodeName = "\u7EC4\u4EF6\u5143\u7D20";
      }
      const cloudSt = designerSyncMap[item.id];
      if (cloudSt && typeof cloudSt === "object") {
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
        if (typeof localDevMap[item.id] === "boolean") {
          item.devCompleted = localDevMap[item.id];
        }
        if (Object.prototype.hasOwnProperty.call(localQuestionMap, item.id)) {
          item.devQuestion = localQuestionMap[item.id] || void 0;
        }
      }
    };
    const feedSources = [];
    let sharedFeed = null;
    const sharedFeedRaw = readSharedPluginDataByKey(
      figma.root,
      SHARED_COLLAB_NAMESPACE,
      SHARED_COLLAB_FEED_KEY
    );
    if (sharedFeedRaw) {
      try {
        const parsedShared = JSON.parse(sharedFeedRaw);
        if (parsedShared && typeof parsedShared === "object") {
          sharedFeed = parsedShared;
        }
      } catch (_e) {
      }
    }
    const cloudFeed = await loadChannelMap(LOCAL_DESIGNER_FEED_STORAGE_KEY, syncChannelId);
    const validCloudFeed = cloudFeed && (Array.isArray(cloudFeed.followUpItems) || Array.isArray(cloudFeed.logItems)) ? cloudFeed : null;
    if (sharedFeed && validCloudFeed) {
      const sharedTs = Number(sharedFeed.updatedAt) || 0;
      const cloudTs = Number(validCloudFeed.updatedAt) || 0;
      feedSources.push(cloudTs >= sharedTs ? validCloudFeed : sharedFeed);
    } else if (sharedFeed) {
      feedSources.push(sharedFeed);
    } else if (validCloudFeed) {
      feedSources.push(validCloudFeed);
    }
    if (feedSources.length === 0) {
      for (const key of LEGACY_PAGE_STATE_KEYS) {
        const raw = readPluginDataByKey(figma.root, key) || readPluginDataByKey(figma.currentPage, key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            feedSources.push(parsed);
          }
        } catch (_err) {
        }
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
            const copy = __spreadValues({}, item);
            enrichItem(copy);
            mergedFollowUpMap.set(copy.id, copy);
          }
        }
      }
      if (Array.isArray(parsed.logItems)) {
        for (const item of parsed.logItems) {
          if (item && item.id && !mergedLogMap.has(item.id)) {
            const copy = __spreadValues({}, item);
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
  function notifyShort(message, timeoutMs = 1200) {
    const text = String(message || "").trim();
    if (!text) return;
    try {
      figma["notify"](text, { timeout: timeoutMs });
    } catch (_e) {
    }
  }
  function isNodeChainVisible(node) {
    let curr = node;
    while (curr && curr.type !== "PAGE" && curr.type !== "DOCUMENT") {
      if ("visible" in curr && curr.visible === false) {
        return false;
      }
      curr = curr.parent;
    }
    return true;
  }
  function trySelectNearestAncestor(startNode) {
    let curr = startNode;
    while (curr && curr.type !== "PAGE" && curr.type !== "DOCUMENT") {
      if ("visible" in curr) {
        try {
          figma.currentPage.selection = [curr];
          return curr;
        } catch (_selErr) {
        }
      }
      curr = curr.parent;
    }
    return null;
  }
  async function resolveVisibleNodeCandidate(rawId) {
    if (!rawId) return null;
    try {
      const node = await figma.getNodeByIdAsync(rawId);
      if (!node || node.removed || !("visible" in node)) return null;
      return { node, visible: isNodeChainVisible(node) };
    } catch (_e) {
      return null;
    }
  }
  async function locateCanvasNodeSafe(primaryId, fallbackIds = []) {
    const uniqueIds = [];
    for (const id of [primaryId, ...fallbackIds]) {
      const clean = String(id || "").trim();
      if (clean && uniqueIds.indexOf(clean) === -1) uniqueIds.push(clean);
    }
    if (uniqueIds.length === 0) return;
    let chosen = null;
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
        let curr = primary.node.parent;
        while (curr && curr.type !== "PAGE" && curr.type !== "DOCUMENT") {
          if ("visible" in curr && isNodeChainVisible(curr)) {
            chosen = { node: curr, visible: true };
            usedFallback = true;
            break;
          }
          curr = curr.parent;
        }
      }
    }
    if (!chosen) {
      notifyShort("\u8BE5\u56FE\u5C42\u5728\u753B\u5E03\u4E2D\u5DF2\u88AB\u5220\u9664");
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
        notifyShort("\u539F\u56FE\u5C42\u5DF2\u9690\u85CF\u6216\u79FB\u9664\uFF0C\u5DF2\u5B9A\u4F4D\u5230\u6240\u5C5E\u533A\u57DF");
      }
    } catch (_e) {
      notifyShort("\u65E0\u6CD5\u5B9A\u4F4D\u8BE5\u56FE\u5C42\uFF0C\u53EF\u80FD\u5DF2\u88AB\u5220\u9664");
    }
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
    var _a;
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
      const localDoneMap = await loadChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
      const localQMap = await loadChannelMap(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId);
      const designerMap = await loadChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);
      const undoId = `DEV_UNDO_${Date.now()}`;
      devUndoStack.push({
        undoId,
        prevDoneMapJson: JSON.stringify(localDoneMap),
        prevQuestionMapJson: JSON.stringify(localQMap),
        prevDesignerMapJson: JSON.stringify(designerMap)
      });
      if (devUndoStack.length > 15) devUndoStack.shift();
      localDoneMap[itemId] = devCompleted;
      await saveChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId, localDoneMap);
      if (devCompleted && designerMap[itemId]) {
        delete designerMap[itemId].rejectReason;
        await saveChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId, designerMap);
      }
      const { state } = await loadDeveloperViewState();
      const toastMessage = devCompleted ? "\u5DF2\u6807\u4E3A\u6539\u5B8C\uFF0C\u6B63\u5728\u81EA\u52A8\u540C\u6B65" : "\u5DF2\u6062\u590D\u4E3A\u5F85\u6539";
      figma.ui.postMessage({
        type: "DEV_STATE_UPDATED",
        state,
        syncChannelId,
        toastMessage,
        undoAction: { undoId },
        triggerAutoUpload: true
      });
      return;
    }
    if (msg.type === "TOGGLE_DEV_GROUP_DONE") {
      const itemIds = Array.isArray(msg.itemIds) ? msg.itemIds : [];
      const devCompleted = Boolean(msg.devCompleted);
      if (itemIds.length === 0) return;
      const syncChannelId = getSyncChannelId();
      const localDoneMap = await loadChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
      const localQMap = await loadChannelMap(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId);
      const designerMap = await loadChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);
      const undoId = `DEV_UNDO_${Date.now()}`;
      devUndoStack.push({
        undoId,
        prevDoneMapJson: JSON.stringify(localDoneMap),
        prevQuestionMapJson: JSON.stringify(localQMap),
        prevDesignerMapJson: JSON.stringify(designerMap)
      });
      if (devUndoStack.length > 15) devUndoStack.shift();
      let designerChanged = false;
      for (const id of itemIds) {
        localDoneMap[id] = devCompleted;
        if (devCompleted && ((_a = designerMap[id]) == null ? void 0 : _a.rejectReason)) {
          delete designerMap[id].rejectReason;
          designerChanged = true;
        }
      }
      await saveChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId, localDoneMap);
      if (designerChanged) {
        await saveChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId, designerMap);
      }
      const { state } = await loadDeveloperViewState();
      const toastMessage = devCompleted ? `\u6574\u7EC4\u5DF2\u6807\u4E3A\u6539\u5B8C (${itemIds.length}\u9879)` : `\u6574\u7EC4\u5DF2\u6062\u590D\u5F85\u6539 (${itemIds.length}\u9879)`;
      figma.ui.postMessage({
        type: "DEV_STATE_UPDATED",
        state,
        syncChannelId,
        toastMessage,
        undoAction: { undoId },
        triggerAutoUpload: true
      });
      return;
    }
    if (msg.type === "SET_DEV_QUESTION") {
      const itemId = String(msg.itemId || "");
      const question = String(msg.question || "").trim();
      if (!itemId) return;
      const syncChannelId = getSyncChannelId();
      const localDoneMap = await loadChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
      const localQMap = await loadChannelMap(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId);
      const designerMap = await loadChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);
      const undoId = `DEV_UNDO_${Date.now()}`;
      devUndoStack.push({
        undoId,
        prevDoneMapJson: JSON.stringify(localDoneMap),
        prevQuestionMapJson: JSON.stringify(localQMap),
        prevDesignerMapJson: JSON.stringify(designerMap)
      });
      if (devUndoStack.length > 15) devUndoStack.shift();
      if (question) {
        localQMap[itemId] = question;
      } else {
        delete localQMap[itemId];
      }
      await saveChannelMap(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId, localQMap);
      const { state } = await loadDeveloperViewState();
      const toastMessage = question ? "\u7591\u95EE\u5DF2\u8BB0\u5F55\u5E76\u540C\u6B65\u7ED9\u8BBE\u8BA1\u5E08" : "\u5DF2\u6E05\u9664\u7591\u95EE\u7559\u8A00";
      figma.ui.postMessage({
        type: "DEV_STATE_UPDATED",
        state,
        syncChannelId,
        toastMessage,
        undoAction: { undoId },
        triggerAutoUpload: true
      });
      return;
    }
    if (msg.type === "UNDO_DEV_ACTION") {
      const undoId = String(msg.undoId || "");
      const idx = undoId ? devUndoStack.findIndex((u) => u.undoId === undoId) : devUndoStack.length - 1;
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
        if (typeof rec.prevHiddenMapJson === "string") {
          const hMap = JSON.parse(rec.prevHiddenMapJson);
          await saveChannelMap(LOCAL_DEV_HIDDEN_STORAGE_KEY, syncChannelId, hMap);
        }
      } catch (_e) {
      }
      const { state } = await loadDeveloperViewState();
      figma.ui.postMessage({
        type: "DEV_STATE_UPDATED",
        state,
        syncChannelId,
        toastMessage: "\u5DF2\u64A4\u56DE\u4E0A\u4E00\u6B65\u64CD\u4F5C",
        triggerAutoUpload: true
      });
      return;
    }
    if (msg.type === "APPLY_DESIGNER_SYNC_PAYLOAD") {
      const payload = msg.payload;
      if (!payload || !Array.isArray(payload.items)) return;
      const syncChannelId = getSyncChannelId();
      const designerMap = await loadChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);
      const localDoneMap = await loadChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
      if (Array.isArray(payload.followUpItems) || Array.isArray(payload.logItems)) {
        const existingFeed = await loadChannelMap(LOCAL_DESIGNER_FEED_STORAGE_KEY, syncChannelId);
        const existingTs = Number(existingFeed == null ? void 0 : existingFeed.updatedAt) || 0;
        const incomingTs = Number(payload.sentAt) || Date.now();
        if (incomingTs >= existingTs) {
          await saveChannelMap(LOCAL_DESIGNER_FEED_STORAGE_KEY, syncChannelId, {
            updatedAt: incomingTs,
            followUpItems: Array.isArray(payload.followUpItems) ? payload.followUpItems : [],
            logItems: Array.isArray(payload.logItems) ? payload.logItems : []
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
      const parts = [];
      if (rejectedCount > 0) parts.push(`${rejectedCount} \u9879\u88AB\u9000\u56DE\u91CD\u6539`);
      if (acceptedCount > 0) parts.push(`\u7D2F\u8BA1 ${acceptedCount} \u9879\u5DF2\u9A8C\u6536`);
      const toastMessage = msg.silent ? "" : parts.length > 0 ? `\u5DF2\u540C\u6B65\u8BBE\u8BA1\u5E08\u6700\u65B0\u72B6\u6001\uFF08${parts.join("\uFF0C")}\uFF09` : "\u5DF2\u540C\u6B65\u6700\u65B0\u72B6\u6001";
      figma.ui.postMessage({
        type: "DEV_DESIGNER_SYNC_APPLIED",
        state,
        syncChannelId,
        toastMessage
      });
      return;
    }
    if (msg.type === "DELETE_DEV_FOLLOWUP_ITEM") {
      const itemId = String(msg.itemId || "");
      if (!itemId) return;
      const syncChannelId = getSyncChannelId();
      const localDoneMap = await loadChannelMap(LOCAL_DEV_DONE_STORAGE_KEY, syncChannelId);
      const localQMap = await loadChannelMap(LOCAL_DEV_QUESTION_STORAGE_KEY, syncChannelId);
      const designerMap = await loadChannelMap(LOCAL_DESIGNER_SYNC_STORAGE_KEY, syncChannelId);
      const localHiddenMap = await loadChannelMap(LOCAL_DEV_HIDDEN_STORAGE_KEY, syncChannelId);
      const undoId = `DEV_UNDO_${Date.now()}`;
      devUndoStack.push({
        undoId,
        prevDoneMapJson: JSON.stringify(localDoneMap),
        prevQuestionMapJson: JSON.stringify(localQMap),
        prevDesignerMapJson: JSON.stringify(designerMap),
        prevHiddenMapJson: JSON.stringify(localHiddenMap)
      });
      if (devUndoStack.length > 15) devUndoStack.shift();
      localHiddenMap[itemId] = Date.now();
      await saveChannelMap(LOCAL_DEV_HIDDEN_STORAGE_KEY, syncChannelId, localHiddenMap);
      const { state } = await loadDeveloperViewState();
      figma.ui.postMessage({
        type: "DEV_STATE_UPDATED",
        state,
        syncChannelId,
        toastMessage: "\u5DF2\u5220\u9664\u6B64\u6761\u8DDF\u8FDB",
        undoAction: { undoId }
      });
      return;
    }
    if (msg.type === "LOCATE_NODE") {
      const nodeId = String(msg.nodeId || "");
      const fallbackNodeIds = Array.isArray(msg.fallbackNodeIds) ? msg.fallbackNodeIds.map((id) => String(id || "")).filter(Boolean) : [];
      await locateCanvasNodeSafe(nodeId, fallbackNodeIds);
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
        notifyShort(String(msg.message));
      }
      return;
    }
  };
})();
