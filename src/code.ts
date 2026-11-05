import {
  BASELINE_PLUGIN_DATA_KEY,
  PAGE_STATE_PLUGIN_DATA_KEY,
  ScreenBaselineData,
  PageTagState,
  PendingTagItem,
  FollowUpItem,
  LogItem,
  collectTopLevelScreens,
  buildScreenSnapshot,
  compareScreenWithBaseline,
  mergeDiffsIntoPendingItems,
  runAutoCleanupOnState,
  formatTimestampToMinute,
  formatAnnotationLabel,
  extractCleanDescriptionFromAnnotation,
  RawElementDiff,
} from './core';

figma.showUI(__html__, {
  width: 440,
  height: 580,
  themeColors: false,
});

let isProcessing = false;
let autoScanTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * 读取当前页面保存的标签状态（待打标、开发跟进、修改日志）
 */
function loadPageTagState(page: PageNode): PageTagState {
  try {
    const raw = page.getPluginData(PAGE_STATE_PLUGIN_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        pendingItems: Array.isArray(parsed.pendingItems) ? parsed.pendingItems : [],
        followUpItems: Array.isArray(parsed.followUpItems) ? parsed.followUpItems : [],
        logItems: Array.isArray(parsed.logItems) ? parsed.logItems : [],
      };
    }
  } catch (_err) {
    // 解析异常时返回初始空状态
  }
  return {
    pendingItems: [],
    followUpItems: [],
    logItems: [],
  };
}

/**
 * 保存当前页面的标签状态
 */
function savePageTagState(page: PageNode, state: PageTagState): void {
  try {
    page.setPluginData(PAGE_STATE_PLUGIN_DATA_KEY, JSON.stringify(state));
  } catch (_err) {
    // 忽略写入异常
  }
}

/**
 * 读取单张设计图画板节点自身的对比基准（支持自动合并大容量分片）
 */
function loadScreenBaseline(screenNode: BaseNode): ScreenBaselineData | null {
  try {
    const chunkCountStr = screenNode.getPluginData(`${BASELINE_PLUGIN_DATA_KEY}_chunks`);
    if (chunkCountStr) {
      const count = parseInt(chunkCountStr, 10);
      if (count > 0) {
        let fullJson = '';
        for (let i = 0; i < count; i++) {
          fullJson += screenNode.getPluginData(`${BASELINE_PLUGIN_DATA_KEY}_${i}`);
        }
        const parsed = JSON.parse(fullJson);
        if (parsed && parsed.elements) return parsed as ScreenBaselineData;
      }
    }

    const raw = screenNode.getPluginData(BASELINE_PLUGIN_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.elements) {
        return parsed as ScreenBaselineData;
      }
    }
  } catch (_err) {
    // 忽略损坏数据
  }
  return null;
}

/**
 * 将对比基准分片保存在单张设计图画板节点自身（每片 <= 70KB，突破 Figma 单键 100KB 限制）
 */
function saveScreenBaseline(screenNode: BaseNode, baseline: ScreenBaselineData): void {
  try {
    const json = JSON.stringify(baseline);
    const CHUNK_SIZE = 65000;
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
  } catch (_err) {
    // 忽略写入异常
  }
}

/**
 * 将指定待打标项涉及的所有候选节点当前状态并入对应画板的对比基准
 */
async function mergePendingItemIntoBaseline(item: PendingTagItem): Promise<void> {
  const screenGroups = new Map<string, string[]>();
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
    if (!screenNode || (screenNode as any).removed) continue;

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

/**
 * 在节点上安全设置或清空 Figma 原生备注 (node.annotations)
 * 满足规则：【只显示最新一次】，若同一个对象此前已有备注，画布备注上只覆盖显示最新提交的这一次
 */
async function setNodeAnnotationSafe(nodeId: string, labelText: string | null): Promise<boolean> {
  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node || (node as any).removed) return false;

  // 查找支持 annotations 属性的节点（若目标自身是 GROUP，则向上找最近的 FRAME/INSTANCE/COMPONENT）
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
    } else {
      target.annotations = [{ label: labelText }];
    }
    return true;
  } catch (_err) {
    return false;
  }
}

/**
 * 查找某个节点所属的顶层设计图画板
 */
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

/**
 * 核心后台自动扫描与增量对比（打开即自动对比，窗口开启期间自动增量感知）
 */
async function performAutoSyncAndScan(): Promise<void> {
  if (isProcessing) return;
  isProcessing = true;

  try {
    const page = figma.currentPage;
    let state = loadPageTagState(page);
    const nowMs = Date.now();

    // 1. 先执行自动过期清理（待打标满3天、开发跟进已打勾满1天、修改日志已打勾满7天）
    const cleanupRes = runAutoCleanupOnState(state, nowMs);
    state = cleanupRes.cleanedState;

    // 对于满3天未提交的待打标项，静默将其当前状态并入基准，不写入日志
    if (cleanupRes.expiredPendingItems.length > 0) {
      for (const expiredItem of cleanupRes.expiredPendingItems) {
        await mergePendingItemIntoBaseline(expiredItem);
      }
    }

    // 2. 扫描当前页面所有可见设计图并与各自 pluginData 基准对比
    const screens = collectTopLevelScreens(page);
    const allDiffs: RawElementDiff[] = [];

    for (let i = 0; i < screens.length; i++) {
      try {
        const screen = screens[i];
        const currentSnapshot = buildScreenSnapshot(screen);
        const existingBaseline = loadScreenBaseline(screen);

        if (!existingBaseline) {
          // 首次遇到该设计图，自动建立初始基准快照
          saveScreenBaseline(screen, currentSnapshot);
          continue;
        }

        const { validDiffs, silentMergeUpdatedBaseline, hasSilentMerge } =
          compareScreenWithBaseline(existingBaseline, currentSnapshot);

        if (hasSilentMerge) {
          saveScreenBaseline(screen, silentMergeUpdatedBaseline);
        }

        for (const d of validDiffs) {
          allDiffs.push(d);
        }
      } catch (_screenErr) {
        // 单张画板若含异常节点，安全跳过该画板，绝不阻断整个页面扫描
        continue;
      }
    }

    // 3. 合并公共组件多图联动并生成最新待打标列表
    state.pendingItems = mergeDiffsIntoPendingItems(allDiffs, state.pendingItems, nowMs);
    savePageTagState(page, state);

    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      pageName: page.name,
      screenCount: screens.length,
      state,
    });
  } catch (_err) {
    figma.ui.postMessage({
      type: 'ERROR',
      message: '读取当前页面设计图时遇到问题，请稍后重试',
    });
  } finally {
    isProcessing = false;
  }
}

/**
 * 预约防抖增量扫描（当用户在画布上改字、调色、改尺寸时自动感知）
 */
function scheduleAutoScan(delayMs = 450) {
  if (autoScanTimer) {
    clearTimeout(autoScanTimer);
  }
  autoScanTimer = setTimeout(() => {
    performAutoSyncAndScan();
  }, delayMs);
}

// 监听当前页面切换
figma.on('currentpagechange', () => {
  scheduleAutoScan(150);
});

// 监听画布选择切换（用户在画布修改完属性点空白处或切换图层时立即触发增量感知）
figma.on('selectionchange', () => {
  scheduleAutoScan(300);
});

// 定时轻量轮询（每 2.2 秒自动静默检查当前页变化，无需 loadAllPagesAsync，大文件零卡顿）
setInterval(() => {
  if (!isProcessing) {
    performAutoSyncAndScan();
  }
}, 2200);

// 处理来自 iOS 27 界面的交互消息
figma.ui.onmessage = async (msg: any) => {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'INIT') {
    await performAutoSyncAndScan();
    return;
  }

  // 窗口四边与四角拖拽缩放
  if (msg.type === 'RESIZE_WINDOW') {
    const w = Math.max(360, Math.min(1200, Math.round(Number(msg.width) || 440)));
    const h = Math.max(360, Math.min(1050, Math.round(Number(msg.height) || 580)));
    figma.ui.resize(w, h);
    return;
  }

  // 定位到具体对象
  if (msg.type === 'LOCATE_NODE') {
    const nodeId = String(msg.nodeId || '');
    if (!nodeId) return;
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node || (node as any).removed || !('visible' in node)) {
      figma.notify('该对象在画布上已不存在');
      return;
    }
    figma.currentPage.selection = [node as SceneNode];
    figma.viewport.scrollAndZoomIntoView([node as SceneNode]);
    return;
  }

  // 【待打标】切换某项的勾选状态
  if (msg.type === 'TOGGLE_PENDING_CHECK') {
    const page = figma.currentPage;
    const state = loadPageTagState(page);
    const target = state.pendingItems.find((i) => i.id === msg.itemId);
    if (target) {
      target.checked = Boolean(msg.checked);
      savePageTagState(page, state);
      figma.ui.postMessage({
        type: 'STATE_UPDATED',
        pageName: page.name,
        state,
      });
    }
    return;
  }

  // 【待打标】原位修改某项的改动说明文字
  if (msg.type === 'EDIT_PENDING_DESC') {
    const page = figma.currentPage;
    const state = loadPageTagState(page);
    const target = state.pendingItems.find((i) => i.id === msg.itemId);
    const newDesc = String(msg.description || '').trim();
    if (target && newDesc) {
      target.description = newDesc;
      target.userEdited = true;
      savePageTagState(page, state);
      figma.ui.postMessage({
        type: 'STATE_UPDATED',
        pageName: page.name,
        state,
      });
    }
    return;
  }

  // 【待打标】公共组件多图联动时，手动点选指定要把备注打在哪一处具体位置上
  if (msg.type === 'SELECT_PENDING_CANDIDATE') {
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
          type: 'STATE_UPDATED',
          pageName: page.name,
          state,
        });
      }
    }
    return;
  }

  // 【待打标】点击轻量「忽略」图标：直接并入基准，不进开发跟进也不进修改日志
  if (msg.type === 'IGNORE_PENDING_ITEM') {
    const page = figma.currentPage;
    const state = loadPageTagState(page);
    const idx = state.pendingItems.findIndex((i) => i.id === msg.itemId);
    if (idx !== -1) {
      const [ignoredItem] = state.pendingItems.splice(idx, 1);
      await mergePendingItemIntoBaseline(ignoredItem);
      savePageTagState(page, state);
      figma.ui.postMessage({
        type: 'STATE_UPDATED',
        pageName: page.name,
        state,
      });
      figma.notify('已忽略该项改动并更新基准');
    }
    return;
  }

  // 【待打标】点击底部唯一主按钮「提交并打标」
  if (msg.type === 'SUBMIT_PENDING_ITEMS') {
    const page = figma.currentPage;
    const state = loadPageTagState(page);
    const toSubmit = state.pendingItems.filter((i) => i.checked);
    if (toSubmit.length === 0) {
      figma.notify('请先勾选需要提交打标的改动项');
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

      // 若同一个对象此前在【开发跟进】中已有未完成记录，更新为最新一条，保持干净
      state.followUpItems = state.followUpItems.filter(
        (f) => f.targetNodeId !== item.targetNodeId || f.completed
      );

      const newFollowUp: FollowUpItem = {
        id: recordId,
        targetNodeId: item.targetNodeId,
        targetNodeName: item.targetNodeName,
        screenId: item.screenId,
        screenName: item.screenName,
        description: item.description,
        timestamp: submitTimestamp,
        createdAt: nowMs,
        completed: false,
      };

      const newLog: LogItem = {
        id: recordId,
        targetNodeId: item.targetNodeId,
        targetNodeName: item.targetNodeName,
        screenId: item.screenId,
        screenName: item.screenName,
        description: item.description,
        timestamp: submitTimestamp,
        createdAt: nowMs,
        completed: false,
      };

      state.followUpItems.unshift(newFollowUp);
      state.logItems.unshift(newLog);
    }

    state.pendingItems = state.pendingItems.filter((i) => !i.checked);
    savePageTagState(page, state);

    try {
      figma.commitUndo();
    } catch (_ignore) {
      // 兼容环境
    }

    figma.notify(`已提交并打标 ${annotatedCount} 项改动（按 ⌘Z 可撤销）`);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      pageName: page.name,
      state,
    });
    return;
  }

  // 右上角常驻「＋ 手动打标」按钮逻辑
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

    // 若框选了多个图层（或容器内含带备注图层），自动挑出其中挂有备注的图层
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
    const state = loadPageTagState(page);
    const nowMs = Date.now();
    const nowFormatted = formatTimestampToMinute(nowMs);

    for (const node of annotatedNodes) {
      const anns = (node as any).annotations;
      const rawNote = anns[0].label || anns[0].labelMarkdown || '';
      const cleanDesc = extractCleanDescriptionFromAnnotation(rawNote) || '手动打标备注';
      const formattedLabel = formatAnnotationLabel(nowFormatted, cleanDesc);

      // 只保留最新一次备注并补上标准时间戳
      await setNodeAnnotationSafe(node.id, formattedLabel);

      const owningScreen = findOwningScreen(node);
      const screenId = owningScreen ? owningScreen.id : page.id;
      const screenName = owningScreen ? owningScreen.name : page.name;

      // 同步更新该节点在所属画板中的对比基准
      if (owningScreen) {
        const snap = buildScreenSnapshot(owningScreen);
        const base = loadScreenBaseline(owningScreen) || snap;
        if (snap.elements[node.id]) {
          base.elements[node.id] = snap.elements[node.id];
          saveScreenBaseline(owningScreen, base);
        }
      }

      // 从待打标中移除该节点（如果存在）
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
        completed: false,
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
        completed: false,
      });
    }

    savePageTagState(page, state);
    figma.notify(`已将 ${annotatedNodes.length} 个对象的备注加入【开发跟进】与【修改日志】`);
    figma.ui.postMessage({
      type: 'MANUAL_TAG_SUCCESS',
      pageName: page.name,
      state,
    });
    return;
  }

  // 【开发跟进】打对勾（☑）立撤画布备注 / 取消对勾（☐）自动恢复画布备注
  if (msg.type === 'TOGGLE_FOLLOWUP_COMPLETED') {
    const page = figma.currentPage;
    const state = loadPageTagState(page);
    const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
    if (!followItem) return;

    const nextCompleted = Boolean(msg.completed);
    const nowMs = Date.now();
    followItem.completed = nextCompleted;
    followItem.completedAt = nextCompleted ? nowMs : undefined;

    // 同步更新【修改日志】中对应记录的完成状态与完成时间（用于满7天自动清除）
    const logItem = state.logItems.find((l) => l.id === msg.itemId);
    if (logItem) {
      logItem.completed = nextCompleted;
      logItem.completedAt = nextCompleted ? nowMs : undefined;
    }

    if (nextCompleted) {
      // 打上对勾 -> 立即撤除画布对应对象上的 Figma 备注
      await setNodeAnnotationSafe(followItem.targetNodeId, null);
      figma.notify('已标记完成，并自动撤除画布上的对应备注');
    } else {
      // 取消对勾 -> 立即把对应备注恢复挂回画布上
      const restoredLabel = formatAnnotationLabel(followItem.timestamp, followItem.description);
      await setNodeAnnotationSafe(followItem.targetNodeId, restoredLabel);
      figma.notify('已恢复为待跟进，并重新挂回画布备注');
    }

    savePageTagState(page, state);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      pageName: page.name,
      state,
    });
    return;
  }

  // 【开发跟进】提交后仍可原位改字：自动同步更新画布备注与【修改日志】
  if (msg.type === 'EDIT_FOLLOWUP_DESC') {
    const page = figma.currentPage;
    const state = loadPageTagState(page);
    const followItem = state.followUpItems.find((i) => i.id === msg.itemId);
    const newDesc = String(msg.description || '').trim();
    if (!followItem || !newDesc) return;

    followItem.description = newDesc;

    const logItem = state.logItems.find((l) => l.id === msg.itemId);
    if (logItem) {
      logItem.description = newDesc;
    }

    // 若当前尚未打勾完成，同步更新画布对象上挂着的备注文字
    if (!followItem.completed) {
      const updatedLabel = formatAnnotationLabel(followItem.timestamp, newDesc);
      await setNodeAnnotationSafe(followItem.targetNodeId, updatedLabel);
    }

    savePageTagState(page, state);
    figma.ui.postMessage({
      type: 'STATE_UPDATED',
      pageName: page.name,
      state,
    });
    return;
  }
};
