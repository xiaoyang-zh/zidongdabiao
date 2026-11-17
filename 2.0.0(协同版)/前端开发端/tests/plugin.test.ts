import { describe, it, expect } from 'vitest';
import {
  buildScreenSnapshot,
  buildScreenSnapshotAsync,
  compareScreenWithBaseline,
  mergeDiffsIntoPendingItems,
  buildModuleSummaryDescription,
  resolveAnnotationPropertiesForTag,
  runAutoCleanupOnState,
  extractSectionsForPage,
  resolveScreensFromSelection,
  formatTimestampToMinute,
  formatShortTimestamp,
  parseDisplayTimestampMs,
  compareFollowUpByModifiedTimeDesc,
  formatAnnotationLabel,
  extractCleanDescriptionFromAnnotation,
  parsePluginCanvasAnnotation,
  mergeAnnotationDescriptions,
  learnFromUserPhrase,
  applyUserLearnedStyleToText,
  DEFAULT_USER_PHRASE_MEMORY,
  DEFAULT_FILTER_RULES,
  recommendSmartFilterProposals,
  applyFrontendSyncPayloadToState,
  THREE_DAYS_MS,
  ONE_DAY_MS,
  FOURTEEN_DAYS_MS,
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

describe('「设计稿改动自动打标 v1.2.0」识别引擎测试套件', () => {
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

    const screenAfterMove = createMockScreen({ x: 2500, y: -900, children: [textNode] });
    const current = buildScreenSnapshot(screenAfterMove);

    const { validDiffs } = compareScreenWithBaseline(baseline, current);
    expect(validDiffs).toHaveLength(0);
  });

  it('2. 短标题/按钮真实文案修改正常检出，而超过10字的演示假数据、纯数字、时间等自动过滤', () => {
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
    const mockTimeBefore = {
      id: 'time-text',
      name: '系统时间',
      type: 'TEXT',
      visible: true,
      x: 68,
      y: 10,
      width: 40,
      height: 16,
      characters: '09:41',
      fontSize: 12,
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
      children: [btnTextBefore, mockTimeBefore],
    };

    const screenBefore = createMockScreen({ children: [autoLayoutBtnBefore] });
    const baseline = buildScreenSnapshot(screenBefore);

    const btnTextAfter = {
      ...btnTextBefore,
      width: 120,
      characters: '立即报名',
    };
    const mockTimeAfter = {
      ...mockTimeBefore,
      characters: '06:55',
    };
    const autoLayoutBtnAfter = {
      ...autoLayoutBtnBefore,
      width: 168,
      children: [btnTextAfter, mockTimeAfter],
    };

    const screenAfter = createMockScreen({ children: [autoLayoutBtnAfter] });
    const current = buildScreenSnapshot(screenAfter);

    const { validDiffs } = compareScreenWithBaseline(baseline, current);
    expect(validDiffs).toHaveLength(1);
    expect(validDiffs[0].nodeId).toBe('btn-text');
    expect(validDiffs[0].category).toBe('文字内容');
    expect(validDiffs[0].description).toBe('文案改为“立即报名”');
  });

  it('3. 业务页面中主动新增或移除整个组件实例正常检出，而组件实例内部子节点的连带增删自动过滤', () => {
    const instanceBefore = {
      id: 'inst-card',
      name: '商品卡片实例',
      type: 'INSTANCE',
      width: 200,
      height: 80,
      children: [],
    };

    const screenBefore = createMockScreen({ children: [instanceBefore] });
    const baseline = buildScreenSnapshot(screenBefore);

    // 场景 A：母组件内部新增了一个子装饰图层（insideInstance = true），业务页面不连带报警
    const innerChild = {
      id: 'inst-card;sub-badge',
      name: '内部角标',
      type: 'FRAME',
      width: 20,
      height: 12,
      children: [],
    };
    const screenWithInnerAdd = createMockScreen({
      children: [{ ...instanceBefore, children: [innerChild] }],
    });
    const currentInnerAdd = buildScreenSnapshot(screenWithInnerAdd);
    const innerRes = compareScreenWithBaseline(baseline, currentInnerAdd);
    expect(innerRes.validDiffs).toHaveLength(0);

    // 场景 B：在业务页面主动新增了整个组件实例（top-level INSTANCE），正常检出
    const newTopInstance = {
      id: 'inst-coupon',
      name: '优惠券卡片组件',
      type: 'INSTANCE',
      width: 200,
      height: 80,
      children: [],
    };
    const screenWithTopAdd = createMockScreen({
      children: [instanceBefore, newTopInstance],
    });
    const currentTopAdd = buildScreenSnapshot(screenWithTopAdd);
    const topRes = compareScreenWithBaseline(baseline, currentTopAdd);
    expect(topRes.validDiffs).toHaveLength(1);
    expect(topRes.validDiffs[0].nodeId).toBe('inst-coupon');
    expect(topRes.validDiffs[0].category).toBe('组件状态与增删');
    expect(topRes.validDiffs[0].description).toBe('新增「优惠券卡片组件」');
  });

  it('4. 业务页默认正常识别组件实例的颜色、圆角、字号等样式改动（含点开填充小眼睛）', () => {
    const instanceBefore = {
      id: 'inst-1',
      name: '控制/按钮/直角按钮',
      type: 'INSTANCE',
      width: 200,
      height: 42,
      cornerRadius: 10,
      fills: [{ type: 'SOLID', visible: false, opacity: 0.1, color: { r: 0.894, g: 0.11, b: 0.353 } }],
    };
    const screenBefore = createMockScreen({ children: [instanceBefore] });
    const baseline = buildScreenSnapshot(screenBefore);

    const instanceAfter = {
      ...instanceBefore,
      fills: [{ type: 'SOLID', visible: true, opacity: 0.1, color: { r: 0.894, g: 0.11, b: 0.353 } }],
    };
    const screenAfter = createMockScreen({ children: [instanceAfter] });
    const current = buildScreenSnapshot(screenAfter);

    const bizRes = compareScreenWithBaseline(baseline, current, undefined, false);
    expect(bizRes.validDiffs).toHaveLength(1);
    expect(bizRes.validDiffs[0].category).toBe('颜色与透明度');
    expect(bizRes.validDiffs[0].description).toContain('背景颜色改为');

    // 验证新改动 (isNewBatch: true) 与历史待打标 (isNewBatch: false) 分流，以及日期写在最后边
    const firstBatch = mergeDiffsIntoPendingItems(bizRes.validDiffs, [], 1794294000000);
    expect(firstBatch).toHaveLength(1);
    expect(firstBatch[0].isNewBatch).toBe(true);
    expect(firstBatch[0].timestamp).toMatch(/^\d{2}\.\d{2}\.\d{2}\s+\d{2}:\d{2}$/);

    const label = formatAnnotationLabel('2026-11-10 15:00', '背景颜色改为 #E41C5A（透明度10%）');
    expect(label).toBe('背景颜色改为 #E41C5A（透明度10%）  26.11.10 15:00');
    expect(extractCleanDescriptionFromAnnotation(label)).toBe('背景颜色改为 #E41C5A（透明度10%）');
  });

  it('5. 准确识别自动布局间距 (itemSpacing) 改动（且自动过滤 1~2px 微调）', () => {
    const boxBefore = {
      id: 'flex-box',
      name: '商品列表',
      type: 'FRAME',
      layoutMode: 'VERTICAL',
      itemSpacing: 8,
      paddingTop: 10,
      paddingBottom: 10,
      paddingLeft: 12,
      paddingRight: 12,
      width: 300,
      height: 200,
      children: [],
    };
    const screenBefore = createMockScreen({ children: [boxBefore] });
    const baseline = buildScreenSnapshot(screenBefore);

    // 1px 微调自动过滤
    const boxMicro = { ...boxBefore, itemSpacing: 9 };
    const microSnap = buildScreenSnapshot(createMockScreen({ children: [boxMicro] }));
    expect(compareScreenWithBaseline(baseline, microSnap).validDiffs).toHaveLength(0);

    // 8px -> 16px 真实调整正常检出
    const boxAfter = { ...boxBefore, itemSpacing: 16 };
    const current = buildScreenSnapshot(createMockScreen({ children: [boxAfter] }));
    const { validDiffs } = compareScreenWithBaseline(baseline, current);
    expect(validDiffs).toHaveLength(1);
    expect(validDiffs[0].nodeId).toBe('flex-box');
    expect(validDiffs[0].category).toBe('间距与排版');
    expect(validDiffs[0].description).toBe('间距改为 16px');
  });

  it('6. 矢量图标聚合：修改图标颜色输出极简开发文案「背景颜色改为 #FF0000」', () => {
    const path1 = { id: 'path-1', name: 'Vector 1', type: 'VECTOR', width: 10, height: 10 };
    const path2 = { id: 'path-2', name: 'Vector 2', type: 'VECTOR', width: 12, height: 8 };
    const iconBefore = {
      id: 'icon-heart',
      name: '收藏Icon',
      type: 'FRAME',
      width: 24,
      height: 24,
      fills: [{ type: 'SOLID', visible: true, color: { r: 0.5, g: 0.5, b: 0.5 } }],
      children: [path1, path2],
    };
    const screenBefore = createMockScreen({ children: [iconBefore] });
    const baseline = buildScreenSnapshot(screenBefore);

    const iconAfter = {
      ...iconBefore,
      fills: [{ type: 'SOLID', visible: true, color: { r: 1, g: 0, b: 0 } }],
      children: [path1, path2],
    };
    const screenAfter = createMockScreen({ children: [iconAfter] });
    const current = buildScreenSnapshot(screenAfter);

    const { validDiffs } = compareScreenWithBaseline(baseline, current);
    expect(validDiffs).toHaveLength(1);
    expect(validDiffs[0].nodeId).toBe('icon-heart');
    expect(validDiffs[0].category).toBe('颜色与透明度');
    expect(validDiffs[0].description).toBe('背景颜色改为 #FF0000');
  });

  it('7. 大模块汇总打标规则验证：当大模块下勾选多项改动时，生成精炼汇总备注', () => {
    const pendingItems: any[] = [
      {
        id: '1',
        category: '圆角',
        description: '圆角改为 27px',
        unifiedSummary: '圆角改为 27px',
      },
      {
        id: '2',
        category: '字号大小',
        description: '字号改为 16px',
        unifiedSummary: '字号改为 16px',
      },
    ];
    const summary = buildModuleSummaryDescription('顶部统计区域', pendingItems);
    expect(summary).toContain('「顶部统计区域」调整：');
    expect(summary).toContain('• [圆角] 圆角改为 27px');
    expect(summary).toContain('• [字号大小] 字号改为 16px');
  });

  it('8. 自动挂载 Figma 原生「+ 属性」映射验证', () => {
    const popupBefore = {
      id: 'popup-1',
      name: '功能弹窗',
      type: 'FRAME',
      width: 310,
      height: 237,
      layoutMode: 'VERTICAL',
      itemSpacing: 21,
      paddingTop: 12,
      cornerRadius: 8,
      fills: [{ type: 'SOLID', visible: true, color: { r: 1, g: 1, b: 1 } }],
      strokes: [{ type: 'SOLID', visible: true, color: { r: 0.9, g: 0.9, b: 0.9 } }],
      strokeWeight: 1,
      effects: [],
    };
    const screenBefore = createMockScreen({ children: [popupBefore] });
    const baseline = buildScreenSnapshot(screenBefore);

    const popupAfter = {
      ...popupBefore,
      itemSpacing: 101,
      paddingTop: 20,
      cornerRadius: 16,
      strokeWeight: 2,
      effects: [{ type: 'BACKGROUND_BLUR', visible: true }],
    };
    const screenAfter = createMockScreen({ children: [popupAfter] });
    const current = buildScreenSnapshot(screenAfter);

    const { validDiffs } = compareScreenWithBaseline(baseline, current);
    const pending = mergeDiffsIntoPendingItems(validDiffs, []);
    const props = resolveAnnotationPropertiesForTag(pending);

    expect(props).toContain('itemSpacing');
    expect(props).toContain('padding');
    expect(props).toContain('cornerRadius');
    expect(props).toContain('strokes');
    expect(props).toContain('strokeWeight');
    expect(props).toContain('effects');
  });

  it('9. 跨版本历史基准兼容验证：旧版 GRADIENT_LINEAR、IMAGE、分角圆角及 0% 透明描边零误报', () => {
    const screenCurrent = createMockScreen({
      children: [
        {
          id: 'card-legacy',
          name: '用户信息卡片',
          type: 'FRAME',
          width: 343,
          height: 100,
          layoutMode: 'VERTICAL',
          itemSpacing: 12,
          paddingTop: 16,
          cornerRadius: 16, // 真实改动：圆角由 12 改为 16
          fills: [{ type: 'GRADIENT_LINEAR', visible: true }],
          strokes: [{ type: 'SOLID', visible: true, opacity: 0, color: { r: 0, g: 0, b: 0 } }],
          children: [],
        },
      ],
    });

    const currentSnap = buildScreenSnapshot(screenCurrent);

    const legacyBaseline: any = {
      version: 1,
      screenId: currentSnap.screenId,
      screenName: currentSnap.screenName,
      updatedAt: 1000,
      elements: {
        [currentSnap.screenId]: {
          ...currentSnap.elements[currentSnap.screenId],
          cornerRadiusSummary: '0',
        },
        'card-legacy': {
          id: 'card-legacy',
          name: '用户信息卡片',
          type: 'FRAME',
          parentId: currentSnap.screenId,
          parentIsAutoLayout: true,
          isAutoLayout: true,
          width: 343,
          height: 100,
          relX: 0,
          relY: 0,
          fillsSummary: 'GRADIENT_LINEAR', // 旧版英文渐变色
          strokesSummary: '#000000（透明度0%）',
          cornerRadiusSummary: '12',
          opacity: 1,
        },
      },
    };

    const { validDiffs } = compareScreenWithBaseline(legacyBaseline, currentSnap);
    expect(validDiffs).toHaveLength(1);
    expect(validDiffs[0].category).toBe('圆角');
    expect(validDiffs[0].description).toBe('圆角改为 16px');
  });

  it('10. 新扫描出的待打标项默认不勾选 (checked: false)，且支持同一对象重复打标自动合并文案', () => {
    const screenBefore = createMockScreen({
      children: [
        {
          id: 'btn-pay',
          name: '支付按钮',
          type: 'FRAME',
          width: 120,
          height: 44,
          cornerRadius: 8,
          fills: [{ type: 'SOLID', visible: true, color: { r: 0, g: 0.5, b: 1 } }],
        },
      ],
    });
    const baseline = buildScreenSnapshot(screenBefore);

    const screenAfter = createMockScreen({
      children: [
        {
          id: 'btn-pay',
          name: '支付按钮',
          type: 'FRAME',
          width: 120,
          height: 44,
          cornerRadius: 22,
          fills: [{ type: 'SOLID', visible: true, color: { r: 0, g: 0.5, b: 1 } }],
        },
      ],
    });
    const current = buildScreenSnapshot(screenAfter);
    const { validDiffs } = compareScreenWithBaseline(baseline, current);
    const pending = mergeDiffsIntoPendingItems(validDiffs, []);

    expect(pending).toHaveLength(1);
    expect(pending[0].checked).toBe(false);

    // 验证同一对象重复打标自动合并去重
    const mergedDesc = mergeAnnotationDescriptions(
      '圆角改为 16px',
      '圆角改为 22px\n背景颜色改为 #007AFF'
    );
    expect(mergedDesc).toContain('• 圆角改为 16px');
    expect(mergedDesc).toContain('• 圆角改为 22px');
    expect(mergedDesc).toContain('• 背景颜色改为 #007AFF');
  });

  it('11. 手动打标语言学习能力：自动记忆用户常用语汇与描述改写偏好并应用到新改动', () => {
    let mem = { ...DEFAULT_USER_PHRASE_MEMORY };
    mem = learnFromUserPhrase(mem, '圆角调成 12px', '圆角改为 12px');
    mem = learnFromUserPhrase(mem, '状态栏高度固定 44px');

    expect(mem.recentManualPhrases[0]).toBe('状态栏高度固定 44px');
    expect(mem.recentManualPhrases[1]).toBe('圆角调成 12px');
    expect(mem.prefixReplacements['圆角改为']).toBe('圆角调成');

    const styled = applyUserLearnedStyleToText('圆角改为 16px', mem);
    expect(styled).toBe('圆角调成 16px');
    expect(formatShortTimestamp(Date.now())).toMatch(/^\d{2}\.\d{2}\.\d{2} \d{2}:\d{2}$/);
  });

  it('12. 本地智能过滤规则推荐与自定义粒度规则执行验证', () => {
    const p1 = recommendSmartFilterProposals('评论里的文字不要管');
    expect(p1.length).toBeGreaterThanOrEqual(2);
    expect(p1[0].kind).toBe('custom_rule');
    expect(p1[0].rule?.scopeKeyword).toBe('评论');
    expect(p1[0].rule?.category).toBe('文字内容');

    const p2 = recommendSmartFilterProposals('小于4的间距忽略');
    expect(p2.length).toBeGreaterThanOrEqual(2);
    expect(p2[0].rule?.category).toBe('间距与排版');
    expect(p2[0].rule?.maxPxThreshold).toBe(4);

    // 验证自定义规则精准拦截「评论」模块的文字改动，但保留同模块颜色改动与 <=4px 间距过滤
    const modBefore = {
      id: 'mod-comment',
      name: '评论列表',
      type: 'FRAME',
      visible: true,
      width: 343,
      height: 120,
      layoutMode: 'VERTICAL',
      itemSpacing: 8,
      fills: [{ type: 'SOLID', visible: true, color: { r: 1, g: 1, b: 1 } }],
      children: [
        {
          id: 'txt-c1',
          name: '评论按钮',
          type: 'TEXT',
          visible: true,
          width: 60,
          height: 20,
          characters: '发评论',
          fontSize: 14,
        },
      ],
    };
    const modAfter = {
      ...modBefore,
      itemSpacing: 11, // 变化 3px (<= 4px 应跳过)
      fills: [{ type: 'SOLID', visible: true, color: { r: 0, g: 0.5, b: 1 } }], // 颜色变化应保留
      children: [
        {
          ...modBefore.children[0],
          characters: '写评价', // 评论内的文字变化应被跳过
        },
      ],
    };

    const base = buildScreenSnapshot(createMockScreen({ children: [modBefore] }));
    const curr = buildScreenSnapshot(createMockScreen({ children: [modAfter] }));
    const customFilter = {
      ...DEFAULT_FILTER_RULES,
      customRules: [
        { id: 'r1', label: '跳过评论文字', scopeKeyword: '评论', category: '文字内容' as const },
        { id: 'r2', label: '跳过<=4px间距', category: '间距与排版' as const, maxPxThreshold: 4 },
      ],
    };
    const { validDiffs } = compareScreenWithBaseline(base, curr, customFilter);
    expect(validDiffs).toHaveLength(1);
    expect(validDiffs[0].category).toBe('颜色与透明度');
  });

  it('13. 2.0.0 双端协同：前端开发上传进度后，对应跟进项进入「待验收」且支持撤回恢复「待改」', () => {
    const state: PageTagState = {
      pendingItems: [],
      followUpItems: [
        {
          id: 'item-1',
          targetNodeId: 'n1',
          targetNodeName: '主按钮',
          screenId: 's1',
          screenName: '登录页',
          description: '圆角改为 12px',
          timestamp: '26.11.16 12:00',
          createdAt: 1000,
          completed: false,
        },
        {
          id: 'item-2',
          targetNodeId: 'n2',
          targetNodeName: '副标题',
          screenId: 's1',
          screenName: '登录页',
          description: '字号改为 14px',
          timestamp: '26.11.16 12:00',
          createdAt: 1000,
          completed: false,
        },
      ],
      logItems: [
        {
          id: 'item-1',
          targetNodeId: 'n1',
          targetNodeName: '主按钮',
          screenId: 's1',
          screenName: '登录页',
          description: '圆角改为 12px',
          timestamp: '26.11.16 12:00',
          createdAt: 1000,
          completed: false,
        },
      ],
    };

    const res1 = applyFrontendSyncPayloadToState(state, {
      v: 2,
      channelId: 'qxj_dabiao_v2_test',
      sentAt: 2000,
      devDoneIds: ['item-1'],
      activeIds: ['item-2'],
      devQuestions: { 'item-2': '这里折行怎么办？' },
    });
    expect(res1.updatedCount).toBe(1);
    expect(res1.questionCount).toBe(1);
    expect(state.followUpItems[0].devCompleted).toBe(true);
    expect(state.followUpItems[0].completed).toBe(false);
    expect(state.followUpItems[1].devQuestion).toBe('这里折行怎么办？');
    expect(state.logItems[0].devCompleted).toBe(true);

    const res2 = applyFrontendSyncPayloadToState(state, {
      v: 2,
      channelId: 'qxj_dabiao_v2_test',
      sentAt: 3000,
      devDoneIds: [],
      activeIds: ['item-1', 'item-2'],
    });
    expect(res2.revertedCount).toBe(1);
    expect(state.followUpItems[0].devCompleted).toBe(false);
    expect(state.logItems[0].devCompleted).toBe(false);
  });

  it('14. 同模块内不同图层改成相同字号/字重时，各自独立生成两条待打标记录而不互相吞并', () => {
    const feedModBefore = {
      id: 'mod-feed',
      name: '动态卡片',
      type: 'FRAME',
      visible: true,
      width: 343,
      height: 180,
      children: [
        {
          id: 'txt-user',
          name: 'Username',
          type: 'TEXT',
          visible: true,
          width: 60,
          height: 20,
          characters: '丁磊',
          fontSize: 16,
          fontName: { family: 'PingFang SC', style: 'Semibold' },
        },
        {
          id: 'txt-body',
          name: '动态正文',
          type: 'TEXT',
          visible: true,
          width: 300,
          height: 44,
          characters: '今天天气真不错一起去骑行吧',
          fontSize: 16,
          fontName: { family: 'PingFang SC', style: 'Semibold' },
        },
      ],
    };

    const feedModAfter = {
      ...feedModBefore,
      children: [
        {
          ...feedModBefore.children[0],
          fontSize: 14,
          fontName: { family: 'PingFang SC', style: 'Regular' },
        },
        {
          ...feedModBefore.children[1],
          fontSize: 14,
          fontName: { family: 'PingFang SC', style: 'Regular' },
        },
      ],
    };

    const base = buildScreenSnapshot(createMockScreen({ children: [feedModBefore] }));
    const curr = buildScreenSnapshot(createMockScreen({ children: [feedModAfter] }));
    const { validDiffs } = compareScreenWithBaseline(base, curr);
    const pending = mergeDiffsIntoPendingItems(validDiffs, []);

    expect(pending.filter((i) => i.category === '字号大小')).toHaveLength(2);
    expect(pending.filter((i) => i.category === '字体粗细')).toHaveLength(2);
    expect(pending.map((i) => i.targetNodeId)).toContain('txt-user');
    expect(pending.map((i) => i.targetNodeId)).toContain('txt-body');
  });

  it('15. 修改日志仅保留跟进里已完成的改动，并在满 14 天后自动彻底清理', () => {
    const now = 20 * ONE_DAY_MS;
    const state: PageTagState = {
      pendingItems: [],
      followUpItems: [],
      logItems: [
        {
          id: 'log-uncompleted',
          targetNodeId: 'n1',
          targetNodeName: '按钮',
          screenId: 's1',
          screenName: '首页',
          description: '圆角改为 12px',
          timestamp: '26.11.16 10:00',
          createdAt: now - ONE_DAY_MS,
          completed: false,
        },
        {
          id: 'log-recent-done',
          targetNodeId: 'n2',
          targetNodeName: '标题',
          screenId: 's1',
          screenName: '首页',
          description: '字号改为 18px',
          timestamp: '26.11.08 10:00',
          createdAt: now - 10 * ONE_DAY_MS,
          completed: true,
          completedAt: now - 10 * ONE_DAY_MS,
        },
        {
          id: 'log-expired-done',
          targetNodeId: 'n3',
          targetNodeName: '副标题',
          screenId: 's1',
          screenName: '首页',
          description: '颜色改为 #333333',
          timestamp: '26.11.01 10:00',
          createdAt: now - 15 * ONE_DAY_MS,
          completed: true,
          completedAt: now - FOURTEEN_DAYS_MS,
        },
      ],
    };
    const res = runAutoCleanupOnState(state, now);
    expect(res.cleanedState.logItems).toHaveLength(1);
    expect(res.cleanedState.logItems[0].id).toBe('log-recent-done');
  });

  it('16. 识别画布上遗留的插件标注（含分类标注与时间戳标注）并过滤无关普通备注', () => {
    const catMap = new Map<string, 'todo' | 'verify'>([
      ['cat-todo', 'todo'],
      ['cat-verify', 'verify'],
    ]);

    const legacyTimed = parsePluginCanvasAnnotation('按钮文案改为：立即开启  26.11.16 14:20');
    expect(legacyTimed.matched).toBe(true);
    expect(legacyTimed.stage).toBe('todo');
    expect(legacyTimed.cleanDesc).toBe('按钮文案改为：立即开启');
    expect(legacyTimed.timestamp).toBe('26.11.16 14:20');

    const verifyCat = parsePluginCanvasAnnotation('主按钮圆角改为 12px', 'cat-verify', catMap);
    expect(verifyCat.matched).toBe(true);
    expect(verifyCat.stage).toBe('verify');
    expect(verifyCat.cleanDesc).toBe('主按钮圆角改为 12px');

    const unrelated = parsePluginCanvasAnnotation('设计师临时随手记一句待确认', 'cat-other', catMap);
    expect(unrelated.matched).toBe(false);
  });

  it('17. 跟进列表严格按修改时间从新到旧排序（最新的在最上边，越早越往下）', () => {
    const recoveredSameLoadNow = Date.now();
    const list = [
      { id: 'old-11', timestamp: '26.11.11 14:58', createdAt: recoveredSameLoadNow },
      { id: 'old-10', timestamp: '26.11.10 15:36', createdAt: recoveredSameLoadNow },
      { id: 'new-17', timestamp: '26.11.17 12:59', createdAt: recoveredSameLoadNow },
      { id: 'mid-16', timestamp: '26.11.16 10:14', createdAt: recoveredSameLoadNow },
      { id: 'mid-12', timestamp: '26.11.12 16:46', createdAt: recoveredSameLoadNow },
    ];
    const sorted = [...list].sort(compareFollowUpByModifiedTimeDesc);
    expect(sorted.map((i) => i.id)).toEqual(['new-17', 'mid-16', 'mid-12', 'old-11', 'old-10']);

    const sameMinBase = new Date(2026, 10, 17, 14, 5, 0, 0).getTime();
    const sameMinuteList = [
      { id: 'first', timestamp: '26.11.17 14:05', createdAt: sameMinBase + 1000 },
      { id: 'second', timestamp: '26.11.17 14:05', createdAt: sameMinBase + 45000 },
    ];
    expect(parseDisplayTimestampMs('26.11.17 14:05', sameMinBase + 45000)).toBe(sameMinBase + 45000);
    expect([...sameMinuteList].sort(compareFollowUpByModifiedTimeDesc).map((i) => i.id)).toEqual([
      'second',
      'first',
    ]);
  });
});
