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
  var BASELINE_PLUGIN_DATA_KEY = "ios27_screen_baseline_v120";
  var LEGACY_BASELINE_KEYS = [
    "ios27_screen_baseline_v120",
    "ios27_screen_baseline_v2",
    "ios27_screen_baseline_v3",
    "ios27_screen_baseline_v1"
  ];
  var PAGE_STATE_PLUGIN_DATA_KEY = "ios27_page_tag_state_v120";
  var LEGACY_PAGE_STATE_KEYS = [
    "ios27_page_tag_state_v120"
  ];
  var FILTER_RULES_PLUGIN_DATA_KEY = "ios27_filter_rules_v120";
  var USER_PHRASE_MEMORY_KEY = "ios27_user_phrase_memory_v120";
  var SYNC_CHANNEL_PLUGIN_DATA_KEY = "ios27_collab_sync_channel_v200";
  var SHARED_COLLAB_NAMESPACE = "zidongdabiao_collab";
  var SHARED_COLLAB_FEED_KEY = "collab_feed_v200";
  var SHARED_COLLAB_CHANNEL_KEY = "collab_channel_v200";
  var DEFAULT_USER_PHRASE_MEMORY = {
    prefixReplacements: {},
    recentManualPhrases: [
      "\u8981\u4E0E\u9AD8\u4FDD\u771F\u4FDD\u6301\u4E00\u81F4",
      "\u6309\u6700\u65B0\u7EC4\u4EF6\u89C4\u8303\u66FF\u6362",
      "\u5BF9\u9F50\u89C6\u89C9\u95F4\u8DDD\u4E0E\u5B57\u53F7"
    ]
  };
  var DEFAULT_FILTER_RULES = {
    blockedKeywords: [
      "\u72B6\u6001\u680F",
      "Home\u6307\u793A\u5668",
      "\u5E95\u90E8TabBar",
      "\u5E95\u90E8tabbar",
      "\u9876\u90E8\u5BFC\u822A\u680F",
      "\u5BFC\u822A\u680F",
      "\u5BFC\u822A\u6761",
      "\u906E\u7F69",
      "\u80CC\u666F\u906E\u7F69",
      "\u952E\u76D8"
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
    filterMicroSpacing: true
  };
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
  function parseDisplayTimestampMs(timestamp, fallbackMs) {
    const s = String(timestamp != null ? timestamp : "").trim();
    const m = s.match(/^(?:(20\d{2})|(\d{2}))[-./](\d{1,2})[-./](\d{1,2})\s+(\d{1,2}):(\d{2})/);
    if (m) {
      const year = m[1] ? parseInt(m[1], 10) : 2e3 + parseInt(m[2], 10);
      const month = parseInt(m[3], 10) - 1;
      const day = parseInt(m[4], 10);
      const hour = parseInt(m[5], 10);
      const minute = parseInt(m[6], 10);
      const parsedMs = new Date(year, month, day, hour, minute, 0, 0).getTime();
      if (!isNaN(parsedMs)) {
        if (typeof fallbackMs === "number" && !isNaN(fallbackMs) && Math.abs(fallbackMs - parsedMs) < 6e4) {
          return fallbackMs;
        }
        return parsedMs;
      }
    }
    return typeof fallbackMs === "number" && !isNaN(fallbackMs) ? fallbackMs : 0;
  }
  function roundNum(val) {
    if (typeof val !== "number" || isNaN(val)) return 0;
    return Math.round(val * 10) / 10;
  }
  function formatPx(val) {
    if (val === null || val === void 0 || val === "") return "0px";
    if (typeof val === "number") return `${roundNum(val)}px`;
    const str = String(val).trim();
    if (str.toLowerCase() === "mixed") return "\u5206\u89D2\u5706\u89D2";
    if (/^\d+(\.\d+)?(\/\d+(\.\d+)?){3}$/.test(str)) {
      return str.split("/").map((s) => `${roundNum(Number(s))}px`).join("/");
    }
    if (str.endsWith("px") || str.endsWith("%")) return str;
    const num = Number(str);
    if (!isNaN(num)) return `${roundNum(num)}px`;
    return str;
  }
  function translateFontWeightToChinese(style) {
    if (!style) return "\u5E38\u89C4";
    const s = style.toLowerCase().trim();
    if (s.includes("semibold") || s.includes("demibold") || s.includes("semi bold")) return "\u534A\u7C97";
    if (s.includes("extrabold") || s.includes("ultrabold") || s.includes("heavy") || s.includes("black") || s.includes("bold")) return "\u52A0\u7C97";
    if (s.includes("medium")) return "\u4E2D\u7B49";
    if (s.includes("extralight") || s.includes("ultralight") || s.includes("thin") || s.includes("light")) return "\u7EC6\u4F53";
    if (s.includes("regular") || s.includes("normal") || s.includes("book") || s.includes("roman")) return "\u5E38\u89C4";
    return style;
  }
  function isMachineLayerName(rawName) {
    const trimmed = (rawName || "").trim();
    if (!trimmed) return true;
    if (/[\u4e00-\u9fa5]/.test(trimmed)) return false;
    const machinePattern = /^(frame|group|rectangle|rect|vector|ellipse|line|polygon|star|component|instance|section|bg|background|img|image|pic|picture|icon|ic|shape|mask|container|box|item|card|row|col|column|wrapper|layer|node|union|subtract|intersect|exclude|path|combined\s*shape|auto\s*layout|button|btn|tag|badge|avatar|header|footer|content|list|cell|bar|nav|tab)[\s_\-#\d.:/]*$/i;
    if (machinePattern.test(trimmed)) return true;
    if (/^[\d\s_\-#.:/]+$/.test(trimmed)) return true;
    return false;
  }
  function findFirstTextSnippetInNode(node, maxDepth = 4) {
    if (!node || maxDepth < 0 || node.visible === false) return "";
    if (node.type === "TEXT" && typeof node.characters === "string") {
      const clean = node.characters.trim().replace(/\s+/g, " ");
      if (clean) {
        return clean.length > 8 ? `${clean.slice(0, 8)}\u2026` : clean;
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        const found = findFirstTextSnippetInNode(child, maxDepth - 1);
        if (found) return found;
      }
    }
    return "";
  }
  function cleanNaturalLayerName(node, fallbackAncestorChineseName) {
    const raw = typeof (node == null ? void 0 : node.name) === "string" ? node.name.trim() : "";
    if (raw.includes("/")) {
      const parts = raw.split("/").map((p) => p.trim()).filter(Boolean);
      for (let i = parts.length - 1; i >= 0; i--) {
        if (!isMachineLayerName(parts[i])) {
          return parts[i];
        }
      }
    }
    if (raw && !isMachineLayerName(raw)) {
      const stripped = raw.replace(/\s+\d{4,}$/, "").trim();
      return stripped || raw;
    }
    if ((node == null ? void 0 : node.type) === "TEXT" && typeof node.characters === "string") {
      const txt = node.characters.trim().replace(/\s+/g, " ");
      if (txt) {
        const shortTxt = txt.length > 8 ? `${txt.slice(0, 8)}\u2026` : txt;
        return `${shortTxt}\u6587\u5B57`;
      }
      return "\u6587\u5B57";
    }
    const innerText = findFirstTextSnippetInNode(node, 4);
    if (innerText) {
      if (raw.toLowerCase().startsWith("bg") || raw.toLowerCase().includes("background")) {
        return `\u201C${innerText}\u201D\u5E95\u677F`;
      }
      return `\u201C${innerText}\u201D\u533A\u57DF`;
    }
    const lower = raw.toLowerCase();
    const prefix = fallbackAncestorChineseName ? `${fallbackAncestorChineseName}` : "";
    if (lower.startsWith("bg") || lower.includes("background") || (node == null ? void 0 : node.type) === "RECTANGLE") {
      return prefix ? `${prefix}\u80CC\u666F\u6846` : "\u80CC\u666F\u5E95\u677F";
    }
    if (lower.startsWith("img") || lower.startsWith("image") || lower.startsWith("pic") || lower.includes("avatar")) {
      return prefix ? `${prefix}\u914D\u56FE` : "\u914D\u56FE";
    }
    if (lower.includes("icon") || lower.startsWith("ic_") || isVectorOrShapeType((node == null ? void 0 : node.type) || "")) {
      return prefix ? `${prefix}\u56FE\u6807` : "\u56FE\u6807";
    }
    if (lower.includes("btn") || lower.includes("button")) {
      return prefix ? `${prefix}\u6309\u94AE` : "\u6309\u94AE";
    }
    if (lower.includes("card")) {
      return prefix ? `${prefix}\u5361\u7247` : "\u5361\u7247\u533A\u57DF";
    }
    if (fallbackAncestorChineseName) {
      return `${fallbackAncestorChineseName}\u5B50\u9879`;
    }
    switch (node == null ? void 0 : node.type) {
      case "INSTANCE":
      case "COMPONENT":
        return "\u7EC4\u4EF6\u6A21\u5757";
      case "FRAME":
      case "GROUP":
      case "SECTION":
        return "\u5185\u5BB9\u6A21\u5757";
      default:
        return "\u9875\u9762\u5143\u7D20";
    }
  }
  function summarizeCornerRadius(node) {
    if (!node) return "0px";
    try {
      const cr = node.cornerRadius;
      if (typeof cr === "number") {
        return `${roundNum(cr)}px`;
      }
      const tl = typeof node.topLeftRadius === "number" ? roundNum(node.topLeftRadius) : null;
      const tr = typeof node.topRightRadius === "number" ? roundNum(node.topRightRadius) : null;
      const br = typeof node.bottomRightRadius === "number" ? roundNum(node.bottomRightRadius) : null;
      const bl = typeof node.bottomLeftRadius === "number" ? roundNum(node.bottomLeftRadius) : null;
      if (tl !== null || tr !== null || br !== null || bl !== null) {
        const a = tl != null ? tl : 0;
        const b = tr != null ? tr : 0;
        const c = br != null ? br : 0;
        const d = bl != null ? bl : 0;
        if (a === b && b === c && c === d) {
          return `${a}px`;
        }
        return `${a}/${b}/${c}/${d}px`;
      }
      if (typeof cr === "symbol") {
        return "\u5206\u89D2\u5706\u89D2";
      }
    } catch (_e) {
    }
    return "0px";
  }
  function safeToString(val) {
    if (val === null || val === void 0) return "";
    if (typeof val === "symbol") return "\u591A\u6837\u5F0F";
    if (typeof val === "number") return String(roundNum(val));
    if (typeof val === "string") return val;
    try {
      return String(val);
    } catch (_err) {
      return "";
    }
  }
  function isVectorOrShapeType(type) {
    return type === "VECTOR" || type === "BOOLEAN_OPERATION" || type === "LINE" || type === "ELLIPSE" || type === "POLYGON" || type === "STAR";
  }
  function shouldAggregateAsVectorIcon(node) {
    if (!node) return false;
    if (isVectorOrShapeType(node.type)) return true;
    const nameLower = (node.name || "").toLowerCase();
    const isLikelyIconByName = nameLower.includes("icon") || nameLower.includes("ic_") || nameLower.includes("\u56FE\u6807") || nameLower.includes("arrow") || nameLower.includes("chevron") || nameLower.includes("logo");
    if (Array.isArray(node.children) && node.children.length > 0) {
      const allChildrenAreVectors = node.children.every(
        (c) => c && isVectorOrShapeType(c.type)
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
  function summarizeComponentProperties(node) {
    if (!node || node.type !== "INSTANCE") return "";
    try {
      if (node.componentProperties && typeof node.componentProperties === "object") {
        const parts = [];
        const keys = Object.keys(node.componentProperties).sort();
        for (const k of keys) {
          const prop = node.componentProperties[k];
          if (!prop || prop.value === void 0) continue;
          if (prop.type === "TEXT" || prop.type === "INSTANCE_SWAP") continue;
          const cleanKey = k.split("#")[0].trim();
          const valStr = safeToString(prop.value).trim();
          const lowerVal = valStr.toLowerCase();
          const zhVal = lowerVal === "true" || lowerVal === "on" || lowerVal === "yes" ? "\u5F00\u542F" : lowerVal === "false" || lowerVal === "off" || lowerVal === "no" ? "\u5173\u95ED" : lowerVal === "default" || lowerVal === "normal" ? "\u9ED8\u8BA4" : lowerVal === "selected" || lowerVal === "active" || lowerVal === "checked" ? "\u9009\u4E2D" : lowerVal === "unselected" || lowerVal === "unchecked" ? "\u672A\u9009\u4E2D" : lowerVal === "disabled" ? "\u7981\u7528" : valStr;
          parts.push(`${cleanKey}:${zhVal}`);
        }
        return parts.join("\uFF0C");
      }
    } catch (_err) {
    }
    return "";
  }
  function isBlockedByKeyword(nodeName, moduleName, rawName, blockedKeywords) {
    if (!Array.isArray(blockedKeywords) || blockedKeywords.length === 0) return false;
    const targets = [nodeName || "", moduleName || "", rawName || ""].map((s) => s.toLowerCase()).filter(Boolean);
    for (const kw of blockedKeywords) {
      const cleanKw = (kw || "").trim().toLowerCase();
      if (!cleanKw) continue;
      for (const t of targets) {
        if (t.includes(cleanKw)) return true;
      }
    }
    return false;
  }
  function isComponentLibraryScreen(screenNode, pageName) {
    if (!screenNode) return false;
    if (screenNode.type === "COMPONENT" || screenNode.type === "COMPONENT_SET") {
      return true;
    }
    const sName = String(screenNode.name || "").toLowerCase();
    const pName = String(pageName || "").toLowerCase();
    const libKeywords = ["\u7EC4\u4EF6", "\u56FE\u6807", "icon", "component", "\u57FA\u7840\u5E93", "\u89C4\u8303"];
    for (const kw of libKeywords) {
      if (sName.includes(kw) || pName.includes(kw)) return true;
    }
    return false;
  }
  function isDemoMockTextChange(newText, oldText) {
    const n = (newText || "").trim();
    const o = (oldText || "").trim();
    if (!n && !o) return true;
    if (n.length > 12 || o.length > 12) return true;
    const numPattern = /^[¥￥$€+\-]?\d+([.,:/\-]\d+)*[%人个条次万kmKMwW元折]?$/;
    if (numPattern.test(n) && numPattern.test(o)) return true;
    const timePattern = /^(\d{1,2}:\d{2}(:\d{2})?|\d{4}[\-./年]\d{1,2}[\-./月]\d{1,2}日?|\d{1,2}月\d{1,2}日)$/;
    if (timePattern.test(n) || timePattern.test(o)) return true;
    const phonePattern = /^1[3-9]\d[\d*]{4}\d{4}$/;
    if (phonePattern.test(n) || phonePattern.test(o)) return true;
    return false;
  }
  function getSafeComponentLinkKey(node, inheritedComponentRootKey, pathInComponent) {
    if (typeof node.id === "string" && node.id.includes(";")) {
      const parts = node.id.split(";");
      const sourceSubId = parts.slice(1).join(";");
      return {
        currentCompKey: inheritedComponentRootKey || `SOURCE:${sourceSubId}`,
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
        if (mainId) {
          currentCompKey = `COMP:${mainId}`;
          currentPath = "ROOT";
        }
      }
    }
    return {
      currentCompKey,
      currentPath,
      linkKey: currentCompKey ? `${currentCompKey}::${currentPath}` : void 0
    };
  }
  function summarizePaints(paints) {
    if (typeof paints === "symbol") return "\u591A\u8272\u6DF7\u5408";
    if (!Array.isArray(paints)) return "\u65E0";
    const visiblePaints = paints.filter(
      (p) => p && p.visible !== false && (typeof p.opacity !== "number" || Math.round(p.opacity * 100) > 0)
    );
    if (visiblePaints.length === 0) return "\u65E0";
    return visiblePaints.map((p) => {
      var _a, _b, _c;
      if (p.type === "SOLID" && p.color) {
        const r = Math.round(((_a = p.color.r) != null ? _a : 0) * 255).toString(16).padStart(2, "0").toUpperCase();
        const g = Math.round(((_b = p.color.g) != null ? _b : 0) * 255).toString(16).padStart(2, "0").toUpperCase();
        const b = Math.round(((_c = p.color.b) != null ? _c : 0) * 255).toString(16).padStart(2, "0").toUpperCase();
        const a = typeof p.opacity === "number" ? Math.round(p.opacity * 100) : 100;
        return a < 100 ? `#${r}${g}${b}\uFF08\u900F\u660E\u5EA6${a}%\uFF09` : `#${r}${g}${b}`;
      }
      if (p.type && String(p.type).includes("GRADIENT")) return "\u6E10\u53D8\u8272";
      if (p.type === "IMAGE") return "\u56FE\u7247\u586B\u5145";
      return "\u81EA\u5B9A\u4E49\u6837\u5F0F";
    }).join("\u3001");
  }
  function summarizeEffects(effects) {
    if (!Array.isArray(effects)) return "\u65E0";
    const visibleEffects = effects.filter((e) => e && e.visible !== false);
    if (visibleEffects.length === 0) return "\u65E0";
    return visibleEffects.map((e) => {
      if (e.type === "DROP_SHADOW") return "\u6295\u5F71";
      if (e.type === "INNER_SHADOW") return "\u5185\u9634\u5F71";
      if (e.type === "BACKGROUND_BLUR") return "\u80CC\u666F\u6A21\u7CCA";
      if (e.type === "LAYER_BLUR") return "\u56FE\u5C42\u6A21\u7CCA";
      return "\u6837\u5F0F\u6548\u679C";
    }).join("\u3001");
  }
  function isScreenLikeNode(node) {
    if (!node || node.visible === false) return false;
    return node.type === "FRAME" || node.type === "COMPONENT" || node.type === "COMPONENT_SET" || node.type === "INSTANCE";
  }
  function extractSectionsForPage(page) {
    const sections = [];
    const screenNodeMap = /* @__PURE__ */ new Map();
    if (!page || !Array.isArray(page.children)) {
      return { sections, screenNodeMap };
    }
    const pageId = page.id || "page";
    const pageName = page.name || "\u672A\u547D\u540D\u9875\u9762";
    const unsectionedScreens = [];
    for (const child of page.children) {
      if (!child || child.visible === false) continue;
      if (isScreenLikeNode(child)) {
        const sNode = {
          id: child.id,
          name: child.name || "\u672A\u547D\u540D\u753B\u677F",
          pageId,
          pageName,
          sectionId: `${pageId}__unsectioned`,
          sectionName: "\u672A\u5206\u533A\u753B\u677F"
        };
        unsectionedScreens.push(sNode);
        screenNodeMap.set(child.id, child);
        continue;
      }
      if (child.type === "SECTION" && Array.isArray(child.children)) {
        const secId = child.id;
        const secName = child.name || "\u672A\u547D\u540D\u5206\u533A";
        const screensInSec = [];
        const stack = [];
        for (let i = child.children.length - 1; i >= 0; i--) {
          stack.push({ item: child.children[i], prefix: "" });
        }
        while (stack.length > 0) {
          const { item, prefix } = stack.pop();
          if (!item || item.visible === false) continue;
          if (isScreenLikeNode(item)) {
            const displayName = prefix ? `${prefix} / ${item.name || "\u672A\u547D\u540D\u753B\u677F"}` : item.name || "\u672A\u547D\u540D\u753B\u677F";
            screensInSec.push({
              id: item.id,
              name: displayName,
              pageId,
              pageName,
              sectionId: secId,
              sectionName: secName
            });
            screenNodeMap.set(item.id, item);
          } else if (item.type === "SECTION" && Array.isArray(item.children)) {
            const nextPrefix = prefix ? `${prefix} / ${item.name}` : item.name || "\u5B50\u5206\u533A";
            for (let i = item.children.length - 1; i >= 0; i--) {
              stack.push({ item: item.children[i], prefix: nextPrefix });
            }
          }
        }
        if (screensInSec.length > 0) {
          sections.push({
            id: secId,
            name: secName,
            screens: screensInSec
          });
        }
      }
    }
    if (unsectionedScreens.length > 0) {
      sections.push({
        id: `${pageId}__unsectioned`,
        name: sections.length > 0 ? "\u672A\u5206\u533A\u753B\u677F" : "\u5168\u90E8\u753B\u677F",
        screens: unsectionedScreens
      });
    }
    return { sections, screenNodeMap };
  }
  function resolveScreensFromSelection(selection) {
    if (!selection || selection.length === 0) return [];
    const screenMap = /* @__PURE__ */ new Map();
    for (const item of selection) {
      if (!item || item.visible === false) continue;
      if (item.type === "SECTION" && Array.isArray(item.children)) {
        const stack = [...item.children].reverse();
        while (stack.length > 0) {
          const sub = stack.pop();
          if (!sub || sub.visible === false) continue;
          if (isScreenLikeNode(sub)) {
            screenMap.set(sub.id, sub);
          } else if (sub.type === "SECTION" && Array.isArray(sub.children)) {
            for (let i = sub.children.length - 1; i >= 0; i--) {
              stack.push(sub.children[i]);
            }
          }
        }
        continue;
      }
      let curr = item;
      let topScreen = null;
      while (curr && curr.type !== "PAGE" && curr.type !== "DOCUMENT") {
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
  function extractSingleNodeSnapshot(node, parent, childIndex, componentRootKey, pathInComponent, inheritedChineseName, moduleId, moduleName, insideInstance = false) {
    var _a, _b, _c, _d;
    let parentIsAutoLayout = false;
    let isAutoLayout = false;
    let layoutMode;
    let alignItemsSummary;
    let itemSpacing;
    let paddingTop;
    let paddingBottom;
    let paddingLeft;
    let paddingRight;
    try {
      parentIsAutoLayout = Boolean(parent.layoutMode && parent.layoutMode !== "NONE");
      isAutoLayout = Boolean(node.layoutMode && node.layoutMode !== "NONE");
      if (isAutoLayout) {
        layoutMode = String(node.layoutMode);
        const pAlign = safeToString(node.primaryAxisAlignItems) || "MIN";
        const cAlign = safeToString(node.counterAxisAlignItems) || "MIN";
        alignItemsSummary = `${pAlign}_${cAlign}`;
        if (typeof node.itemSpacing === "number") itemSpacing = roundNum(node.itemSpacing);
        if (typeof node.paddingTop === "number") paddingTop = roundNum(node.paddingTop);
        if (typeof node.paddingBottom === "number") paddingBottom = roundNum(node.paddingBottom);
        if (typeof node.paddingLeft === "number") paddingLeft = roundNum(node.paddingLeft);
        if (typeof node.paddingRight === "number") paddingRight = roundNum(node.paddingRight);
      }
    } catch (_err) {
    }
    const compInfo = getSafeComponentLinkKey(node, componentRootKey, pathInComponent);
    const currentCompKey = compInfo.currentCompKey;
    const currentPath = compInfo.currentPath;
    const isNodeInsideInstance = insideInstance || (parent == null ? void 0 : parent.type) === "INSTANCE" || typeof node.id === "string" && node.id.includes(";");
    const nextInsideInstance = isNodeInsideInstance || node.type === "INSTANCE";
    const relX = parent.type === "GROUP" && typeof parent.x === "number" ? roundNum(((_a = node.x) != null ? _a : 0) - parent.x) : roundNum((_b = node.x) != null ? _b : 0);
    const relY = parent.type === "GROUP" && typeof parent.y === "number" ? roundNum(((_c = node.y) != null ? _c : 0) - parent.y) : roundNum((_d = node.y) != null ? _d : 0);
    let fillsSummary = "\u65E0";
    let strokesSummary = "\u65E0";
    let strokeWeight;
    let effectsSummary = "\u65E0";
    let cornerRadiusSummary = "0px";
    let opacityVal = 1;
    try {
      fillsSummary = summarizePaints(node.fills);
    } catch (_e) {
    }
    try {
      strokesSummary = summarizePaints(node.strokes);
      if (strokesSummary !== "\u65E0" && typeof node.strokeWeight === "number") {
        strokeWeight = roundNum(node.strokeWeight);
      }
    } catch (_e) {
    }
    try {
      effectsSummary = summarizeEffects(node.effects);
    } catch (_e) {
    }
    try {
      cornerRadiusSummary = summarizeCornerRadius(node);
    } catch (_e) {
    }
    try {
      opacityVal = typeof node.opacity === "number" ? roundNum(node.opacity) : 1;
    } catch (_e) {
    }
    const cleanName = cleanNaturalLayerName(node, inheritedChineseName || moduleName);
    const nextChineseName = !isMachineLayerName(node.name || "") ? cleanName : inheritedChineseName || cleanName;
    const snapshot = {
      id: node.id,
      rawName: node.name || "",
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
      insideInstance: isNodeInsideInstance
    };
    if (node.type === "TEXT") {
      try {
        snapshot.characters = typeof node.characters === "string" ? node.characters : "";
        if (typeof node.fontSize === "number") {
          snapshot.fontSize = roundNum(node.fontSize);
        }
        if (node.fontName && typeof node.fontName === "object" && "family" in node.fontName) {
          snapshot.fontFamily = node.fontName.family;
          snapshot.fontStyle = node.fontName.style;
        }
      } catch (_e) {
      }
    }
    return {
      snapshot,
      currentCompKey,
      currentPath,
      nextChineseName,
      nextInsideInstance
    };
  }
  function isFullScreenWrapperChild(child, screenNode) {
    if (!child || !Array.isArray(child.children) || child.children.length <= 1) return false;
    const sw = Number(screenNode.width) || 375;
    const sh = Number(screenNode.height) || 812;
    const cw = Number(child.width) || 0;
    const ch = Number(child.height) || 0;
    if (cw >= sw * 0.75 && ch >= sh * 0.7) {
      const containerChildren = child.children.filter(
        (c) => c && c.visible !== false && (c.type === "FRAME" || c.type === "GROUP" || c.type === "INSTANCE" || c.type === "COMPONENT")
      );
      return containerChildren.length >= 2;
    }
    return false;
  }
  function mergeSingleNodeIntoBaseline(baseline, screenNode, targetNode, nodeId) {
    var _a;
    if (!baseline || !baseline.elements) return;
    if (!targetNode || targetNode.removed || targetNode.visible === false) {
      delete baseline.elements[nodeId];
      return;
    }
    const prevSnap = baseline.elements[targetNode.id];
    const parent = targetNode.parent || screenNode;
    let childIndex = (_a = prevSnap == null ? void 0 : prevSnap.childIndex) != null ? _a : 0;
    if (parent && Array.isArray(parent.children)) {
      const idx = parent.children.findIndex((c) => c && c.id === targetNode.id);
      if (idx !== -1) childIndex = idx;
    }
    const moduleId = (prevSnap == null ? void 0 : prevSnap.moduleId) || screenNode.id;
    const moduleName = (prevSnap == null ? void 0 : prevSnap.moduleName) || screenNode.name || "\u9875\u9762\u6A21\u5757";
    const snap = extractSingleNodeSnapshot(
      targetNode,
      parent,
      childIndex,
      "",
      "",
      moduleName,
      moduleId,
      moduleName
    );
    if ((prevSnap == null ? void 0 : prevSnap.componentLinkKey) && !snap.snapshot.componentLinkKey) {
      snap.snapshot.componentLinkKey = prevSnap.componentLinkKey;
    }
    baseline.elements[targetNode.id] = snap.snapshot;
    if (!prevSnap && Array.isArray(targetNode.children) && !shouldAggregateAsVectorIcon(targetNode)) {
      const stack = [];
      for (let i = targetNode.children.length - 1; i >= 0; i--) {
        stack.push({ node: targetNode.children[i], parent: targetNode, idx: i });
      }
      while (stack.length > 0) {
        const item = stack.pop();
        const cNode = item.node;
        if (!cNode || !cNode.id || cNode.visible === false) continue;
        const cSnap = extractSingleNodeSnapshot(
          cNode,
          item.parent,
          item.idx,
          snap.currentCompKey,
          "",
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
  async function buildScreenSnapshotAsync(screenNode, onNodeSlice, checkPauseOrCancel2, customYield) {
    const elements = {};
    const rootIsAutoLayout = Boolean(
      screenNode.layoutMode && screenNode.layoutMode !== "NONE"
    );
    const rootCompInfo = getSafeComponentLinkKey(screenNode, "", "");
    const rootComponentKey = rootCompInfo.currentCompKey;
    const cleanScreenName = cleanNaturalLayerName(screenNode) || screenNode.name || "\u672A\u547D\u540D\u8BBE\u8BA1\u56FE";
    elements[screenNode.id] = {
      id: screenNode.id,
      rawName: screenNode.name || "",
      name: cleanScreenName,
      type: screenNode.type,
      parentId: "",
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
      opacity: typeof screenNode.opacity === "number" ? roundNum(screenNode.opacity) : 1,
      componentLinkKey: rootCompInfo.linkKey,
      insideInstance: false
    };
    const stack = [];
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
          pathInComponent: rootComponentKey ? `/${child.name || i}` : "",
          inheritedChineseName: !isMachineLayerName(child.name || "") ? modName : "",
          moduleId: child.id,
          moduleName: modName,
          insideInstance: false
        });
      }
    }
    let processedCount = 0;
    let lastMacroYieldMs = Date.now();
    const yieldFn = customYield || (() => new Promise((resolve) => setTimeout(resolve, 4)));
    while (stack.length > 0) {
      const entry = stack.pop();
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
        if (checkPauseOrCancel2) {
          const cancelled = await checkPauseOrCancel2();
          if (cancelled) {
            throw new Error("ANALYSIS_CANCELLED");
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
            pathInComponent: snap.currentCompKey ? `${snap.currentPath}/${child.name || i}` : "",
            inheritedChineseName: snap.nextChineseName,
            moduleId: currentModuleId,
            moduleName: currentModuleName,
            insideInstance: snap.nextInsideInstance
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
  function inferActionKindFromDesc(desc) {
    const s = String(desc || "").trim();
    if (/^(?:统一)?新增/.test(s)) return "add";
    if (/^(?:统一)?(?:移除|删除)/.test(s)) return "delete";
    if (/^(?:统一)?替换/.test(s)) return "replace";
    return "modify";
  }
  function isMatchedByCustomRules(info, customRules) {
    if (!Array.isArray(customRules) || customRules.length === 0) return false;
    const n1 = (info.nodeName || "").toLowerCase();
    const n2 = (info.rawName || "").toLowerCase();
    const m1 = (info.moduleName || "").toLowerCase();
    const s1 = (info.screenName || "").toLowerCase();
    const desc = (info.description || "").toLowerCase();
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
      if (typeof rule.maxPxThreshold === "number" && rule.maxPxThreshold >= 0) {
        if (typeof info.deltaPx === "number") {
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
  function normalizeLegacyPaintSummary(raw) {
    if (!raw || raw === "none" || raw === "\u65E0") return "\u65E0";
    if (raw === "mixed" || raw === "\u591A\u8272\u6DF7\u5408") return "\u591A\u8272\u6DF7\u5408";
    const parts = raw.split(/[、,，]/).map((s) => s.trim()).filter(Boolean);
    const normalizedParts = [];
    for (const part of parts) {
      const lower = part.toLowerCase();
      if (lower === "none" || part === "\u65E0") continue;
      if (lower.includes("gradient") || part === "\u6E10\u53D8\u8272") {
        normalizedParts.push("\u6E10\u53D8\u8272");
        continue;
      }
      if (lower === "image" || part === "\u56FE\u7247\u586B\u5145") {
        normalizedParts.push("\u56FE\u7247\u586B\u5145");
        continue;
      }
      if (lower === "other" || part === "\u81EA\u5B9A\u4E49\u6837\u5F0F") {
        normalizedParts.push("\u81EA\u5B9A\u4E49\u6837\u5F0F");
        continue;
      }
      if (/\(\s*0%\s*\)|（透明度\s*0%\s*）/.test(part)) {
        continue;
      }
      const converted = part.replace(/\(\s*(\d+)%\s*\)/g, "\uFF08\u900F\u660E\u5EA6$1%\uFF09");
      normalizedParts.push(converted);
    }
    return normalizedParts.length > 0 ? normalizedParts.join("\u3001") : "\u65E0";
  }
  function normalizeLegacyComponentProps(raw) {
    if (raw === void 0) return void 0;
    if (!raw) return "";
    const items = raw.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    const out = [];
    for (const item of items) {
      const sepIdx = item.indexOf(":") !== -1 ? item.indexOf(":") : item.indexOf("=");
      if (sepIdx === -1) {
        out.push(item);
        continue;
      }
      const cleanKey = item.slice(0, sepIdx).split("#")[0].trim();
      const valStr = item.slice(sepIdx + 1).trim();
      const lowerVal = valStr.toLowerCase();
      const zhVal = lowerVal === "true" || lowerVal === "on" || lowerVal === "yes" ? "\u5F00\u542F" : lowerVal === "false" || lowerVal === "off" || lowerVal === "no" ? "\u5173\u95ED" : lowerVal === "default" || lowerVal === "normal" ? "\u9ED8\u8BA4" : lowerVal === "selected" || lowerVal === "active" || lowerVal === "checked" ? "\u9009\u4E2D" : lowerVal === "unselected" || lowerVal === "unchecked" ? "\u672A\u9009\u4E2D" : lowerVal === "disabled" ? "\u7981\u7528" : valStr;
      out.push(`${cleanKey}:${zhVal}`);
    }
    return out.join("\uFF0C");
  }
  function extractChangedComponentStateOnly(prevRaw, currRaw) {
    const prevNorm = normalizeLegacyComponentProps(prevRaw);
    const currNorm = normalizeLegacyComponentProps(currRaw);
    if (!prevNorm || !currNorm || prevNorm === currNorm) return "";
    const parseMap = (str) => {
      const map = /* @__PURE__ */ new Map();
      for (const part of str.split("\uFF0C")) {
        const idx = part.indexOf(":");
        if (idx !== -1) {
          map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
        }
      }
      return map;
    };
    const prevMap = parseMap(prevNorm);
    const currMap = parseMap(currNorm);
    const changedParts = [];
    for (const [k, currVal] of currMap.entries()) {
      const prevVal = prevMap.get(k);
      if (prevVal !== void 0 && prevVal !== currVal) {
        changedParts.push(`${k}:${currVal}`);
      }
    }
    return changedParts.join("\uFF0C");
  }
  function getItemIgnoreSignature(item) {
    return `${item.targetNodeId}:::${item.category}:::${item.unifiedSummary || item.description || ""}`;
  }
  function diffElementSnapshotsToItems(prev, curr, screenId, screenName, filterRules = DEFAULT_FILTER_RULES, isComponentLib = false) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    const diffs = [];
    const objName = curr.name || "\u5143\u7D20";
    const moduleId = curr.moduleId || screenId;
    const moduleName = curr.moduleName || screenName;
    if (isBlockedByKeyword(objName, moduleName, curr.rawName, filterRules.blockedKeywords)) {
      return diffs;
    }
    const isInsideSubComponent = Boolean(curr.insideInstance || curr.type === "INSTANCE");
    const skipStyleBecauseOfInstance = !isComponentLib && !filterRules.checkInstanceInternalStyle && isInsideSubComponent;
    const pushDiff = (category, description, unifiedDescription, newValueSummary, flags, pinnedProperties = [], deltaPx) => {
      if (isMatchedByCustomRules(
        {
          nodeName: objName,
          rawName: curr.rawName,
          moduleName,
          screenName,
          category,
          description,
          deltaPx
        },
        filterRules.customRules
      )) {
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
        componentLinkKey: curr.componentLinkKey
      });
    };
    if (filterRules.enableText && curr.type === "TEXT" && prev.characters !== curr.characters) {
      const skipMock = filterRules.filterDemoMockText && !isComponentLib && isDemoMockTextChange(curr.characters, prev.characters);
      if (!skipMock) {
        const newTxt = (curr.characters || "").length > 20 ? (curr.characters || "").slice(0, 20) + "\u2026" : curr.characters || "\u7A7A";
        pushDiff(
          "\u6587\u5B57\u5185\u5BB9",
          `\u6587\u6848\u6539\u4E3A\u201C${newTxt}\u201D`,
          `\u6587\u6848\u7EDF\u4E00\u6539\u4E3A\u201C${newTxt}\u201D`,
          `\u6587\u6848\u6539\u4E3A\u201C${newTxt}\u201D`,
          { changedText: true },
          []
        );
      }
    }
    if (skipStyleBecauseOfInstance) {
      return diffs;
    }
    if (filterRules.enableFontSize && curr.type === "TEXT" && prev.fontSize !== void 0 && curr.fontSize !== void 0 && prev.fontSize !== curr.fontSize) {
      const newPx = `${curr.fontSize}px`;
      const fontDelta = Math.abs(curr.fontSize - prev.fontSize);
      pushDiff(
        "\u5B57\u53F7\u5927\u5C0F",
        `\u5B57\u53F7\u6539\u4E3A ${newPx}`,
        `\u5B57\u53F7\u7EDF\u4E00\u6539\u4E3A ${newPx}`,
        `\u5B57\u53F7\u6539\u4E3A ${newPx}`,
        { changedStyle: true },
        ["fontSize"],
        fontDelta
      );
    }
    if (filterRules.enableFontWeight && curr.type === "TEXT" && (prev.fontStyle !== curr.fontStyle || prev.fontFamily !== curr.fontFamily) && (curr.fontStyle || curr.fontFamily)) {
      const oldWeight = translateFontWeightToChinese(prev.fontStyle);
      const newWeight = translateFontWeightToChinese(curr.fontStyle);
      if (prev.fontStyle && curr.fontStyle && prev.fontStyle !== curr.fontStyle && oldWeight !== newWeight) {
        pushDiff(
          "\u5B57\u4F53\u7C97\u7EC6",
          `\u5B57\u91CD\u6539\u4E3A${newWeight}`,
          `\u5B57\u91CD\u7EDF\u4E00\u6539\u4E3A${newWeight}`,
          `\u5B57\u91CD\u6539\u4E3A${newWeight}`,
          { changedStyle: true },
          ["fontWeight", "fontStyle"]
        );
      } else if (prev.fontFamily && curr.fontFamily && prev.fontFamily !== curr.fontFamily) {
        pushDiff(
          "\u5B57\u4F53\u7C97\u7EC6",
          `\u5B57\u4F53\u6539\u4E3A ${curr.fontFamily}\uFF08${newWeight}\uFF09`,
          `\u5B57\u4F53\u7EDF\u4E00\u6539\u4E3A ${curr.fontFamily}\uFF08${newWeight}\uFF09`,
          `\u5B57\u4F53\u6539\u4E3A ${curr.fontFamily}\uFF08${newWeight}\uFF09`,
          { changedStyle: true },
          ["fontFamily", "fontStyle"]
        );
      }
    }
    if (filterRules.enableColor) {
      const prevFill = normalizeLegacyPaintSummary(prev.fillsSummary);
      const currFill = normalizeLegacyPaintSummary(curr.fillsSummary);
      const involvesImageFill = prevFill.includes("\u56FE\u7247\u586B\u5145") || currFill.includes("\u56FE\u7247\u586B\u5145");
      if (curr.type !== "GROUP" && !involvesImageFill && prevFill !== currFill) {
        const colorKind = curr.type === "TEXT" ? "\u6587\u5B57\u989C\u8272" : "\u80CC\u666F\u989C\u8272";
        if (currFill === "\u65E0") {
          pushDiff(
            "\u989C\u8272\u4E0E\u900F\u660E\u5EA6",
            `\u79FB\u9664\u4E86${colorKind}`,
            `\u7EDF\u4E00\u79FB\u9664\u4E86${colorKind}`,
            `\u79FB\u9664\u4E86${colorKind}`,
            { changedStyle: true },
            ["fills"]
          );
        } else {
          pushDiff(
            "\u989C\u8272\u4E0E\u900F\u660E\u5EA6",
            `${colorKind}\u6539\u4E3A ${currFill}`,
            `${colorKind}\u7EDF\u4E00\u6539\u4E3A ${currFill}`,
            `${colorKind}\u6539\u4E3A ${currFill}`,
            { changedStyle: true },
            ["fills"]
          );
        }
      }
      if (prev.opacity !== void 0 && curr.opacity !== void 0 && prev.opacity !== curr.opacity) {
        const newOp = `${Math.round(((_a = curr.opacity) != null ? _a : 1) * 100)}%`;
        pushDiff(
          "\u989C\u8272\u4E0E\u900F\u660E\u5EA6",
          `\u4E0D\u900F\u660E\u5EA6\u6539\u4E3A ${newOp}`,
          `\u4E0D\u900F\u660E\u5EA6\u7EDF\u4E00\u6539\u4E3A ${newOp}`,
          `\u4E0D\u900F\u660E\u5EA6\u6539\u4E3A ${newOp}`,
          { changedStyle: true },
          ["opacity"]
        );
      }
    }
    if (filterRules.enableCornerRadius && curr.type !== "GROUP") {
      const prevCr = formatPx(prev.cornerRadiusSummary || "0px");
      const currCr = formatPx(curr.cornerRadiusSummary || "0px");
      const isLegacyMixedRadiusEquiv = prevCr === "\u5206\u89D2\u5706\u89D2" && currCr.includes("/") || currCr === "\u5206\u89D2\u5706\u89D2" && prevCr.includes("/");
      if (prevCr !== currCr && !isLegacyMixedRadiusEquiv) {
        const pNum = parseFloat(prevCr);
        const cNum = parseFloat(currCr);
        const crDelta = !isNaN(pNum) && !isNaN(cNum) ? Math.abs(cNum - pNum) : void 0;
        pushDiff(
          "\u5706\u89D2",
          `\u5706\u89D2\u6539\u4E3A ${currCr}`,
          `\u5706\u89D2\u7EDF\u4E00\u6539\u4E3A ${currCr}`,
          `\u5706\u89D2\u6539\u4E3A ${currCr}`,
          { changedStyle: true },
          ["cornerRadius"],
          crDelta
        );
      }
    }
    if (filterRules.enableBorder && curr.type !== "GROUP") {
      const prevStroke = normalizeLegacyPaintSummary(prev.strokesSummary);
      const currStroke = normalizeLegacyPaintSummary(curr.strokesSummary);
      const strokeWeightChanged = currStroke !== "\u65E0" && prev.strokeWeight !== void 0 && curr.strokeWeight !== void 0 && prev.strokeWeight !== curr.strokeWeight;
      if (prevStroke !== currStroke || strokeWeightChanged) {
        if (currStroke === "\u65E0") {
          pushDiff(
            "\u8FB9\u6846\u4E0E\u9634\u5F71",
            `\u79FB\u9664\u4E86\u8FB9\u6846`,
            `\u7EDF\u4E00\u79FB\u9664\u4E86\u8FB9\u6846`,
            `\u79FB\u9664\u4E86\u8FB9\u6846`,
            { changedStyle: true },
            ["strokes"]
          );
        } else {
          const weightStr = curr.strokeWeight ? `${curr.strokeWeight}px ` : "";
          const strokeProps = curr.strokeWeight ? ["strokes", "strokeWeight"] : ["strokes"];
          pushDiff(
            "\u8FB9\u6846\u4E0E\u9634\u5F71",
            `\u8FB9\u6846\u6539\u4E3A ${weightStr}${currStroke}`,
            `\u8FB9\u6846\u7EDF\u4E00\u6539\u4E3A ${weightStr}${currStroke}`,
            `\u8FB9\u6846\u6539\u4E3A ${weightStr}${currStroke}`,
            { changedStyle: true },
            strokeProps
          );
        }
      }
      if (prev.effectsSummary !== void 0 && curr.effectsSummary !== void 0 && prev.effectsSummary !== curr.effectsSummary) {
        if (curr.effectsSummary === "\u65E0") {
          pushDiff(
            "\u8FB9\u6846\u4E0E\u9634\u5F71",
            `\u79FB\u9664\u4E86\u9634\u5F71\u6548\u679C`,
            `\u7EDF\u4E00\u79FB\u9664\u4E86\u9634\u5F71\u6548\u679C`,
            `\u79FB\u9664\u4E86\u9634\u5F71\u6548\u679C`,
            { changedStyle: true },
            ["effects"]
          );
        } else {
          pushDiff(
            "\u8FB9\u6846\u4E0E\u9634\u5F71",
            `\u6548\u679C\u6539\u4E3A ${curr.effectsSummary}`,
            `\u6548\u679C\u7EDF\u4E00\u6539\u4E3A ${curr.effectsSummary}`,
            `\u6548\u679C\u6539\u4E3A ${curr.effectsSummary}`,
            { changedStyle: true },
            ["effects"]
          );
        }
      }
    }
    if (filterRules.enableSpacing && curr.isAutoLayout && prev.isAutoLayout) {
      if (prev.itemSpacing !== void 0 && curr.itemSpacing !== void 0 && prev.itemSpacing !== curr.itemSpacing) {
        const diffSp = Math.abs(prev.itemSpacing - curr.itemSpacing);
        if (!filterRules.filterMicroSpacing || diffSp > 1) {
          const newSp = `${curr.itemSpacing}px`;
          pushDiff(
            "\u95F4\u8DDD\u4E0E\u6392\u7248",
            `\u95F4\u8DDD\u6539\u4E3A ${newSp}`,
            `\u95F4\u8DDD\u7EDF\u4E00\u6539\u4E3A ${newSp}`,
            `\u95F4\u8DDD\u6539\u4E3A ${newSp}`,
            { changedStructure: true },
            ["itemSpacing"],
            diffSp
          );
        }
      }
      if (prev.paddingTop !== void 0 && (prev.paddingTop !== curr.paddingTop || prev.paddingBottom !== curr.paddingBottom || prev.paddingLeft !== curr.paddingLeft || prev.paddingRight !== curr.paddingRight)) {
        const pt = (_b = curr.paddingTop) != null ? _b : 0;
        const pb = (_c = curr.paddingBottom) != null ? _c : 0;
        const pl = (_d = curr.paddingLeft) != null ? _d : 0;
        const pr = (_e = curr.paddingRight) != null ? _e : 0;
        const maxPadDiff = Math.max(
          Math.abs(((_f = prev.paddingTop) != null ? _f : 0) - pt),
          Math.abs(((_g = prev.paddingBottom) != null ? _g : 0) - pb),
          Math.abs(((_h = prev.paddingLeft) != null ? _h : 0) - pl),
          Math.abs(((_i = prev.paddingRight) != null ? _i : 0) - pr)
        );
        if (!filterRules.filterMicroSpacing || maxPadDiff > 1) {
          const padDesc = pt === pb && pl === pr ? pt === pl ? `${pt}px` : `\u4E0A\u4E0B${pt}px\u3001\u5DE6\u53F3${pl}px` : `\u4E0A${pt}px/\u4E0B${pb}px/\u5DE6${pl}px/\u53F3${pr}px`;
          pushDiff(
            "\u95F4\u8DDD\u4E0E\u6392\u7248",
            `\u5185\u8FB9\u8DDD\u6539\u4E3A ${padDesc}`,
            `\u5185\u8FB9\u8DDD\u7EDF\u4E00\u6539\u4E3A ${padDesc}`,
            `\u5185\u8FB9\u8DDD\u6539\u4E3A ${padDesc}`,
            { changedStructure: true },
            ["padding"],
            maxPadDiff
          );
        }
      }
    }
    if (filterRules.enablePositionAndSize && curr.type !== "TEXT" && curr.type !== "GROUP" && (Math.abs(prev.width - curr.width) > 1 || Math.abs(prev.height - curr.height) > 1)) {
      const sizeStr = `${curr.width}\xD7${curr.height}px`;
      const sizeDelta = Math.max(Math.abs(prev.width - curr.width), Math.abs(prev.height - curr.height));
      pushDiff(
        "\u95F4\u8DDD\u4E0E\u6392\u7248",
        `\u5C3A\u5BF8\u6539\u4E3A ${sizeStr}`,
        `\u5C3A\u5BF8\u7EDF\u4E00\u6539\u4E3A ${sizeStr}`,
        `\u5C3A\u5BF8\u6539\u4E3A ${sizeStr}`,
        { changedStructure: true },
        ["width", "height"],
        sizeDelta
      );
    }
    if (filterRules.enableComponentState && curr.type === "INSTANCE") {
      const changedState = extractChangedComponentStateOnly(
        prev.componentPropertiesSummary,
        curr.componentPropertiesSummary
      );
      if (changedState) {
        pushDiff(
          "\u7EC4\u4EF6\u72B6\u6001\u4E0E\u589E\u5220",
          `\u72B6\u6001\u6539\u4E3A\u201C${changedState}\u201D`,
          `\u72B6\u6001\u7EDF\u4E00\u6539\u4E3A\u201C${changedState}\u201D`,
          `\u72B6\u6001\u6539\u4E3A\u201C${changedState}\u201D`,
          { changedStyle: true },
          ["mainComponent"]
        );
      }
    }
    return diffs;
  }
  function compareScreenWithBaseline(baseline, current, filterRules = DEFAULT_FILTER_RULES, isComponentLib = false) {
    var _a;
    const allRawDiffs = [];
    const addedNodeIds = /* @__PURE__ */ new Set();
    for (const currId of Object.keys(current.elements)) {
      if (!baseline.elements[currId]) {
        addedNodeIds.add(currId);
      }
    }
    if (filterRules.enableComponentState !== false) {
      const parentsWithChildrenInCurrent = /* @__PURE__ */ new Set();
      for (const el of Object.values(current.elements)) {
        if (el.parentId) {
          parentsWithChildrenInCurrent.add(el.parentId);
        }
      }
      const deletedNodeIds = /* @__PURE__ */ new Set();
      for (const prevId of Object.keys(baseline.elements)) {
        if (!current.elements[prevId]) {
          const prevSnap = baseline.elements[prevId];
          if (!isComponentLib && (prevSnap == null ? void 0 : prevSnap.insideInstance)) {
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
              anc = ((_a = baseline.elements[anc]) == null ? void 0 : _a.parentId) || "";
            }
            if (collapsedIntoAtomicIcon) {
              continue;
            }
          }
          deletedNodeIds.add(prevId);
        }
      }
      const topDeletedIds = /* @__PURE__ */ new Set();
      for (const delId of deletedNodeIds) {
        const prevSnap = baseline.elements[delId];
        let parentIsAlsoDeleted = false;
        let p = prevSnap ? prevSnap.parentId : "";
        while (p) {
          if (deletedNodeIds.has(p)) {
            parentIsAlsoDeleted = true;
            break;
          }
          const parentSnap = baseline.elements[p];
          p = parentSnap ? parentSnap.parentId : "";
        }
        if (!parentIsAlsoDeleted && prevSnap) {
          topDeletedIds.add(delId);
        }
      }
      const topAddedIds = /* @__PURE__ */ new Set();
      for (const addId of addedNodeIds) {
        const currSnap = current.elements[addId];
        if (!currSnap) continue;
        if (!isComponentLib && currSnap.insideInstance) {
          continue;
        }
        let parentIsAlsoAdded = false;
        let p = currSnap ? currSnap.parentId : "";
        while (p) {
          if (addedNodeIds.has(p)) {
            parentIsAlsoAdded = true;
            break;
          }
          const parentSnap = current.elements[p];
          p = parentSnap ? parentSnap.parentId : "";
        }
        if (!parentIsAlsoAdded && currSnap) {
          topAddedIds.add(addId);
        }
      }
      const consumedAddedIds = /* @__PURE__ */ new Set();
      const consumedDeletedIds = /* @__PURE__ */ new Set();
      for (const delId of topDeletedIds) {
        const delSnap = baseline.elements[delId];
        if (!delSnap) continue;
        if (isBlockedByKeyword(delSnap.name, delSnap.moduleName || "", delSnap.rawName, filterRules.blockedKeywords)) {
          consumedDeletedIds.add(delId);
          continue;
        }
        for (const addId of topAddedIds) {
          if (consumedAddedIds.has(addId)) continue;
          const addSnap = current.elements[addId];
          if (!addSnap) continue;
          if (isBlockedByKeyword(addSnap.name, addSnap.moduleName || "", addSnap.rawName, filterRules.blockedKeywords)) {
            consumedAddedIds.add(addId);
            continue;
          }
          if (delSnap.parentId === addSnap.parentId && delSnap.parentId !== "" && (delSnap.type === addSnap.type || delSnap.width > 0 && Math.abs(delSnap.width - addSnap.width) <= 40)) {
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
              category: "\u7EC4\u4EF6\u72B6\u6001\u4E0E\u589E\u5220",
              changedText: false,
              changedStyle: true,
              changedPosition: false,
              changedStructure: true,
              description: `\u66FF\u6362\u4E3A\u300C${addSnap.name}\u300D`,
              unifiedDescription: `\u7EDF\u4E00\u66FF\u6362\u4E3A\u300C${addSnap.name}\u300D`,
              newValueSummary: `\u66FF\u6362\u4E3A\u300C${addSnap.name}\u300D`,
              componentLinkKey: addSnap.componentLinkKey
            });
            break;
          }
        }
      }
      for (const delId of topDeletedIds) {
        if (consumedDeletedIds.has(delId)) continue;
        const delSnap = baseline.elements[delId];
        if (!delSnap) continue;
        if (isBlockedByKeyword(delSnap.name, delSnap.moduleName || "", delSnap.rawName, filterRules.blockedKeywords)) {
          continue;
        }
        const fallbackTargetId = current.elements[delSnap.parentId] ? delSnap.parentId : current.screenId;
        const fallbackTarget = current.elements[fallbackTargetId];
        const fallbackTargetName = (fallbackTarget == null ? void 0 : fallbackTarget.name) || current.screenName;
        allRawDiffs.push({
          nodeId: fallbackTargetId,
          nodeName: fallbackTargetName,
          screenId: current.screenId,
          screenName: current.screenName,
          moduleId: delSnap.moduleId || (fallbackTarget == null ? void 0 : fallbackTarget.moduleId) || current.screenId,
          moduleName: delSnap.moduleName || (fallbackTarget == null ? void 0 : fallbackTarget.moduleName) || current.screenName,
          parentId: delSnap.parentId,
          parentIsAutoLayout: delSnap.parentIsAutoLayout,
          isAutoLayout: false,
          category: "\u7EC4\u4EF6\u72B6\u6001\u4E0E\u589E\u5220",
          changedText: false,
          changedStyle: false,
          changedPosition: false,
          changedStructure: true,
          description: `\u79FB\u9664\u300C${delSnap.name}\u300D`,
          unifiedDescription: `\u7EDF\u4E00\u79FB\u9664\u300C${delSnap.name}\u300D`,
          newValueSummary: `\u79FB\u9664\u300C${delSnap.name}\u300D`,
          componentLinkKey: delSnap.componentLinkKey
        });
      }
      for (const addId of topAddedIds) {
        if (consumedAddedIds.has(addId)) continue;
        const addSnap = current.elements[addId];
        if (!addSnap) continue;
        if (isBlockedByKeyword(addSnap.name, addSnap.moduleName || "", addSnap.rawName, filterRules.blockedKeywords)) {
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
          category: "\u7EC4\u4EF6\u72B6\u6001\u4E0E\u589E\u5220",
          changedText: addSnap.type === "TEXT",
          changedStyle: true,
          changedPosition: false,
          changedStructure: true,
          description: `\u65B0\u589E\u300C${addSnap.name}\u300D`,
          unifiedDescription: `\u7EDF\u4E00\u65B0\u589E\u300C${addSnap.name}\u300D`,
          newValueSummary: `\u65B0\u589E\u300C${addSnap.name}\u300D`,
          componentLinkKey: addSnap.componentLinkKey
        });
      }
    }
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
    const filteredRawDiffs = filterRules.customRules && filterRules.customRules.length > 0 ? allRawDiffs.filter(
      (d) => !isMatchedByCustomRules(
        {
          nodeName: d.nodeName,
          moduleName: d.moduleName,
          screenName: d.screenName,
          category: d.category,
          description: d.description,
          deltaPx: d.deltaPx
        },
        filterRules.customRules
      )
    ) : allRawDiffs;
    if (filteredRawDiffs.length <= 1) {
      return { validDiffs: filteredRawDiffs };
    }
    const parentsWithSourceChanges = /* @__PURE__ */ new Set();
    for (const diff of filteredRawDiffs) {
      if (diff.changedText || diff.changedStyle || diff.changedStructure) {
        if (diff.parentId) {
          parentsWithSourceChanges.add(diff.parentId);
        }
      }
    }
    const validDiffs = [];
    for (const diff of filteredRawDiffs) {
      if (diff.parentIsAutoLayout && diff.changedPosition && !diff.changedText && !diff.changedStyle && !diff.changedStructure && parentsWithSourceChanges.has(diff.parentId)) {
        continue;
      }
      validDiffs.push(diff);
    }
    return { validDiffs };
  }
  function mergeDiffsIntoPendingItems(allDiffs, existingPending, nowMs = Date.now(), _analyzedScreenIds, ignoredSignatures = [], filterRules = DEFAULT_FILTER_RULES) {
    const ignoredSet = new Set(ignoredSignatures);
    const existingById = /* @__PURE__ */ new Map();
    const existingByNodeAndCategory = /* @__PURE__ */ new Map();
    const consumedOldItemIds = /* @__PURE__ */ new Set();
    for (const item of existingPending) {
      existingById.set(item.id, item);
      if (item.targetNodeId && item.category) {
        existingByNodeAndCategory.set(`${item.targetNodeId}:::${item.category}`, item);
      }
    }
    const groupedMap = /* @__PURE__ */ new Map();
    for (const diff of allDiffs) {
      if (isBlockedByKeyword(diff.nodeName, diff.moduleName, void 0, filterRules.blockedKeywords)) {
        continue;
      }
      if (isMatchedByCustomRules(
        {
          nodeName: diff.nodeName,
          moduleName: diff.moduleName,
          screenName: diff.screenName,
          category: diff.category,
          description: diff.description,
          deltaPx: diff.deltaPx
        },
        filterRules.customRules
      )) {
        continue;
      }
      const diffSig = getItemIgnoreSignature({
        targetNodeId: diff.nodeId,
        category: diff.category,
        description: diff.description,
        unifiedSummary: diff.newValueSummary
      });
      if (ignoredSet.has(diffSig)) {
        continue;
      }
      let groupKey;
      if (diff.componentLinkKey && diff.componentLinkKey.startsWith("COMP:")) {
        groupKey = `COMP_LINK:::${diff.componentLinkKey}:::${diff.category}:::${diff.unifiedDescription}`;
      } else {
        groupKey = `MOD_ITEM:::${diff.screenId}:::${diff.nodeId}:::${diff.category}:::${diff.unifiedDescription}`;
      }
      let group = groupedMap.get(groupKey);
      if (!group) {
        group = { groupKey, diffs: [] };
        groupedMap.set(groupKey, group);
      }
      group.diffs.push(diff);
    }
    const newAnalyzedItems = [];
    for (const { groupKey, diffs } of groupedMap.values()) {
      const first = diffs[0];
      const isMulti = diffs.length > 1;
      const candidates = diffs.map((d) => ({
        nodeId: d.nodeId,
        nodeName: d.nodeName,
        screenId: d.screenId,
        screenName: d.screenName,
        pageName: d.pageName,
        moduleId: d.moduleId,
        moduleName: d.moduleName
      }));
      const prevItem = existingById.get(groupKey) || existingByNodeAndCategory.get(`${first.nodeId}:::${first.category}`);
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
      const isUnchangedFromPrev = Boolean(prevItem) && (prevItem.unifiedSummary === (first.newValueSummary || autoDescription) || prevItem.description === autoDescription);
      const detectedAt = isUnchangedFromPrev ? prevItem.detectedAt : nowMs;
      const timestamp = isUnchangedFromPrev ? formatShortTimestamp(prevItem.timestamp) : formatTimestampToMinute(detectedAt);
      const checked = prevItem ? Boolean(prevItem.checked) : false;
      const isNewBatch = !isUnchangedFromPrev;
      let selectedCandidate = candidates[0];
      if (prevItem) {
        const matched = candidates.find((c) => c.nodeId === prevItem.targetNodeId);
        if (matched) {
          selectedCandidate = matched;
        }
      }
      const description = prevItem && prevItem.userEdited && isUnchangedFromPrev ? prevItem.description : autoDescription;
      const newItem = {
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
        userEdited: isUnchangedFromPrev ? prevItem == null ? void 0 : prevItem.userEdited : false,
        checked,
        detectedAt,
        timestamp,
        isNewBatch,
        deltaPx: first.deltaPx,
        candidates,
        componentLinkKey: first.componentLinkKey
      };
      if (ignoredSet.has(getItemIgnoreSignature(newItem))) {
        continue;
      }
      newAnalyzedItems.push(newItem);
    }
    const retainedOldItems = [];
    for (const item of existingPending) {
      if (consumedOldItemIds.has(item.id)) continue;
      const desc = item.description || "";
      if (desc.includes("\u900F\u660E\u5EA60%") || desc.includes("(0%)") || desc.includes("\u5C3A\u5BF8\u7531") || desc.includes("GRADIENT_") || desc.includes("IMAGE") || desc.includes("\u5206\u89D2\u5706\u89D2 \u8C03\u6574\u4E3A")) {
        continue;
      }
      if (isBlockedByKeyword(item.targetNodeName, item.moduleName, void 0, filterRules.blockedKeywords)) {
        continue;
      }
      if (ignoredSet.has(getItemIgnoreSignature(item))) {
        continue;
      }
      retainedOldItems.push(__spreadProps(__spreadValues({}, item), {
        timestamp: formatShortTimestamp(item.timestamp),
        isNewBatch: false
      }));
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
  function resolveAnnotationPropertiesForTag(items) {
    const propSet = /* @__PURE__ */ new Set();
    for (const item of items) {
      if (Array.isArray(item.pinnedProperties)) {
        for (const p of item.pinnedProperties) {
          if (p) propSet.add(p);
        }
      }
      const desc = (item.description || "").trim();
      const cat = item.category || "";
      if (desc.includes("\u95F4\u8DDD") || cat === "\u95F4\u8DDD\u4E0E\u6392\u7248") {
        if (desc.includes("\u95F4\u8DDD") && !desc.includes("\u5185\u8FB9\u8DDD")) {
          propSet.add("itemSpacing");
        }
        if (desc.includes("\u5185\u8FB9\u8DDD") || desc.includes("\u8FB9\u8DDD")) {
          propSet.add("padding");
        }
        if (desc.includes("\u65B9\u5411")) {
          propSet.add("layoutMode");
        }
        if (desc.includes("\u5BF9\u9F50")) {
          propSet.add("alignItems");
        }
      }
      if (desc.includes("\u5706\u89D2") || cat === "\u5706\u89D2") {
        propSet.add("cornerRadius");
      }
      if (desc.includes("\u5B57\u53F7") || cat === "\u5B57\u53F7\u5927\u5C0F") {
        propSet.add("fontSize");
      }
      if (desc.includes("\u7C97\u7EC6") || desc.includes("\u5B57\u91CD") || cat === "\u5B57\u4F53\u7C97\u7EC6") {
        propSet.add("fontWeight");
        propSet.add("fontStyle");
      }
      if (desc.includes("\u5B57\u4F53")) {
        propSet.add("fontFamily");
        propSet.add("fontStyle");
      }
      if (desc.includes("\u884C\u9AD8")) {
        propSet.add("lineHeight");
      }
      if (desc.includes("\u5B57\u8DDD")) {
        propSet.add("letterSpacing");
      }
      if (desc.includes("\u80CC\u666F\u989C\u8272") || desc.includes("\u6587\u5B57\u989C\u8272") || desc.includes("\u586B\u5145") || cat === "\u989C\u8272\u4E0E\u900F\u660E\u5EA6" && !desc.includes("\u4E0D\u900F\u660E\u5EA6")) {
        propSet.add("fills");
      }
      if (desc.includes("\u4E0D\u900F\u660E\u5EA6")) {
        propSet.add("opacity");
      }
      if (desc.includes("\u8FB9\u6846") || desc.includes("\u63CF\u8FB9")) {
        propSet.add("strokes");
        if (desc.includes("px") || desc.includes("\u7C97\u7EC6")) {
          propSet.add("strokeWeight");
        }
      }
      if (desc.includes("\u6548\u679C") || desc.includes("\u9634\u5F71") || desc.includes("\u6295\u5F71") || desc.includes("\u6A21\u7CCA")) {
        propSet.add("effects");
      }
      if (desc.includes("\u72B6\u6001\u5207\u6362") || desc.includes("\u7EC4\u4EF6")) {
        propSet.add("mainComponent");
      }
      if (desc.includes("\u5BBD\u5EA6") || desc.includes("\u5BBD\u7531") || desc.includes("\u5BBD\u6539")) {
        propSet.add("width");
      }
      if (desc.includes("\u9AD8\u5EA6") || desc.includes("\u9AD8\u7531") || desc.includes("\u9AD8\u6539")) {
        propSet.add("height");
      }
    }
    return Array.from(propSet);
  }
  function buildModuleSummaryDescription(moduleName, items) {
    if (items.length === 1) {
      return items[0].description;
    }
    const cleanMod = moduleName.replace(/^[「“]|['”」]$/g, "");
    const lines = [`\u300C${cleanMod}\u300D\u8C03\u6574\uFF1A`];
    const seen = /* @__PURE__ */ new Set();
    for (const item of items) {
      const detail = item.userEdited ? item.description : item.unifiedSummary || item.description;
      const line = `\u2022 [${item.category}] ${detail}`;
      if (!seen.has(line)) {
        seen.add(line);
        lines.push(line);
      }
    }
    return lines.join("\n");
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
      if (!item || !item.completed) {
        return false;
      }
      if (item.completedAt && nowMs - item.completedAt >= FOURTEEN_DAYS_MS) {
        return false;
      }
      return true;
    });
    const hasChanges = expiredPendingItems.length > 0 || validFollowUp.length !== state.followUpItems.length || validLogs.length !== state.logItems.length;
    return {
      cleanedState: __spreadProps(__spreadValues({}, state), {
        pendingItems: validPending,
        followUpItems: validFollowUp,
        logItems: validLogs
      }),
      expiredPendingItems,
      hasChanges
    };
  }
  function mergeAnnotationDescriptions(existingCleanDesc, newCleanDesc, targetName = "") {
    const oldTrim = (existingCleanDesc || "").trim();
    const newTrim = (newCleanDesc || "").trim();
    if (!oldTrim) return newTrim;
    if (!newTrim || oldTrim === newTrim) return oldTrim;
    const extractBullets = (text) => {
      const rawLines = text.split("\n").map((l) => l.trim()).filter(Boolean);
      const items = [];
      for (const line of rawLines) {
        if (/^「.+」调整[:：]$/.test(line) || /^「.+」[:：]$/.test(line)) {
          continue;
        }
        const cleaned = line.replace(/^[•·\-*]\s*/, "").trim();
        if (cleaned) items.push(cleaned);
      }
      return items;
    };
    const mergedSet = /* @__PURE__ */ new Set();
    for (const b of extractBullets(oldTrim)) mergedSet.add(b);
    for (const b of extractBullets(newTrim)) mergedSet.add(b);
    const allBullets = Array.from(mergedSet);
    if (allBullets.length === 1) {
      return allBullets[0];
    }
    const cleanMod = (targetName || "\u5143\u7D20").replace(/^[「“]|['”」]$/g, "");
    return [`\u300C${cleanMod}\u300D\u8C03\u6574\uFF1A`, ...allBullets.map((b) => `\u2022 ${b}`)].join("\n");
  }
  function formatAnnotationLabel(timestamp, description) {
    const cleanDesc = extractCleanDescriptionFromAnnotation(description);
    const shortTs = formatShortTimestamp(timestamp);
    return `${cleanDesc}  ${shortTs}`;
  }
  function extractCleanDescriptionFromAnnotation(rawText) {
    const trimmed = (rawText || "").trim();
    const prefixRegex = /^(?:\d{4}|\d{2})[-./]\d{1,2}[-./]\d{1,2}\s+\d{1,2}:\d{2}\s*[·\-｜|]\s*/;
    const suffixRegex = /\s*(?:[·\-｜|]\s*)?(?:\d{4}|\d{2})[-./]\d{1,2}[-./]\d{1,2}\s+\d{1,2}:\d{2}$/;
    return trimmed.replace(prefixRegex, "").replace(suffixRegex, "").trim();
  }
  function parsePluginCanvasAnnotation(rawText, categoryId, pluginCategoryStageMap) {
    const trimmed = String(rawText || "").trim();
    if (!trimmed) {
      return { matched: false, stage: "todo", cleanDesc: "", timestamp: "" };
    }
    let matchedByCategory = false;
    let stage = "todo";
    if (categoryId && pluginCategoryStageMap && pluginCategoryStageMap.has(categoryId)) {
      matchedByCategory = true;
      stage = pluginCategoryStageMap.get(categoryId);
    }
    const prefixRegex = /^((?:\d{4}|\d{2})[-./]\d{1,2}[-./]\d{1,2}\s+\d{1,2}:\d{2})(?:\s*[·\-｜|]\s*|\s+)/;
    const suffixRegex = /(?:\s*(?:[·\-｜|]\s*)?|\s+)((?:\d{4}|\d{2})[-./]\d{1,2}[-./]\d{1,2}\s+\d{1,2}:\d{2})$/;
    const prefixMatch = trimmed.match(prefixRegex);
    const suffixMatch = trimmed.match(suffixRegex);
    const matchedByTimestamp = Boolean(prefixMatch || suffixMatch);
    if (!matchedByCategory && !matchedByTimestamp) {
      return { matched: false, stage: "todo", cleanDesc: "", timestamp: "" };
    }
    const rawTs = suffixMatch && suffixMatch[1] || prefixMatch && prefixMatch[1] || "";
    const cleanDesc = extractCleanDescriptionFromAnnotation(trimmed) || trimmed;
    return {
      matched: true,
      stage,
      cleanDesc,
      timestamp: rawTs ? formatShortTimestamp(rawTs) : formatTimestampToMinute(Date.now())
    };
  }
  function learnFromUserPhrase(memory, userPhrase, previousAutoPhrase) {
    const next = {
      prefixReplacements: __spreadValues({}, (memory == null ? void 0 : memory.prefixReplacements) || {}),
      recentManualPhrases: [...(memory == null ? void 0 : memory.recentManualPhrases) || DEFAULT_USER_PHRASE_MEMORY.recentManualPhrases]
    };
    const cleanUser = extractCleanDescriptionFromAnnotation(userPhrase);
    if (!cleanUser) return next;
    if (previousAutoPhrase) {
      const cleanAuto = extractCleanDescriptionFromAnnotation(previousAutoPhrase);
      const standardPrefixes = [
        "\u6587\u6848\u6539\u4E3A",
        "\u6587\u6848\u7EDF\u4E00\u6539\u4E3A",
        "\u5B57\u53F7\u6539\u4E3A",
        "\u5B57\u53F7\u7EDF\u4E00\u6539\u4E3A",
        "\u5B57\u91CD\u6539\u4E3A",
        "\u5B57\u91CD\u7EDF\u4E00\u6539\u4E3A",
        "\u80CC\u666F\u989C\u8272\u6539\u4E3A",
        "\u80CC\u666F\u989C\u8272\u7EDF\u4E00\u6539\u4E3A",
        "\u6587\u5B57\u989C\u8272\u6539\u4E3A",
        "\u6587\u5B57\u989C\u8272\u7EDF\u4E00\u6539\u4E3A",
        "\u5706\u89D2\u6539\u4E3A",
        "\u5706\u89D2\u7EDF\u4E00\u6539\u4E3A",
        "\u8FB9\u6846\u6539\u4E3A",
        "\u8FB9\u6846\u7EDF\u4E00\u6539\u4E3A",
        "\u95F4\u8DDD\u6539\u4E3A",
        "\u95F4\u8DDD\u7EDF\u4E00\u6539\u4E3A",
        "\u5185\u8FB9\u8DDD\u6539\u4E3A",
        "\u5185\u8FB9\u8DDD\u7EDF\u4E00\u6539\u4E3A",
        "\u66FF\u6362\u4E3A",
        "\u65B0\u589E",
        "\u79FB\u9664"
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
    if (cleanUser.length >= 3 && cleanUser.length <= 36) {
      next.recentManualPhrases = [
        cleanUser,
        ...next.recentManualPhrases.filter((p) => p !== cleanUser)
      ].slice(0, 10);
    }
    return next;
  }
  function applyUserLearnedStyleToText(description, memory) {
    if (!description || !memory || !memory.prefixReplacements) return description;
    for (const [stdPrefix, userPrefix] of Object.entries(memory.prefixReplacements)) {
      if (description.startsWith(stdPrefix) && userPrefix) {
        return `${userPrefix}${description.slice(stdPrefix.length)}`;
      }
    }
    return description;
  }
  function applyFrontendSyncPayloadToState(state, payload, nowMs = Date.now()) {
    if (!payload || !Array.isArray(payload.devDoneIds)) {
      return { updatedCount: 0, revertedCount: 0, questionCount: 0, statusChangedItemIds: [] };
    }
    const doneSet = new Set(payload.devDoneIds.map((id) => String(id || "").trim()).filter(Boolean));
    const activeSet = new Set(
      Array.isArray(payload.activeIds) ? payload.activeIds.map((id) => String(id || "").trim()).filter(Boolean) : []
    );
    const questionsMap = payload.devQuestions && typeof payload.devQuestions === "object" ? payload.devQuestions : {};
    let updatedCount = 0;
    let revertedCount = 0;
    let questionCount = 0;
    const statusChangedItemIds = [];
    for (const item of state.followUpItems) {
      if (!item || item.completed) continue;
      const logItem = state.logItems.find((l) => l.id === item.id);
      if (doneSet.has(item.id)) {
        if (!item.devCompleted) {
          item.devCompleted = true;
          item.devCompletedAt = payload.sentAt || nowMs;
          item.rejectReason = void 0;
          item.rejectedAt = void 0;
          updatedCount++;
          statusChangedItemIds.push(item.id);
        }
        if (logItem) {
          logItem.devCompleted = true;
          logItem.devCompletedAt = item.devCompletedAt;
          logItem.rejectReason = void 0;
          logItem.rejectedAt = void 0;
        }
      } else if (activeSet.has(item.id) && item.devCompleted) {
        if (!item.rejectedAt || payload.sentAt && payload.sentAt > item.rejectedAt) {
          item.devCompleted = false;
          item.devCompletedAt = void 0;
          revertedCount++;
          statusChangedItemIds.push(item.id);
          if (logItem) {
            logItem.devCompleted = false;
            logItem.devCompletedAt = void 0;
          }
        }
      }
      if (Object.prototype.hasOwnProperty.call(questionsMap, item.id)) {
        const nextQ = String(questionsMap[item.id] || "").trim();
        if (nextQ && item.devQuestion !== nextQ) {
          item.devQuestion = nextQ;
          item.devQuestionAt = payload.sentAt || nowMs;
          questionCount++;
        } else if (!nextQ && item.devQuestion) {
          item.devQuestion = void 0;
          item.devQuestionAt = void 0;
        }
        if (logItem) {
          logItem.devQuestion = item.devQuestion;
          logItem.devQuestionAt = item.devQuestionAt;
        }
      }
    }
    return { updatedCount, revertedCount, questionCount, statusChangedItemIds };
  }

  // src/code.ts
  var FULL_WIDTH = 440;
  var FULL_HEIGHT = 560;
  var MINI_WIDTH = 86;
  var MINI_HEIGHT = 40;
  figma.showUI(__html__, {
    width: FULL_WIDTH,
    height: FULL_HEIGHT,
    themeColors: false
  });
  var isAnalyzing = false;
  var isAnalysisPaused = false;
  var isAnalysisCancelled = false;
  var isUiTabHidden = false;
  var isTimerThrottled = false;
  var lastRealYieldEndMs = Date.now();
  var pendingYieldResolvers = [];
  var savedWindowSize = { width: FULL_WIDTH, height: FULL_HEIGHT };
  function flushPendingYields() {
    if (pendingYieldResolvers.length === 0) return;
    const list = pendingYieldResolvers;
    pendingYieldResolvers = [];
    for (const r of list) {
      try {
        r();
      } catch (_e) {
      }
    }
  }
  async function yieldForUiPaint(ms = 24) {
    if (isUiTabHidden) {
      await Promise.resolve();
      return;
    }
    await new Promise((resolve) => {
      setTimeout(() => {
        lastRealYieldEndMs = Date.now();
        resolve();
      }, ms);
    });
  }
  async function yieldToHost() {
    if (isUiTabHidden) {
      if (isTimerThrottled) {
        await Promise.resolve();
        return;
      }
      const waitStartMs = Date.now();
      await new Promise((resolve) => {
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
          figma.ui.postMessage({ type: "__YIELD_PING__" });
        } catch (_e) {
        }
        setTimeout(done, 4);
      });
      return;
    }
    const now = Date.now();
    if (now - lastRealYieldEndMs < 10) {
      return;
    }
    await new Promise((resolve) => {
      setTimeout(() => {
        lastRealYieldEndMs = Date.now();
        resolve();
      }, 16);
    });
  }
  async function checkPauseOrCancel() {
    while (isAnalysisPaused && !isAnalysisCancelled) {
      await new Promise((r) => {
        pendingYieldResolvers.push(r);
        setTimeout(r, 80);
      });
    }
    return isAnalysisCancelled;
  }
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
  function isLegacyPollutedPendingItem(item) {
    if (!item || typeof item.description !== "string") return true;
    const d = item.description;
    if (d.includes("\u900F\u660E\u5EA60%") || d.includes("(0%)") || d.includes("\u5C3A\u5BF8\u7531") || d.includes("\u56FE\u7247\u586B\u5145") || d.includes("GRADIENT_") || d.includes("IMAGE")) {
      return true;
    }
    return false;
  }
  function loadFilterRules() {
    try {
      const raw = readPluginDataByKey(figma.root, FILTER_RULES_PLUGIN_DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const checkInstanceInternalStyle = parsed._userExplicitInstanceToggle === true ? Boolean(parsed.checkInstanceInternalStyle) : true;
          return __spreadProps(__spreadValues(__spreadValues({}, DEFAULT_FILTER_RULES), parsed), {
            checkInstanceInternalStyle,
            blockedKeywords: Array.isArray(parsed.blockedKeywords) ? parsed.blockedKeywords : [...DEFAULT_FILTER_RULES.blockedKeywords],
            customRules: Array.isArray(parsed.customRules) ? parsed.customRules : []
          });
        }
      }
    } catch (_e) {
    }
    return __spreadProps(__spreadValues({}, DEFAULT_FILTER_RULES), {
      blockedKeywords: [...DEFAULT_FILTER_RULES.blockedKeywords],
      customRules: []
    });
  }
  function saveFilterRules(rules) {
    try {
      figma.root.setPluginData(FILTER_RULES_PLUGIN_DATA_KEY, JSON.stringify(rules));
    } catch (_e) {
    }
  }
  function loadUserPhraseMemory() {
    try {
      const raw = readPluginDataByKey(figma.root, USER_PHRASE_MEMORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            prefixReplacements: parsed.prefixReplacements && typeof parsed.prefixReplacements === "object" ? parsed.prefixReplacements : {},
            recentManualPhrases: Array.isArray(parsed.recentManualPhrases) ? parsed.recentManualPhrases : [...DEFAULT_USER_PHRASE_MEMORY.recentManualPhrases]
          };
        }
      }
    } catch (_e) {
    }
    return {
      prefixReplacements: {},
      recentManualPhrases: [...DEFAULT_USER_PHRASE_MEMORY.recentManualPhrases]
    };
  }
  function saveUserPhraseMemory(memory) {
    try {
      figma.root.setPluginData(USER_PHRASE_MEMORY_KEY, JSON.stringify(memory));
    } catch (_e) {
    }
  }
  function ensureSyncChannelId() {
    try {
      const existingShared = (figma.root.getSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_CHANNEL_KEY) || "").trim();
      if (existingShared && existingShared.length >= 8) {
        return existingShared;
      }
      const existing = (figma.root.getPluginData(SYNC_CHANNEL_PLUGIN_DATA_KEY) || "").trim();
      if (existing && existing.length >= 8) {
        try {
          figma.root.setSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_CHANNEL_KEY, existing);
        } catch (_e) {
        }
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
    const channelId = `qxj_dabiao_v2_${deterministicHex}`;
    try {
      figma.root.setPluginData(SYNC_CHANNEL_PLUGIN_DATA_KEY, channelId);
      figma.root.setSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_CHANNEL_KEY, channelId);
    } catch (_e) {
    }
    return channelId;
  }
  function isPendingItemAllowedByFilterRules(item, rules, ignoredSet) {
    if (!item) return false;
    const sig = getItemIgnoreSignature(item);
    if (ignoredSet.has(sig)) return false;
    if (isBlockedByKeyword(item.targetNodeName, item.moduleName || "", item.screenName, rules.blockedKeywords)) {
      return false;
    }
    if (isMatchedByCustomRules(
      {
        nodeName: item.targetNodeName,
        moduleName: item.moduleName,
        screenName: item.screenName,
        category: item.category,
        description: item.description,
        deltaPx: item.deltaPx
      },
      rules.customRules
    )) {
      return false;
    }
    const cat = item.category;
    if (cat === "\u6587\u5B57\u5185\u5BB9" && !rules.enableText) return false;
    if (cat === "\u5B57\u53F7\u5927\u5C0F" && !rules.enableFontSize) return false;
    if (cat === "\u5B57\u4F53\u7C97\u7EC6" && !rules.enableFontWeight) return false;
    if (cat === "\u989C\u8272\u4E0E\u900F\u660E\u5EA6" && !rules.enableColor) return false;
    if (cat === "\u5706\u89D2" && !rules.enableCornerRadius) return false;
    if (cat === "\u8FB9\u6846\u4E0E\u9634\u5F71" && !rules.enableBorder) return false;
    if (cat === "\u95F4\u8DDD\u4E0E\u6392\u7248" && !rules.enableSpacing && !rules.enablePositionAndSize) return false;
    if (cat === "\u7EC4\u4EF6\u72B6\u6001\u4E0E\u589E\u5220" && rules.enableComponentState === false) return false;
    return true;
  }
  function loadGlobalTagState() {
    const mergedPendingMap = /* @__PURE__ */ new Map();
    const mergedFollowUpMap = /* @__PURE__ */ new Map();
    const mergedLogMap = /* @__PURE__ */ new Map();
    const ignoredSigSet = /* @__PURE__ */ new Set();
    let lastSelectedScreenIds;
    let hasCustomAreaSelection = false;
    let lastAnalysisSummary;
    const filterRules = loadFilterRules();
    for (const key of LEGACY_PAGE_STATE_KEYS) {
      const raw = readPluginDataByKey(figma.root, key) || readPluginDataByKey(figma.currentPage, key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") continue;
        if (Array.isArray(parsed.ignoredSignatures)) {
          for (const sig of parsed.ignoredSignatures) {
            if (typeof sig === "string" && sig) ignoredSigSet.add(sig);
          }
        }
        if (!lastSelectedScreenIds && Array.isArray(parsed.lastSelectedScreenIds) && parsed.lastSelectedScreenIds.length > 0) {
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
              if (/^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(String(item.targetNodeName || "").trim())) {
                item.targetNodeName = "\u7EC4\u4EF6\u5143\u7D20";
              }
              mergedFollowUpMap.set(item.id, item);
            }
          }
        }
        if (Array.isArray(parsed.logItems)) {
          for (const item of parsed.logItems) {
            if (item && item.id && item.completed && !mergedLogMap.has(item.id)) {
              item.timestamp = formatShortTimestamp(item.timestamp);
              if (/^(?:Rectangle|Frame|Group|Vector|Ellipse|Line|Polygon|Star|Instance|Section)\s*\d*$/i.test(String(item.targetNodeName || "").trim())) {
                item.targetNodeName = "\u7EC4\u4EF6\u5143\u7D20";
              }
              mergedLogMap.set(item.id, item);
            }
          }
        }
        if (key === PAGE_STATE_PLUGIN_DATA_KEY && Array.isArray(parsed.pendingItems)) {
          for (const item of parsed.pendingItems) {
            if (!item || !item.id || isLegacyPollutedPendingItem(item)) continue;
            if (!isPendingItemAllowedByFilterRules(item, filterRules, ignoredSigSet)) continue;
            item.timestamp = formatShortTimestamp(item.timestamp);
            const dedupKey = `${item.targetNodeId || item.id}:::${item.category || ""}`;
            if (!mergedPendingMap.has(dedupKey)) {
              mergedPendingMap.set(dedupKey, item);
            }
          }
        }
      } catch (_err) {
      }
    }
    return {
      pendingItems: Array.from(mergedPendingMap.values()),
      followUpItems: Array.from(mergedFollowUpMap.values()),
      logItems: Array.from(mergedLogMap.values()),
      lastSelectedScreenIds,
      hasCustomAreaSelection,
      lastAnalysisSummary,
      ignoredSignatures: Array.from(ignoredSigSet).slice(-2e3)
    };
  }
  function writeSharedCollabFeed(state) {
    try {
      const feedJson = JSON.stringify({
        updatedAt: Date.now(),
        followUpItems: state.followUpItems || [],
        logItems: state.logItems || []
      });
      const CHUNK_SIZE = 24e3;
      if (feedJson.length <= CHUNK_SIZE) {
        figma.root.setSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_FEED_KEY, feedJson);
        figma.root.setSharedPluginData(
          SHARED_COLLAB_NAMESPACE,
          `${SHARED_COLLAB_FEED_KEY}_chunks`,
          ""
        );
      } else {
        const totalChunks = Math.ceil(feedJson.length / CHUNK_SIZE);
        figma.root.setSharedPluginData(SHARED_COLLAB_NAMESPACE, SHARED_COLLAB_FEED_KEY, "");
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
    } catch (_err) {
    }
  }
  function syncCompletedItemToLogs(state, followItem) {
    if (!state || !followItem || !followItem.id) return;
    if (followItem.completed) {
      const idx = state.logItems.findIndex((l) => l.id === followItem.id);
      const entry = {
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
        devCompletedAt: followItem.devCompletedAt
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
  function saveGlobalTagState(state) {
    try {
      const json = JSON.stringify(state);
      const CHUNK_SIZE = 24e3;
      if (json.length <= CHUNK_SIZE) {
        figma.root.setPluginData(PAGE_STATE_PLUGIN_DATA_KEY, json);
        figma.root.setPluginData(`${PAGE_STATE_PLUGIN_DATA_KEY}_chunks`, "");
      } else {
        const totalChunks = Math.ceil(json.length / CHUNK_SIZE);
        figma.root.setPluginData(PAGE_STATE_PLUGIN_DATA_KEY, "");
        figma.root.setPluginData(`${PAGE_STATE_PLUGIN_DATA_KEY}_chunks`, String(totalChunks));
        for (let i = 0; i < totalChunks; i++) {
          figma.root.setPluginData(
            `${PAGE_STATE_PLUGIN_DATA_KEY}_${i}`,
            json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
          );
        }
      }
    } catch (_err) {
    }
    writeSharedCollabFeed(state);
  }
  function getBaselinePageHolder(screenNode) {
    return findOwningPage(screenNode) || figma.root;
  }
  function getScopedBaselineKey(baseKey, screenId) {
    return `${baseKey}::${screenId}`;
  }
  function loadScreenBaseline(screenNode) {
    const holder = getBaselinePageHolder(screenNode);
    const readHolders = holder === figma.root ? [figma.root] : [holder, figma.root];
    for (const key of LEGACY_BASELINE_KEYS) {
      const scopedKey = getScopedBaselineKey(key, screenNode.id);
      for (const h of readHolders) {
        const fullJson = readPluginDataByKey(h, scopedKey);
        if (!fullJson) continue;
        try {
          const parsed = JSON.parse(fullJson);
          if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
            return parsed;
          }
        } catch (_err) {
        }
      }
    }
    for (const key of LEGACY_BASELINE_KEYS) {
      const fullJson = readPluginDataByKey(screenNode, key);
      if (!fullJson) continue;
      try {
        const parsed = JSON.parse(fullJson);
        if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
          return parsed;
        }
      } catch (_err) {
      }
    }
    return null;
  }
  function loadAllScreenBaselineCandidates(screenNode) {
    const candidates = [];
    const holder = getBaselinePageHolder(screenNode);
    const readHolders = holder === figma.root ? [figma.root] : [holder, figma.root];
    for (const key of LEGACY_BASELINE_KEYS) {
      const scopedKey = getScopedBaselineKey(key, screenNode.id);
      for (const h of readHolders) {
        const fullJson = readPluginDataByKey(h, scopedKey);
        if (!fullJson) continue;
        try {
          const parsed = JSON.parse(fullJson);
          if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
            candidates.push({ key, baseline: parsed });
            if (key === BASELINE_PLUGIN_DATA_KEY) {
              return candidates;
            }
          }
        } catch (_err) {
        }
      }
    }
    for (const key of LEGACY_BASELINE_KEYS) {
      const fullJson = readPluginDataByKey(screenNode, key);
      if (!fullJson) continue;
      try {
        const parsed = JSON.parse(fullJson);
        if (parsed && parsed.elements && parsed.screenId === screenNode.id) {
          candidates.push({ key, baseline: parsed });
          if (key === BASELINE_PLUGIN_DATA_KEY) {
            return candidates;
          }
        }
      } catch (_err) {
      }
    }
    return candidates;
  }
  function saveScreenBaseline(screenNode, baseline, purgeLegacyKeys = false) {
    try {
      baseline.screenId = screenNode.id;
      const json = JSON.stringify(baseline);
      const CHUNK_SIZE = 24e3;
      const holder = getBaselinePageHolder(screenNode);
      const primaryKey = getScopedBaselineKey(BASELINE_PLUGIN_DATA_KEY, screenNode.id);
      if (json.length <= CHUNK_SIZE) {
        holder.setPluginData(primaryKey, json);
        holder.setPluginData(`${primaryKey}_chunks`, "");
      } else {
        const totalChunks = Math.ceil(json.length / CHUNK_SIZE);
        holder.setPluginData(primaryKey, "");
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
            holder.setPluginData(oldScoped, "");
            holder.setPluginData(`${oldScoped}_chunks`, "");
          } catch (_e) {
          }
        }
      }
    } catch (_err) {
    }
  }
  async function mergePendingItemsIntoBaseline(items, rebuildFullScreenSnapshot = false) {
    if (!items || items.length === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 30));
    const screenGroups = /* @__PURE__ */ new Map();
    for (const item of items) {
      if (item.screenId) {
        let set = screenGroups.get(item.screenId);
        if (!set) {
          set = /* @__PURE__ */ new Set();
          screenGroups.set(item.screenId, set);
        }
        if (item.targetNodeId) set.add(item.targetNodeId);
        if (item.moduleId) set.add(item.moduleId);
      }
      for (const cand of item.candidates || []) {
        let set = screenGroups.get(cand.screenId);
        if (!set) {
          set = /* @__PURE__ */ new Set();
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
      if (!screenNode || screenNode.removed) continue;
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
  var TARGET_ANNOTATION_CATEGORY_LABEL = "\u5F00\u53D1_\u5F85\u4FEE\u6539";
  var VERIFY_ANNOTATION_CATEGORY_LABEL = "\u524D\u7AEF\u5DF2\u6539_\u5F85\u9A8C\u6536";
  var cachedDevModifyCategoryId;
  var cachedVerifyCategoryId;
  var pluginUndoStack = [];
  async function captureCanvasAnnotations(nodeIds) {
    const res = [];
    const seen = /* @__PURE__ */ new Set();
    for (const nid of nodeIds) {
      if (!nid || seen.has(nid)) continue;
      seen.add(nid);
      try {
        const node = await figma.getNodeByIdAsync(nid);
        if (!node || node.removed) continue;
        let target = node;
        while (target && target.type !== "PAGE" && target.type !== "DOCUMENT") {
          if ("annotations" in target) break;
          target = target.parent;
        }
        if (!target || !("annotations" in target)) continue;
        const rawAnns = Array.isArray(target.annotations) ? target.annotations.map((a) => ({
          label: a.label,
          labelMarkdown: a.labelMarkdown,
          categoryId: a.categoryId,
          properties: Array.isArray(a.properties) ? a.properties.map((p) => ({ type: p.type })) : void 0
        })) : [];
        res.push({
          nodeId: target.id,
          hadAnnotation: rawAnns.length > 0,
          prevAnnotations: rawAnns
        });
      } catch (_e) {
      }
    }
    return res;
  }
  function pushPluginUndoRecord(description, prevState, canvasSnapshots) {
    const undoId = `UNDO_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    pluginUndoStack.push({
      undoId,
      description,
      prevStateJson: JSON.stringify(prevState),
      canvasSnapshots
    });
    if (pluginUndoStack.length > 15) {
      pluginUndoStack.shift();
    }
    return { undoId, message: description };
  }
  function buildDesignerSyncPayload(state, channelId) {
    return {
      v: 2,
      role: "designer",
      channelId,
      sentAt: Date.now(),
      items: (state.followUpItems || []).map((i) => ({
        id: i.id,
        completed: Boolean(i.completed),
        devCompleted: Boolean(i.devCompleted),
        rejectReason: i.rejectReason,
        rejectedAt: i.rejectedAt
      })),
      followUpItems: state.followUpItems || [],
      logItems: (state.logItems || []).slice(0, 40)
    };
  }
  async function resolveAnnotationCategoryIdByStage(stage = "todo") {
    const targetLabel = stage === "verify" ? VERIFY_ANNOTATION_CATEGORY_LABEL : TARGET_ANNOTATION_CATEGORY_LABEL;
    const cached = stage === "verify" ? cachedVerifyCategoryId : cachedDevModifyCategoryId;
    if (cached) return cached;
    try {
      const annsApi = figma.annotations;
      if (!annsApi || typeof annsApi.getAnnotationCategoriesAsync !== "function") {
        return cached;
      }
      const categories = await annsApi.getAnnotationCategoriesAsync();
      if (Array.isArray(categories)) {
        const exact = categories.find(
          (c) => c && typeof c.label === "string" && c.label.trim() === targetLabel
        );
        if (exact && exact.id) {
          if (stage === "verify") cachedVerifyCategoryId = exact.id;
          else cachedDevModifyCategoryId = exact.id;
          return exact.id;
        }
        const fuzzy = categories.find((c) => {
          if (!c || typeof c.label !== "string") return false;
          if (stage === "verify") return c.label.includes("\u5F85\u9A8C\u6536");
          return c.label.includes("\u5F00\u53D1") && c.label.includes("\u5F85\u4FEE\u6539");
        });
        if (fuzzy && fuzzy.id) {
          if (stage === "verify") cachedVerifyCategoryId = fuzzy.id;
          else cachedDevModifyCategoryId = fuzzy.id;
          return fuzzy.id;
        }
      }
      if (typeof annsApi.addAnnotationCategoryAsync === "function") {
        const created = await annsApi.addAnnotationCategoryAsync({
          label: targetLabel,
          color: stage === "verify" ? "violet" : "red"
        });
        if (created && created.id) {
          if (stage === "verify") cachedVerifyCategoryId = created.id;
          else cachedDevModifyCategoryId = created.id;
          return created.id;
        }
      }
    } catch (_err) {
    }
    return stage === "verify" ? cachedVerifyCategoryId : cachedDevModifyCategoryId;
  }
  function filterSupportedPropertiesForNode(target, propTypes) {
    if (!target || !Array.isArray(propTypes) || propTypes.length === 0) return [];
    const isText = target.type === "TEXT";
    const isAutoLayout = Boolean(target.layoutMode && target.layoutMode !== "NONE");
    const isCompOrInst = target.type === "INSTANCE" || target.type === "COMPONENT";
    const result = [];
    const seen = /* @__PURE__ */ new Set();
    for (const pt of propTypes) {
      if (!pt || seen.has(pt)) continue;
      if (pt === "fontSize" || pt === "fontFamily" || pt === "fontWeight" || pt === "fontStyle" || pt === "lineHeight" || pt === "letterSpacing" || pt === "textAlignHorizontal" || pt === "textStyleId") {
        if (!isText) continue;
      } else if (pt === "itemSpacing" || pt === "padding" || pt === "layoutMode" || pt === "alignItems") {
        if (!isAutoLayout) continue;
      } else if (pt === "mainComponent") {
        if (!isCompOrInst) continue;
      } else if (pt === "cornerRadius") {
        if (!("cornerRadius" in target)) continue;
      } else if (pt === "strokeWeight") {
        if (!("strokeWeight" in target)) continue;
      }
      seen.add(pt);
      result.push(pt);
    }
    return result;
  }
  function findAnnotationHostNode(node) {
    let target = node;
    while (target && target.type !== "PAGE" && target.type !== "DOCUMENT") {
      if ("annotations" in target) {
        return target;
      }
      target = target.parent;
    }
    return null;
  }
  async function resolveAnnotationTargetNode(nodeId) {
    try {
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node || node.removed) return null;
      return findAnnotationHostNode(node);
    } catch (_e) {
      return null;
    }
  }
  async function setNodeAnnotationSafe(nodeId, labelText, explicitPropertyTypes, categoryHint, annotationStage = "todo") {
    var _a;
    const target = await resolveAnnotationTargetNode(nodeId);
    if (!target || !("annotations" in target)) {
      return false;
    }
    try {
      if (labelText === null || labelText.trim() === "") {
        target.annotations = [];
        return true;
      }
      let existingFallbackCategoryId;
      try {
        const prevAnns = target.annotations;
        if (Array.isArray(prevAnns) && prevAnns.length > 0 && typeof ((_a = prevAnns[0]) == null ? void 0 : _a.categoryId) === "string") {
          existingFallbackCategoryId = prevAnns[0].categoryId;
        }
      } catch (_e) {
      }
      const categoryId = await resolveAnnotationCategoryIdByStage(annotationStage) || existingFallbackCategoryId;
      const mergedProps = /* @__PURE__ */ new Set();
      try {
        const existingAnns = target.annotations;
        if (Array.isArray(existingAnns) && existingAnns.length > 0 && Array.isArray(existingAnns[0].properties)) {
          for (const p of existingAnns[0].properties) {
            if (p && typeof p.type === "string") {
              mergedProps.add(p.type);
            }
          }
        }
      } catch (_e) {
      }
      const inferredProps = resolveAnnotationPropertiesForTag([
        {
          pinnedProperties: explicitPropertyTypes,
          description: labelText,
          category: categoryHint
        }
      ]);
      for (const p of inferredProps) {
        mergedProps.add(p);
      }
      const validProps = filterSupportedPropertiesForNode(target, Array.from(mergedProps));
      const baseAnnotation = {
        label: labelText
      };
      if (categoryId) {
        baseAnnotation.categoryId = categoryId;
      }
      if (validProps.length > 0) {
        try {
          target.annotations = [
            __spreadProps(__spreadValues({}, baseAnnotation), {
              properties: validProps.map((t) => ({ type: t }))
            })
          ];
          return true;
        } catch (_batchErr) {
          const accepted = [];
          for (const pt of validProps) {
            try {
              const nextList = [...accepted, { type: pt }];
              target.annotations = [
                __spreadProps(__spreadValues({}, baseAnnotation), {
                  properties: nextList
                })
              ];
              accepted.push({ type: pt });
            } catch (_singleErr) {
            }
          }
          if (accepted.length > 0) {
            return true;
          }
        }
      }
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
  var loadedPageSectionsCache = /* @__PURE__ */ new Map();
  function buildQuickAreaCatalog() {
    const pages = [];
    let currentPageScreenIds = [];
    for (const page of figma.root.children) {
      if (page.id === figma.currentPage.id) {
        let sections = [];
        try {
          sections = extractSectionsForPage(page).sections;
          loadedPageSectionsCache.set(page.id, sections);
        } catch (_e) {
        }
        const ids = [];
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
          sections
        });
      } else if (loadedPageSectionsCache.has(page.id)) {
        pages.push({
          id: page.id,
          name: page.name,
          isLoaded: true,
          sections: loadedPageSectionsCache.get(page.id) || []
        });
      } else {
        pages.push({
          id: page.id,
          name: page.name,
          isLoaded: false,
          sections: []
        });
      }
    }
    let selScreens = [];
    try {
      selScreens = resolveScreensFromSelection(figma.currentPage.selection).map((s) => ({
        id: s.id,
        name: s.name || "\u672A\u547D\u540D\u753B\u677F"
      }));
    } catch (_e) {
    }
    return {
      pages,
      currentPageScreenIds,
      selectionScreens: selScreens
    };
  }
  function getSelectionSummaryForMini() {
    const sel = figma.currentPage.selection || [];
    if (sel.length === 0) {
      return { count: 0, firstNodeName: "" };
    }
    const cleanName = cleanNaturalLayerName(sel[0]) || sel[0].name || "\u9009\u4E2D\u533A\u57DF";
    return {
      count: sel.length,
      firstNodeName: cleanName
    };
  }
  function findOwningModuleForNode(node, owningScreen) {
    if (!owningScreen) return null;
    let curr = node;
    while (curr && curr.parent && curr.parent.id !== owningScreen.id) {
      curr = curr.parent;
    }
    if (curr && curr.id !== owningScreen.id && "visible" in curr) {
      return curr;
    }
    return owningScreen;
  }
  async function buildPluginAnnotationCategoryStageMap() {
    const stageMap = /* @__PURE__ */ new Map();
    try {
      const annsApi = figma.annotations;
      if (!annsApi || typeof annsApi.getAnnotationCategoriesAsync !== "function") {
        return stageMap;
      }
      const categories = await annsApi.getAnnotationCategoriesAsync();
      if (!Array.isArray(categories)) return stageMap;
      for (const c of categories) {
        if (!c || !c.id || typeof c.label !== "string") continue;
        const lbl = c.label.trim();
        if (lbl === VERIFY_ANNOTATION_CATEGORY_LABEL || lbl.includes("\u5F85\u9A8C\u6536")) {
          stageMap.set(c.id, "verify");
        } else if (lbl === TARGET_ANNOTATION_CATEGORY_LABEL || lbl.includes("\u5F00\u53D1") && lbl.includes("\u5F85\u4FEE\u6539")) {
          stageMap.set(c.id, "todo");
        }
      }
    } catch (_e) {
    }
    return stageMap;
  }
  async function recoverCanvasAnnotationsIntoState(state, recentlyCompletedGuardMs = 15e3) {
    const nowMs = Date.now();
    const catStageMap = await buildPluginAnnotationCategoryStageMap();
    const activeTargetIds = /* @__PURE__ */ new Set();
    const recentCompletedIds = /* @__PURE__ */ new Set();
    const completedByTargetId = /* @__PURE__ */ new Map();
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
      let pageChildren = [];
      try {
        pageChildren = page.children || [];
      } catch (_unloadedPageErr) {
        continue;
      }
      if (!Array.isArray(pageChildren) || pageChildren.length === 0) continue;
      const stack = [...pageChildren];
      while (stack.length > 0) {
        if (isAnalyzing) return recoveredCount > 0;
        const node = stack.pop();
        if (!node || node.removed) continue;
        scannedNodes++;
        if (scannedNodes % 150 === 0) {
          await yieldToHost();
        }
        if ("annotations" in node) {
          try {
            const anns = node.annotations;
            if (Array.isArray(anns) && anns.length > 0) {
              let matchedInfo = null;
              for (const ann of anns) {
                const rawText = String((ann == null ? void 0 : ann.label) || (ann == null ? void 0 : ann.labelMarkdown) || "").trim();
                if (!rawText) continue;
                const parsed = parsePluginCanvasAnnotation(rawText, ann == null ? void 0 : ann.categoryId, catStageMap);
                if (parsed.matched) {
                  matchedInfo = parsed;
                  break;
                }
              }
              if (matchedInfo && matchedInfo.matched && !activeTargetIds.has(node.id) && !recentCompletedIds.has(node.id)) {
                activeTargetIds.add(node.id);
                const existingCompleted = completedByTargetId.get(node.id);
                if (existingCompleted) {
                  existingCompleted.completed = false;
                  existingCompleted.completedAt = void 0;
                  existingCompleted.devCompleted = matchedInfo.stage === "verify";
                  existingCompleted.description = matchedInfo.cleanDesc || existingCompleted.description;
                  existingCompleted.timestamp = matchedInfo.timestamp || existingCompleted.timestamp;
                  syncCompletedItemToLogs(state, existingCompleted);
                  recoveredCount++;
                } else {
                  const owningScreen = findOwningScreen(node);
                  const owningModule = findOwningModuleForNode(node, owningScreen);
                  const cleanTargetName = cleanNaturalLayerName(node) || "\u7EC4\u4EF6\u5143\u7D20";
                  const cleanModName = owningModule ? cleanNaturalLayerName(owningModule) || owningModule.name || cleanTargetName : cleanTargetName;
                  const recId = `RECOVER_${node.id}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
                  const parsedCreatedAt = parseDisplayTimestampMs(matchedInfo.timestamp, nowMs);
                  state.followUpItems.unshift({
                    id: recId,
                    targetNodeId: node.id,
                    targetNodeName: cleanTargetName,
                    screenId: owningScreen ? owningScreen.id : page.id,
                    screenName: owningScreen ? owningScreen.name || "\u672A\u547D\u540D\u753B\u677F" : page.name,
                    pageName: page.name,
                    moduleId: owningModule ? owningModule.id : node.id,
                    moduleName: cleanModName,
                    description: matchedInfo.cleanDesc,
                    timestamp: matchedInfo.timestamp,
                    createdAt: parsedCreatedAt,
                    completed: false,
                    devCompleted: matchedInfo.stage === "verify"
                  });
                  recoveredCount++;
                }
              }
            }
          } catch (_annErr) {
          }
        }
        if ("children" in node && Array.isArray(node.children)) {
          const children = node.children;
          for (let idx = children.length - 1; idx >= 0; idx--) {
            stack.push(children[idx]);
          }
        }
      }
    }
    return recoveredCount > 0;
  }
  async function syncFollowUpWithCanvasAnnotations(state) {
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
      if (!node || node.removed) {
        item.completed = true;
        item.completedAt = nowMs;
        syncCompletedItemToLogs(state, item);
        changed = true;
        continue;
      }
      const target = findAnnotationHostNode(node);
      if (target && "annotations" in target) {
        if (target.id && item.targetNodeId !== target.id) {
          item.targetNodeId = target.id;
          changed = true;
        }
        const anns = target.annotations;
        const hasValidNote = Array.isArray(anns) && anns.length > 0 && anns.some((a) => String((a == null ? void 0 : a.label) || (a == null ? void 0 : a.labelMarkdown) || "").trim() !== "");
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
  async function nodeStillHasAnnotationOnCanvas(nodeId) {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node || node.removed) return false;
    let target = node;
    while (target && target.type !== "PAGE" && target.type !== "DOCUMENT") {
      if ("annotations" in target) break;
      target = target.parent;
    }
    if (!target || !("annotations" in target)) return false;
    const anns = target.annotations;
    return Array.isArray(anns) && anns.length > 0 && anns.some((a) => String((a == null ? void 0 : a.label) || (a == null ? void 0 : a.labelMarkdown) || "").trim() !== "");
  }
  async function sendInitialStateToUI() {
    await yieldForUiPaint(16);
    if (typeof figma.currentPage.loadAsync === "function") {
      try {
        await figma.currentPage.loadAsync();
        await yieldForUiPaint(12);
      } catch (_e) {
      }
    }
    let state = loadGlobalTagState();
    const nowMs = Date.now();
    const cleanupRes = runAutoCleanupOnState(state, nowMs);
    state = cleanupRes.cleanedState;
    const catalog = buildQuickAreaCatalog();
    if (!state.hasCustomAreaSelection || !state.lastSelectedScreenIds || state.lastSelectedScreenIds.length === 0) {
      state.lastSelectedScreenIds = catalog.currentPageScreenIds;
      state.hasCustomAreaSelection = false;
    }
    saveGlobalTagState(state);
    const filterRules = loadFilterRules();
    const phraseMemory = loadUserPhraseMemory();
    const syncChannelId = ensureSyncChannelId();
    figma.ui.postMessage({
      type: "INIT_READY",
      currentPageId: figma.currentPage.id,
      currentPageName: figma.currentPage.name,
      catalog,
      state,
      filterRules,
      phraseMemory,
      syncChannelId,
      designerSyncPayload: buildDesignerSyncPayload(state, syncChannelId),
      selectionSummary: getSelectionSummaryForMini()
    });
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
            type: "STATE_UPDATED",
            state: latestState,
            designerSyncPayload: buildDesignerSyncPayload(latestState, syncChannelId)
          });
        }
      } catch (_e) {
      }
    }, 120);
  }
  var lastProgressPayload = null;
  async function runBackgroundAnalysisOnScreenIds(targetScreenIds, allowedSubtreeNodeIds, fromMiniMode = false, scopePersistence = "keep") {
    if (isAnalyzing) return;
    const uniqueIds = Array.from(new Set(targetScreenIds)).filter(Boolean);
    if (uniqueIds.length === 0) {
      notifyShort("\u8BF7\u5148\u9009\u62E9\u81F3\u5C11\u4E00\u5F20\u753B\u677F");
      figma.ui.postMessage({
        type: "TOAST_HINT",
        message: "\u8BF7\u5148\u9009\u62E9\u81F3\u5C11\u4E00\u5F20\u753B\u677F"
      });
      return;
    }
    const analysisStartMs = Date.now();
    isAnalyzing = true;
    isAnalysisPaused = false;
    isAnalysisCancelled = false;
    lastRealYieldEndMs = Date.now();
    lastProgressPayload = {
      type: "ANALYSIS_PROGRESS",
      percent: 5,
      currentIndex: 1,
      totalScreens: uniqueIds.length,
      screenName: "\u51C6\u5907\u4E2D..."
    };
    figma.ui.postMessage({
      type: "ANALYSIS_STARTED",
      totalScreens: uniqueIds.length
    });
    await yieldForUiPaint(28);
    let state = loadGlobalTagState();
    const filterRules = loadFilterRules();
    const ignoredSet = new Set(state.ignoredSignatures || []);
    if (scopePersistence === "custom_area") {
      const currentPageIds = buildQuickAreaCatalog().currentPageScreenIds;
      const isExactCurrentPage = uniqueIds.length === currentPageIds.length && uniqueIds.every((id) => currentPageIds.includes(id));
      state.lastSelectedScreenIds = uniqueIds;
      state.hasCustomAreaSelection = !isExactCurrentPage;
      saveGlobalTagState(state);
    }
    await yieldToHost();
    try {
      const allDiffs = [];
      const analyzedScreenIdSet = /* @__PURE__ */ new Set();
      const ensuredPageIds = /* @__PURE__ */ new Set();
      let newlyBaselinesCount = 0;
      let lastScreenMacroYieldMs = Date.now();
      let lastProgressPostMs = 0;
      for (let i = 0; i < uniqueIds.length; i++) {
        if (await checkPauseOrCancel()) {
          break;
        }
        const screenId = uniqueIds[i];
        const basePercent = Math.round(i / uniqueIds.length * 100);
        const node = await figma.getNodeByIdAsync(screenId);
        if (!node || node.removed || node.visible === false) {
          continue;
        }
        const owningPage = findOwningPage(node);
        if (owningPage && !ensuredPageIds.has(owningPage.id)) {
          ensuredPageIds.add(owningPage.id);
          if (typeof owningPage.loadAsync === "function") {
            try {
              await owningPage.loadAsync();
              await yieldForUiPaint(24);
            } catch (_e) {
            }
          }
        }
        const pageName = owningPage ? owningPage.name : figma.currentPage.name;
        const isCompLib = isComponentLibraryScreen(node, pageName);
        lastProgressPayload = {
          type: "ANALYSIS_PROGRESS",
          percent: Math.max(5, basePercent),
          currentIndex: i + 1,
          totalScreens: uniqueIds.length,
          screenName: node.name || "\u672A\u547D\u540D\u753B\u677F"
        };
        const nowScreenMs = Date.now();
        if (i === 0 || i === uniqueIds.length - 1 || nowScreenMs - lastProgressPostMs >= 45) {
          lastProgressPostMs = nowScreenMs;
          try {
            figma.ui.postMessage(lastProgressPayload);
          } catch (_e) {
          }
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
                basePercent + Math.round(1 / uniqueIds.length * Math.min(80, processedNodes / 8))
              );
              lastProgressPayload = {
                type: "ANALYSIS_PROGRESS",
                percent: Math.max(8, subProgress),
                currentIndex: i + 1,
                totalScreens: uniqueIds.length,
                screenName: node.name || "\u672A\u547D\u540D\u753B\u677F"
              };
              const sliceNowMs = Date.now();
              if (sliceNowMs - lastProgressPostMs >= 45) {
                lastProgressPostMs = sliceNowMs;
                try {
                  figma.ui.postMessage(lastProgressPayload);
                } catch (_e) {
                }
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
          if (chosenKey !== BASELINE_PLUGIN_DATA_KEY && validDiffs.length === 0 && baselineCandidates.length > 1) {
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
          if (chosenKey !== BASELINE_PLUGIN_DATA_KEY) {
            saveScreenBaseline(node, chosenBaseline, true);
            await yieldToHost();
          }
          for (const d of validDiffs) {
            if (allowedSubtreeNodeIds && !allowedSubtreeNodeIds.has(d.nodeId) && !allowedSubtreeNodeIds.has(d.moduleId) && !allowedSubtreeNodeIds.has(d.screenId)) {
              continue;
            }
            d.pageName = pageName;
            allDiffs.push(d);
          }
        } catch (screenErr) {
          if (screenErr && screenErr.message === "ANALYSIS_CANCELLED") {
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
        diffsFoundCount: allDiffs.length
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
        const cancelHint = allDiffs.length > 0 ? `\u5DF2\u505C\u6B62\u5BF9\u6BD4\uFF0C\u4FDD\u7559\u5DF2\u53D1\u73B0\u7684 ${state.pendingItems.length} \u5904\u6539\u52A8` : "\u5DF2\u505C\u6B62\u5BF9\u6BD4";
        notifyShort(cancelHint);
        figma.ui.postMessage({
          type: "ANALYSIS_CANCELLED",
          state,
          hint: cancelHint,
          autoExpandFromMini: fromMiniMode
        });
        return;
      }
      let finishHint = "";
      if (newlyBaselinesCount > 0 && allDiffs.length === 0) {
        finishHint = `\u5DF2\u8BB0\u5F55 ${newlyBaselinesCount} \u5F20\u753B\u677F\u7684\u5F53\u524D\u72B6\u6001\uFF0C\u4FEE\u6539\u540E\u70B9\u300C\u5237\u65B0\u300D\u5373\u53EF\u67E5\u770B\u53D8\u5316`;
      } else if (allDiffs.length > 0) {
        finishHint = `\u5BF9\u6BD4\u5B8C\u6210\uFF0C\u5171 ${state.pendingItems.length} \u5904\u5F85\u6253\u6807\u6539\u52A8`;
      } else {
        finishHint = "\u6CA1\u6709\u53D1\u73B0\u65B0\u6539\u52A8";
      }
      notifyShort(finishHint);
      figma.ui.postMessage({
        type: "ANALYSIS_FINISHED",
        state,
        hint: finishHint,
        diffsFoundCount: allDiffs.length,
        newlyBaselinesCount,
        autoExpandFromMini: fromMiniMode
      });
    } catch (_err) {
      if (fromMiniMode) {
        figma.ui.resize(savedWindowSize.width, savedWindowSize.height);
      }
      figma.ui.postMessage({
        type: "ANALYSIS_ERROR",
        message: "\u5BF9\u6BD4\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5",
        autoExpandFromMini: fromMiniMode
      });
    } finally {
      isAnalyzing = false;
      isAnalysisPaused = false;
      isAnalysisCancelled = false;
    }
  }
  async function runTargetedMiniSelectionAnalysis() {
    if (isAnalyzing) return;
    const sel = figma.currentPage.selection || [];
    if (sel.length === 0) {
      const state = loadGlobalTagState();
      const fallbackIds = state.hasCustomAreaSelection && state.lastSelectedScreenIds && state.lastSelectedScreenIds.length > 0 ? state.lastSelectedScreenIds : buildQuickAreaCatalog().currentPageScreenIds;
      if (fallbackIds.length === 0) {
        notifyShort("\u5F53\u524D\u9875\u9762\u6CA1\u6709\u53EF\u5BF9\u6BD4\u7684\u753B\u677F");
        return;
      }
      await runBackgroundAnalysisOnScreenIds(fallbackIds, void 0, true, "keep");
      return;
    }
    const owningScreenIds = [];
    const allowedNodeIds = /* @__PURE__ */ new Set();
    const collectSubtreeIds = (rootNode) => {
      const stack = [rootNode];
      while (stack.length > 0) {
        const curr = stack.pop();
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
      if (!item || item.visible === false) continue;
      if (item.type === "SECTION") {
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
      notifyShort("\u9009\u4E2D\u7684\u56FE\u5C42\u4E0D\u5728\u753B\u677F\u5185");
      return;
    }
    await runBackgroundAnalysisOnScreenIds(owningScreenIds, allowedNodeIds, true);
  }
  async function executeTaggingForPendingItems(itemsToSubmit, forceModuleSummary = false) {
    if (!itemsToSubmit || itemsToSubmit.length === 0) {
      notifyShort("\u8BF7\u5148\u52FE\u9009\u8981\u6253\u6807\u7684\u6539\u52A8");
      return;
    }
    const state = loadGlobalTagState();
    const prevStateSnapshot = JSON.parse(JSON.stringify(state));
    await syncFollowUpWithCanvasAnnotations(state);
    const nowMs = Date.now();
    const nowFormatted = formatTimestampToMinute(nowMs);
    const targetGroups = /* @__PURE__ */ new Map();
    const affectedNodeIds = [];
    for (const item of itemsToSubmit) {
      let groupTargetId;
      if (forceModuleSummary) {
        groupTargetId = item.moduleId || item.targetNodeId;
      } else {
        const itemProps = resolveAnnotationPropertiesForTag([item]);
        groupTargetId = itemProps.length > 0 ? item.targetNodeId : item.moduleId || item.targetNodeId;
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
      const allSameTargetNode = !forceModuleSummary && itemsInGroup.every((i) => i.targetNodeId === first.targetNodeId);
      const finalTargetId = allSameTargetNode ? first.targetNodeId : first.moduleId || first.targetNodeId;
      const finalTargetName = allSameTargetNode ? first.targetNodeName : first.moduleName || first.targetNodeName;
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
      const rawNewDesc = itemsInGroup.length >= 2 || forceModuleSummary ? buildModuleSummaryDescription(effectiveTargetName, itemsInGroup) : first.description;
      const existingActiveFollowUpIdx = state.followUpItems.findIndex(
        (f) => !f.completed && f.targetNodeId === effectiveTargetId
      );
      const canvasStillHasNote = existingActiveFollowUpIdx !== -1 ? await nodeStillHasAnnotationOnCanvas(effectiveTargetId) : false;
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
          itemsInGroup.length === 1 ? first.category : void 0
        );
        if (!ok && effectiveTargetId !== first.targetNodeId) {
          const fbHost = await resolveAnnotationTargetNode(first.targetNodeId);
          const fbOk = await setNodeAnnotationSafe(first.targetNodeId, labelText, propTypes);
          if (fbOk && fbHost && fbHost.id) {
            effectiveTargetId = fbHost.id;
            effectiveTargetName = cleanNaturalLayerName(fbHost) || first.targetNodeName;
          }
        }
        state.followUpItems.splice(existingActiveFollowUpIdx, 1);
        const updatedFollowUp = __spreadProps(__spreadValues({}, existingFollowUp), {
          targetNodeId: effectiveTargetId,
          targetNodeName: effectiveTargetName,
          description: mergedDesc,
          timestamp: nowFormatted,
          createdAt: nowMs,
          completed: false,
          devCompleted: false,
          devCompletedAt: void 0
        });
        state.followUpItems.unshift(updatedFollowUp);
        syncCompletedItemToLogs(state, updatedFollowUp);
      } else {
        const labelText = formatAnnotationLabel(nowFormatted, rawNewDesc);
        const ok = await setNodeAnnotationSafe(
          effectiveTargetId,
          labelText,
          propTypes,
          itemsInGroup.length === 1 ? first.category : void 0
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
        const newFollowUp = {
          id: recordId,
          targetNodeId: effectiveTargetId,
          targetNodeName: effectiveTargetName,
          screenId: first.screenId,
          screenName: first.screenName,
          pageName: first.pageName,
          moduleId: first.moduleId || effectiveTargetId,
          moduleName: first.moduleName || effectiveTargetName,
          category: itemsInGroup.length === 1 ? first.category : void 0,
          description: rawNewDesc,
          timestamp: nowFormatted,
          createdAt: nowMs,
          completed: false
        };
        state.followUpItems.unshift(newFollowUp);
      }
    }
    const submittedIdSet = new Set(itemsToSubmit.map((i) => i.id));
    const sigs = new Set(state.ignoredSignatures || []);
    for (const item of itemsToSubmit) {
      sigs.add(getItemIgnoreSignature(item));
    }
    state.ignoredSignatures = Array.from(sigs).slice(-2e3);
    state.pendingItems = state.pendingItems.filter((i) => !submittedIdSet.has(i.id));
    saveGlobalTagState(state);
    try {
      figma.commitUndo();
    } catch (_ignore) {
    }
    const doneToast = `\u5DF2\u6253\u6807 ${itemsToSubmit.length} \u5904\u6539\u52A8`;
    const undoAction = pushPluginUndoRecord(doneToast, prevStateSnapshot, canvasSnapshots);
    const channelId = ensureSyncChannelId();
    notifyShort(doneToast);
    figma.ui.postMessage({
      type: "TAG_SUBMIT_SUCCESS",
      state,
      toastMessage: doneToast,
      undoAction,
      designerSyncPayload: buildDesignerSyncPayload(state, channelId)
    });
    await mergePendingItemsIntoBaseline(itemsToSubmit);
  }
  figma.on("selectionchange", () => {
    try {
      const selScreens = resolveScreensFromSelection(figma.currentPage.selection).map((s) => ({
        id: s.id,
        name: s.name || "\u672A\u547D\u540D\u753B\u677F"
      }));
      figma.ui.postMessage({
        type: "SELECTION_SCREENS_UPDATED",
        selectionScreens: selScreens,
        selectionSummary: getSelectionSummaryForMini()
      });
    } catch (_e) {
    }
  });
  figma.on("currentpagechange", async () => {
    try {
      if (typeof figma.currentPage.loadAsync === "function") {
        await figma.currentPage.loadAsync();
      }
      const catalog = buildQuickAreaCatalog();
      const state = loadGlobalTagState();
      if (!state.hasCustomAreaSelection) {
        state.lastSelectedScreenIds = catalog.currentPageScreenIds;
        saveGlobalTagState(state);
      }
      figma.ui.postMessage({
        type: "CATALOG_UPDATED",
        currentPageId: figma.currentPage.id,
        currentPageName: figma.currentPage.name,
        catalog,
        state
      });
    } catch (_e) {
    }
  });
  figma.ui.onmessage = async (msg) => {
    if (!msg || typeof msg.type !== "string") return;
    if (msg.type === "INIT") {
      await sendInitialStateToUI();
      return;
    }
    if (msg.type === "LOAD_PAGE_SECTIONS") {
      const pageId = String(msg.pageId || "");
      const pageNode = figma.root.children.find((p) => p.id === pageId);
      if (!pageNode) return;
      try {
        if (typeof pageNode.loadAsync === "function") {
          await pageNode.loadAsync();
        }
        const { sections } = extractSectionsForPage(pageNode);
        loadedPageSectionsCache.set(pageId, sections);
        figma.ui.postMessage({
          type: "PAGE_SECTIONS_LOADED",
          pageId,
          sections
        });
      } catch (_err) {
      }
      return;
    }
    if (msg.type === "PRELOAD_ALL_PAGES_SECTIONS") {
      for (const pageNode of figma.root.children) {
        if (isAnalyzing) break;
        if (loadedPageSectionsCache.has(pageNode.id)) continue;
        try {
          await yieldForUiPaint(16);
          if (isAnalyzing) break;
          if (typeof pageNode.loadAsync === "function") {
            await pageNode.loadAsync();
            await yieldForUiPaint(16);
          }
          const { sections } = extractSectionsForPage(pageNode);
          loadedPageSectionsCache.set(pageNode.id, sections);
          figma.ui.postMessage({
            type: "PAGE_SECTIONS_LOADED",
            pageId: pageNode.id,
            sections
          });
        } catch (_err) {
        }
      }
      return;
    }
    if (msg.type === "REFRESH_CATALOG") {
      const catalog = buildQuickAreaCatalog();
      figma.ui.postMessage({
        type: "CATALOG_UPDATED",
        currentPageId: figma.currentPage.id,
        currentPageName: figma.currentPage.name,
        catalog
      });
      return;
    }
    if (msg.type === "PAUSE_ANALYSIS") {
      if (isAnalyzing) {
        isAnalysisPaused = true;
        figma.ui.postMessage({ type: "ANALYSIS_PAUSED_STATE", paused: true });
      }
      return;
    }
    if (msg.type === "RESUME_ANALYSIS") {
      if (isAnalyzing) {
        isAnalysisPaused = false;
        figma.ui.postMessage({ type: "ANALYSIS_PAUSED_STATE", paused: false });
      }
      return;
    }
    if (msg.type === "CANCEL_ANALYSIS") {
      if (isAnalyzing) {
        isAnalysisCancelled = true;
        isAnalysisPaused = false;
      }
      return;
    }
    if (msg.type === "ANALYZE_MINI_SELECTION") {
      await runTargetedMiniSelectionAnalysis();
      return;
    }
    if (msg.type === "SYNC_FOLLOWUP_STATUS") {
      const state = loadGlobalTagState();
      const syncChanged = await syncFollowUpWithCanvasAnnotations(state);
      const recoverChanged = await recoverCanvasAnnotationsIntoState(state);
      if (syncChanged || recoverChanged) {
        saveGlobalTagState(state);
        const channelId = ensureSyncChannelId();
        figma.ui.postMessage({
          type: "STATE_UPDATED",
          state,
          designerSyncPayload: buildDesignerSyncPayload(state, channelId)
        });
      }
      return;
    }
    if (msg.type === "TOGGLE_SELECT_ALL_PENDING") {
      const checked = Boolean(msg.checked);
      const state = loadGlobalTagState();
      for (const item of state.pendingItems) {
        item.checked = checked;
      }
      saveGlobalTagState(state);
      figma.ui.postMessage({ type: "STATE_UPDATED", state });
      return;
    }
    if (msg.type === "__YIELD_PONG__") {
      if (typeof msg.hidden === "boolean") {
        isUiTabHidden = msg.hidden;
        if (!msg.hidden) {
          isTimerThrottled = false;
        }
      }
      flushPendingYields();
      return;
    }
    if (msg.type === "UI_TAB_VISIBILITY_CHANGED") {
      isUiTabHidden = Boolean(msg.hidden);
      if (!isUiTabHidden) {
        isTimerThrottled = false;
      }
      flushPendingYields();
      return;
    }
    if (msg.type === "UI_TAB_VISIBLE_PING") {
      isUiTabHidden = false;
      isTimerThrottled = false;
      flushPendingYields();
      if (isAnalyzing && lastProgressPayload) {
        try {
          figma.ui.postMessage(__spreadProps(__spreadValues({}, lastProgressPayload), {
            paused: isAnalysisPaused
          }));
        } catch (_e) {
        }
      } else {
        const state = loadGlobalTagState();
        const catalog = buildQuickAreaCatalog();
        figma.ui.postMessage({
          type: "CATALOG_UPDATED",
          currentPageId: figma.currentPage.id,
          currentPageName: figma.currentPage.name,
          catalog,
          state,
          isAnalyzing: false
        });
      }
      return;
    }
    if (msg.type === "ANALYZE_CURRENT_SELECTION") {
      const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
      if (selScreens.length === 0) {
        notifyShort("\u8BF7\u5148\u5728\u753B\u5E03\u4E2D\u9009\u4E2D\u753B\u677F\u6216\u56FE\u5C42");
        figma.ui.postMessage({
          type: "TOAST_HINT",
          message: "\u8BF7\u5148\u5728\u753B\u5E03\u4E2D\u9009\u4E2D\u753B\u677F\u6216\u56FE\u5C42"
        });
        return;
      }
      const ids = selScreens.map((s) => s.id);
      await runBackgroundAnalysisOnScreenIds(ids, void 0, false, "keep");
      return;
    }
    if (msg.type === "ANALYZE_SELECTED_SCREENS") {
      const screenIds = Array.isArray(msg.screenIds) ? msg.screenIds : [];
      await runBackgroundAnalysisOnScreenIds(screenIds, void 0, false, "custom_area");
      return;
    }
    if (msg.type === "REFRESH_LAST_AREA") {
      const state = loadGlobalTagState();
      const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
      const catalog = buildQuickAreaCatalog();
      let targetIds = selScreens.length > 0 ? selScreens.map((s) => s.id) : state.hasCustomAreaSelection && state.lastSelectedScreenIds && state.lastSelectedScreenIds.length > 0 ? state.lastSelectedScreenIds : catalog.currentPageScreenIds;
      if (targetIds.length === 0) {
        targetIds = catalog.currentPageScreenIds;
      }
      await runBackgroundAnalysisOnScreenIds(targetIds, void 0, false, "keep");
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
      const w = Math.max(380, Math.min(1200, Math.round(Number(msg.width) || FULL_WIDTH)));
      const h = Math.max(380, Math.min(1050, Math.round(Number(msg.height) || FULL_HEIGHT)));
      if (savedWindowSize.width === w && savedWindowSize.height === h) return;
      savedWindowSize = { width: w, height: h };
      figma.ui.resize(w, h);
      return;
    }
    if (msg.type === "LOCATE_NODE") {
      const nodeId = String(msg.nodeId || "");
      const fallbackNodeIds = Array.isArray(msg.fallbackNodeIds) ? msg.fallbackNodeIds.map((id) => String(id || "")).filter(Boolean) : [];
      await locateCanvasNodeSafe(nodeId, fallbackNodeIds);
      return;
    }
    if (msg.type === "TOGGLE_PENDING_CHECK") {
      const state = loadGlobalTagState();
      const target = state.pendingItems.find((i) => i.id === msg.itemId);
      if (target) {
        target.checked = Boolean(msg.checked);
        saveGlobalTagState(state);
        figma.ui.postMessage({ type: "STATE_UPDATED", state });
      }
      return;
    }
    if (msg.type === "TOGGLE_GROUP_CHECK") {
      const itemIds = Array.isArray(msg.itemIds) ? msg.itemIds : [];
      const idSet = new Set(itemIds);
      const checked = Boolean(msg.checked);
      const state = loadGlobalTagState();
      for (const item of state.pendingItems) {
        if (idSet.has(item.id)) {
          item.checked = checked;
        }
      }
      saveGlobalTagState(state);
      figma.ui.postMessage({ type: "STATE_UPDATED", state });
      return;
    }
    if (msg.type === "EDIT_PENDING_DESC") {
      const state = loadGlobalTagState();
      const target = state.pendingItems.find((i) => i.id === msg.itemId);
      const newDesc = String(msg.description || "").trim();
      if (target && newDesc) {
        const prevDesc = target.description;
        target.description = newDesc;
        target.userEdited = true;
        saveGlobalTagState(state);
        const nextMem = learnFromUserPhrase(loadUserPhraseMemory(), newDesc, prevDesc);
        saveUserPhraseMemory(nextMem);
        figma.ui.postMessage({ type: "STATE_UPDATED", state, phraseMemory: nextMem });
      }
      return;
    }
    if (msg.type === "SELECT_PENDING_CANDIDATE") {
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
          figma.ui.postMessage({ type: "STATE_UPDATED", state });
        }
      }
      return;
    }
    if (msg.type === "IGNORE_PENDING_ITEM") {
      const state = loadGlobalTagState();
      const prevStateSnapshot = JSON.parse(JSON.stringify(state));
      const idx = state.pendingItems.findIndex((i) => i.id === msg.itemId);
      if (idx !== -1) {
        const [ignoredItem] = state.pendingItems.splice(idx, 1);
        const sigs = new Set(state.ignoredSignatures || []);
        sigs.add(getItemIgnoreSignature(ignoredItem));
        state.ignoredSignatures = Array.from(sigs).slice(-2e3);
        saveGlobalTagState(state);
        const undoMsg = "\u5DF2\u79FB\u9664\u6B64\u6761\u6539\u52A8";
        const undoAction = pushPluginUndoRecord(undoMsg, prevStateSnapshot, []);
        figma.ui.postMessage({ type: "STATE_UPDATED", state, toastMessage: undoMsg, undoAction });
        await mergePendingItemsIntoBaseline([ignoredItem]);
      }
      return;
    }
    if (msg.type === "IGNORE_GROUP_ITEMS") {
      const itemIds = Array.isArray(msg.itemIds) ? msg.itemIds : [];
      const idSet = new Set(itemIds);
      const state = loadGlobalTagState();
      const prevStateSnapshot = JSON.parse(JSON.stringify(state));
      const toIgnore = state.pendingItems.filter((i) => idSet.has(i.id));
      if (toIgnore.length > 0) {
        state.pendingItems = state.pendingItems.filter((i) => !idSet.has(i.id));
        const sigs = new Set(state.ignoredSignatures || []);
        for (const item of toIgnore) {
          sigs.add(getItemIgnoreSignature(item));
        }
        state.ignoredSignatures = Array.from(sigs).slice(-2e3);
        saveGlobalTagState(state);
        const undoMsg = `\u5DF2\u79FB\u9664 ${toIgnore.length} \u5904\u6539\u52A8`;
        const undoAction = pushPluginUndoRecord(undoMsg, prevStateSnapshot, []);
        figma.ui.postMessage({ type: "STATE_UPDATED", state, toastMessage: undoMsg, undoAction });
        await mergePendingItemsIntoBaseline(toIgnore);
      }
      return;
    }
    if (msg.type === "CLEAR_PENDING_ITEMS") {
      const state = loadGlobalTagState();
      const prevStateSnapshot = JSON.parse(JSON.stringify(state));
      const toClear = [...state.pendingItems];
      const count = toClear.length;
      if (count > 0) {
        state.pendingItems = [];
        const sigs = new Set(state.ignoredSignatures || []);
        for (const item of toClear) {
          sigs.add(getItemIgnoreSignature(item));
        }
        state.ignoredSignatures = Array.from(sigs).slice(-2e3);
        saveGlobalTagState(state);
        const undoMsg = `\u5DF2\u6E05\u7A7A ${count} \u5904\u6539\u52A8`;
        const undoAction = pushPluginUndoRecord(undoMsg, prevStateSnapshot, []);
        figma.ui.postMessage({ type: "STATE_UPDATED", state, toastMessage: undoMsg, undoAction });
        notifyShort(`\u5DF2\u6E05\u7A7A ${count} \u5904\u6539\u52A8\uFF0C\u540E\u7EED\u4ECE\u5F53\u524D\u753B\u9762\u91CD\u65B0\u7B97\u8D77`);
        await mergePendingItemsIntoBaseline(toClear, true);
      }
      return;
    }
    if (msg.type === "SAVE_SELECTED_SCOPE") {
      const screenIds = Array.isArray(msg.screenIds) ? msg.screenIds : [];
      const uniqueIds = Array.from(new Set(screenIds)).filter(Boolean);
      if (uniqueIds.length === 0) return;
      const state = loadGlobalTagState();
      const currentPageIds = buildQuickAreaCatalog().currentPageScreenIds;
      const isExactCurrentPage = uniqueIds.length === currentPageIds.length && uniqueIds.every((id) => currentPageIds.includes(id));
      state.lastSelectedScreenIds = uniqueIds;
      state.hasCustomAreaSelection = !isExactCurrentPage;
      saveGlobalTagState(state);
      const toastMessage = `\u5DF2\u786E\u8BA4\u8303\u56F4\uFF08${uniqueIds.length} \u5F20\u753B\u677F\uFF09`;
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        state,
        toastMessage
      });
      return;
    }
    if (msg.type === "RESET_BASELINE_TO_CURRENT") {
      if (isAnalyzing) return;
      const state = loadGlobalTagState();
      const selScreens = resolveScreensFromSelection(figma.currentPage.selection);
      const explicitIds = Array.isArray(msg.screenIds) ? msg.screenIds : [];
      let targetIds = msg.forceScreenIds && explicitIds.length > 0 ? explicitIds : selScreens.length > 0 ? selScreens.map((s) => s.id) : explicitIds.length > 0 ? explicitIds : state.lastSelectedScreenIds || [];
      if (targetIds.length === 0) {
        const catalog = buildQuickAreaCatalog();
        targetIds = catalog.currentPageScreenIds;
      }
      const uniqueIds = Array.from(new Set(targetIds)).filter(Boolean);
      if (uniqueIds.length === 0) {
        notifyShort("\u8BF7\u5148\u9009\u62E9\u8981\u8BBE\u4E3A\u65B0\u8D77\u70B9\u7684\u753B\u677F");
        return;
      }
      isAnalyzing = true;
      isAnalysisPaused = false;
      isAnalysisCancelled = false;
      figma.ui.postMessage({
        type: "ANALYSIS_STARTED",
        totalScreens: uniqueIds.length
      });
      try {
        let resetCount = 0;
        const resetIdSet = new Set(uniqueIds);
        let lastYieldMs = Date.now();
        let lastProgressPostMs = 0;
        await yieldForUiPaint(24);
        for (let i = 0; i < uniqueIds.length; i++) {
          if (await checkPauseOrCancel()) {
            break;
          }
          const sid = uniqueIds[i];
          const node = await figma.getNodeByIdAsync(sid);
          if (!node || node.removed || node.visible === false) continue;
          const pct = Math.max(5, Math.round((i + 1) / uniqueIds.length * 100));
          lastProgressPayload = {
            type: "ANALYSIS_PROGRESS",
            percent: pct,
            currentIndex: i + 1,
            totalScreens: uniqueIds.length,
            screenName: node.name || "\u672A\u547D\u540D\u753B\u677F"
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
              void 0,
              checkPauseOrCancel,
              yieldToHost
            );
            saveScreenBaseline(node, snap, true);
            resetCount++;
            await yieldToHost();
          } catch (err) {
            if (err && err.message === "ANALYSIS_CANCELLED") {
              break;
            }
          }
        }
        if (isAnalysisCancelled) {
          saveGlobalTagState(state);
          const cancelHint = `\u5DF2\u505C\u6B62\u64CD\u4F5C\uFF08\u5DF2\u8BB0\u5F55 ${resetCount} \u5F20\u753B\u677F\uFF09`;
          notifyShort(cancelHint);
          figma.ui.postMessage({
            type: "ANALYSIS_CANCELLED",
            state,
            hint: cancelHint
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
          diffsFoundCount: 0
        };
        saveGlobalTagState(state);
        const hint = `\u5DF2\u5C06 ${resetCount} \u5F20\u753B\u677F\u8BBE\u4E3A\u65B0\u8D77\u70B9\uFF0C\u540E\u7EED\u4FEE\u6539\u70B9\u300C\u5237\u65B0\u300D\u5373\u53EF\u67E5\u770B\u53D8\u5316`;
        notifyShort(hint);
        figma.ui.postMessage({
          type: "ANALYSIS_FINISHED",
          state,
          hint,
          diffsFoundCount: 0,
          newlyBaselinesCount: resetCount
        });
      } catch (_e) {
        figma.ui.postMessage({
          type: "ANALYSIS_ERROR",
          message: "\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5"
        });
      } finally {
        isAnalyzing = false;
        isAnalysisPaused = false;
        isAnalysisCancelled = false;
      }
      return;
    }
    if (msg.type === "UPDATE_FILTER_RULES") {
      const currentRules = loadFilterRules();
      const incoming = msg.filterRules || {};
      const nextCustomRules = Array.isArray(incoming.customRules) ? incoming.customRules.filter((r) => r && typeof r.label === "string") : currentRules.customRules || [];
      const nextRules = __spreadProps(__spreadValues(__spreadValues({}, currentRules), incoming), {
        blockedKeywords: Array.isArray(incoming.blockedKeywords) ? incoming.blockedKeywords.map((k) => String(k || "").trim()).filter(Boolean) : currentRules.blockedKeywords,
        customRules: nextCustomRules
      });
      saveFilterRules(nextRules);
      const state = loadGlobalTagState();
      const ignoredSet = new Set(state.ignoredSignatures || []);
      const removedByNewRule = state.pendingItems.filter(
        (item) => !isPendingItemAllowedByFilterRules(item, nextRules, ignoredSet)
      );
      state.pendingItems = state.pendingItems.filter(
        (item) => isPendingItemAllowedByFilterRules(item, nextRules, ignoredSet)
      );
      saveGlobalTagState(state);
      const savedMsg = removedByNewRule.length > 0 ? `\u8FC7\u6EE4\u8BBE\u7F6E\u5DF2\u4FDD\u5B58\uFF0C\u5DF2\u81EA\u52A8\u8FC7\u6EE4 ${removedByNewRule.length} \u5904\u6539\u52A8` : "\u8FC7\u6EE4\u8BBE\u7F6E\u5DF2\u4FDD\u5B58";
      figma.ui.postMessage({
        type: "FILTER_RULES_UPDATED",
        filterRules: nextRules,
        state,
        toastMessage: savedMsg
      });
      notifyShort(savedMsg);
      if (removedByNewRule.length > 0) {
        await mergePendingItemsIntoBaseline(removedByNewRule);
      }
      return;
    }
    if (msg.type === "BLOCK_KEYWORD_QUICK") {
      const kw = String(msg.keyword || "").trim();
      if (!kw) return;
      const rules = loadFilterRules();
      if (!rules.blockedKeywords.includes(kw)) {
        rules.blockedKeywords.push(kw);
        saveFilterRules(rules);
      }
      const state = loadGlobalTagState();
      const ignoredSet = new Set(state.ignoredSignatures || []);
      const removedItems = state.pendingItems.filter(
        (item) => !isPendingItemAllowedByFilterRules(item, rules, ignoredSet)
      );
      state.pendingItems = state.pendingItems.filter(
        (item) => isPendingItemAllowedByFilterRules(item, rules, ignoredSet)
      );
      saveGlobalTagState(state);
      const blockToast = `\u5DF2\u5C4F\u853D\u300C${kw}\u300D\uFF0C\u53EF\u5728\u8FC7\u6EE4\u8BBE\u7F6E\u4E2D\u6062\u590D`;
      figma.ui.postMessage({
        type: "FILTER_RULES_UPDATED",
        filterRules: rules,
        state,
        toastMessage: blockToast
      });
      notifyShort(blockToast);
      if (removedItems.length > 0) {
        await mergePendingItemsIntoBaseline(removedItems);
      }
      return;
    }
    if (msg.type === "SUBMIT_SINGLE_PENDING_ITEM") {
      const state = loadGlobalTagState();
      const target = state.pendingItems.find((i) => i.id === msg.itemId);
      if (target) {
        await executeTaggingForPendingItems([target], false);
      }
      return;
    }
    if (msg.type === "SUBMIT_GROUP_PENDING_ITEMS") {
      const itemIds = Array.isArray(msg.itemIds) ? msg.itemIds : [];
      const idSet = new Set(itemIds);
      const state = loadGlobalTagState();
      const groupItems = state.pendingItems.filter((i) => idSet.has(i.id));
      if (groupItems.length > 0) {
        await executeTaggingForPendingItems(groupItems, true);
      }
      return;
    }
    if (msg.type === "SUBMIT_PENDING_ITEMS") {
      const state = loadGlobalTagState();
      const toSubmit = state.pendingItems.filter((i) => i.checked);
      await executeTaggingForPendingItems(toSubmit, false);
      return;
    }
    if (msg.type === "MANUAL_TAG_FROM_SELECTION") {
      try {
        const selection = figma.currentPage.selection;
        if (!selection || selection.length === 0) {
          notifyShort("\u8BF7\u5148\u5728\u753B\u5E03\u4E2D\u9009\u4E2D\u5E26\u6709\u5907\u6CE8\u7684\u56FE\u5C42");
          figma.ui.postMessage({
            type: "TOAST_HINT",
            message: "\u8BF7\u5148\u5728\u753B\u5E03\u4E2D\u9009\u4E2D\u5E26\u6709\u5907\u6CE8\u7684\u56FE\u5C42"
          });
          return;
        }
        const annotatedNodes = [];
        const annotatedIdSet = /* @__PURE__ */ new Set();
        const visited = /* @__PURE__ */ new Set();
        const stack = [...selection];
        const hasNonEmptyAnnotation = (n) => {
          try {
            const anns = n == null ? void 0 : n.annotations;
            if (Array.isArray(anns) && anns.length > 0) {
              const rawNote = anns[0].label || anns[0].labelMarkdown || "";
              return String(rawNote).trim();
            }
          } catch (_e) {
          }
          return "";
        };
        while (stack.length > 0) {
          const node = stack.pop();
          if (!node || visited.has(node.id)) continue;
          visited.add(node.id);
          if (hasNonEmptyAnnotation(node) !== "" && !annotatedIdSet.has(node.id)) {
            annotatedIdSet.add(node.id);
            annotatedNodes.push(node);
          }
          if ("children" in node && Array.isArray(node.children)) {
            for (const child of node.children) {
              stack.push(child);
            }
          }
        }
        if (annotatedNodes.length === 0) {
          for (const selNode of selection) {
            let curr = selNode.parent;
            while (curr && curr.type !== "PAGE" && curr.type !== "DOCUMENT" && curr.type !== "SECTION") {
              if (hasNonEmptyAnnotation(curr) !== "" && !annotatedIdSet.has(curr.id)) {
                annotatedIdSet.add(curr.id);
                annotatedNodes.push(curr);
                break;
              }
              curr = curr.parent;
            }
          }
        }
        if (annotatedNodes.length === 0) {
          notifyShort("\u9009\u4E2D\u7684\u56FE\u5C42\u8FD8\u6CA1\u6709 Figma \u5907\u6CE8\uFF0C\u6DFB\u52A0\u5907\u6CE8\u540E\u518D\u70B9\u300C\u624B\u52A8\u6253\u6807\u300D");
          figma.ui.postMessage({
            type: "TOAST_HINT",
            message: "\u9009\u4E2D\u7684\u56FE\u5C42\u8FD8\u6CA1\u6709 Figma \u5907\u6CE8\uFF0C\u6DFB\u52A0\u5907\u6CE8\u540E\u518D\u70B9\u300C\u624B\u52A8\u6253\u6807\u300D"
          });
          return;
        }
        const page = figma.currentPage;
        const state = loadGlobalTagState();
        let phraseMemory = loadUserPhraseMemory();
        const nowMs = Date.now();
        const nowFormatted = formatTimestampToMinute(nowMs);
        const updatedScreens = /* @__PURE__ */ new Map();
        for (const node of annotatedNodes) {
          const rawNote = hasNonEmptyAnnotation(node);
          const cleanDesc = extractCleanDescriptionFromAnnotation(rawNote) || "\u624B\u52A8\u6253\u6807\u5907\u6CE8";
          const cleanNodeName = cleanNaturalLayerName(node) || "\u7EC4\u4EF6\u5143\u7D20";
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
              const base = existingBase || await buildScreenSnapshotAsync(owningScreen);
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
            completed: false
          });
        }
        for (const [, entry] of updatedScreens) {
          entry.base.updatedAt = nowMs;
          saveScreenBaseline(entry.screen, entry.base);
        }
        saveGlobalTagState(state);
        saveUserPhraseMemory(phraseMemory);
        const channelId = ensureSyncChannelId();
        const manualToast = `\u5DF2\u5C06 ${annotatedNodes.length} \u6761\u5907\u6CE8\u6536\u5165\u300C\u8DDF\u8FDB\u300D\u5217\u8868`;
        notifyShort(manualToast);
        figma.ui.postMessage({
          type: "MANUAL_TAG_SUCCESS",
          state,
          phraseMemory,
          toastMessage: manualToast,
          designerSyncPayload: buildDesignerSyncPayload(state, channelId)
        });
      } catch (_err) {
        notifyShort("\u624B\u52A8\u6253\u6807\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5");
        figma.ui.postMessage({
          type: "TOAST_HINT",
          message: "\u624B\u52A8\u6253\u6807\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5"
        });
      }
      return;
    }
    if (msg.type === "RESET_SINGLE_SCREEN_BASELINE") {
      const screenId = String(msg.screenId || "");
      if (!screenId) return;
      const node = await figma.getNodeByIdAsync(screenId);
      if (!node || node.removed) return;
      const snap = await buildScreenSnapshotAsync(node);
      saveScreenBaseline(node, snap, true);
      const state = loadGlobalTagState();
      state.pendingItems = state.pendingItems.filter((item) => item.screenId !== screenId);
      saveGlobalTagState(state);
      const sName = node.name || "\u5F53\u524D\u753B\u677F";
      notifyShort(`\u5DF2\u5C06\u300C${sName}\u300D\u8BBE\u4E3A\u65B0\u8D77\u70B9`);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        state,
        toastMessage: `\u5DF2\u5C06\u300C${sName}\u300D\u8BBE\u4E3A\u65B0\u8D77\u70B9`
      });
      return;
    }
    if (msg.type === "TOGGLE_FOLLOWUP_COMPLETED") {
      const state = loadGlobalTagState();
      const prevStateSnapshot = JSON.parse(JSON.stringify(state));
      const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
      if (!followItem) return;
      const canvasSnapshots = await captureCanvasAnnotations([followItem.targetNodeId]);
      const nextCompleted = Boolean(msg.completed);
      const nowMs = Date.now();
      followItem.completed = nextCompleted;
      followItem.completedAt = nextCompleted ? nowMs : void 0;
      if (nextCompleted) {
        followItem.rejectReason = void 0;
        followItem.rejectedAt = void 0;
      } else {
        followItem.devCompleted = false;
        followItem.devCompletedAt = void 0;
      }
      syncCompletedItemToLogs(state, followItem);
      if (nextCompleted) {
        await setNodeAnnotationSafe(followItem.targetNodeId, null);
      } else {
        const restoredLabel = formatAnnotationLabel(followItem.timestamp, followItem.description);
        await setNodeAnnotationSafe(followItem.targetNodeId, restoredLabel, void 0, void 0, "todo");
      }
      saveGlobalTagState(state);
      const toastMessage = nextCompleted ? "\u9A8C\u6536\u901A\u8FC7\uFF0C\u753B\u5E03\u5907\u6CE8\u5DF2\u79FB\u9664" : "\u5DF2\u6062\u590D\u4E3A\u5F85\u6539\uFF0C\u753B\u5E03\u5907\u6CE8\u5DF2\u6302\u56DE";
      const undoAction = pushPluginUndoRecord(toastMessage, prevStateSnapshot, canvasSnapshots);
      const channelId = ensureSyncChannelId();
      notifyShort(toastMessage);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        state,
        toastMessage,
        undoAction,
        designerSyncPayload: buildDesignerSyncPayload(state, channelId)
      });
      return;
    }
    if (msg.type === "BATCH_COMPLETE_FOLLOWUP") {
      const itemIds = Array.isArray(msg.itemIds) ? msg.itemIds : [];
      const idSet = new Set(itemIds);
      const state = loadGlobalTagState();
      const prevStateSnapshot = JSON.parse(JSON.stringify(state));
      const targets = state.followUpItems.filter((i) => !i.completed && idSet.has(i.id));
      if (targets.length === 0) return;
      const canvasSnapshots = await captureCanvasAnnotations(targets.map((t) => t.targetNodeId));
      const nowMs = Date.now();
      for (const item of targets) {
        item.completed = true;
        item.completedAt = nowMs;
        item.rejectReason = void 0;
        item.rejectedAt = void 0;
        syncCompletedItemToLogs(state, item);
        await setNodeAnnotationSafe(item.targetNodeId, null);
      }
      saveGlobalTagState(state);
      const toastMessage = `\u5DF2\u5168\u90E8\u9A8C\u6536\u901A\u8FC7 ${targets.length} \u9879`;
      const undoAction = pushPluginUndoRecord(toastMessage, prevStateSnapshot, canvasSnapshots);
      const channelId = ensureSyncChannelId();
      notifyShort(toastMessage);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        state,
        toastMessage,
        undoAction,
        designerSyncPayload: buildDesignerSyncPayload(state, channelId)
      });
      return;
    }
    if (msg.type === "REJECT_DEV_VERIFY_ITEM") {
      const state = loadGlobalTagState();
      const prevStateSnapshot = JSON.parse(JSON.stringify(state));
      const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
      if (!followItem) return;
      const canvasSnapshots = await captureCanvasAnnotations([followItem.targetNodeId]);
      const reason = String(msg.reason || "").trim();
      const nowMs = Date.now();
      followItem.devCompleted = false;
      followItem.devCompletedAt = void 0;
      followItem.completed = false;
      followItem.completedAt = void 0;
      followItem.rejectReason = reason || "\u672A\u901A\u8FC7\u9A8C\u6536\uFF0C\u8BF7\u5BF9\u7167\u753B\u5E03\u91CD\u6539";
      followItem.rejectedAt = nowMs;
      syncCompletedItemToLogs(state, followItem);
      const restoredLabel = formatAnnotationLabel(followItem.timestamp, followItem.description);
      await setNodeAnnotationSafe(followItem.targetNodeId, restoredLabel, void 0, void 0, "todo");
      saveGlobalTagState(state);
      const toastMessage = reason ? `\u5DF2\u9000\u56DE\u91CD\u6539\uFF08${reason}\uFF09` : "\u5DF2\u9000\u56DE\u300C\u5F85\u6539\u300D";
      const undoAction = pushPluginUndoRecord(toastMessage, prevStateSnapshot, canvasSnapshots);
      const channelId = ensureSyncChannelId();
      notifyShort(toastMessage);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        state,
        toastMessage,
        undoAction,
        designerSyncPayload: buildDesignerSyncPayload(state, channelId)
      });
      return;
    }
    if (msg.type === "UNDO_ACTION") {
      const undoId = String(msg.undoId || "");
      const idx = undoId ? pluginUndoStack.findIndex((u) => u.undoId === undoId) : pluginUndoStack.length - 1;
      if (idx === -1) {
        figma.ui.postMessage({ type: "TOAST_HINT", message: "\u8BE5\u64CD\u4F5C\u5DF2\u8FC7\u671F\u6216\u5DF2\u64A4\u56DE" });
        return;
      }
      const [rec] = pluginUndoStack.splice(idx, 1);
      try {
        const prevState = JSON.parse(rec.prevStateJson);
        saveGlobalTagState(prevState);
        for (const snap of rec.canvasSnapshots || []) {
          try {
            const node = await figma.getNodeByIdAsync(snap.nodeId);
            if (!node || node.removed || !("annotations" in node)) continue;
            if (!snap.hadAnnotation) {
              node.annotations = [];
            } else {
              node.annotations = snap.prevAnnotations;
            }
          } catch (_err) {
          }
        }
        const channelId = ensureSyncChannelId();
        const toastMessage = "\u5DF2\u64A4\u56DE\u4E0A\u4E00\u6B65\u64CD\u4F5C";
        notifyShort(toastMessage);
        figma.ui.postMessage({
          type: "STATE_UPDATED",
          state: prevState,
          toastMessage,
          designerSyncPayload: buildDesignerSyncPayload(prevState, channelId)
        });
      } catch (_err) {
        figma.ui.postMessage({ type: "TOAST_HINT", message: "\u64A4\u56DE\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u68C0\u67E5" });
      }
      return;
    }
    if (msg.type === "APPLY_FRONTEND_SYNC_PAYLOAD") {
      const payload = msg.payload;
      if (!payload || !Array.isArray(payload.devDoneIds)) {
        figma.ui.postMessage({
          type: "TOAST_HINT",
          message: "\u672A\u8BC6\u522B\u5230\u6709\u6548\u7684\u524D\u7AEF\u8FDB\u5EA6\u6570\u636E"
        });
        return;
      }
      const state = loadGlobalTagState();
      const { updatedCount, revertedCount, questionCount, statusChangedItemIds } = applyFrontendSyncPayloadToState(state, payload, Date.now());
      for (const cid of statusChangedItemIds) {
        const fItem = state.followUpItems.find((i) => i.id === cid);
        if (!fItem || fItem.completed) continue;
        const stage = fItem.devCompleted ? "verify" : "todo";
        const labelText = formatAnnotationLabel(fItem.timestamp, fItem.description);
        await setNodeAnnotationSafe(fItem.targetNodeId, labelText, void 0, void 0, stage);
      }
      saveGlobalTagState(state);
      let toastMessage = "";
      const parts = [];
      if (updatedCount > 0) parts.push(`${updatedCount} \u9879\u8FDB\u5165\u300C\u5F85\u9A8C\u6536\u300D`);
      if (revertedCount > 0) parts.push(`${revertedCount} \u9879\u6062\u590D\u300C\u5F85\u6539\u300D`);
      if (questionCount > 0) parts.push(`${questionCount} \u6761\u524D\u7AEF\u63D0\u95EE`);
      if (parts.length > 0) {
        toastMessage = `\u5DF2\u540C\u6B65\uFF1A${parts.join("\uFF0C")}`;
      } else {
        const totalVerify = state.followUpItems.filter((i) => !i.completed && i.devCompleted).length;
        toastMessage = msg.silent ? "" : totalVerify > 0 ? `\u5DF2\u662F\u6700\u65B0\u8FDB\u5EA6\uFF08\u5F53\u524D\u5171 ${totalVerify} \u9879\u5F85\u9A8C\u6536\uFF09` : "\u524D\u7AEF\u6682\u65E0\u65B0\u66F4\u65B0";
      }
      if (toastMessage) notifyShort(toastMessage);
      figma.ui.postMessage({
        type: "FRONTEND_SYNC_APPLIED",
        state,
        updatedCount,
        questionCount,
        silent: Boolean(msg.silent),
        toastMessage
      });
      return;
    }
    if (msg.type === "EDIT_FOLLOWUP_DESC") {
      const state = loadGlobalTagState();
      const targetNodeId = typeof msg.targetNodeId === "string" ? msg.targetNodeId : "";
      const followItem = state.followUpItems.find((i) => i.id === msg.itemId) || (targetNodeId ? state.followUpItems.find((i) => i.targetNodeId === targetNodeId && !i.completed) || state.followUpItems.find((i) => i.targetNodeId === targetNodeId) : void 0);
      const newDesc = String(msg.description || "").trim();
      if (!newDesc) return;
      if (!followItem) {
        notifyShort("\u672A\u627E\u5230\u5BF9\u5E94\u7684\u8DDF\u8FDB\u8BB0\u5F55\uFF0C\u8BF7\u5148\u5237\u65B0\u540E\u91CD\u8BD5");
        figma.ui.postMessage({
          type: "STATE_UPDATED",
          state,
          toastMessage: "\u672A\u627E\u5230\u5BF9\u5E94\u7684\u8DDF\u8FDB\u8BB0\u5F55\uFF0C\u5DF2\u81EA\u52A8\u5237\u65B0"
        });
        return;
      }
      const prevDesc = followItem.description;
      const nowMs = Date.now();
      const nextTimestamp = formatTimestampToMinute(nowMs);
      if (!followItem.completed) {
        const updatedLabel = formatAnnotationLabel(nextTimestamp, newDesc);
        const stage = followItem.devCompleted ? "verify" : "todo";
        const canvasOk = await setNodeAnnotationSafe(
          followItem.targetNodeId,
          updatedLabel,
          void 0,
          followItem.category,
          stage
        );
        if (!canvasOk) {
          const failToast = "\u672A\u80FD\u540C\u6B65\u5230\u753B\u5E03\u5907\u6CE8\uFF08\u8BE5\u56FE\u5C42\u53EF\u80FD\u88AB\u9501\u5B9A\u6216\u5C5E\u4E8E\u7EC4\u4EF6\u5B9E\u4F8B\u53D7\u9650\u5B50\u8282\u70B9\uFF09";
          notifyShort(failToast);
          figma.ui.postMessage({
            type: "STATE_UPDATED",
            state,
            toastMessage: failToast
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
      const okToast = !followItem.completed ? "\u5DF2\u540C\u6B65\u66F4\u65B0\u753B\u5E03\u5907\u6CE8" : "\u5DF2\u66F4\u65B0\u8BB0\u5F55";
      notifyShort(okToast);
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        state,
        phraseMemory: nextMem,
        toastMessage: okToast,
        designerSyncPayload: buildDesignerSyncPayload(state, channelId)
      });
      return;
    }
    if (msg.type === "DELETE_FOLLOWUP_ITEM") {
      const state = loadGlobalTagState();
      const prevStateSnapshot = JSON.parse(JSON.stringify(state));
      const itemId = String(msg.itemId || "");
      const targetNodeId = String(msg.targetNodeId || "");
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
      const toastMessage = "\u5DF2\u5220\u9664\u6B64\u6761\u8DDF\u8FDB";
      const undoAction = pushPluginUndoRecord(toastMessage, prevStateSnapshot, canvasSnapshots);
      const channelId = ensureSyncChannelId();
      figma.ui.postMessage({
        type: "STATE_UPDATED",
        state,
        toastMessage,
        undoAction,
        designerSyncPayload: buildDesignerSyncPayload(state, channelId)
      });
      return;
    }
  };
})();
