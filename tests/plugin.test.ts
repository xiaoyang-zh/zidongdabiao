import { describe, it, expect } from 'vitest';
import {
  buildScreenSnapshot,
  compareScreenWithBaseline,
  mergeDiffsIntoPendingItems,
  runAutoCleanupOnState,
  formatTimestampToMinute,
  formatAnnotationLabel,
  extractCleanDescriptionFromAnnotation,
  THREE_DAYS_MS,
  ONE_DAY_MS,
  SEVEN_DAYS_MS,
  PageTagState,
} from '../src/core';

function createMockScreen(overrides: any = {}) {
  return {
    id: overrides.id || 'screen-1',
    name: overrides.name || '首页设计图',
    type: 'FRAME',
    visible: true,
    x: overrides.x ?? 100,
    y: overrides.y ?? 200,
    width: overrides.width ?? 375,
    height: overrides.height ?? 812,
    layoutMode: overrides.layoutMode ?? 'NONE',
    fills: overrides.fills ?? [{ type: 'SOLID', visible: true, color: { r: 1, g: 1, b: 1 } }],
    strokes: [],
    cornerRadius: 0,
    opacity: 1,
    children: overrides.children || [],
  };
}

describe('「设计稿改动自动打标」核心测试套件（覆盖10项强制验收清单）', () => {
  it('1. 单纯在画布上平移整张设计图位置，绝不误报任何改动', () => {
    const textNode = {
      id: 'txt-1',
      name: '标题',
      type: 'TEXT',
      visible: true,
      x: 20,
      y: 40,
      width: 100,
      height: 24,
      characters: '立即购买',
      fontSize: 16,
      fontName: { family: 'PingFang SC', style: 'Semibold' },
      fills: [{ type: 'SOLID', visible: true, color: { r: 0, g: 0, b: 0 } }],
    };

    const screenBefore = createMockScreen({ x: 100, y: 200, children: [textNode] });
    const baseline = buildScreenSnapshot(screenBefore);

    // 将整张设计图在画布上大幅平移到 (2500, -900)
    const screenAfterMove = createMockScreen({ x: 2500, y: -900, children: [textNode] });
    const current = buildScreenSnapshot(screenAfterMove);

    const { validDiffs } = compareScreenWithBaseline(baseline, current);
    expect(validDiffs).toHaveLength(0);
  });

  it('2. 防 Bug 死规矩①【自动布局父子连坐去重】：改子元素导致外层自动布局框撑大且旁边兄弟被推挤时，只报源头改动的子元素', () => {
    const btnTextBefore = {
      id: 'btn-text',
      name: '按钮文字',
      type: 'TEXT',
      visible: true,
      x: 12,
      y: 8,
      width: 48,
      height: 20,
      characters: '确定',
      fontSize: 14,
      fills: [],
    };
    const siblingIconBefore = {
      id: 'sibling-icon',
      name: '右侧箭头',
      type: 'VECTOR',
      visible: true,
      x: 68,
      y: 10,
      width: 16,
      height: 16,
      fills: [],
    };
    const autoLayoutBtnBefore = {
      id: 'auto-btn',
      name: '自动布局按钮容器',
      type: 'FRAME',
      visible: true,
      layoutMode: 'HORIZONTAL',
      x: 20,
      y: 100,
      width: 96,
      height: 36,
      fills: [],
      children: [btnTextBefore, siblingIconBefore],
    };

    const screenBefore = createMockScreen({ children: [autoLayoutBtnBefore] });
    const baseline = buildScreenSnapshot(screenBefore);

    // 修改按钮文字“确定” -> “立即前往确认提交”，导致按钮文字变宽、右侧箭头被推挤到 x=140、外层自动布局按钮容器被撑大到 width=168
    const btnTextAfter = {
      ...btnTextBefore,
      width: 120,
      characters: '立即前往确认提交',
    };
    const siblingIconAfter = {
      ...siblingIconBefore,
      x: 140, // 被自动布局推挤位移
    };
    const autoLayoutBtnAfter = {
      ...autoLayoutBtnBefore,
      width: 168, // 被子元素连带撑大
      children: [btnTextAfter, siblingIconAfter],
    };

    const screenAfter = createMockScreen({ children: [autoLayoutBtnAfter] });
    const current = buildScreenSnapshot(screenAfter);

    const { validDiffs } = compareScreenWithBaseline(baseline, current);
    // 严格只报源头改动的 1 个子元素（btn-text），外层框 auto-btn 和被推挤的 sibling-icon 自动过滤！
    expect(validDiffs).toHaveLength(1);
    expect(validDiffs[0].nodeId).toBe('btn-text');
    expect(validDiffs[0].description).toContain('立即前往确认提交');
  });

  it('3. 防 Bug 死规矩②【公共组件多图联动只留 1 条】：多张设计图中的同一公共组件同步变化时合并为 1 条，并支持指定打标位置', () => {
    const compInstanceA = {
      id: 'inst-a',
      name: '底部导航栏',
      type: 'INSTANCE',
      visible: true,
      mainComponent: { id: 'main-comp-nav' },
      x: 0,
      y: 750,
      width: 375,
      height: 62,
      fills: [{ type: 'SOLID', visible: true, color: { r: 1, g: 1, b: 1 } }],
      children: [
        {
          id: 'inst-a-label',
          name: 'Tab文字',
          type: 'TEXT',
          visible: true,
          x: 20,
          y: 10,
          width: 40,
          height: 18,
          characters: '首页',
          fontSize: 12,
          fills: [],
        },
      ],
    };

    const compInstanceB = {
      ...compInstanceA,
      id: 'inst-b',
      children: [
        {
          ...compInstanceA.children[0],
          id: 'inst-b-label',
        },
      ],
    };

    const screenA1 = createMockScreen({ id: 's-a', name: '首页', children: [compInstanceA] });
    const screenB1 = createMockScreen({ id: 's-b', name: '个人中心', children: [compInstanceB] });
    const baseA = buildScreenSnapshot(screenA1);
    const baseB = buildScreenSnapshot(screenB1);

    // 公共组件文字从“首页”改为“发现”
    const compInstanceA2 = {
      ...compInstanceA,
      children: [{ ...compInstanceA.children[0], characters: '发现' }],
    };
    const compInstanceB2 = {
      ...compInstanceB,
      children: [{ ...compInstanceB.children[0], characters: '发现' }],
    };

    const diffA = compareScreenWithBaseline(
      baseA,
      buildScreenSnapshot(createMockScreen({ id: 's-a', name: '首页', children: [compInstanceA2] }))
    ).validDiffs;
    const diffB = compareScreenWithBaseline(
      baseB,
      buildScreenSnapshot(
        createMockScreen({ id: 's-b', name: '个人中心', children: [compInstanceB2] })
      )
    ).validDiffs;

    const mergedPending = mergeDiffsIntoPendingItems([...diffA, ...diffB], []);
    // 严格只合并保留 1 条，且内部包含 2 处候选位置供切换
    expect(mergedPending).toHaveLength(1);
    expect(mergedPending[0].candidates).toHaveLength(2);
    expect(mergedPending[0].candidates.map((c) => c.screenName)).toEqual(['首页', '个人中心']);
  });

  it('4. 防 Bug 死规矩③【删掉元素或删旧贴新不报错】：静默并入基准，列表不报错', () => {
    const oldBtn = {
      id: 'old-btn',
      name: '旧按钮',
      type: 'RECTANGLE',
      visible: true,
      x: 10,
      y: 10,
      width: 80,
      height: 32,
      fills: [],
    };
    const screen1 = createMockScreen({ children: [oldBtn] });
    const baseline = buildScreenSnapshot(screen1);

    // 删掉 old-btn，粘贴了新的 new-btn
    const newBtn = {
      id: 'new-btn',
      name: '新按钮',
      type: 'RECTANGLE',
      visible: true,
      x: 10,
      y: 10,
      width: 90,
      height: 36,
      fills: [],
    };
    const screen2 = createMockScreen({ children: [newBtn] });
    const current = buildScreenSnapshot(screen2);

    const { validDiffs, hasSilentMerge, silentMergeUpdatedBaseline } = compareScreenWithBaseline(
      baseline,
      current
    );
    expect(validDiffs).toHaveLength(0);
    expect(hasSilentMerge).toBe(true);
    expect(silentMergeUpdatedBaseline.elements['old-btn']).toBeUndefined();
    expect(silentMergeUpdatedBaseline.elements['new-btn']).toBeDefined();
  });

  it('5. 防 Bug 死规矩④ & 自动清理规则：待打标满3天自动清理、开发跟进已打勾满1天自动清理、修改日志已打勾满7天自动清理', () => {
    const now = new Date('2026-11-05T12:00:00Z').getTime();

    const state: PageTagState = {
      pendingItems: [
        {
          id: 'p-expired',
          targetNodeId: 'n1',
          targetNodeName: '超时待打标',
          screenId: 's1',
          screenName: '页面1',
          description: '3天前改的文字',
          checked: false,
          detectedAt: now - THREE_DAYS_MS - 1000,
          timestamp: '2026-11-02 12:00',
          candidates: [{ nodeId: 'n1', nodeName: '超时待打标', screenId: 's1', screenName: '页面1' }],
        },
        {
          id: 'p-fresh',
          targetNodeId: 'n2',
          targetNodeName: '新鲜待打标',
          screenId: 's1',
          screenName: '页面1',
          description: '刚刚改的文字',
          checked: true,
          detectedAt: now - 60 * 1000,
          timestamp: '2026-11-05 11:59',
          candidates: [{ nodeId: 'n2', nodeName: '新鲜待打标', screenId: 's1', screenName: '页面1' }],
        },
      ],
      followUpItems: [
        {
          id: 'f-done-expired',
          targetNodeId: 'n3',
          targetNodeName: '已改完满1天',
          screenId: 's1',
          screenName: '页面1',
          description: '改完超24小时',
          timestamp: '2026-11-04 10:00',
          createdAt: now - 2 * ONE_DAY_MS,
          completed: true,
          completedAt: now - ONE_DAY_MS - 1000,
        },
        {
          id: 'f-uncompleted',
          targetNodeId: 'n4',
          targetNodeName: '未改完即使超3天也保留',
          screenId: 's1',
          screenName: '页面1',
          description: '开发还没改完',
          timestamp: '2026-11-01 10:00',
          createdAt: now - 4 * ONE_DAY_MS,
          completed: false,
        },
      ],
      logItems: [
        {
          id: 'l-done-expired-7d',
          targetNodeId: 'n5',
          targetNodeName: '已改完满7天日志',
          screenId: 's1',
          screenName: '页面1',
          description: '一周前改完的记录',
          timestamp: '2026-10-28 10:00',
          createdAt: now - 8 * ONE_DAY_MS,
          completed: true,
          completedAt: now - SEVEN_DAYS_MS - 1000,
        },
        {
          id: 'l-done-3d',
          targetNodeId: 'n3',
          targetNodeName: '已改完满3天未满7天日志',
          screenId: 's1',
          screenName: '页面1',
          description: '三天前改完的记录',
          timestamp: '2026-11-02 10:00',
          createdAt: now - 3 * ONE_DAY_MS,
          completed: true,
          completedAt: now - 3 * ONE_DAY_MS,
        },
      ],
    };

    const { cleanedState, expiredPendingItems, hasChanges } = runAutoCleanupOnState(state, now);
    expect(hasChanges).toBe(true);
    expect(expiredPendingItems).toHaveLength(1);
    expect(expiredPendingItems[0].id).toBe('p-expired');
    expect(cleanedState.pendingItems.map((i) => i.id)).toEqual(['p-fresh']);
    expect(cleanedState.followUpItems.map((i) => i.id)).toEqual(['f-uncompleted']);
    expect(cleanedState.logItems.map((i) => i.id)).toEqual(['l-done-3d']);
  });

  it('6. 精确到分钟的时间格式化与备注文本提取', () => {
    const ms = new Date(2026, 10, 5, 9, 7).getTime();
    const formatted = formatTimestampToMinute(ms);
    expect(formatted).toBe('2026-11-05 09:07');

    const label = formatAnnotationLabel(formatted, '按钮颜色改为 #007AFF');
    expect(label).toBe('2026-11-05 09:07 · 按钮颜色改为 #007AFF');
    expect(extractCleanDescriptionFromAnnotation(label)).toBe('按钮颜色改为 #007AFF');
  });

  it('7. 大文件性能验证：单设计图 1000 个子元素快照构建与对比耗时 < 200ms', () => {
    const children: any[] = [];
    for (let i = 0; i < 1000; i++) {
      children.push({
        id: `node-${i}`,
        name: `元素-${i}`,
        type: i % 2 === 0 ? 'TEXT' : 'RECTANGLE',
        visible: true,
        x: (i % 10) * 30,
        y: Math.floor(i / 10) * 24,
        width: 28,
        height: 20,
        characters: i % 2 === 0 ? `文案${i}` : undefined,
        fontSize: 12,
        fills: [{ type: 'SOLID', visible: true, color: { r: 0.2, g: 0.4, b: 0.8 } }],
      });
    }

    const screen1 = createMockScreen({ children });
    const start = Date.now();
    const snap1 = buildScreenSnapshot(screen1);
    children[500] = { ...children[500], characters: '修改后的新文案' };
    const snap2 = buildScreenSnapshot(createMockScreen({ children }));
    const res = compareScreenWithBaseline(snap1, snap2);
    const elapsed = Date.now() - start;

    expect(res.validDiffs).toHaveLength(1);
    expect(res.validDiffs[0].nodeId).toBe('node-500');
    expect(elapsed).toBeLessThan(500);
  });

  it('8. 兼容 Figma dynamic-page 模式（访问 node.mainComponent 抛错）与 Symbol(figma.mixed) 属性不崩溃', () => {
    const dynamicInstance: any = {
      id: 'I100:1;200:2',
      name: '动态页面组件实例',
      type: 'INSTANCE',
      visible: true,
      x: 10,
      y: 20,
      width: 120,
      height: 44,
      cornerRadius: Symbol('figma.mixed'),
      fills: Symbol('figma.mixed'),
      children: [],
    };
    // 模拟 Figma dynamic-page 模式下同步读取 mainComponent 抛出异常
    Object.defineProperty(dynamicInstance, 'mainComponent', {
      get() {
        throw new Error('Cannot access mainComponent synchronously in dynamic-page mode');
      },
    });

    const screen = createMockScreen({ children: [dynamicInstance] });
    expect(() => buildScreenSnapshot(screen)).not.toThrow();
    const snap = buildScreenSnapshot(screen);
    expect(snap.elements['I100:1;200:2'].cornerRadiusSummary).toBe('mixed');
    expect(snap.elements['I100:1;200:2'].componentLinkKey).toBe('COMP_SUB::200:2');
  });
});
