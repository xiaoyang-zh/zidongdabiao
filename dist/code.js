"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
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
  var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));

  // src/core.ts
  var BASELINE_PLUGIN_DATA_KEY = "ios27_screen_baseline_v1";
  var PAGE_STATE_PLUGIN_DATA_KEY = "ios27_page_tag_state_v1";
  var THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1e3;
  var ONE_DAY_MS = 1 * 24 * 60 * 60 * 1e3;
  var SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1e3;
  function formatTimestampToMinute(ms) {
    const d = new Date(ms);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const hours = String(d.getHours()).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  }
  function roundNum(val) {
    if (typeof val !== "number" || isNaN(val)) return 0;
    return Math.round(val * 10) / 10;
  }
  function safeToString(val) {
    if (val === null || val === void 0) return "";
    if (typeof val === "symbol") return "mixed";
    if (typeof val === "number") return String(roundNum(val));
    if (typeof val === "string") return val;
    try {
      return String(val);
    } catch (_err) {
      return "mixed";
    }
  }
  function getSafeComponentLinkKey(node, inheritedComponentRootKey, pathInComponent) {
    if (typeof node.id === "string" && node.id.includes(";")) {
      const sourceSubId = node.id.split(";").slice(1).join(";");
      return {
        currentCompKey: inheritedComponentRootKey || "INST_SUB",
        currentPath: pathInComponent,
        linkKey: `COMP_SUB::${sourceSubId}`
      };
    }
    let currentCompKey = inheritedComponentRootKey;
    let currentPath = pathInComponent;
    if (!currentCompKey) {
      if (node.type === "COMPONENT") {
        currentCompKey = `COMP:${node.id}`;
        currentPath = "ROOT";
      } else if (node.type === "INSTANCE") {
        let mainId = "";
        try {
          if (node.mainComponent && typeof node.mainComponent.id === "string") {
            mainId = node.mainComponent.id;
          }
        } catch (_err) {
          mainId = "";
        }
        currentCompKey = mainId ? `COMP:${mainId}` : `INST_NAME:${node.name || "instance"}`;
        currentPath = "ROOT";
      }
    }
    return {
      currentCompKey,
      currentPath,
      linkKey: currentCompKey ? `${currentCompKey}::${currentPath}` : void 0
    };
  }
  function summarizePaints(paints) {
    if (!Array.isArray(paints)) return "mixed";
    const visiblePaints = paints.filter((p) => p && p.visible !== false);
    if (visiblePaints.length === 0) return "none";
    return visiblePaints.map((p) => {
      var _a, _b, _c;
      if (p.type === "SOLID" && p.color) {
        const r = Math.round(((_a = p.color.r) != null ? _a : 0) * 255).toString(16).padStart(2, "0").toUpperCase();
        const g = Math.round(((_b = p.color.g) != null ? _b : 0) * 255).toString(16).padStart(2, "0").toUpperCase();
        const b = Math.round(((_c = p.color.b) != null ? _c : 0) * 255).toString(16).padStart(2, "0").toUpperCase();
        const a = typeof p.opacity === "number" ? Math.round(p.opacity * 100) : 100;
        return a < 100 ? `#${r}${g}${b}(${a}%)` : `#${r}${g}${b}`;
      }
      return p.type || "paint";
    }).join(",");
  }
  function collectTopLevelScreens(page) {
    const screens = [];
    if (!page || !Array.isArray(page.children)) return screens;
    const stack = [];
    for (let i = page.children.length - 1; i >= 0; i--) {
      stack.push(page.children[i]);
    }
    while (stack.length > 0) {
      const node = stack.pop();
      if (!node || node.visible === false) continue;
      if (node.type === "SECTION" && Array.isArray(node.children)) {
        for (let i = node.children.length - 1; i >= 0; i--) {
          stack.push(node.children[i]);
        }
        continue;
      }
      if (node.type === "FRAME" || node.type === "COMPONENT" || node.type === "COMPONENT_SET" || node.type === "INSTANCE") {
        screens.push(node);
      }
    }
    return screens;
  }
  function buildScreenSnapshot(screenNode) {
    var _a, _b, _c, _d;
    const elements = {};
    const rootIsAutoLayout = Boolean(
      screenNode.layoutMode && screenNode.layoutMode !== "NONE"
    );
    const rootCompInfo = getSafeComponentLinkKey(screenNode, "", "");
    const rootComponentKey = rootCompInfo.currentCompKey;
    elements[screenNode.id] = {
      id: screenNode.id,
      name: screenNode.name || "\u672A\u547D\u540D\u753B\u677F",
      type: screenNode.type,
      parentId: "",
      parentIsAutoLayout: false,
      isAutoLayout: rootIsAutoLayout,
      width: roundNum(screenNode.width),
      height: roundNum(screenNode.height),
      relX: 0,
      relY: 0,
      fillsSummary: summarizePaints(screenNode.fills),
      strokesSummary: summarizePaints(screenNode.strokes),
      cornerRadiusSummary: safeToString(screenNode.cornerRadius),
      opacity: typeof screenNode.opacity === "number" ? roundNum(screenNode.opacity) : 1,
      componentLinkKey: rootCompInfo.linkKey
    };
    const stack = [];
    if (Array.isArray(screenNode.children)) {
      for (let i = screenNode.children.length - 1; i >= 0; i--) {
        stack.push({
          node: screenNode.children[i],
          parent: screenNode,
          componentRootKey: rootComponentKey,
          pathInComponent: rootComponentKey ? `/${screenNode.children[i].name || i}` : ""
        });
      }
    }
    while (stack.length > 0) {
      const { node, parent, componentRootKey, pathInComponent } = stack.pop();
      if (!node || !node.id || node.visible === false) continue;
      let parentIsAutoLayout = false;
      let isAutoLayout = false;
      try {
        parentIsAutoLayout = Boolean(parent.layoutMode && parent.layoutMode !== "NONE");
        isAutoLayout = Boolean(node.layoutMode && node.layoutMode !== "NONE");
      } catch (_err) {
      }
      const compInfo = getSafeComponentLinkKey(node, componentRootKey, pathInComponent);
      const currentCompKey = compInfo.currentCompKey;
      const currentPath = compInfo.currentPath;
      const relX = parent.type === "GROUP" && typeof parent.x === "number" ? roundNum(((_a = node.x) != null ? _a : 0) - parent.x) : roundNum((_b = node.x) != null ? _b : 0);
      const relY = parent.type === "GROUP" && typeof parent.y === "number" ? roundNum(((_c = node.y) != null ? _c : 0) - parent.y) : roundNum((_d = node.y) != null ? _d : 0);
      let fillsSummary = "none";
      let strokesSummary = "none";
      let cornerRadiusSummary = "";
      let opacityVal = 1;
      try {
        fillsSummary = summarizePaints(node.fills);
      } catch (_e) {
      }
      try {
        strokesSummary = summarizePaints(node.strokes);
      } catch (_e) {
      }
      try {
        cornerRadiusSummary = safeToString(node.cornerRadius);
      } catch (_e) {
      }
      try {
        opacityVal = typeof node.opacity === "number" ? roundNum(node.opacity) : 1;
      } catch (_e) {
      }
      const snap = {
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
        componentLinkKey: compInfo.linkKey
      };
      if (node.type === "TEXT") {
        try {
          snap.characters = typeof node.characters === "string" ? node.characters : "";
          if (typeof node.fontSize === "number") {
            snap.fontSize = roundNum(node.fontSize);
          }
          if (node.fontName && typeof node.fontName === "object" && "family" in node.fontName) {
            snap.fontFamily = node.fontName.family;
            snap.fontStyle = node.fontName.style;
          }
        } catch (_e) {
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
            pathInComponent: currentCompKey ? `${currentPath}/${child.name || i}` : ""
          });
        }
      }
    }
    return {
      screenId: screenNode.id,
      screenName: screenNode.name || "\u672A\u547D\u540D\u8BBE\u8BA1\u56FE",
      updatedAt: Date.now(),
      elements
    };
  }
  function diffElementSnapshots(prev, curr, screenId, screenName) {
    var _a, _b;
    const reasons = [];
    let changedText = false;
    let changedStyle = false;
    let changedSize = false;
    let changedPosition = false;
    if (curr.type === "TEXT" && prev.characters !== curr.characters) {
      changedText = true;
      const previewText = (curr.characters || "").length > 18 ? (curr.characters || "").slice(0, 18) + "..." : curr.characters || "";
      reasons.push(`\u6587\u6848\u6539\u4E3A\u300C${previewText}\u300D`);
    }
    if (curr.type === "TEXT") {
      if (prev.fontSize !== curr.fontSize && curr.fontSize !== void 0) {
        changedStyle = true;
        reasons.push(`\u5B57\u53F7\u7531 ${(_a = prev.fontSize) != null ? _a : "\u539F\u503C"} \u6539\u4E3A ${curr.fontSize}`);
      }
      if ((prev.fontFamily !== curr.fontFamily || prev.fontStyle !== curr.fontStyle) && curr.fontFamily) {
        changedStyle = true;
        reasons.push(`\u5B57\u4F53\u6539\u4E3A ${curr.fontFamily} ${curr.fontStyle || ""}`.trim());
      }
    }
    if (prev.fillsSummary !== curr.fillsSummary) {
      changedStyle = true;
      if (curr.fillsSummary === "none") {
        reasons.push("\u79FB\u9664\u4E86\u586B\u5145\u989C\u8272");
      } else if (curr.fillsSummary && curr.fillsSummary.startsWith("#")) {
        reasons.push(
          `${curr.type === "TEXT" ? "\u6587\u5B57\u989C\u8272" : "\u586B\u5145\u989C\u8272"}\u6539\u4E3A ${curr.fillsSummary}`
        );
      } else {
        reasons.push("\u8C03\u6574\u4E86\u586B\u5145\u6837\u5F0F");
      }
    }
    if (prev.strokesSummary !== curr.strokesSummary) {
      changedStyle = true;
      reasons.push("\u8C03\u6574\u4E86\u63CF\u8FB9\u6837\u5F0F");
    }
    if (prev.cornerRadiusSummary !== curr.cornerRadiusSummary) {
      changedStyle = true;
      reasons.push(`\u5706\u89D2\u6539\u4E3A ${curr.cornerRadiusSummary}`);
    }
    if (prev.opacity !== curr.opacity) {
      changedStyle = true;
      reasons.push(`\u900F\u660E\u5EA6\u6539\u4E3A ${Math.round(((_b = curr.opacity) != null ? _b : 1) * 100)}%`);
    }
    if (Math.abs(prev.width - curr.width) >= 0.5 || Math.abs(prev.height - curr.height) >= 0.5) {
      changedSize = true;
      if (!changedText) {
        reasons.push(`\u5C3A\u5BF8\u7531 ${prev.width}\xD7${prev.height} \u6539\u4E3A ${curr.width}\xD7${curr.height}`);
      }
    }
    if (prev.parentId !== "" && (Math.abs(prev.relX - curr.relX) >= 0.5 || Math.abs(prev.relY - curr.relY) >= 0.5)) {
      changedPosition = true;
      if (!changedText && !changedSize && !changedStyle) {
        reasons.push("\u8C03\u6574\u4E86\u4F4D\u7F6E\u5E03\u5C40");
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
      description: reasons.join("\uFF0C") || "\u8C03\u6574\u4E86\u5143\u7D20\u6837\u5F0F",
      componentLinkKey: curr.componentLinkKey
    };
  }
  function compareScreenWithBaseline(baseline, current) {
    const rawDiffMap = /* @__PURE__ */ new Map();
    const updatedElements = __spreadValues({}, baseline.elements);
    let hasSilentMerge = false;
    for (const prevId of Object.keys(baseline.elements)) {
      if (!current.elements[prevId]) {
        delete updatedElements[prevId];
        hasSilentMerge = true;
      }
    }
    for (const [currId, currSnap] of Object.entries(current.elements)) {
      const prevSnap = baseline.elements[currId];
      if (!prevSnap) {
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
        silentMergeUpdatedBaseline: __spreadProps(__spreadValues({}, baseline), {
          updatedAt: hasSilentMerge ? Date.now() : baseline.updatedAt,
          elements: updatedElements
        }),
        hasSilentMerge
      };
    }
    const ancestorsOfChangedNodes = /* @__PURE__ */ new Set();
    const parentsWithSizeOrContentChange = /* @__PURE__ */ new Set();
    for (const diff of rawDiffMap.values()) {
      if (diff.changedText || diff.changedSize || diff.changedStyle) {
        if (diff.parentId) {
          parentsWithSizeOrContentChange.add(diff.parentId);
        }
      }
      let pId = diff.parentId;
      while (pId) {
        ancestorsOfChangedNodes.add(pId);
        const pSnap = current.elements[pId];
        if (pSnap && pSnap.parentId) {
          parentsWithSizeOrContentChange.add(pSnap.parentId);
        }
        pId = pSnap ? pSnap.parentId : "";
      }
    }
    const validDiffs = [];
    for (const diff of rawDiffMap.values()) {
      if (ancestorsOfChangedNodes.has(diff.nodeId) && !diff.changedText && !diff.changedStyle) {
        updatedElements[diff.nodeId] = current.elements[diff.nodeId];
        hasSilentMerge = true;
        continue;
      }
      if (diff.parentIsAutoLayout && diff.changedPosition && !diff.changedText && !diff.changedStyle && !diff.changedSize && parentsWithSizeOrContentChange.has(diff.parentId)) {
        updatedElements[diff.nodeId] = current.elements[diff.nodeId];
        hasSilentMerge = true;
        continue;
      }
      validDiffs.push(diff);
    }
    return {
      validDiffs,
      silentMergeUpdatedBaseline: __spreadProps(__spreadValues({}, baseline), {
        updatedAt: hasSilentMerge ? Date.now() : baseline.updatedAt,
        elements: updatedElements
      }),
      hasSilentMerge
    };
  }
  function mergeDiffsIntoPendingItems(allDiffs, existingPending, nowMs = Date.now()) {
    const existingById = /* @__PURE__ */ new Map();
    for (const item of existingPending) {
      existingById.set(item.id, item);
    }
    const groupedMap = /* @__PURE__ */ new Map();
    for (const diff of allDiffs) {
      const groupKey = diff.componentLinkKey ? `COMP_LINK:::${diff.componentLinkKey}:::${diff.description}` : `NODE:::${diff.nodeId}`;
      let group = groupedMap.get(groupKey);
      if (!group) {
        group = { groupKey, diffs: [] };
        groupedMap.set(groupKey, group);
      }
      group.diffs.push(diff);
    }
    const nextPending = [];
    for (const { groupKey, diffs } of groupedMap.values()) {
      const first = diffs[0];
      const candidates = diffs.map((d) => ({
        nodeId: d.nodeId,
        nodeName: d.nodeName,
        screenId: d.screenId,
        screenName: d.screenName
      }));
      const prevItem = existingById.get(groupKey);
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
      const description = prevItem && prevItem.userEdited ? prevItem.description : first.description;
      nextPending.push({
        id: groupKey,
        targetNodeId: selectedCandidate.nodeId,
        targetNodeName: selectedCandidate.nodeName,
        screenId: selectedCandidate.screenId,
        screenName: selectedCandidate.screenName,
        description,
        userEdited: prevItem == null ? void 0 : prevItem.userEdited,
        checked,
        detectedAt,
        timestamp,
        candidates,
        componentLinkKey: first.componentLinkKey
      });
    }
    nextPending.sort((a, b) => b.detectedAt - a.detectedAt);
    return nextPending;
  }
  function runAutoCleanupOnState(state, nowMs = Date.now()) {
    const validPending = [];
    const expiredPendingItems = [];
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
    const hasChanges = expiredPendingItems.length > 0 || validFollowUp.length !== state.followUpItems.length || validLogs.length !== state.logItems.length;
    return {
      cleanedState: {
        pendingItems: validPending,
        followUpItems: validFollowUp,
        logItems: validLogs
      },
      expiredPendingItems,
      hasChanges
    };
  }
  function formatAnnotationLabel(timestamp, description) {
    return `${timestamp} \xB7 ${description.trim()}`;
  }
  function extractCleanDescriptionFromAnnotation(rawText) {
    const trimmed = (rawText || "").trim();
    const prefixRegex = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s*[·\-｜|]\s*/;
    return trimmed.replace(prefixRegex, "").trim();
  }

  // src/code.ts
  figma.showUI(__html__, {
    width: 440,
    height: 580,
    themeColors: false
  });
  var isProcessing = false;
  var autoScanTimer = null;
  function loadPageTagState(page) {
    try {
      const raw = page.getPluginData(PAGE_STATE_PLUGIN_DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          pendingItems: Array.isArray(parsed.pendingItems) ? parsed.pendingItems : [],
          followUpItems: Array.isArray(parsed.followUpItems) ? parsed.followUpItems : [],
          logItems: Array.isArray(parsed.logItems) ? parsed.logItems : []
        };
      }
    } catch (_err) {
    }
    return {
      pendingItems: [],
      followUpItems: [],
      logItems: []
    };
  }
  function savePageTagState(page, state) {
    try {
      page.setPluginData(PAGE_STATE_PLUGIN_DATA_KEY, JSON.stringify(state));
    } catch (_err) {
    }
  }
  function loadScreenBaseline(screenNode) {
    try {
      const chunkCountStr = screenNode.getPluginData(`${BASELINE_PLUGIN_DATA_KEY}_chunks`);
      if (chunkCountStr) {
        const count = parseInt(chunkCountStr, 10);
        if (count > 0) {
          let fullJson = "";
          for (let i = 0; i < count; i++) {
            fullJson += screenNode.getPluginData(`${BASELINE_PLUGIN_DATA_KEY}_${i}`);
          }
          const parsed = JSON.parse(fullJson);
          if (parsed && parsed.elements) return parsed;
        }
      }
      const raw = screenNode.getPluginData(BASELINE_PLUGIN_DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.elements) {
          return parsed;
        }
      }
    } catch (_err) {
    }
    return null;
  }
  function saveScreenBaseline(screenNode, baseline) {
    try {
      const json = JSON.stringify(baseline);
      const CHUNK_SIZE = 65e3;
      if (json.length <= CHUNK_SIZE) {
        screenNode.setPluginData(BASELINE_PLUGIN_DATA_KEY, json);
        screenNode.setPluginData(`${BASELINE_PLUGIN_DATA_KEY}_chunks`, "");
      } else {
        const totalChunks = Math.ceil(json.length / CHUNK_SIZE);
        screenNode.setPluginData(BASELINE_PLUGIN_DATA_KEY, "");
        screenNode.setPluginData(`${BASELINE_PLUGIN_DATA_KEY}_chunks`, String(totalChunks));
        for (let i = 0; i < totalChunks; i++) {
          screenNode.setPluginData(
            `${BASELINE_PLUGIN_DATA_KEY}_${i}`,
            json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
          );
        }
      }
    } catch (_err) {
    }
  }
  async function mergePendingItemIntoBaseline(item) {
    const screenGroups = /* @__PURE__ */ new Map();
    for (const cand of item.candidates) {
      let list = screenGroups.get(cand.screenId);
      if (!list) {
        list = [];
        screenGroups.set(cand.screenId, list);
      }
      list.push(cand.nodeId);
    }
    for (const [screenId, nodeIds] of screenGroups.entries()) {
      const screenNode = await figma.getNodeByIdAsync(screenId);
      if (!screenNode || screenNode.removed) continue;
      const currentSnap = buildScreenSnapshot(screenNode);
      const baseline = loadScreenBaseline(screenNode) || currentSnap;
      for (const nid of nodeIds) {
        if (currentSnap.elements[nid]) {
          baseline.elements[nid] = currentSnap.elements[nid];
        }
      }
      baseline.updatedAt = Date.now();
      saveScreenBaseline(screenNode, baseline);
    }
  }
  async function setNodeAnnotationSafe(nodeId, labelText) {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node || node.removed) return false;
    let target = node;
    while (target && target.type !== "PAGE" && target.type !== "DOCUMENT") {
      if ("annotations" in target) {
        break;
      }
      target = target.parent;
    }
    if (!target || !("annotations" in target)) {
      return false;
    }
    try {
      if (labelText === null || labelText.trim() === "") {
        target.annotations = [];
      } else {
        target.annotations = [{ label: labelText }];
      }
      return true;
    } catch (_err) {
      return false;
    }
  }
  function findOwningScreen(node) {
    let curr = node;
    let lastValidScreen = null;
    while (curr && curr.type !== "PAGE" && curr.type !== "DOCUMENT") {
      if (curr.type === "FRAME" || curr.type === "COMPONENT" || curr.type === "COMPONENT_SET" || curr.type === "INSTANCE") {
        lastValidScreen = curr;
      }
      curr = curr.parent;
    }
    return lastValidScreen;
  }
  async function performAutoSyncAndScan() {
    if (isProcessing) return;
    isProcessing = true;
    try {
      const page = figma.currentPage;
      let state = loadPageTagState(page);
      const nowMs = Date.now();
      const cleanupRes = runAutoCleanupOnState(state, nowMs);
      state = cleanupRes.cleanedState;
      if (cleanupRes.expiredPendingItems.length > 0) {
        for (const expiredItem of cleanupRes.expiredPendingItems) {
          await mergePendingItemIntoBaseline(expiredItem);
        }
      }
      const screens = collectTopLevelScreens(page);
      const allDiffs = [];
      for (let i = 0; i < screens.length; i++) {
        try {
          const screen = screens[i];
          const currentSnapshot = buildScreenSnapshot(screen);
          const existingBaseline = loadScreenBaseline(screen);
          if (!existingBaseline) {
            saveScreenBaseline(screen, currentSnapshot);
            continue;
          }
          const { validDiffs, silentMergeUpdatedBaseline, hasSilentMerge } = compareScreenWithBaseline(existingBaseline, currentSnapshot);
          if (hasSilentMerge) {
            saveScreenBaseline(screen, silentMergeUpdatedBaseline);
          }
          for (const d of validDiffs) {
            allDiffs.push(d);
          }
        } catch (_screenErr) {
          continue;
        }
      }
      state.pendingItems = mergeDiffsIntoPendingItems(allDiffs, state.pendingItems, nowMs);
      savePageTagState(page, state);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        pageName: page.name,
        screenCount: screens.length,
        state
      });
    } catch (_err) {
      figma.ui.postMessage({
        type: "ERROR",
        message: "\u8BFB\u53D6\u5F53\u524D\u9875\u9762\u8BBE\u8BA1\u56FE\u65F6\u9047\u5230\u95EE\u9898\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5"
      });
    } finally {
      isProcessing = false;
    }
  }
  function scheduleAutoScan(delayMs = 450) {
    if (autoScanTimer) {
      clearTimeout(autoScanTimer);
    }
    autoScanTimer = setTimeout(() => {
      performAutoSyncAndScan();
    }, delayMs);
  }
  figma.on("currentpagechange", () => {
    scheduleAutoScan(150);
  });
  figma.on("selectionchange", () => {
    scheduleAutoScan(300);
  });
  setInterval(() => {
    if (!isProcessing) {
      performAutoSyncAndScan();
    }
  }, 2200);
  figma.ui.onmessage = async (msg) => {
    if (!msg || typeof msg.type !== "string") return;
    if (msg.type === "INIT") {
      await performAutoSyncAndScan();
      return;
    }
    if (msg.type === "RESIZE_WINDOW") {
      const w = Math.max(360, Math.min(1200, Math.round(Number(msg.width) || 440)));
      const h = Math.max(360, Math.min(1050, Math.round(Number(msg.height) || 580)));
      figma.ui.resize(w, h);
      return;
    }
    if (msg.type === "LOCATE_NODE") {
      const nodeId = String(msg.nodeId || "");
      if (!nodeId) return;
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node || node.removed || !("visible" in node)) {
        figma.notify("\u8BE5\u5BF9\u8C61\u5728\u753B\u5E03\u4E0A\u5DF2\u4E0D\u5B58\u5728");
        return;
      }
      figma.currentPage.selection = [node];
      figma.viewport.scrollAndZoomIntoView([node]);
      return;
    }
    if (msg.type === "TOGGLE_PENDING_CHECK") {
      const page = figma.currentPage;
      const state = loadPageTagState(page);
      const target = state.pendingItems.find((i) => i.id === msg.itemId);
      if (target) {
        target.checked = Boolean(msg.checked);
        savePageTagState(page, state);
        figma.ui.postMessage({
          type: "STATE_UPDATED",
          pageName: page.name,
          state
        });
      }
      return;
    }
    if (msg.type === "EDIT_PENDING_DESC") {
      const page = figma.currentPage;
      const state = loadPageTagState(page);
      const target = state.pendingItems.find((i) => i.id === msg.itemId);
      const newDesc = String(msg.description || "").trim();
      if (target && newDesc) {
        target.description = newDesc;
        target.userEdited = true;
        savePageTagState(page, state);
        figma.ui.postMessage({
          type: "STATE_UPDATED",
          pageName: page.name,
          state
        });
      }
      return;
    }
    if (msg.type === "SELECT_PENDING_CANDIDATE") {
      const page = figma.currentPage;
      const state = loadPageTagState(page);
      const target = state.pendingItems.find((i) => i.id === msg.itemId);
      if (target) {
        const cand = target.candidates.find((c) => c.nodeId === msg.nodeId);
        if (cand) {
          target.targetNodeId = cand.nodeId;
          target.targetNodeName = cand.nodeName;
          target.screenId = cand.screenId;
          target.screenName = cand.screenName;
          savePageTagState(page, state);
          figma.ui.postMessage({
            type: "STATE_UPDATED",
            pageName: page.name,
            state
          });
        }
      }
      return;
    }
    if (msg.type === "IGNORE_PENDING_ITEM") {
      const page = figma.currentPage;
      const state = loadPageTagState(page);
      const idx = state.pendingItems.findIndex((i) => i.id === msg.itemId);
      if (idx !== -1) {
        const [ignoredItem] = state.pendingItems.splice(idx, 1);
        await mergePendingItemIntoBaseline(ignoredItem);
        savePageTagState(page, state);
        figma.ui.postMessage({
          type: "STATE_UPDATED",
          pageName: page.name,
          state
        });
        figma.notify("\u5DF2\u5FFD\u7565\u8BE5\u9879\u6539\u52A8\u5E76\u66F4\u65B0\u57FA\u51C6");
      }
      return;
    }
    if (msg.type === "SUBMIT_PENDING_ITEMS") {
      const page = figma.currentPage;
      const state = loadPageTagState(page);
      const toSubmit = state.pendingItems.filter((i) => i.checked);
      if (toSubmit.length === 0) {
        figma.notify("\u8BF7\u5148\u52FE\u9009\u9700\u8981\u63D0\u4EA4\u6253\u6807\u7684\u6539\u52A8\u9879");
        return;
      }
      const nowMs = Date.now();
      const nowFormatted = formatTimestampToMinute(nowMs);
      let annotatedCount = 0;
      for (const item of toSubmit) {
        const submitTimestamp = nowFormatted;
        const labelText = formatAnnotationLabel(submitTimestamp, item.description);
        await setNodeAnnotationSafe(item.targetNodeId, labelText);
        await mergePendingItemIntoBaseline(item);
        annotatedCount++;
        const recordId = `REC_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
        state.followUpItems = state.followUpItems.filter(
          (f) => f.targetNodeId !== item.targetNodeId || f.completed
        );
        const newFollowUp = {
          id: recordId,
          targetNodeId: item.targetNodeId,
          targetNodeName: item.targetNodeName,
          screenId: item.screenId,
          screenName: item.screenName,
          description: item.description,
          timestamp: submitTimestamp,
          createdAt: nowMs,
          completed: false
        };
        const newLog = {
          id: recordId,
          targetNodeId: item.targetNodeId,
          targetNodeName: item.targetNodeName,
          screenId: item.screenId,
          screenName: item.screenName,
          description: item.description,
          timestamp: submitTimestamp,
          createdAt: nowMs,
          completed: false
        };
        state.followUpItems.unshift(newFollowUp);
        state.logItems.unshift(newLog);
      }
      state.pendingItems = state.pendingItems.filter((i) => !i.checked);
      savePageTagState(page, state);
      try {
        figma.commitUndo();
      } catch (_ignore) {
      }
      figma.notify(`\u5DF2\u63D0\u4EA4\u5E76\u6253\u6807 ${annotatedCount} \u9879\u6539\u52A8\uFF08\u6309 \u2318Z \u53EF\u64A4\u9500\uFF09`);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        pageName: page.name,
        state
      });
      return;
    }
    if (msg.type === "MANUAL_TAG_FROM_SELECTION") {
      const selection = figma.currentPage.selection;
      if (!selection || selection.length === 0) {
        figma.notify("\u8BF7\u5148\u5728\u753B\u5E03\u4E0A\u9009\u4E2D\u5DF2\u6DFB\u52A0\u5907\u6CE8\u7684\u5BF9\u8C61");
        figma.ui.postMessage({
          type: "TOAST_HINT",
          message: "\u8BF7\u5148\u5728\u753B\u5E03\u4E0A\u9009\u4E2D\u5DF2\u6DFB\u52A0\u5907\u6CE8\u7684\u5BF9\u8C61"
        });
        return;
      }
      const annotatedNodes = [];
      const visited = /* @__PURE__ */ new Set();
      const stack = [...selection];
      while (stack.length > 0) {
        const node = stack.pop();
        if (!node || visited.has(node.id)) continue;
        visited.add(node.id);
        const anns = node.annotations;
        if (Array.isArray(anns) && anns.length > 0) {
          const rawNote = anns[0].label || anns[0].labelMarkdown || "";
          if (String(rawNote).trim() !== "") {
            annotatedNodes.push(node);
          }
        }
        if ("children" in node && Array.isArray(node.children)) {
          for (const child of node.children) {
            stack.push(child);
          }
        }
      }
      if (annotatedNodes.length === 0) {
        figma.notify("\u9009\u4E2D\u7684\u5BF9\u8C61\u8FD8\u6CA1\u6709\u6DFB\u52A0 Figma \u5907\u6CE8\uFF0C\u8BF7\u5148\u6DFB\u52A0\u5907\u6CE8\u540E\u518D\u70B9\u624B\u52A8\u6253\u6807");
        figma.ui.postMessage({
          type: "TOAST_HINT",
          message: "\u9009\u4E2D\u7684\u5BF9\u8C61\u8FD8\u6CA1\u6709\u6DFB\u52A0 Figma \u5907\u6CE8\uFF0C\u8BF7\u5148\u6DFB\u52A0\u5907\u6CE8\u540E\u518D\u70B9\u624B\u52A8\u6253\u6807"
        });
        return;
      }
      const page = figma.currentPage;
      const state = loadPageTagState(page);
      const nowMs = Date.now();
      const nowFormatted = formatTimestampToMinute(nowMs);
      for (const node of annotatedNodes) {
        const anns = node.annotations;
        const rawNote = anns[0].label || anns[0].labelMarkdown || "";
        const cleanDesc = extractCleanDescriptionFromAnnotation(rawNote) || "\u624B\u52A8\u6253\u6807\u5907\u6CE8";
        const formattedLabel = formatAnnotationLabel(nowFormatted, cleanDesc);
        await setNodeAnnotationSafe(node.id, formattedLabel);
        const owningScreen = findOwningScreen(node);
        const screenId = owningScreen ? owningScreen.id : page.id;
        const screenName = owningScreen ? owningScreen.name : page.name;
        if (owningScreen) {
          const snap = buildScreenSnapshot(owningScreen);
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
          targetNodeName: node.name || node.type,
          screenId,
          screenName,
          description: cleanDesc,
          timestamp: nowFormatted,
          createdAt: nowMs,
          completed: false
        });
        state.logItems.unshift({
          id: recordId,
          targetNodeId: node.id,
          targetNodeName: node.name || node.type,
          screenId,
          screenName,
          description: cleanDesc,
          timestamp: nowFormatted,
          createdAt: nowMs,
          completed: false
        });
      }
      savePageTagState(page, state);
      figma.notify(`\u5DF2\u5C06 ${annotatedNodes.length} \u4E2A\u5BF9\u8C61\u7684\u5907\u6CE8\u52A0\u5165\u3010\u5F00\u53D1\u8DDF\u8FDB\u3011\u4E0E\u3010\u4FEE\u6539\u65E5\u5FD7\u3011`);
      figma.ui.postMessage({
        type: "MANUAL_TAG_SUCCESS",
        pageName: page.name,
        state
      });
      return;
    }
    if (msg.type === "TOGGLE_FOLLOWUP_COMPLETED") {
      const page = figma.currentPage;
      const state = loadPageTagState(page);
      const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
      if (!followItem) return;
      const nextCompleted = Boolean(msg.completed);
      const nowMs = Date.now();
      followItem.completed = nextCompleted;
      followItem.completedAt = nextCompleted ? nowMs : void 0;
      const logItem = state.logItems.find((l) => l.id === msg.itemId);
      if (logItem) {
        logItem.completed = nextCompleted;
        logItem.completedAt = nextCompleted ? nowMs : void 0;
      }
      if (nextCompleted) {
        await setNodeAnnotationSafe(followItem.targetNodeId, null);
        figma.notify("\u5DF2\u6807\u8BB0\u5B8C\u6210\uFF0C\u5E76\u81EA\u52A8\u64A4\u9664\u753B\u5E03\u4E0A\u7684\u5BF9\u5E94\u5907\u6CE8");
      } else {
        const restoredLabel = formatAnnotationLabel(followItem.timestamp, followItem.description);
        await setNodeAnnotationSafe(followItem.targetNodeId, restoredLabel);
        figma.notify("\u5DF2\u6062\u590D\u4E3A\u5F85\u8DDF\u8FDB\uFF0C\u5E76\u91CD\u65B0\u6302\u56DE\u753B\u5E03\u5907\u6CE8");
      }
      savePageTagState(page, state);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        pageName: page.name,
        state
      });
      return;
    }
    if (msg.type === "EDIT_FOLLOWUP_DESC") {
      const page = figma.currentPage;
      const state = loadPageTagState(page);
      const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
      const newDesc = String(msg.description || "").trim();
      if (!followItem || !newDesc) return;
      followItem.description = newDesc;
      const logItem = state.logItems.find((l) => l.id === msg.itemId);
      if (logItem) {
        logItem.description = newDesc;
      }
      if (!followItem.completed) {
        const updatedLabel = formatAnnotationLabel(followItem.timestamp, newDesc);
        await setNodeAnnotationSafe(followItem.targetNodeId, updatedLabel);
      }
      savePageTagState(page, state);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        pageName: page.name,
        state
      });
      return;
    }
  };
})();
