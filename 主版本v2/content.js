// version 1209.0.1

(function () {
  'use strict';

  const VERSION = '1209.0.1';
  const doc = window.frameElement ? window.parent.document : document;
  const win = window.frameElement ? window.parent : window;
  const STORAGE_KEY = 'menu_cleaner3_settings'; 
  const EXT_KEY = 'menu_cleaner3';              
  const OWN_PREFIX = 'mc3-';
  const QR_TOGGLE_BTN_ID = 'mc3-qr-toggle-btn';
  const QR_TOGGLE_BTN_KEY = '#' + QR_TOGGLE_BTN_ID;

  function isStableId(id) {
    if (id === QR_TOGGLE_BTN_ID) return true;
    return !!id
      && id.indexOf(OWN_PREFIX) !== 0
      && id.indexOf('menu-cleaner-auto-') !== 0
      && /^[A-Za-z][\w:-]*$/.test(id);
  }

  function isSelf(el) {
    return el.id && el.id.indexOf(OWN_PREFIX) === 0 && el.id.indexOf('mc3-launcher') !== 0 && el.id !== QR_TOGGLE_BTN_ID;
  }

  // ─── §1  REGISTRY ────────────────────────────────────────────────────────────

  const GROUPS = [
    {
      id: 'options', name: '左下菜单',
      button: '#options_button',
      containers: ['#options .options-content'],
      forceFlex: true,
      mode: 'children', itemFilter: 'a', allowRowWrapper: true, label: 'text',
      supportsPseudoSubgroups: true,
    },
    {
      id: 'extensionsMenu', name: '魔棒',
      button: '#extensionsMenuButton',
      containers: ['#extensionsMenu'],
      forceFlex: true,
      mode: 'listItems', itemMatch: '.list-group-item', label: 'span',
      supportsPseudoSubgroups: true,
    },
    {
      id: 'extensionsSettings', name: '扩展菜单',
      button: '#extensions-settings-button',
      containers: ['#extensions_settings', '#extensions_settings2'],
      observe: ['#rm_extensions_block'],
      mode: 'drawers', header: '.inline-drawer-header', label: 'header',
      supportsColumns: true,
      supportsPseudoSubgroups: true,
    },
    {
      id: 'qrPanel', name: 'QR面板',
      containers: ['#qr--bar'],
      observe: ['#send_form'],
      mode: 'qrItems', label: 'span',
      supportsPseudoSubgroups: true,
    },
    {
      id: 'topSettings', name: '顶部导航栏',
      containers: ['#top-settings-holder'],
      mode: 'children', itemFilter: '.drawer', label: 'attrTitle',
    },
    {
      id: 'presetSettings', name: '预设菜单',
      button: '#ai-config-button',
      curated: true,
      observe: ['#left-nav-panel'],
    },
    {
      id: 'userSettings', name: '用户设置',
      button: '#user-settings-button',
      curated: true,
      hasUserDrawers: true,
    },
    {
      id: 'mesButtons', name: '消息操作',
      containers: ['#message_template .mes_buttons'],
      observe: ['#chat', '#message_template'],
      mode: 'mesButtons', customApply: true,
    },
    {
      id: 'sendForm', name: '输入框区域',
      containers: ['#leftSendForm', '#rightSendForm'],
      observe: ['#send_form', '#nonQRFormItems'],
      mode: 'children',
      supportsColumns: true,
      label: 'attrTitle',
    },
  ];

  // 支持子分组的分组
  const SUBGROUP_GROUP_IDS = ['options', 'extensionsMenu', 'extensionsSettings', 'qrPanel'];

  // 楼层消息右上角
  const MES_CONTAINER_SEL = '#message_template .mes_buttons, #chat .mes_buttons, .mes_buttons';

  // 原生分隔线
  const SEPARATOR_SELECTORS = ['#options .options-content > hr', '#extensionsMenu > hr'];

  // 内置消息按钮友好标签映射（真的需要这部分吗？我认为扫描器本身已经能正确提取元素的title，有点想删掉这部分）
  const MES_BUTTON_DEFAULT_LABELS = {
    '.mes_edit': '编辑',
    '.mes_bookmark': '书签/检查点',
    '.mes_copy': '复制',
    '.mes_translate': '翻译',
    '.sd_message_gen': '生成图片',
    '.mes_narrate': '朗读',
    '.mes_prompt': '提示词',
    '.mes_hide': '排除提示词',
    '.mes_unhide': '包含提示词',
    '.mes_media_gallery': '媒体画廊',
    '.mes_media_list': '媒体列表',
    '.mes_embed': '嵌入文件/图片',
    '.mes_create_bookmark': '创建检查点',
    '.mes_create_branch': '创建分支',
  };

  // 输入框区域按钮友好标签映射
  const SEND_FORM_DEFAULT_LABELS = {
    '#options_button': '左下选项菜单',
    '#extensionsMenuButton': '扩展魔棒',
    '#mc3-qr-toggle-btn': '展开/折叠QR面板',
    '#send_but': '发送消息',
    '#mes_impersonate': '让AI为您撰写消息',
    '#mes_continue': '继续上一条消息',
    '#mes_stop': '中止请求',
    '#stscript_continue': '继续执行脚本',
    '#stscript_pause': '暂停执行脚本',
    '#stscript_stop': '中止执行脚本',
  };

  // 输入框区域同位/联动按钮绑定组（方案 A）
  const SEND_FORM_BOUND_GROUPS = [
    {
      key: '#send_but',
      anchorId: 'send_but',
      label: '发送/停止键',
      members: [
        { id: 'send_but', offset: 0 },
        { id: 'mes_stop', offset: 0 },
      ],
    },
    {
      key: '#stscript_pause',
      anchorId: 'stscript_pause',
      label: '暂停/继续/中止脚本',
      members: [
        { id: 'stscript_continue', offset: 0 },
        { id: 'stscript_pause', offset: 0 },
        { id: 'stscript_stop', offset: 1 },
      ],
    },
  ];
  const SEND_FORM_BOUND_BY_ID = Object.create(null);
  for (const bg of SEND_FORM_BOUND_GROUPS) {
    bg.members.forEach((m, index) => {
      SEND_FORM_BOUND_BY_ID[m.id] = { groupDef: bg, memberDef: m, index };
    });
  }

  // 预设面板打包隐藏
  function presetRange(prefix, a, b, suffix) {
    const out = [];
    for (let n = a; n <= b; n++) out.push(prefix + n + suffix);
    return out;
  }
  const PRESET_GROUPS = [
    { label: '上下文长度及备选回复', selectors: presetRange('#range_block_openai > div:nth-child(', 1, 4, ')') },
    { label: '可调参数', selectors: presetRange('#range_block_openai > div:nth-child(', 11, 18, ')') },
    { label: '提示词格式相关', selectors: [
      '#range_block_openai > div.inline-drawer.m-t-1.wide100p',
      '#range_block_openai > div:nth-child(20)', '#range_block_openai > div:nth-child(21)',
      '#openai_settings > div:nth-child(1) > div:nth-child(1)',
      '#openai_settings > div:nth-child(1) > div.inline-drawer.wide100p.flexFlowColumn.marginBot10',
    ] },
    { label: '复选框和下拉菜单', selectors: presetRange('#openai_settings > div:nth-child(1) > div:nth-child(', 3, 13, ')').concat(['#openai_settings > div.range-block.m-t-1']) },
    { label: '预设条目(你不会连这个都要隐藏吧？)', selectors: ['#openai_settings > div.range-block.m-b-1'] },
  ];

  // 用户设置
  const USER_SETTINGS_GROUPS = [
    {
      label: 'UI主题', selectors: ['#UI-Theme-Block'],
      drawerHeader: '#UI-presets-block > h4',
      drawerTargets: ['#UI-Theme-Block > :not(#UI-presets-block)', '#UI-presets-block > :not(h4)'],
    },
    {
      label: '角色处理', selectors: ['div[name="CharacterHandlingToggles"]'],
      drawerHeader: 'div[name="CharacterHandlingToggles"] > h4',
      drawerTargets: ['div[name="CharacterHandlingToggles"] > :not(h4)'],
    },
    {
      label: '杂项', selectors: ['div[name="MiscellaneousToggles"]', '#CustomCSS-block'],
      drawerHeader: 'div[name="MiscellaneousToggles"] > h4',
      drawerTargets: ['div[name="MiscellaneousToggles"] > :not(h4)'],
    },
    {
      label: '自定义CSS',

      // 把自定义CSS块独立出来，不随杂项显隐的开关
      noCuratedRecord: true, 

      drawerHeader: '#CustomCSS-block > h4',
      drawerTargets: ['#CustomCSS-block > :not(h4)'],
    },
    {
      label: '聊天/消息处理', selectors: [
        'div[name="ChatMessageHandlingToggles"]',
        'div[name="AutoCompleteToggle"]',
      ],
      drawerHeader: 'div[name="ChatMessageHandlingToggles"] > h4',
      drawerTargets: [
        'div[name="ChatMessageHandlingToggles"] > :not(h4)',
        'div[name="AutoCompleteToggle"]',
      ],
    },
    {
      label: 'ST Script设置', selectors: ['div[name="STscriptToggles"]'],
      drawerHeader: 'div[name="STscriptToggles"] > h4',
      drawerTargets: ['div[name="STscriptToggles"] > :not(h4)'],
    },
  ];

  function getUserSettingsGroups() {
    if (settings && settings.isolateCustomCss) {
      return [
        {
          label: 'UI主题', selectors: ['#UI-Theme-Block'],
          drawerHeader: '#UI-presets-block > h4',
          drawerTargets: ['#UI-Theme-Block > :not(#UI-presets-block)', '#UI-presets-block > :not(h4)'],
        },
        {
          label: '自定义CSS', selectors: ['#CustomCSS-block'],
          drawerHeader: '#CustomCSS-block > h4',
          drawerTargets: ['#CustomCSS-block > :not(h4)'],
        },
        {
          label: '角色处理', selectors: ['div[name="CharacterHandlingToggles"]'],
          drawerHeader: 'div[name="CharacterHandlingToggles"] > h4',
          drawerTargets: ['div[name="CharacterHandlingToggles"] > :not(h4)'],
        },
        {
          label: '杂项', selectors: ['div[name="MiscellaneousToggles"]'],
          drawerHeader: 'div[name="MiscellaneousToggles"] > h4',
          drawerTargets: ['div[name="MiscellaneousToggles"] > :not(h4)'],
        },
        {
          label: '聊天/消息处理', selectors: [
            'div[name="ChatMessageHandlingToggles"]',
            'div[name="AutoCompleteToggle"]',
          ],
          drawerHeader: 'div[name="ChatMessageHandlingToggles"] > h4',
          drawerTargets: [
            'div[name="ChatMessageHandlingToggles"] > :not(h4)',
            'div[name="AutoCompleteToggle"]',
          ],
        },
        {
          label: 'ST Script设置', selectors: ['div[name="STscriptToggles"]'],
          drawerHeader: 'div[name="STscriptToggles"] > h4',
          drawerTargets: ['div[name="STscriptToggles"] > :not(h4)'],
        },
      ];
    }
    return USER_SETTINGS_GROUPS;
  }

  const CURATED_GROUPS = {
    presetSettings: PRESET_GROUPS,
    userSettings: USER_SETTINGS_GROUPS,
  };

  // 默认隐藏的垃圾元素
  const ALWAYS_HIDDEN = [
    '#rm_api_block > div.flex-container.flexFlowColumn > #openai_api > div.flex-container.flex > #test_api_button',
    '#rm_extensions_block > div > div.alignitemsflexstart.flex-container.wide100p',
    '#rm_extensions_block > div > div.alignitemscenter.flex-container.justifyCenter.wide100p',
  ];

  const getGroup = (id) => GROUPS.find((g) => g.id === id) || null;
  const supportsPseudoSubgroups = (group) => SUBGROUP_GROUP_IDS.indexOf(group.id) !== -1;
  const getUserDrawerKey = (definition) => 'userSettings|' + definition.label;

  // ─── §2  SETTINGS STORE ──────────────────────────────────────────────────────

  function clampRgb(v, fallback) {
    const n = parseInt(v, 10);
    if (isNaN(n)) return fallback !== undefined ? fallback : 0;
    return Math.min(255, Math.max(0, n));
  }

  function rgbToHex(r, g, b) {
    const toHex = (c) => ('0' + Math.min(255, Math.max(0, parseInt(c, 10) || 0)).toString(16)).slice(-2).toUpperCase();
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  const defaultSettings = {
    enabled: true,
    wandSubgroupClickFixEnabled: false, // 可选 TT 魔棒分组点击修复；默认保留原有事件路径
    groupEnabled: {},    // { groupId: boolean } — 各卡片独立介入开关，缺省开启
    hidden: {},          // { key: true }                   — 可见性，无任何预设
    order: {},           // { groupId: { key: slot:int } }  — 全局总序，跨情境一致
    column: {},          // { key: 0|1 }                    — 用户当前栏位（扩展面板/消息操作）
    nativeColumn: {},    // { key: 0|1 }                    — 首次扫描捕获的原生归属（供「恢复原始」）
    nativeOrder: {},     // { groupId: { key: slot } }      — 首次扫描捕获的原生顺序（供「恢复原始」）
    columnMode: 'dual',  // 'single' | 'dual'
    subgroups: {},       // { groupId: [{ id, name, memberKeys[], collapsed?, column?, popupPosition? }] }
    excludedSelectors: [], // [{ id, selector, label }] — 始终排除，优先于所有管理行为
    customSelectors: [], // [{ id, selector, label }]       — 用户自定义 Selector
    groupCollapsed: {},  // { groupId: boolean }            — 管理面板父分组折叠；缺省一律收起
    userDrawerCollapsed: {}, // { 'userSettings|标签': boolean } — 用户设置伪抽屉；缺省全收起
    qrPanelCollapsed: false, // QR 面板折叠状态
    qrDisplayMode: 'inputArrow', // QR 栏展开方式: 'barArrow' | 'inputArrow' | 'focusInput'
    isolateCustomCss: false, // 独立"自定义CSS"块
    customFontColorEnabled: false, // 是否指定字体颜色（默认关闭，关闭时继承酒馆字体属性）
    customFontColor: null,   // 自定义 RGB 颜色 { r, g, b }；null 表示未指定，首次开启自动抓取
    activeTab: 'sort',       // 激活页签 'sort' | 'settings'
  };

  let settings = {};

  const isGroupEnabled = (gid) => settings.enabled && settings.groupEnabled[gid] !== false;

  // 这里用来管理每个功能区的单独开关
  function isInGroup(el, group) {
    if (!el || !el.closest) return false;
    if (group.id === 'topSettings') {
      return el.matches('#top-settings-holder') || !!(el.parentElement && el.parentElement.matches('#top-settings-holder'));
    }
    const selectors = group.id === 'mesButtons' ? [MES_CONTAINER_SEL]
      : group.id === 'userSettings' ? ['#user-settings-block']
      : group.id === 'presetSettings' ? ['#left-nav-panel', '#rm_api_block']
      : group.id === 'extensionsSettings' ? ['#rm_extensions_block'].concat(group.containers)
      : group.containers || [];
    return selectors.some((selector) => !!el.closest(selector));
  }

  function isRegionDisabled(el) {
    return GROUPS.some((group) => settings.groupEnabled[group.id] === false && isInGroup(el, group));
  }

  function containsDisabledRegion(el) {
    if (!el || !el.querySelector) return false;
    return GROUPS.some((group) => {
      if (settings.groupEnabled[group.id] !== false) return false;
      const selectors = group.id === 'mesButtons' ? [MES_CONTAINER_SEL]
        : group.id === 'userSettings' ? ['#user-settings-block']
        : group.id === 'presetSettings' ? ['#left-nav-panel', '#rm_api_block']
        : group.id === 'extensionsSettings' ? ['#rm_extensions_block'].concat(group.containers)
        : group.containers || [];
      return selectors.some((selector) => !!el.querySelector(selector));
    });
  }

  const Store = {
    QR_DISPLAY_MODES: [
      ['barArrow', 'QR栏上方小箭头'],
      ['inputArrow', '输入框旁小箭头'],
      ['focusInput', '聚焦输入框时自动展开'],
    ],

    isValidQrDisplayMode(v) {
      return typeof v === 'string' && Store.QR_DISPLAY_MODES.some(([k]) => k === v);
    },

    getCtx() {
      try { return win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null; }
      catch (e) { return null; }
    },

    freshDefaults() { return JSON.parse(JSON.stringify(defaultSettings)); },

    // 对非全局加载的元素的处理
    // 插件不清理列表中的空id，以便非全局加载的元素被注入时能根据id匹配归位
    normalize(s) {
      if (s.qrDisplayMode === undefined && typeof s.qrFollowInput === 'boolean') {
        s.qrDisplayMode = s.qrFollowInput ? 'focusInput' : 'inputArrow';
      }
      const d = defaultSettings;
      for (const k in d) {
        if (s[k] === undefined) s[k] = (typeof d[k] === 'object' && d[k] !== null)
          ? JSON.parse(JSON.stringify(d[k])) : d[k];
      }
      if (!s.groupEnabled || typeof s.groupEnabled !== 'object' || Array.isArray(s.groupEnabled)) s.groupEnabled = {};
      for (const [gid, legacy] of [['qrPanel', 'enableQrFold'], ['userSettings', 'enableUserFold']]) {
        if (typeof s.groupEnabled[gid] !== 'boolean' && typeof s[legacy] === 'boolean') s.groupEnabled[gid] = s[legacy];
        delete s[legacy];
      }
      for (const gid of GROUPS.map((g) => g.id).concat(['customSelectors', 'excludedSelectors'])) {
        if (typeof s.groupEnabled[gid] !== 'boolean') s.groupEnabled[gid] = true;
      }
      if (!Array.isArray(s.customSelectors)) s.customSelectors = [];
      if (!Array.isArray(s.excludedSelectors)) s.excludedSelectors = [];
      if (typeof s.customFontColorEnabled !== 'boolean') s.customFontColorEnabled = false;
      if (typeof s.wandSubgroupClickFixEnabled !== 'boolean') s.wandSubgroupClickFixEnabled = false;
      if (!Store.isValidQrDisplayMode(s.qrDisplayMode)) {
        s.qrDisplayMode = s.qrFollowInput === true ? 'focusInput' : 'inputArrow';
      }
      delete s.qrFollowInput;
      if (s.customFontColor && typeof s.customFontColor === 'object') {
        s.customFontColor = {
          r: clampRgb(s.customFontColor.r, 238),
          g: clampRgb(s.customFontColor.g, 238),
          b: clampRgb(s.customFontColor.b, 238),
        };
      } else {
        s.customFontColor = null;
      }
      for (const g of GROUPS) {
        if (s.groupCollapsed[g.id] === undefined) s.groupCollapsed[g.id] = true;
      }
      if (s.groupCollapsed['customSelectors'] === undefined) s.groupCollapsed['customSelectors'] = true;
      if (s.groupCollapsed['excludedSelectors'] === undefined) s.groupCollapsed['excludedSelectors'] = true;
      for (const def of getUserSettingsGroups()) {
        const key = getUserDrawerKey(def);
        if (s.userDrawerCollapsed[key] === undefined) s.userDrawerCollapsed[key] = true;
      }
      for (const gid of SUBGROUP_GROUP_IDS) {
        if (!s.subgroups[gid]) s.subgroups[gid] = [];
      }
      const boundPairs = [
        ['#send_but', ['#mes_stop']],
        ['#stscript_pause', ['#stscript_continue', '#stscript_stop']],
      ];
      for (const orderMap of [s.order && s.order.sendForm, s.nativeOrder && s.nativeOrder.sendForm]) {
        if (!orderMap || typeof orderMap !== 'object') continue;
        for (const [primaryKey, secondaryKeys] of boundPairs) {
          if (orderMap[primaryKey] === undefined) {
            for (const sk of secondaryKeys) {
              if (orderMap[sk] !== undefined) { orderMap[primaryKey] = orderMap[sk]; break; }
            }
          }
          for (const sk of secondaryKeys) delete orderMap[sk];
        }
      }
      for (const colMap of [s.column, s.nativeColumn]) {
        if (!colMap || typeof colMap !== 'object') continue;
        for (const [primaryKey, secondaryKeys] of boundPairs) {
          if (colMap[primaryKey] === undefined) {
            for (const sk of secondaryKeys) {
              if (colMap[sk] !== undefined) { colMap[primaryKey] = colMap[sk]; break; }
            }
          }
          for (const sk of secondaryKeys) delete colMap[sk];
        }
      }
      if (s.hidden && typeof s.hidden === 'object') {
        for (const [, secondaryKeys] of boundPairs) {
          for (const sk of secondaryKeys) delete s.hidden[sk];
        }
      }
      return s;
    },

    validate(obj) {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        return { valid: false, error: '配置文件必须为一个 JSON 对象喵' };
      }
      if (obj.wandSubgroupClickFixEnabled !== undefined && typeof obj.wandSubgroupClickFixEnabled !== 'boolean') {
        return { valid: false, error: 'wandSubgroupClickFixEnabled 必须为布尔值喵' };
      }
      if (obj.qrDisplayMode !== undefined && !Store.isValidQrDisplayMode(obj.qrDisplayMode)) {
        return { valid: false, error: 'qrDisplayMode 必须为 barArrow、inputArrow 或 focusInput 喵' };
      }
      if (obj.qrFollowInput !== undefined && typeof obj.qrFollowInput !== 'boolean') {
        return { valid: false, error: 'qrFollowInput 必须为布尔值喵' };
      }
      if (obj.order !== undefined) {
        if (typeof obj.order !== 'object' || obj.order === null || Array.isArray(obj.order)) {
          return { valid: false, error: 'order 字段格式不正确（必须为对象）喵' };
        }
        for (const gid in obj.order) {
          const grp = obj.order[gid];
          if (typeof grp !== 'object' || grp === null || Array.isArray(grp)) {
            return { valid: false, error: 'order[' + gid + '] 格式不正确（必须为对象）喵' };
          }
        }
      }
      if (obj.hidden !== undefined && (typeof obj.hidden !== 'object' || obj.hidden === null || Array.isArray(obj.hidden))) {
        return { valid: false, error: 'hidden 字段格式不正确（必须为对象）喵' };
      }
      if (obj.column !== undefined && (typeof obj.column !== 'object' || obj.column === null || Array.isArray(obj.column))) {
        return { valid: false, error: 'column 字段格式不正确（必须为对象）喵' };
      }
      if (obj.subgroups !== undefined) {
        if (typeof obj.subgroups !== 'object' || obj.subgroups === null || Array.isArray(obj.subgroups)) {
          return { valid: false, error: 'subgroups 字段格式不正确（必须为对象）喵' };
        }
        for (const gid in obj.subgroups) {
          const list = obj.subgroups[gid];
          if (!Array.isArray(list)) return { valid: false, error: 'subgroups[' + gid + '] 必须为数组喵' };
          for (const sg of list) {
            if (!sg || typeof sg !== 'object' || typeof sg.id !== 'string' || typeof sg.name !== 'string' || !Array.isArray(sg.memberKeys)) {
              return { valid: false, error: 'subgroups 项必须包含 id、name 和 memberKeys 数组喵' };
            }
          }
        }
      }
      if (obj.customSelectors !== undefined) {
        if (!Array.isArray(obj.customSelectors)) return { valid: false, error: 'customSelectors 必须为数组喵' };
        for (const item of obj.customSelectors) {
          if (!item || typeof item !== 'object' || typeof item.id !== 'string' || typeof item.selector !== 'string' || typeof item.label !== 'string') {
            return { valid: false, error: 'customSelectors 项必须包含 id、selector 和 label 喵' };
          }
        }
      }
      if (obj.excludedSelectors !== undefined) {
        if (!Array.isArray(obj.excludedSelectors)) return { valid: false, error: 'excludedSelectors 必须为数组喵' };
        for (const item of obj.excludedSelectors) {
          if (!item || typeof item !== 'object' || typeof item.id !== 'string' || typeof item.selector !== 'string' || typeof item.label !== 'string') {
            return { valid: false, error: 'excludedSelectors 项必须包含 id、selector 和 label 喵' };
          }
        }
      }
      if (obj.columnMode !== undefined && obj.columnMode !== 'single' && obj.columnMode !== 'dual') {
        return { valid: false, error: 'columnMode 必须为 single 或 dual 喵' };
      }
      if (obj.nativeOrder !== undefined && (typeof obj.nativeOrder !== 'object' || obj.nativeOrder === null || Array.isArray(obj.nativeOrder))) {
        return { valid: false, error: 'nativeOrder 字段格式不正确（必须为对象）喵' };
      }
      if (obj.nativeColumn !== undefined && (typeof obj.nativeColumn !== 'object' || obj.nativeColumn === null || Array.isArray(obj.nativeColumn))) {
        return { valid: false, error: 'nativeColumn 字段格式不正确（必须为对象）喵' };
      }
      if (obj.groupEnabled !== undefined && (typeof obj.groupEnabled !== 'object' || obj.groupEnabled === null || Array.isArray(obj.groupEnabled))) {
        return { valid: false, error: 'groupEnabled 字段格式不正确（必须为对象）喵' };
      }
      if (obj.groupCollapsed !== undefined && (typeof obj.groupCollapsed !== 'object' || obj.groupCollapsed === null || Array.isArray(obj.groupCollapsed))) {
        return { valid: false, error: 'groupCollapsed 字段格式不正确（必须为对象）喵' };
      }
      if (obj.userDrawerCollapsed !== undefined && (typeof obj.userDrawerCollapsed !== 'object' || obj.userDrawerCollapsed === null || Array.isArray(obj.userDrawerCollapsed))) {
        return { valid: false, error: 'userDrawerCollapsed 字段格式不正确（必须为对象）喵' };
      }
      return { valid: true };
    },

    hydrateFrom(raw) {
      return Store.normalize(raw && typeof raw === 'object' ? Object.assign({}, raw) : {});
    },

    load() {
      const ctx = Store.getCtx();
      const ext = ctx && ctx.extensionSettings ? ctx.extensionSettings[EXT_KEY] : null;
      if (ext && typeof ext === 'object') {
        settings = Store.hydrateFrom(ext);
        return settings;
      }
      // 这部分用来从浏览器缓存中迁移数据至配置文件，但由于插件持久化存储已经推送很久，所以可以考虑移除
      try {
        const raw = win.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          settings = Store.hydrateFrom(JSON.parse(raw));
          if (ctx && ctx.extensionSettings && ctx.saveSettingsDebounced) {
            ctx.extensionSettings[EXT_KEY] = settings;
            ctx.saveSettingsDebounced();
            win.localStorage.removeItem(STORAGE_KEY);
            console.log('[菜单精简器] 已从 localStorage 迁移至 extension_settings');
          }
          return settings;
        }
      } catch (e) {
        console.warn('[菜单精简器] 读取设置失败，用默认值', e);
      }
      settings = Store.hydrateFrom(null);
      return settings;
    },

    save() {
      const ctx = Store.getCtx();
      if (ctx && ctx.extensionSettings && ctx.saveSettingsDebounced) {
        try { ctx.extensionSettings[EXT_KEY] = settings; ctx.saveSettingsDebounced(); return; }
        catch (e) { console.warn('[菜单精简器] 保存到 extension_settings 失败，降级 localStorage', e); }
      }
      try { win.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); }
      catch (e) { console.warn('[菜单精简器] 保存设置失败', e); }
    },

    exportJSON(opts) {
      const jsonText = JSON.stringify(settings, null, 2);
      if (opts && opts.returnString) return jsonText;
      try {
        const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
        const dateStr = new Date().toISOString().slice(0, 10);
        const filename = 'menu-cleaner-settings-' + dateStr + '.json';
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        doc.body.appendChild(a);
        a.click();
        doc.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } catch (err) {
        console.error('[菜单精简器] 导出配置失败', err);
        alert('导出配置失败喵：' + (err.message || '未知错误'));
      }
      return jsonText;
    },

    importJSON(rawText) {
      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch (e) {
        throw new Error('JSON 解析失败：' + e.message);
      }
      const val = Store.validate(parsed);
      if (!val.valid) {
        throw new Error(val.error || '配置格式校验失败');
      }
      const curTab = settings.activeTab || 'settings';
      const nextSettings = Store.hydrateFrom(parsed);
      nextSettings.activeTab = curTab;

      // 清理旧配置中的自定义selector (customSelectors) 防止残留
      if (typeof doc !== 'undefined' && doc && typeof doc.querySelectorAll === 'function') {
        for (const item of (settings && settings.customSelectors) || []) {
          if (item && item.selector && (typeof isValidCssSelector !== 'function' || isValidCssSelector(item.selector))) {
            try {
              for (const el of doc.querySelectorAll(item.selector)) {
                if (typeof isSelf === 'function' && isSelf(el)) continue;
                if (typeof ManagedDom !== 'undefined' && ManagedDom.toggle) {
                  ManagedDom.toggle(el, 'mc3-hidden', false);
                } else if (el && el.classList && typeof el.classList.remove === 'function') {
                  el.classList.remove('mc3-hidden');
                }
              }
            } catch (_) {}
          }
        }
      }

      settings = nextSettings;
      if (win.__mc3) win.__mc3.settings = settings;
      saveSettings();
      applyAll();
      renderPopup();
      return { success: true };
    },
  };
  const saveSettings = () => Store.save();

  // ─── §3  STATE MODELS ────────────────────────────────────────────────────────

  const Subgroups = {
    genId: () => 'sg_' + Math.random().toString(36).slice(2, 10),

    list: (groupId) => settings.subgroups[groupId] || [],

    getForKey(groupId, key) {
      return Subgroups.list(groupId).find((sg) => sg.memberKeys.indexOf(key) !== -1) || null;
    },

    getById(groupId, sgId) {
      return Subgroups.list(groupId).find((sg) => sg.id === sgId) || null;
    },

    add(groupId) {
      if (SUBGROUP_GROUP_IDS.indexOf(groupId) === -1) return null;
      const list = settings.subgroups[groupId] || (settings.subgroups[groupId] = []);
      const sg = { id: Subgroups.genId(), name: '新建分组', memberKeys: [], collapsed: false, popupPosition: 0 };
      if (groupId === 'extensionsSettings') sg.column = 0;
      list.push(sg);
      saveSettings();
      return sg;
    },

    remove(groupId, sgId) {
      settings.subgroups[groupId] = Subgroups.list(groupId).filter((sg) => sg.id !== sgId);
      saveSettings();
    },

    rename(groupId, sgId, newName) {
      const sg = Subgroups.getById(groupId, sgId);
      if (sg) { sg.name = newName; saveSettings(); }
    },

    addKey(groupId, sgId, key) {
      Subgroups.removeKey(groupId, key);
      const sg = Subgroups.getById(groupId, sgId);
      if (sg && sg.memberKeys.indexOf(key) === -1) {
        sg.memberKeys.push(key);
        saveSettings();
      }
    },

    removeKey(groupId, key) {
      let changed = false;
      for (const sg of Subgroups.list(groupId)) {
        const idx = sg.memberKeys.indexOf(key);
        if (idx !== -1) { sg.memberKeys.splice(idx, 1); changed = true; }
      }
      if (changed) saveSettings();
    },

    keyToSgMap(groupId) {
      const map = {};
      for (const sg of Subgroups.list(groupId)) {
        for (const mk of sg.memberKeys) map[mk] = sg.id;
      }
      return map;
    },
  };

  const CustomSelectors = {
    genId: () => 'cs_' + Math.random().toString(36).slice(2, 10),

    add(selector, label) {
      const sel = (selector || '').trim();
      if (!sel) return { success: false, error: '输入内容不能为空喵！' };
      if (!isValidCssSelector(sel)) return { success: false, error: 'selector格式不合法喵，请输入有效的 CSS Selector！' };
      if (!settings.customSelectors) settings.customSelectors = [];
      if (settings.customSelectors.some((it) => it.selector === sel)) {
        return { success: false, error: '该selector已经存在了喵！' };
      }
      const item = { id: CustomSelectors.genId(), selector: sel, label: (label || '').trim() || sel };
      settings.customSelectors.push(item);
      saveSettings();
      applyAll();
      return { success: true, item };
    },

    remove(id) {
      if (!settings.customSelectors) return;
      const target = settings.customSelectors.find((it) => it.id === id);
      if (target && isValidCssSelector(target.selector)) {
        try {
          for (const el of doc.querySelectorAll(target.selector)) {
            if (!isSelf(el) && !isProtected(el)) ManagedDom.toggle(el, 'mc3-hidden', false);
          }
        } catch (_) {}
      }
      settings.customSelectors = settings.customSelectors.filter((it) => it.id !== id);
      if (settings.hidden && settings.hidden[id]) delete settings.hidden[id];
      saveSettings();
      applyAll();
    },
  };

  // 始终排除元素
  const ExcludedSelectors = {
    cachedInput: null,
    cachedSelector: '',

    selector() {
      if (settings.groupEnabled.excludedSelectors === false) return '';
      const input = (settings.excludedSelectors || []).map((item) => item && item.selector).filter((sel) => typeof sel === 'string').join('\n');
      if (input !== ExcludedSelectors.cachedInput) {
        ExcludedSelectors.cachedInput = input;
        ExcludedSelectors.cachedSelector = (settings.excludedSelectors || [])
          .filter((item) => item && isValidCssSelector(item.selector)).map((item) => item.selector).join(',');
      }
      return ExcludedSelectors.cachedSelector;
    },

    add(selector, label) {
      const sel = typeof selector === 'string' ? selector.trim() : '';
      if (!sel) return { success: false, error: '输入内容不能为空喵！' };
      if (!isValidCssSelector(sel)) return { success: false, error: 'selector格式不合法喵，请输入有效的 CSS Selector！' };
      if (settings.excludedSelectors.some((item) => item.selector === sel)) return { success: false, error: '该selector已经存在了喵！' };
      const item = { id: 'ex_' + Math.random().toString(36).slice(2, 10), selector: sel, label: (label || '').trim() || sel };
      settings.excludedSelectors.push(item);
      saveSettings();
      applyAll();
      return { success: true, item };
    },

    remove(id) {
      settings.excludedSelectors = settings.excludedSelectors.filter((item) => item.id !== id);
      saveSettings();
      applyAll();
    },

    cssGuard() {
      const sel = ExcludedSelectors.selector();
      return sel ? ':not(:where(' + sel + ')):not(:where(' + sel + ') *)' : '';
    },
  };

  function isExcluded(el) {
    const selector = ExcludedSelectors.selector();
    return !!(el && selector && el.closest && el.closest(selector));
  }

  function isProtected(el) {
    const selector = ExcludedSelectors.selector();
    return !!(el && selector && (isExcluded(el) || (el.querySelector && el.querySelector(selector))));
  }

  const ManagedDom = {
    elements: new Map(),

    state(el) {
      if (!ManagedDom.elements.has(el)) ManagedDom.elements.set(el, { styles: {}, classes: {}, attrs: {}, position: null });
      return ManagedDom.elements.get(el);
    },

    style(el, property, value) {
      if (!el || isProtected(el) || isRegionDisabled(el)) return;
      const current = { value: el.style.getPropertyValue(property), priority: el.style.getPropertyPriority(property) };
      if (current.value === value && !current.priority) return;
      const styles = ManagedDom.state(el).styles;
      let record = styles[property];
      if (!record || current.value !== record.last.value || current.priority !== record.last.priority) {
        record = styles[property] = { before: current, last: current };
      }
      el.style.setProperty(property, value);
      record.last = { value: el.style.getPropertyValue(property), priority: el.style.getPropertyPriority(property) };
    },

    toggle(el, className, on) {
      if (!el || isProtected(el) || isRegionDisabled(el)) return;
      const before = el.classList.contains(className);
      if (before === !!on) return;
      const classes = ManagedDom.state(el).classes;
      if (!(className in classes)) classes[className] = before;
      el.classList.toggle(className, !!on);
    },

    attr(el, name, value) {
      if (!el || isProtected(el) || isRegionDisabled(el) || el.getAttribute(name) === value) return;
      const attrs = ManagedDom.state(el).attrs;
      if (!attrs[name]) attrs[name] = { before: el.getAttribute(name), last: value };
      attrs[name].last = value;
      if (value === null) el.removeAttribute(name); else el.setAttribute(name, value);
    },

    move(el, parent, before) {
      if (!el || !parent || isProtected(el) || isRegionDisabled(el) || isRegionDisabled(parent) || isExcluded(parent) || isExcluded(el.parentElement)) return false;
      if (el.parentNode === parent && (before === undefined || el.nextSibling === before)) return false;
      const state = ManagedDom.state(el);
      if (!state.position) state.position = { parent: el.parentNode, next: el.nextSibling, previous: el.previousSibling, index: Array.prototype.indexOf.call(el.parentNode.childNodes, el), lastParent: parent };
      state.position.lastParent = parent;
      suppressObserver = true;
      parent.insertBefore(el, before || null);
      win.setTimeout(() => { suppressObserver = false; }, 0);
      return true;
    },

    restoreClass(el, className) {
      const state = ManagedDom.elements.get(el);
      if (!state || !(className in state.classes)) return;
      el.classList.toggle(className, state.classes[className]);
      delete state.classes[className];
    },

    restoreAttr(el, name) {
      const state = ManagedDom.elements.get(el);
      const record = state && state.attrs[name];
      if (!record) return;
      if (el.getAttribute(name) === record.last) {
        if (record.before === null) el.removeAttribute(name); else el.setAttribute(name, record.before);
      }
      delete state.attrs[name];
    },

    restore(el) {
      const state = ManagedDom.elements.get(el);
      if (!state) return;
      for (const property in state.styles) {
        const record = state.styles[property];
        if (el.style.getPropertyValue(property) === record.last.value && el.style.getPropertyPriority(property) === record.last.priority) {
          el.style.setProperty(property, record.before.value, record.before.priority);
        }
      }
      for (const className in state.classes) el.classList.toggle(className, state.classes[className]);
      for (const name in state.attrs) {
        const record = state.attrs[name];
        if (el.getAttribute(name) !== record.last) continue;
        if (record.before === null) el.removeAttribute(name); else el.setAttribute(name, record.before);
      }
      const pos = state.position;
      if (pos && pos.parent && pos.parent.isConnected && el.parentNode === pos.lastParent) {
        const next = pos.next && pos.next.parentNode === pos.parent ? pos.next
          : (pos.previous && pos.previous.parentNode === pos.parent ? pos.previous.nextSibling : pos.parent.childNodes[pos.index] || null);
        if (el.parentNode !== pos.parent || el.nextSibling !== next) {
          suppressObserver = true;
          pos.parent.insertBefore(el, next === el ? el.nextSibling : next);
          win.setTimeout(() => { suppressObserver = false; }, 0);
        }
      }
      ManagedDom.elements.delete(el);
    },

    // 这里涉及消息操作的内容处理，在插件撤出消息操作时，清理插件注入的影子元素，随后恢复原有排序
    releaseDisabled() {
      for (const el of Array.from(ManagedDom.elements.keys()).reverse()) {
        if (!el.isConnected) { ManagedDom.elements.delete(el); continue; }
        const state = ManagedDom.elements.get(el);
        if (!settings.enabled || isRegionDisabled(el) || (state.position && isRegionDisabled(state.position.parent))) {
          const pos = state.position;
          if (state.mesSelector && pos && pos.parent && pos.parent.isConnected &&
              pos.parent.matches('.extraMesButtons') && el.parentNode === pos.lastParent && el.parentNode !== pos.parent) {
            for (const duplicate of Array.from(pos.parent.children)) {
              if (duplicate !== el && duplicate.matches(state.mesSelector) && !isProtected(duplicate)) {
                suppressObserver = true;
                duplicate.remove();
                win.setTimeout(() => { suppressObserver = false; }, 0);
              }
            }
          }
          ManagedDom.restore(el);
        }
      }
    },

    releaseExcluded() {
      for (const el of Array.from(ManagedDom.elements.keys()).reverse()) {
        if (!el.isConnected) { ManagedDom.elements.delete(el); continue; }
        if (isProtected(el)) ManagedDom.restore(el);
      }
      for (const el of doc.querySelectorAll('.mc3-native-subgroup-header,.mc3-subgroup-sep,#mc3-qr-toggle-btn,#mc3-launcher-wand,#mc3-launcher-panel')) {
        if (el.id === QR_TOGGLE_BTN_ID) {
          if (isExcluded(el) || isExcluded(el.parentElement) || isProtected(doc.querySelector('#qr--bar'))) {
            ManagedDom.elements.delete(el);
            el.remove();
          }
          continue;
        }
        if (isExcluded(el) || (!el.id.startsWith('mc3-launcher') && isProtected(el.parentElement))) el.remove();
      }
    },
  };

  // ─── §4  DOM UTIL ────────────────────────────────────────────────────────────

  const normLabel = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const escHtml = (s) => (s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function hasDirectText(el) {
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim()) return true;
    }
    return false;
  }

  function unitOf(el, container) {
    let u = el;
    while (u && u.parentNode !== container) u = u.parentNode;
    return u || el;
  }

  function isOwnVisible(el) {
    if (!el) return false;
    if (el.classList.contains('displayNone') || el.hidden || el.style.display === 'none') return false;
    if (el.classList.contains('mc3-hidden')) {
      el.classList.remove('mc3-hidden');
      const vis = win.getComputedStyle(el).display !== 'none';
      el.classList.add('mc3-hidden');
      return vis;
    }
    return win.getComputedStyle(el).display !== 'none';
  }

  // 抽屉标题标签多级 fallback 提取
  function extractHeaderLabel(header) {
    if (!header) return '';
    for (const ch of header.children) {
      if (ch.tagName === 'B' || ch.hasAttribute('data-i18n')) {
        const text = (ch.textContent || '').trim();
        if (text) return text;
      }
    }
    const nested = header.querySelector('b, [data-i18n]');
    if (nested) {
      const nt = (nested.textContent || '').trim();
      if (nt && nt.length <= 40) return nt;
    }
    let direct = '';
    for (const n of header.childNodes) if (n.nodeType === 3) direct += n.textContent;
    direct = direct.trim();
    if (direct) return direct;
    const icon = header.querySelector('.inline-drawer-icon');
    const iconText = icon ? icon.textContent.trim() : '';
    let full = (header.textContent || '').trim();
    if (iconText && full.slice(-iconText.length) === iconText) full = full.slice(0, -iconText.length).trim();
    return full || '';
  }

  // 按分组策略取候选元素标签
  function labelOf(el, group) {
    if (group.id === 'sendForm' && el.id && SEND_FORM_DEFAULT_LABELS['#' + el.id]) {
      return SEND_FORM_DEFAULT_LABELS['#' + el.id];
    }
    switch (group.label) {
      case 'text': {
        let t = '';
        for (const n of el.childNodes) if (n.nodeType === 3) t += n.textContent;
        t = normLabel(t);
        return t || normLabel(el.textContent);
      }
      case 'span': {
        const sps = el.querySelectorAll('span, .qr--button-label, [data-i18n]');
        for (const sp of sps) { const st = normLabel(sp.textContent); if (st) return st; }
        let dt = '';
        for (const n of el.childNodes) if (n.nodeType === 3) dt += n.textContent;
        return normLabel(dt) || normLabel(el.textContent) || normLabel(el.getAttribute('title'));
      }
      case 'attrTitle': {
        const withTitle = el.matches('[title]') ? el : el.querySelector('[title]');
        if (withTitle && withTitle.getAttribute('title')) return normLabel(withTitle.getAttribute('title'));
        const i18n = el.matches('[data-i18n]') ? el : el.querySelector('[data-i18n]');
        if (i18n) {
          const attr = i18n.getAttribute('data-i18n') || '';
          const m = attr.match(/\[title\]([^;]+)/);
          if (m && m[1]) return normLabel(m[1]);
          if (i18n.textContent) return normLabel(i18n.textContent);
        }
        let dt = '';
        for (const n of el.childNodes) if (n.nodeType === 3) dt += n.textContent;
        return normLabel(dt) || normLabel(el.textContent) || (el.id ? normLabel(el.id) : '');
      }
      case 'header':
      default:
        return normLabel(extractHeaderLabel(el.querySelector(group.header) || el));
    }
  }

  function isValidCssSelector(selector) {
    if (!selector || typeof selector !== 'string') return false;
    try {
      doc.querySelector(selector);
      doc.querySelector(':not(' + selector + ')');
      return true;
    }
    catch (e) { return false; }
  }

  // CSS动画相关参数计算
  function calcCollapseDuration(itemCount) {
    const count = Number(itemCount) || 0;
    if (count <= 4) return 0.22;
    const dur = 0.22 + 0.08 * (Math.log(count / 4) / Math.LN2);
    return Math.min(0.50, Math.round(dur * 1000) / 1000);
  }

  // selector过长时取头尾舍中间
  function renderSelectorLabelHtml(selectorText, count) {
    const text = selectorText || '';
    const countBadge = count !== undefined ? '<span class="mc3-match-badge"></span>' : '';
    if (text.length <= 16) {
      return '<span class="mc3-mid-start">' + escHtml(text) + '</span>' + countBadge;
    }
    const tailLen = Math.min(22, Math.max(8, Math.floor(text.length * 0.35)));
    const startStr = text.slice(0, text.length - tailLen);
    const endStr = text.slice(text.length - tailLen);
    return '<span class="mc3-mid-start">' + escHtml(startStr) + '</span>' +
           '<span class="mc3-mid-end">' + escHtml(endStr) + '</span>' +
           countBadge;
  }

  // 这部分用来适配TT版本>=2.3.0时的改动
  // 在高版本TT下酒馆自带元素只有在面板展开时才会水合，所以修复前插件扫不到
  function ensureExtensionsHydrated() {
    if (!isGroupEnabled('extensionsSettings')) return false;
    try {
      const mgr = win.__TAURITAVERN_PANEL_RUNTIME__;
      if (mgr && typeof mgr.setVisible === 'function' && typeof mgr.reconcile === 'function') {
        const slotId = 'tt:gate:rm_extensions_block:extension_containers';
        mgr.setVisible(slotId, true);
        mgr.reconcile();
        return true;
      }
    } catch (e) {
      console.warn('[菜单精简器] 水合扩展子树失败喵：', e);
    }
    return false;
  }

  // ─── §5  SCANNER ─────────────────────────────────────────────────────────────

  const extensionRecordsCache = new Map();

  function isContentsWrapper(el, group) {
    if (!el || !(el instanceof win.HTMLElement || (el.classList && el.matches))) return false;
    if (el.classList.contains('extension_container')) {
      if (group.mode === 'listItems') return !el.matches(group.itemMatch);
      if (group.mode === 'drawers') return !el.classList.contains('inline-drawer');
      return false;
    }
    if (group.mode === 'listItems' && !el.matches(group.itemMatch) && el.querySelector(group.itemMatch)) {
      return true;
    }
    if (group.mode === 'drawers' && !el.classList.contains('inline-drawer') && el.querySelector(group.header)) {
      return true;
    }
    return false;
  }

  function looksLikeButton(el, matchSel, labelQuery) {
    if (matchSel && el.matches(matchSel)) return true;
    return !!el.querySelector(labelQuery || 'span') || hasDirectText(el);
  }

  function collectCandidates(group, container) {
    const out = [];
    if (isExcluded(container)) return out;
    const children = container.children;

    if (group.mode === 'children') {
      for (const c of children) {
        if (isSelf(c)) continue;
        if (group.itemFilter && !c.matches(group.itemFilter)) {
          if (group.allowRowWrapper) {
            const inner = Array.from(c.children).filter((ch) => !isSelf(ch) && ch.matches(group.itemFilter));
            if (inner.length === 1) {
              out.push({ el: inner[0], label: labelOf(inner[0], group), rowUnitOnly: true });
            }
          }
          continue;
        }
        out.push({ el: c, label: labelOf(c, group) });
      }
      return out;
    }

    if (group.mode === 'listItems') {
      const scanItemNode = (node) => {
        if (!node || isSelf(node)) return;
        if (isContentsWrapper(node, group)) {
          for (const sub of node.children) scanItemNode(sub);
        } else if (looksLikeButton(node, group.itemMatch)) {
          out.push({ el: node, label: labelOf(node, group) });
        }
      };
      for (const c of children) scanItemNode(c);
      return out;
    }

    if (group.mode === 'qrItems') {
      const visited = new Set();
      const scanQrNode = (node) => {
        if (!node || visited.has(node) || isSelf(node)) return;
        visited.add(node);
        if (node.id === 'qr--popoutTrigger' || node.id === 'mc3-qr-toggle-btn') return;
        if (node.classList.contains('qr--buttons')) {
          for (const b of node.children) scanQrNode(b);
          return;
        }
        if (node.matches('.qr--button, .menu_button, button, a') || looksLikeButton(node, null, '.qr--button-label, span, [data-i18n]')) {
          const lbl = labelOf(node, group);
          if (lbl) out.push({ el: node, label: lbl });
        }
      };
      for (const c of children) scanQrNode(c);
      return out;
    }

    for (const ch of children) {
      if (isSelf(ch)) continue;
      if (isContentsWrapper(ch, group)) {
        if (ch.children.length === 0 && ch.id) {
          for (const cached of extensionRecordsCache.values()) {
            if (cached.unitId === ch.id) {
              out.push({ el: cached.el || ch, label: cached.label, fallbackUnit: ch, isDehydrated: true, key: cached.key });
            }
          }
          continue;
        }
        for (const gchild of ch.children) {
          if (isSelf(gchild)) continue;
          if (!gchild.querySelector(group.header) && !gchild.matches(group.header)) continue;
          out.push({ el: gchild, label: labelOf(gchild, group) });
        }
        continue;
      }
      if (!ch.querySelector(group.header) && !ch.matches(group.header)) continue;
      out.push({ el: ch, label: labelOf(ch, group) });
    }
    return out;
  }

  function scanGroup(group) {
    if (group.id === 'extensionsSettings') {
      ensureExtensionsHydrated();
    }
    const records = [];
    const byKey = Object.create(null);
    const derivedCount = Object.create(null);
    const seenEls = new Set();

    const multi = group.containers.length > 1;
    for (let ci = 0; ci < group.containers.length; ci++) {
      const containerSel = group.containers[ci];
      const container = doc.querySelector(containerSel);
      if (!container) continue;
      const column = multi ? ci : undefined;

      const cands = collectCandidates(group, container);
      for (const cand of cands) {
        const el = cand.el;
        const label = normLabel(cand.label);
        if (!label) continue;
        if (!cand.isDehydrated) {
          if (seenEls.has(el)) continue;
          seenEls.add(el);
        }

        const unit = cand.fallbackUnit || unitOf(el, container);
        if (isProtected(el) || isProtected(unit)) continue;

        if (group.id === 'sendForm' && el.id && SEND_FORM_BOUND_BY_ID[el.id]) {
          const boundInfo = SEND_FORM_BOUND_BY_ID[el.id];
          const bg = boundInfo.groupDef;
          const bKey = bg.key;
          let rec = byKey[bKey];
          if (!rec) {
            rec = {
              key: bKey, el, els: [], unit, units: [], elOffsets: [],
              _boundMembers: [], _placed: false,
              groupId: group.id, container: containerSel, label: bg.label, column,
            };
            byKey[bKey] = rec;
          }
          rec._boundMembers.push({
            index: boundInfo.index, offset: boundInfo.memberDef.offset,
            el, unit, column, containerSel,
          });
          if (el.id === bg.anchorId && !rec._placed) {
            rec.el = el; rec.unit = unit; rec.column = column; rec.container = containerSel;
            rec._placed = true;
            records.push(rec);
          }
          continue;
        }

        let key = cand.key;
        if (!key) {
          if (isStableId(el.id)) {
            key = '#' + el.id;
            if (byKey[key]) {
              byKey[key].els.push(el);
              if (byKey[key].units && unit) byKey[key].units.push(unit);
              if (cand.rowUnitOnly) byKey[key].rowUnitOnly = true;
              if (!isOwnVisible(byKey[key].el) && isOwnVisible(el)) { byKey[key].el = el; byKey[key].unit = unit; }
              continue;
            }
          } else {
            const anchor = (unit && isStableId(unit.id)) ? '#' + unit.id : group.id;
            const base = group.id + '|' + anchor + '|' + label;
            const cnt = derivedCount[base] || 0; derivedCount[base] = cnt + 1;
            key = cnt === 0 ? base : base + '|' + cnt;
          }
        } else if (byKey[key]) {
          byKey[key].els.push(el);
          if (byKey[key].units && unit) byKey[key].units.push(unit);
          if (cand.rowUnitOnly) byKey[key].rowUnitOnly = true;
          continue;
        }

        const rec = { key, el, els: [el], unit, units: unit ? [unit] : [], groupId: group.id, container: containerSel, label };
        if (column !== undefined) rec.column = column;
        if (cand.isDehydrated) rec.isDehydrated = true;
        if (cand.rowUnitOnly) rec.rowUnitOnly = true;
        records.push(rec);
        byKey[key] = rec;

        if (group.id === 'extensionsSettings' && unit && unit.id) {
          extensionRecordsCache.set(key, { key, label, unitId: unit.id, el, containerSel });
        }
      }
    }
    if (group.id === 'sendForm') {
      for (const bg of SEND_FORM_BOUND_GROUPS) {
        const rec = byKey[bg.key];
        if (!rec || !rec._boundMembers || !rec._boundMembers.length) continue;
        rec._boundMembers.sort((a, b) => a.index - b.index);
        rec.els = rec._boundMembers.map((m) => m.el);
        rec.units = rec._boundMembers.map((m) => m.unit);
        rec.elOffsets = rec._boundMembers.map((m) => m.offset);
        if (!rec._placed) {
          const first = rec._boundMembers[0];
          rec.el = first.el; rec.unit = first.unit;
          rec.column = first.column; rec.container = first.containerSel;
          records.push(rec);
        }
        delete rec._boundMembers;
        delete rec._placed;
      }
    }
    return records;
  }

  function scanCurated(group) {
    const records = [];
    const definitions = group.id === 'userSettings' ? getUserSettingsGroups() : (CURATED_GROUPS[group.id] || []);
    for (const pg of definitions) {
      if (pg.noCuratedRecord || !pg.selectors) continue;
      const els = [];
      for (const sel of pg.selectors) {
        for (const found of doc.querySelectorAll(sel)) {
          if (els.indexOf(found) === -1 && !isSelf(found) && !isProtected(found)) els.push(found);
        }
      }
      if (!els.length) continue;
      records.push({ key: group.id + '|' + pg.label, el: els[0], els, unit: null, units: [], groupId: group.id, label: pg.label, curated: true });
    }
    return records;
  }

  function getMesButtonSelector(el) {
    if (isStableId(el.id)) return '#' + el.id;
    const ignoredClasses = ['mes_button', 'interactable', 'menu_button', 'mes_btn', 'displayNone', 'mc3-hidden', 'visible', 'fa-solid', 'fa-regular'];
    const cl = [];
    const len = el.classList ? el.classList.length : 0;
    for (let i = 0; i < len; i++) {
      const c = el.classList.item ? el.classList.item(i) : el.classList[i];
      if (!c || typeof c !== 'string') continue;
      if (ignoredClasses.indexOf(c) === -1 && c.indexOf('fa-') !== 0 && c.indexOf(OWN_PREFIX) !== 0) {
        cl.push(c);
      }
    }
    if (cl.length > 0) return '.' + cl[0];
    const title = el.getAttribute('title') || el.getAttribute('data-tooltip') || el.getAttribute('data-i18n');
    if (title) return '[title="' + title.replace(/"/g, '\\"') + '"]';
    for (let j = 0; j < len; j++) {
      const fc = el.classList.item ? el.classList.item(j) : el.classList[j];
      if (!fc || typeof fc !== 'string') continue;
      if (fc.indexOf('fa-') === 0 && fc !== 'fa-solid' && fc !== 'fa-regular') return '.' + fc;
    }
    return null;
  }

  function getMesButtonLabel(el, selector) {
    if (selector && MES_BUTTON_DEFAULT_LABELS[selector]) return MES_BUTTON_DEFAULT_LABELS[selector];
    const title = el.getAttribute('title') || el.getAttribute('data-tooltip');
    if (title) { const trimmed = normLabel(title); if (trimmed) return trimmed; }
    const i18n = el.getAttribute('data-i18n');
    if (i18n) { const cleanI18n = i18n.replace(/^\[.*?\]/, ''); if (cleanI18n) return normLabel(cleanI18n); }
    let dt = '';
    for (const n of el.childNodes) if (n.nodeType === 3) dt += n.textContent;
    dt = normLabel(dt);
    if (dt) return dt;
    return selector ? selector.replace(/^[.#]/, '') : '未知按钮';
  }

  function scanMesButtons(group) {
    let containers = doc.querySelectorAll('#message_template .mes_buttons, #chat .mes_buttons');
    if (!containers.length) containers = doc.querySelectorAll('.mes_buttons');
    const records = [];
    const seenKeys = new Set();

    for (const container of containers) {
      const extraBox = container.querySelector('.extraMesButtons');
      const allButtons = [];

      // 收纳
      if (extraBox) {
        for (const eBtn of extraBox.children) {
          if (isSelf(eBtn)) continue;
          allButtons.push({ el: eBtn, nativeCol: 0 });
        }
      }
      // 外显
      for (const cBtn of container.children) {
        if (isSelf(cBtn) || cBtn === extraBox ||
            cBtn.classList.contains('extraMesButtonsHint') || cBtn.classList.contains('extraMesButtons')) {
          continue;
        }
        allButtons.push({ el: cBtn, nativeCol: 1 });
      }

      for (const item of allButtons) {
        const btnEl = item.el;
        if (isProtected(btnEl)) continue;
        const sel = getMesButtonSelector(btnEl);
        if (!sel) continue;
        const key = 'mesButtons|' + sel;
        if (seenKeys.has(key)) continue; 
        seenKeys.add(key);

        const lbl = getMesButtonLabel(btnEl, sel);
        if (settings.nativeColumn[key] === undefined) settings.nativeColumn[key] = item.nativeCol;
        const curCol = settings.column[key] !== undefined ? settings.column[key] : settings.nativeColumn[key];

        records.push({
          key, selector: sel, el: btnEl, els: [btnEl], unit: btnEl, units: [btnEl],
          groupId: group.id, label: lbl, column: curCol, nativeColumn: settings.nativeColumn[key],
        });
      }
    }

    return records;
  }

  function scanOneGroup(group) {
    if (group.curated) return scanCurated(group);
    if (group.mode === 'mesButtons') return scanMesButtons(group);
    return scanGroup(group);
  }

  function scanAll() {
    const all = {};
    for (const g of GROUPS) {
      all[g.id] = scanOneGroup(g);
    }
    return all;
  }

  // ─── §6  APPLIERS ────────────────────────────────────────────────────────────

  // 在搬运时不启用observer
  let suppressObserver = false;
  let applyTimer = null;

  function forEachElUnit(records, fn) {
    for (const r of records) {
      for (let e = 0; e < r.els.length; e++) {
        const el = r.els[e];
        const unit = (r.units && r.units[e]) ? r.units[e] : (r.unit || el);
        if (!isProtected(el) && !isProtected(unit)) fn(el, unit, r, e);
      }
    }
  }

  function injectStyle() {
    let st = doc.getElementById('mc3-style');
    const rules = [
      '.mc3-hidden{display:none !important;}',
      'button.mc3-native-subgroup-header{width:100%;display:flex;align-items:center;gap:6px;padding:6px 10px;margin:2px 0;background:var(--black20a,rgba(255,255,255,.02));color:inherit;border:0;border-top:1px solid var(--SmartThemeBorderColor,#555);font:inherit;font-weight:600;text-align:left;cursor:pointer;user-select:none;}',
      'button.mc3-native-subgroup-header:hover{background:var(--black30a,rgba(128,128,128,.12));}',
      'button.mc3-native-subgroup-header:focus-visible{outline:2px solid var(--SmartThemeQuoteColor,#3a6);outline-offset:-2px;}',
      '.mc3-native-subgroup-arrow{width:12px;flex:0 0 12px;font-size:10px;opacity:.72;text-align:center;}',
      '.mc3-native-subgroup-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.mc3-user-drawer-collapsed{display:none !important;}',
      '#mc3-qr-toggle-btn.mc3-qr-toggle-input{order:4;padding:1px;user-select:none;cursor:pointer;display:flex;align-items:center;justify-content:center;width:var(--bottomFormBlockSize,1.5em);height:var(--bottomFormBlockSize,1.5em);}',
      '#mc3-qr-toggle-btn.mc3-qr-toggle-bar{display:inline-flex;align-items:center;justify-content:center;padding:2px 6px;font-size:10px;line-height:1;border-radius:4px;cursor:pointer;user-select:none;background:var(--black30a,rgba(0,0,0,.25));color:inherit;border:1px solid var(--SmartThemeBorderColor,#555);margin-right:4px;flex-shrink:0;order:-999999;}',
      '#mc3-qr-toggle-btn.mc3-qr-toggle-bar:hover{background:var(--black50a,rgba(128,128,128,.3));}',
      '#mc3-qr-toggle-btn.mc3-qr-toggle-bar .mc3-qr-arrow{font-size:10px;opacity:.85;}',
      '.mc3-qr-content-collapsed{display:none !important;}',
      '#send_form #qr--bar.mc3-qr-bar-collapsed:not(.mc3-qr-bar-inline),#qr--bar.mc3-qr-bar-collapsed:not(.mc3-qr-bar-inline){display:none !important;}',
      '#qr--bar.mc3-qr-bar-collapsed.mc3-qr-bar-inline{display:flex !important;justify-content:center !important;align-items:center !important;width:100% !important;margin:0 auto !important;}',
      '#qr--bar.mc3-qr-bar-collapsed.mc3-qr-bar-inline > #mc3-qr-toggle-btn.mc3-qr-toggle-bar{margin-right:0 !important;}',
      '@media screen and (max-width:800px){#qr--bar.mc3-qr-bar-collapsed.mc3-qr-bar-inline{padding-left:0 !important;padding-right:0 !important;}}',
      ':is(#form_sheld #send_form,#send_form) #qr--bar.mc3-qr-follow-input:not([hidden],.displayNone,.mc3-hidden){display:flex;interpolate-size:allow-keywords;overflow-x:auto;overflow-y:hidden;transform-origin:bottom center;}',
      ':is(#form_sheld #send_form,#send_form) #qr--bar.mc3-qr-follow-input:not(.mc3-qr-input-active):not(:active):not([hidden],.displayNone,.mc3-hidden){max-height:0 !important;min-height:0 !important;opacity:0 !important;padding-top:0 !important;padding-bottom:0 !important;margin-top:0 !important;margin-bottom:0 !important;border-top-width:0 !important;border-bottom-width:0 !important;overflow:hidden !important;visibility:hidden !important;pointer-events:none !important;transform:translateY(4px);transition:max-height .24s cubic-bezier(.4,0,.2,1),opacity .18s ease,transform .24s cubic-bezier(.4,0,.2,1),padding .24s cubic-bezier(.4,0,.2,1),margin .24s cubic-bezier(.4,0,.2,1),border-width .24s cubic-bezier(.4,0,.2,1),visibility 0s linear .24s;}',
      ':is(#form_sheld #send_form,#send_form) #qr--bar.mc3-qr-follow-input:is(.mc3-qr-input-active,:active):not([hidden],.displayNone,.mc3-hidden){max-height:240px;opacity:1;visibility:visible;pointer-events:auto;transform:translateY(0);transition:max-height .24s cubic-bezier(.4,0,.2,1),opacity .2s ease,transform .24s cubic-bezier(.4,0,.2,1),padding .24s cubic-bezier(.4,0,.2,1),margin .24s cubic-bezier(.4,0,.2,1),border-width .24s cubic-bezier(.4,0,.2,1),visibility 0s linear 0s;}',
      '@supports (interpolate-size:allow-keywords){:is(#form_sheld #send_form,#send_form) #qr--bar.mc3-qr-follow-input:is(.mc3-qr-input-active,:active):not([hidden],.displayNone,.mc3-hidden){max-height:fit-content;}}',
      '@media (prefers-reduced-motion:reduce){:is(#form_sheld #send_form,#send_form) #qr--bar.mc3-qr-follow-input{transition:none !important;}}',
      '.mc3-user-drawer-header{cursor:pointer;user-select:none;}',
      '#UI-presets-block > h4.mc3-user-drawer-header, #CustomCSS-block > h4.mc3-user-drawer-header{position:relative;}',
      '#UI-presets-block > h4.mc3-user-drawer-header > button.mc3-user-drawer-arrow, #CustomCSS-block > h4.mc3-user-drawer-header > button.mc3-user-drawer-arrow{position:absolute;left:5px;top:50%;transform:translateY(-50%);}',
      '#UI-presets-block > h4.mc3-user-drawer-header > span:first-of-type, #CustomCSS-block > h4.mc3-user-drawer-header > span:first-of-type{padding-left:18px;}',
      'button.mc3-user-drawer-arrow{display:inline-block;width:14px;margin:0 4px 0 0;padding:0;border:0;background:none;color:inherit;font:inherit;font-size:10px;line-height:1;opacity:.72;cursor:pointer;vertical-align:middle;}',
      'button.mc3-user-drawer-arrow:hover{opacity:1;}',
      'button.mc3-user-drawer-arrow:focus-visible{outline:2px solid var(--SmartThemeQuoteColor,#3a6);outline-offset:1px;}',
    ];
    // 给非 flex 容器强制加上 flex-direction:column属性，使 CSS order 生效
    // 这里是修什么的？为什么要这一段？
    for (const g of GROUPS) {
      if (!g.forceFlex || !isGroupEnabled(g.id)) continue;
      for (const c of g.containers) {
        if (!isProtected(doc.querySelector(c))) rules.push(c + ExcludedSelectors.cssGuard() + '{display:flex;flex-direction:column;}');
      }
    }
    if (isGroupEnabled('extensionsMenu') && !isProtected(doc.querySelector('#extensionsMenu'))) {
      rules.push('#extensionsMenu > .extension_container' + ExcludedSelectors.cssGuard() + '{display:contents !important;}');
    }
    if (isGroupEnabled('sendForm') && !isExcluded(doc.querySelector('#leftSendForm'))) {
      const g = ExcludedSelectors.cssGuard();
      rules.push(
        '#leftSendForm > div:not(.mes_send).stscript_btn' + g + '{padding-right:2px;place-self:center;cursor:pointer;transition:var(--animation-duration-2x);opacity:1;display:none;}',
        '#leftSendForm > div:not(.mes_send).stscript_btn' + g + ' > .fa-solid{--toastInfoColor:#2F96B4;--progColor:rgba(0,128,0,0.839);border-radius:35%;border:0 solid var(--progColor);aspect-ratio:1/1;display:flex;color:rgb(24 24 24);font-size:0.5em;height:var(--bottomFormIconSize);justify-content:center;align-items:center;}',
        '#leftSendForm > div:not(.mes_send).stscript_btn.stscript_pause' + g + ' > .fa-solid,#leftSendForm > div:not(.mes_send).stscript_btn.stscript_continue' + g + ' > .fa-solid{background-color:rgb(146,190,252);}',
        '#leftSendForm > div:not(.mes_send).stscript_btn.stscript_stop' + g + ' > .fa-solid{background-color:rgb(215,136,114);}',
        '#form_sheld.isExecutingCommandsFromChatInput #leftSendForm > div:not(.mes_send).stscript_btn.stscript_pause' + g + ',#form_sheld.isExecutingCommandsFromChatInput #leftSendForm > div:not(.mes_send).stscript_btn.stscript_stop' + g + '{display:flex;}',
        '#form_sheld.isExecutingCommandsFromChatInput.script_paused #leftSendForm > div:not(.mes_send).stscript_btn.stscript_pause' + g + '{display:none;}',
        '#form_sheld.isExecutingCommandsFromChatInput.script_paused #leftSendForm > div:not(.mes_send).stscript_btn.stscript_continue' + g + '{display:flex;}',
        'body[data-generating="true"][data-agent-guidance-ready="true"] #leftSendForm > #send_but:not(.mc3-hidden)' + g + '{display:flex !important;}'
      );
    }
    if (!st) {
      st = doc.createElement('style'); st.id = 'mc3-style';
      (doc.head || doc.documentElement).appendChild(st);
    }
    const css = rules.join('\n');
    if (st.textContent !== css) st.textContent = css;
  }

  // 这是对mesbutton区域会被重复注入元素的防御
  // 如果元素被移动后又被重新注入，那么会把新注入元素设为display:none并且将被移动的元素标记为副本
  function buildMesSuppressCSS(records) {
    let style = doc.getElementById('mc3-mes-suppress');
    if (!isGroupEnabled('mesButtons')) { if (style) style.textContent = ''; return; }
    const selectors = [];
    const seen = new Set();

    for (const rec of (records || [])) {
      const targetCol = settings.column[rec.key] !== undefined ? settings.column[rec.key] : rec.nativeColumn;
      if (targetCol !== 1 || !rec.selector || seen.has(rec.selector)) continue;
      if (Array.from(doc.querySelectorAll(rec.selector)).some(isProtected)) continue;
      seen.add(rec.selector);
      selectors.push('.extraMesButtons ' + rec.selector);
    }

    const checkKey = (key) => {
      const prefix = 'mesButtons|';
      if (key.indexOf(prefix) !== 0) return;
      const sel = key.slice(prefix.length);
      if (!sel || seen.has(sel) || !isValidCssSelector(sel)) return;
      if (Array.from(doc.querySelectorAll(sel)).some(isProtected)) return;
      const curCol = settings.column[key] !== undefined ? settings.column[key] : settings.nativeColumn[key];
      if (curCol === 1) {
        seen.add(sel);
        selectors.push('.extraMesButtons ' + sel);
      }
    };

    const savedOrder = settings.order && settings.order['mesButtons'];
    if (savedOrder) {
      for (const key in savedOrder) checkKey(key);
    }
    if (settings.column) {
      for (const key in settings.column) checkKey(key);
    }
    
    const css = selectors.length ? selectors.map((sel) => sel + ExcludedSelectors.cssGuard()).join(',\n') + '{display:none !important;}' : '';
    if (!style) {
      style = doc.createElement('style');
      style.id = 'mc3-mes-suppress';
      (doc.head || doc.documentElement).appendChild(style);
    }
    if (style.textContent !== css) style.textContent = css;
  }

  function insertSlotAfter(map, anchorKey, newKey) {
    const anchorSlot = map[anchorKey];
    for (const k in map) {
      if (map[k] > anchorSlot) map[k] += 1;
    }
    map[newKey] = anchorSlot + 1;
  }

  function insertSlotBefore(map, anchorKey, newKey) {
    const anchorSlot = map[anchorKey];
    for (const k in map) {
      if (map[k] >= anchorSlot) map[k] += 1;
    }
    map[newKey] = anchorSlot;
  }

  function ensureSlots(group, records) {
    const map = settings.order[group.id] || (settings.order[group.id] = {});
    const nat = settings.nativeOrder[group.id] || (settings.nativeOrder[group.id] = {});
    let maxSlot = -1;
    for (const k in map) if (map[k] > maxSlot) maxSlot = map[k];
    let changed = false;
    for (const r of records) {
      if (r.key in map) continue;
      if (group.id === 'sendForm' && r.key === QR_TOGGLE_BTN_KEY && '#extensionsMenuButton' in map) {
        insertSlotAfter(map, '#extensionsMenuButton', QR_TOGGLE_BTN_KEY);
        if (!(QR_TOGGLE_BTN_KEY in nat)) {
          if ('#extensionsMenuButton' in nat) insertSlotAfter(nat, '#extensionsMenuButton', QR_TOGGLE_BTN_KEY);
          else nat[QR_TOGGLE_BTN_KEY] = map[QR_TOGGLE_BTN_KEY];
        }
        maxSlot = -1;
        for (const k in map) if (map[k] > maxSlot) maxSlot = map[k];
        changed = true;
        continue;
      }
      if (
        group.id === 'sendForm' &&
        r.key === '#extensionsMenuButton' &&
        QR_TOGGLE_BTN_KEY in map &&
        QR_TOGGLE_BTN_KEY in nat &&
        map[QR_TOGGLE_BTN_KEY] === nat[QR_TOGGLE_BTN_KEY]
      ) {
        insertSlotBefore(map, QR_TOGGLE_BTN_KEY, '#extensionsMenuButton');
        if (!('#extensionsMenuButton' in nat)) {
          insertSlotBefore(nat, QR_TOGGLE_BTN_KEY, '#extensionsMenuButton');
        }
        maxSlot = -1;
        for (const k in map) if (map[k] > maxSlot) maxSlot = map[k];
        changed = true;
        continue;
      }
      map[r.key] = ++maxSlot;
      if (!(r.key in nat)) nat[r.key] = map[r.key];
      changed = true;
    }
    if (changed) saveSettings();
    return map;
  }

  // 这部分是干嘛用的？slot*2+1是什么？
  function applyOrder(group, records) {
    const map = ensureSlots(group, records);
    const hasPseudoHeaders = supportsPseudoSubgroups(group);
    const useDoubleStride = hasPseudoHeaders || group.id === 'sendForm';
    const unitSlot = new Map();
    forEachElUnit(records, (el, unit, r, idx) => {
      const slot = map[r.key];
      if (slot === undefined) return;
      const offset = (r.elOffsets && r.elOffsets[idx]) || 0;
      const displaySlot = useDoubleStride ? (hasPseudoHeaders ? slot * 2 + 1 : slot * 2 + offset) : slot;
      if (unit && (!unitSlot.has(unit) || displaySlot < unitSlot.get(unit))) unitSlot.set(unit, displaySlot);
      if (el && el !== unit && !r.rowUnitOnly) ManagedDom.style(el, 'order', String(displaySlot));
    });
    unitSlot.forEach((slot, unit) => { if (unit) ManagedDom.style(unit, 'order', String(slot)); });
  }

  function isRecordEffectivelyHidden(group, record) {
    if (settings.hidden[record.key]) return true;
    if (!supportsPseudoSubgroups(group)) return false;
    const subgroup = Subgroups.getForKey(group.id, record.key);
    return !!(subgroup && subgroup.collapsed);
  }

  function applyHides(group, records) {
    const byUnit = new Map();
    forEachElUnit(records, (el, unit, r) => {
      if (!r.rowUnitOnly || !unit) {
        ManagedDom.toggle(el, 'mc3-hidden', isRecordEffectivelyHidden(group, r));
      }
      if (unit) {
        if (!byUnit.has(unit)) byUnit.set(unit, []);
        byUnit.get(unit).push(r);
      }
    });
    byUnit.forEach((recs, unit) => {
      const allHidden = recs.every((r) => isRecordEffectivelyHidden(group, r));
      ManagedDom.toggle(unit, 'mc3-hidden', allHidden);
    });
  }

  // 通用多栏搬运函数
  function applyColumns(group, records) {
    if (!group || !group.containers || group.containers.length < 2) return;
    const col0 = doc.querySelector(group.containers[0]);
    const col1 = doc.querySelector(group.containers[1]);
    if (!col0 || !col1) return;

    const isExt = group.id === 'extensionsSettings';
    const single = isExt && settings.columnMode === 'single';

    // extensionsSettings 元素分栏遵循其所属子分组
    const keyToSgCol = {};
    if (isExt) {
      for (const sg of Subgroups.list('extensionsSettings')) {
        const sgCol = sg.column !== undefined ? sg.column : 0;
        for (const mk of sg.memberKeys) keyToSgCol[mk] = sgCol;
      }
    }

    let moved = false;
    for (const r of records) {
      if (r.column === undefined || isProtected(r.el) || isProtected(r.unit)) continue;
      if (settings.nativeColumn[r.key] === undefined) settings.nativeColumn[r.key] = r.column; 
      let target;
      if (keyToSgCol[r.key] !== undefined) {
        target = single ? 0 : keyToSgCol[r.key]; 
      } else {
        target = single ? 0 : (settings.column[r.key] !== undefined ? settings.column[r.key] : r.column);
      }
      const tc = target === 1 ? col1 : col0;
      const unitsToMove = (r.units && r.units.length) ? r.units : (r.unit ? [r.unit] : (r.el ? [r.el] : []));
      for (const un of unitsToMove) {
        if (un && un.parentNode !== tc) moved = ManagedDom.move(un, tc) || moved;
      }
    }
    if (isExt) {
      ManagedDom.style(col1, 'display', single ? 'none' : '');
    }
    if (moved) win.setTimeout(() => { suppressObserver = false; }, 0);
  }

  // 转换至单栏时把全部 extensionsSettings 归属左栏
  function setColumnMode(mode) {
    if (mode === 'single') {
      const recs = scanGroup(getGroup('extensionsSettings'));
      for (const r of recs) settings.column[r.key] = 0;
      for (const sg of Subgroups.list('extensionsSettings')) sg.column = 0;
    }
    settings.columnMode = mode;
    saveSettings();
    applyAll();
  }

  function clearPseudoSubgroups(group) {
    if (!supportsPseudoSubgroups(group)) return;
    for (const containerSel of group.containers) {
      const container = doc.querySelector(containerSel);
      if (!container) continue;
      for (const h of container.querySelectorAll('.mc3-native-subgroup-header[data-gid="' + group.id + '"]')) h.remove();
      for (const s of container.querySelectorAll('.mc3-subgroup-sep')) s.remove();
    }
  }

  function toggleNativeSubgroup(header) {
    const subgroup = Subgroups.getById(header.getAttribute('data-gid'), header.getAttribute('data-sgid'));
    if (!subgroup) return;
    subgroup.collapsed = !subgroup.collapsed;
    saveSettings();
    applyAll();
    const overlay = doc.getElementById('mc3-overlay');
    if (overlay && win.getComputedStyle(overlay).display !== 'none') renderPopup();
  }

  // 用隐藏/显示伪装抽屉的收起/展开，保持扁平结构而不做嵌套
  // 扩展面板的标题与成员共同跟随子分组栏位；不包裹也不改动成员的原生抽屉结构。
  function applyPseudoSubgroups(group, records) {
    if (!supportsPseudoSubgroups(group)) return;
    const defaultContainer = doc.querySelector(group.containers[0]);
    if (!defaultContainer || isProtected(defaultContainer)) return;
    // 清理原生分隔线
    for (const containerSel of group.containers) {
      const c = doc.querySelector(containerSel);
      if (c) for (const s of c.querySelectorAll('.mc3-subgroup-sep')) s.remove();
    }
    const sgList = Subgroups.list(group.id);
    const map = settings.order[group.id] || {};
    const byKey = {};
    for (const r of records) byKey[r.key] = r;
    const desiredIds = {};

    for (const sg of sgList) {
      const present = sg.memberKeys.filter((key) => !!byKey[key]);
      if (!present.length) continue;
      present.sort((a, b) => (map[a] || 0) - (map[b] || 0));

      let targetContainer = defaultContainer;
      if (group.id === 'extensionsSettings') {
        const targetColumn = settings.columnMode === 'single' ? 0 : (sg.column === 1 ? 1 : 0);
        targetContainer = doc.querySelector(group.containers[targetColumn]);
        if (!targetContainer || isProtected(targetContainer)) continue;
      }

      const headerId = 'mc3-native-subgroup-' + group.id + '-' + sg.id;
      desiredIds[headerId] = true;
      let header = doc.getElementById(headerId);
      if (!header) {
        header = doc.createElement('button');
        header.type = 'button';
        header.id = headerId;
        header.className = 'mc3-native-subgroup-header';
        header.setAttribute('data-action', 'toggle-native-subgroup');
        header.setAttribute('data-gid', group.id);
        header.setAttribute('data-sgid', sg.id);
        header.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          toggleNativeSubgroup(e.currentTarget);
        });
      }
      const headerHtml = '<span class="mc3-native-subgroup-arrow" aria-hidden="true">' + (sg.collapsed ? '▶' : '▼') + '</span>' +
        '<span class="mc3-native-subgroup-name">' + escHtml(sg.name) + '</span>';
      if (header.innerHTML !== headerHtml) header.innerHTML = headerHtml;
      const expanded = sg.collapsed ? 'false' : 'true';
      if (header.getAttribute('aria-expanded') !== expanded) header.setAttribute('aria-expanded', expanded);
      if (header.parentNode !== targetContainer) targetContainer.appendChild(header);
      header.style.order = String((map[present[0]] || 0) * 2);
    }

    // 清理不再需要的标题按钮
    // 上面这行是ai写的，不需要的标题按钮到底指哪些？
    for (const containerSel of group.containers) {
      const container = doc.querySelector(containerSel);
      if (!container) continue;
      for (const ex of container.querySelectorAll('.mc3-native-subgroup-header[data-gid="' + group.id + '"]')) {
        if (!desiredIds[ex.id]) ex.remove();
      }
    }
  }

  function applyCustomCssPosition() {
    const cssBlock = doc.querySelector('#CustomCSS-block');
    if (!cssBlock || isProtected(cssBlock)) return;
    if (!isGroupEnabled('userSettings')) { ManagedDom.restore(cssBlock); return; }
    if (settings.isolateCustomCss) {
      const charBlock = doc.querySelector('div[name="CharacterHandlingToggles"]');
      if (charBlock && charBlock.parentNode && cssBlock.nextElementSibling !== charBlock) {
        suppressObserver = true;
        ManagedDom.move(cssBlock, charBlock.parentNode, charBlock);
        win.setTimeout(() => { suppressObserver = false; }, 0);
      }
    } else {
      const miscBlock = doc.querySelector('div[name="MiscellaneousToggles"]');
      if (miscBlock && miscBlock.parentNode && cssBlock.previousElementSibling !== miscBlock) {
        suppressObserver = true;
        ManagedDom.move(cssBlock, miscBlock.parentNode, miscBlock.nextSibling);
        win.setTimeout(() => { suppressObserver = false; }, 0);
      }
    }
  }

  function applyUserSettingsDrawers() {
    applyCustomCssPosition();
    if (!isGroupEnabled('userSettings')) {
      clearUserSettingsDrawers();
      return;
    }
    if (!settings.userDrawerCollapsed) settings.userDrawerCollapsed = {};
    for (const definition of getUserSettingsGroups()) {
      const key = getUserDrawerKey(definition);
      if (settings.userDrawerCollapsed[key] === undefined) settings.userDrawerCollapsed[key] = true;
      const collapsed = !!settings.userDrawerCollapsed[key];
      const header = doc.querySelector(definition.drawerHeader);
      const blocked = isProtected(header) || definition.drawerTargets.some((sel) => Array.from(doc.querySelectorAll(sel)).some(isProtected));
      if (blocked) { clearUserDrawerDefinition(definition); continue; }

      if (header) {
        ManagedDom.toggle(header, 'mc3-user-drawer-header', true);
        const expanded = collapsed ? 'false' : 'true';
        ManagedDom.attr(header, 'aria-expanded', expanded);
        const arrowText = collapsed ? '▶' : '▼';
        const arrowLabel = (collapsed ? '展开' : '收起') + definition.label;
        let arrow = header.querySelector(':scope > .mc3-user-drawer-arrow');
        if (!arrow) {
          arrow = doc.createElement('button');
          arrow.type = 'button';
          arrow.className = 'mc3-user-drawer-arrow';
          arrow.title = '折叠或展开' + definition.label;
          header.insertBefore(arrow, header.firstChild);
        }
        if (arrow.textContent !== arrowText) arrow.textContent = arrowText;
        if (arrow.getAttribute('aria-label') !== arrowLabel) arrow.setAttribute('aria-label', arrowLabel);

        if (!header.__mc3UserDrawerHandler) {
          header.__mc3UserDrawerHandler = (e) => {
            const interactive = e.target.closest('button,input,select,textarea,a,label,.menu_button,.right_menu_button,.editor_maximize');
            if (interactive && !interactive.classList.contains('mc3-user-drawer-arrow')) return;
            e.preventDefault();
            const currentHeader = e.currentTarget;
            const currentKey = currentHeader.__mc3UserDrawerKey;
            settings.userDrawerCollapsed[currentKey] = !settings.userDrawerCollapsed[currentKey];
            saveSettings();
            applyUserSettingsDrawers();
          };
          header.addEventListener('click', header.__mc3UserDrawerHandler);
        }
        header.__mc3UserDrawerKey = key;
      }

      for (const targetSel of definition.drawerTargets) {
        for (const el of doc.querySelectorAll(targetSel)) ManagedDom.toggle(el, 'mc3-user-drawer-collapsed', collapsed);
      }
    }
  }

  function clearUserDrawerDefinition(definition) {
    const header = doc.querySelector(definition.drawerHeader);
    if (header) {
      if (header.__mc3UserDrawerHandler) header.removeEventListener('click', header.__mc3UserDrawerHandler);
      delete header.__mc3UserDrawerHandler;
      delete header.__mc3UserDrawerKey;
      for (const arrow of header.querySelectorAll(':scope > .mc3-user-drawer-arrow')) arrow.remove();
      ManagedDom.restoreClass(header, 'mc3-user-drawer-header');
      ManagedDom.restoreAttr(header, 'aria-expanded');
    }
    for (const sel of definition.drawerTargets) {
      for (const el of doc.querySelectorAll(sel)) ManagedDom.restoreClass(el, 'mc3-user-drawer-collapsed');
    }
  }

  function clearUserSettingsDrawers() {
    applyCustomCssPosition();
    for (const definition of getUserSettingsGroups()) clearUserDrawerDefinition(definition);
  }

  // function collectMesMatches(container, rec, hint, extra) {
  //   const matched = [];
  //   for (const fb of container.querySelectorAll(rec.selector)) {
  //     if (fb !== hint && fb !== extra && !isSelf(fb)) matched.push(fb);
  //   }
  //   return matched;
  // }

  // 下方部分和上面注释掉的内容不同的点在于，下面的限制精简器本身只操作mes_button和深一层的extraMesButtons的内容，避免误杀由其他插件引入，且点了会有弹窗的元素
  // 如果效果不对再换回上面的

  function collectMesMatches(container, rec, hint, extra) {
  const matched = [];
  for (const fb of container.querySelectorAll(rec.selector)) {
    if (fb === hint || fb === extra || isSelf(fb) || isProtected(fb)) continue;
    if (fb.parentNode !== container && fb.parentNode !== extra) continue;
    matched.push(fb);
  }
  return matched;
}

  function syncMesButtons(records, restore) {
    const group = getGroup('mesButtons');
    const map = (!restore && group) ? ensureSlots(group, records) : (settings.order['mesButtons'] || {});
    const containers = doc.querySelectorAll(MES_CONTAINER_SEL);
    if (!containers.length) return;
    const seenContainers = new Set();
    let moved = false;

    for (const container of containers) {
      if (seenContainers.has(container) || isSelf(container) || isExcluded(container)) continue;
      seenContainers.add(container);

      const hint = container.querySelector('.extraMesButtonsHint');
      const extra = container.querySelector('.extraMesButtons');
      if (!restore && (!hint || !extra)) continue;

      if (restore) {
        if (hint) { ManagedDom.style(hint, 'order', ''); ManagedDom.toggle(hint, 'mc3-hidden', false); }
        if (extra) ManagedDom.style(extra, 'order', '');
      } else {
        ManagedDom.style(hint, 'order', '-2');
        ManagedDom.style(extra, 'order', '-1');
        if (hint.parentNode === container && container.firstChild !== hint) {
          moved = ManagedDom.move(hint, container, container.firstChild) || moved;
        }
        if (extra.parentNode === container && hint.nextSibling !== extra) {
          moved = ManagedDom.move(extra, container, hint.nextSibling) || moved;
        }
      }

      let visibleExtraChildrenCount = extra ? Array.from(extra.children).filter((el) => isProtected(el) && isOwnVisible(el)).length : 0;

      for (const rec of records) {
        const matchedBtns = collectMesMatches(container, rec, hint, extra);
        if (!matchedBtns.length) continue;

        const isHidden = restore ? false : !!settings.hidden[rec.key];
        const slot = map[rec.key];
        const targetCol = restore
          ? (settings.nativeColumn[rec.key] !== undefined ? settings.nativeColumn[rec.key] : rec.nativeColumn)
          : (settings.column[rec.key] !== undefined ? settings.column[rec.key] : rec.nativeColumn);

        if (targetCol === 0) {
          let mainBtn = (extra && matchedBtns.find((b) => b.parentNode === extra)) || matchedBtns[0];
          if (extra && mainBtn.parentNode !== extra) { moved = ManagedDom.move(mainBtn, extra) || moved; }
          ManagedDom.toggle(mainBtn, 'mc3-hidden', isHidden);
          ManagedDom.style(mainBtn, 'order', restore ? '' : (slot !== undefined ? String(slot) : ''));
          if (!isHidden && mainBtn.style.display !== 'none') visibleExtraChildrenCount++;
          for (const b of matchedBtns) {
            if (b !== mainBtn) { suppressObserver = true; b.remove(); moved = true; }
          }
        } else {
          let mainBtn = matchedBtns.find((b) => b.parentNode === container) || matchedBtns[0];
          if (mainBtn.parentNode !== container) { moved = ManagedDom.move(mainBtn, container) || moved; }
          if (!restore) ManagedDom.state(mainBtn).mesSelector = rec.selector;
          ManagedDom.toggle(mainBtn, 'mc3-hidden', false);
          ManagedDom.style(mainBtn, 'order', restore ? '' : (slot !== undefined ? String(slot) : ''));
          for (const b of matchedBtns) {
            if (b === mainBtn) continue;
            if (b.parentNode === extra) {
              if (restore) { suppressObserver = true; b.remove(); moved = true; }
            } else {
              suppressObserver = true; b.remove(); moved = true;
            }
          }
        }
      }

      if (!restore && !extra.classList.contains('visible')) {
        ManagedDom.toggle(hint, 'mc3-hidden', visibleExtraChildrenCount === 0);
      }
    }

    if (!restore) buildMesSuppressCSS(records);
    else { const s = doc.getElementById('mc3-mes-suppress'); if (s) s.textContent = ''; }
    if (moved) win.setTimeout(() => { suppressObserver = false; }, 0);
  }

  const applyMesButtons = (records) => syncMesButtons(records, false);
  const clearMesButtons = (records) => syncMesButtons(records, true);

  // 默认隐藏的垃圾
  function applyAlwaysHidden(on) {
    ALWAYS_HIDDEN.forEach((sel, index) => {
      const enabled = on && isGroupEnabled(index === 0 ? 'presetSettings' : 'extensionsSettings');
      for (const el of doc.querySelectorAll(sel)) {
        if (enabled) ManagedDom.toggle(el, 'mc3-hidden', true);
        else ManagedDom.restoreClass(el, 'mc3-hidden');
      }
    });
  }

  // 移除左下菜单/魔棒的原生分隔线
  function applySeparatorHides(on) {
    SEPARATOR_SELECTORS.forEach((sel, index) => {
      const enabled = on && isGroupEnabled(index === 0 ? 'options' : 'extensionsMenu');
      for (const hr of doc.querySelectorAll(sel)) {
        if (enabled) ManagedDom.toggle(hr, 'mc3-hidden', true);
        else ManagedDom.restoreClass(hr, 'mc3-hidden');
      }
    });
  }

  // 自定义 Selector 显隐应用
  function applyCustomSelectors(on) {
    for (const item of settings.customSelectors || []) {
      if (!isValidCssSelector(item.selector)) continue;
      try {
        const hidden = on && !!settings.hidden[item.id];
        for (const el of doc.querySelectorAll(item.selector)) {
          if (isSelf(el) || isProtected(el) || el.closest('#mc3-overlay') || el.closest('#mc3-popup')) continue;
          if (!on || isRegionDisabled(el) || containsDisabledRegion(el)) ManagedDom.restoreClass(el, 'mc3-hidden');
          else ManagedDom.toggle(el, 'mc3-hidden', hidden);
        }
      } catch (_) {}
    }
  }

  function syncQrInputFocus(bar, focus) {
    const inputFocused = focus?.id === 'send_textarea' && bar.closest('#send_form')?.contains(focus);
    bar.classList.toggle('mc3-qr-input-active', !!inputFocused || bar.contains(focus));
  }

  function onQrFocusChange(event) {
    const bar = doc.querySelector('#qr--bar.mc3-qr-follow-input');
    if (bar) syncQrInputFocus(bar, event.type === 'focusout' ? event.relatedTarget : event.target);
  }

  function toggleQrPanelCollapsed(e) {
    e.preventDefault();
    e.stopPropagation();
    settings.qrPanelCollapsed = !settings.qrPanelCollapsed;
    saveSettings();
    applyAll();
  }

  function ensureQrBarToggleBtn(bar, toggleBtn) {
    if (!toggleBtn) {
      toggleBtn = doc.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.id = QR_TOGGLE_BTN_ID;
      toggleBtn.className = 'mc3-qr-toggle-btn mc3-qr-toggle-bar';
      toggleBtn.dataset.qrMode = 'barArrow';
      toggleBtn.setAttribute('aria-controls', 'qr--bar');
      toggleBtn.addEventListener('click', toggleQrPanelCollapsed);
      if (isExcluded(toggleBtn)) return null;
    }
    if (toggleBtn.parentNode !== bar) {
      suppressObserver = true;
      bar.insertBefore(toggleBtn, bar.firstChild);
      win.setTimeout(() => { suppressObserver = false; }, 0);
    }
    return toggleBtn;
  }

  function ensureQrInputToggleBtn(toggleBtn) {
    const leftForm = doc.querySelector('#leftSendForm');
    const preferRight = isGroupEnabled('sendForm') && settings.column[QR_TOGGLE_BTN_KEY] === 1;
    const hostForm = doc.querySelector(preferRight ? '#rightSendForm' : '#leftSendForm');
    if (!hostForm || isExcluded(hostForm)) return null;

    if (!toggleBtn) {
      toggleBtn = doc.createElement('div');
      toggleBtn.id = QR_TOGGLE_BTN_ID;
      toggleBtn.className = 'fa-solid interactable mc3-qr-toggle-btn mc3-qr-toggle-input';
      toggleBtn.dataset.qrMode = 'inputArrow';
      toggleBtn.setAttribute('role', 'button');
      toggleBtn.tabIndex = 0;
      toggleBtn.setAttribute('aria-controls', 'qr--bar');
      toggleBtn.addEventListener('click', toggleQrPanelCollapsed);
      toggleBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') toggleQrPanelCollapsed(e);
      });
      if (isExcluded(toggleBtn)) return null;
      if (settings.nativeColumn[QR_TOGGLE_BTN_KEY] === undefined) {
        settings.nativeColumn[QR_TOGGLE_BTN_KEY] = 0;
      }
      const initialParent = (leftForm && !isExcluded(leftForm)) ? leftForm : hostForm;
      const wandBtn = initialParent.querySelector('#extensionsMenuButton');
      suppressObserver = true;
      if (wandBtn && wandBtn.parentNode === initialParent) {
        initialParent.insertBefore(toggleBtn, wandBtn.nextSibling);
      } else {
        initialParent.appendChild(toggleBtn);
      }
      win.setTimeout(() => { suppressObserver = false; }, 0);
    } else if (!isGroupEnabled('sendForm') && leftForm && !isExcluded(leftForm)) {
      const wandBtn = leftForm.querySelector('#extensionsMenuButton');
      if (wandBtn && wandBtn.parentNode === leftForm) {
        if (toggleBtn.parentNode !== leftForm || toggleBtn.previousElementSibling !== wandBtn) {
          suppressObserver = true;
          leftForm.insertBefore(toggleBtn, wandBtn.nextSibling);
          win.setTimeout(() => { suppressObserver = false; }, 0);
        }
      } else if (toggleBtn.parentNode !== leftForm) {
        suppressObserver = true;
        leftForm.appendChild(toggleBtn);
        win.setTimeout(() => { suppressObserver = false; }, 0);
      }
    }
    return toggleBtn;
  }

  // QR栏与可选展开方式
  function applyQrPanelFold() {
    const bar = doc.querySelector('#qr--bar');
    let toggleBtn = doc.getElementById(QR_TOGGLE_BTN_ID);
    const removeToggleBtn = () => {
      if (!toggleBtn) return;
      ManagedDom.elements.delete(toggleBtn);
      suppressObserver = true;
      toggleBtn.remove();
      win.setTimeout(() => { suppressObserver = false; }, 0);
      toggleBtn = null;
    };
    if (!bar) {
      removeToggleBtn();
      return;
    }

    const clearFold = () => {
      removeToggleBtn();
      ManagedDom.restoreClass(bar, 'mc3-qr-bar-collapsed');
      ManagedDom.restoreClass(bar, 'mc3-qr-bar-inline');
      for (const ch of bar.children) ManagedDom.restoreClass(ch, 'mc3-qr-content-collapsed');
    };

    const mode = settings.qrDisplayMode || 'inputArrow';
    const protectedBar = isProtected(bar);
    const qrEnabled = isGroupEnabled('qrPanel');
    const followInput = !!(qrEnabled && mode === 'focusInput' && !protectedBar
      && bar.closest('#send_form')?.querySelector('#send_textarea'));
    bar.classList.toggle('mc3-qr-follow-input', followInput);
    if (followInput) syncQrInputFocus(bar, doc.activeElement);
    else bar.classList.remove('mc3-qr-input-active');
    if (mode === 'focusInput' || !qrEnabled || protectedBar) { clearFold(); return; }

    if (toggleBtn && toggleBtn.dataset.qrMode !== mode) removeToggleBtn();

    const contents = [];
    const collectVisibleQrItems = (node) => {
      if (!node || node.id === QR_TOGGLE_BTN_ID || node.id === 'qr--popoutTrigger') return;
      if (node.classList.contains('mc3-hidden')) return;
      if (node.classList.contains('qr--buttons')) {
        for (const sub of node.children) collectVisibleQrItems(sub);
        return;
      }
      contents.push(node);
    };
    for (const ch of bar.children) collectVisibleQrItems(ch);
    if (contents.length === 0) { clearFold(); return; }

    toggleBtn = mode === 'barArrow'
      ? ensureQrBarToggleBtn(bar, toggleBtn)
      : ensureQrInputToggleBtn(toggleBtn);
    if (!toggleBtn || isExcluded(toggleBtn)) { clearFold(); return; }

    const isCollapsed = !!settings.qrPanelCollapsed;
    const expanded = isCollapsed ? 'false' : 'true';
    const titleText = isCollapsed ? '展开QR面板 (' + contents.length + '个条目)' : '折叠QR面板';

    if (mode === 'barArrow') {
      const arrowHtml = '<span class="mc3-qr-arrow">' + (isCollapsed ? '▲' : '▼') + '</span>';
      if (toggleBtn.innerHTML !== arrowHtml) toggleBtn.innerHTML = arrowHtml;
      ManagedDom.toggle(bar, 'mc3-qr-bar-inline', true);
    } else {
      toggleBtn.classList.toggle('fa-chevron-up', isCollapsed);
      toggleBtn.classList.toggle('fa-chevron-down', !isCollapsed);
      ManagedDom.restoreClass(bar, 'mc3-qr-bar-inline');
    }
    if (toggleBtn.getAttribute('aria-expanded') !== expanded) toggleBtn.setAttribute('aria-expanded', expanded);
    if (toggleBtn.title !== titleText) toggleBtn.title = titleText;

    ManagedDom.toggle(bar, 'mc3-qr-bar-collapsed', isCollapsed);
    for (const child of bar.children) {
      if (child.id === QR_TOGGLE_BTN_ID || child.id === 'qr--popoutTrigger') continue;
      ManagedDom.toggle(child, 'mc3-qr-content-collapsed', isCollapsed);
    }
  }

  function applyGroup(group, records) {
    if (group.customApply) { applyMesButtons(records); return; }
    if (group.supportsColumns) applyColumns(group, records); 
    if (!group.curated) applyOrder(group, records);   
    applyHides(group, records);                       
    applyPseudoSubgroups(group, records);             
    if (group.hasUserDrawers) applyUserSettingsDrawers();
  }

  function clearGroup(group, records) {
    forEachElUnit(records, (el, unit) => {
      ManagedDom.restore(el);
      if (unit) ManagedDom.restore(unit);
    });
    if (group.customApply) {
      const style = doc.getElementById('mc3-mes-suppress');
      if (style) style.textContent = '';
    }
    if (group.hasUserDrawers) clearUserSettingsDrawers();
  }

  function applyAll() {
    syncExclusionObserver();
    ManagedDom.releaseExcluded();
    ManagedDom.releaseDisabled();
    ensureContainersObserved();
    injectStyle();
    setupLaunchers(); 
    applyAlwaysHidden(settings.enabled);
    applySeparatorHides(settings.enabled);
    applyCustomSelectors(isGroupEnabled('customSelectors'));
    const all = {};
    for (const group of GROUPS) {
      if (group.id === 'sendForm') applyQrPanelFold();
      const recs = scanOneGroup(group);
      all[group.id] = recs;
      if (isGroupEnabled(group.id)) applyGroup(group, recs);
      else { clearGroup(group, recs); clearPseudoSubgroups(group); }
    }
    if (win.__mc3) win.__mc3.records = all;
    return all;
  }

  // ─── §7  OBSERVER ────────────────────────────────────────────────────────────

  let exclusionObs = null;

  function syncExclusionObserver() {
    if (!ExcludedSelectors.selector()) {
      if (exclusionObs) exclusionObs.disconnect();
      exclusionObs = null;
      return;
    }
    if (exclusionObs) return;
    exclusionObs = new win.MutationObserver((mutations) => {
      if (suppressObserver) return;
      for (const mutation of mutations) {
        const target = mutation.target;
        if (target.closest && target.closest('[id^="mc3-"]')) continue;
        if (mutation.type === 'childList') {
          const nodes = Array.from(mutation.addedNodes).concat(Array.from(mutation.removedNodes));
          const nativeChange = nodes.some((node) => node.nodeType !== 1 ||
            (!isSelf(node) && !(node.id || '').startsWith(OWN_PREFIX) && !Array.from(node.classList).some((c) => c.startsWith(OWN_PREFIX))));
          if (nativeChange) { scheduleApply(); return; }
          continue;
        }
        const name = mutation.attributeName;
        const value = target.getAttribute(name);
        if (value === mutation.oldValue) continue;
        if (name === 'class') {
          const nativeClasses = (text) => (text || '').split(/\s+/).filter((c) => c && !c.startsWith(OWN_PREFIX)).sort().join(' ');
          if (nativeClasses(value) === nativeClasses(mutation.oldValue)) continue;
        } else if (name === 'style') {
          const oldStyle = doc.createElement('div').style;
          oldStyle.cssText = mutation.oldValue || '';
          const state = ManagedDom.elements.get(target);
          const properties = new Set(Array.from(oldStyle).concat(Array.from(target.style)));
          const nativeChange = Array.from(properties).some((property) => {
            if (oldStyle.getPropertyValue(property) === target.style.getPropertyValue(property) && oldStyle.getPropertyPriority(property) === target.style.getPropertyPriority(property)) return false;
            const managed = state && state.styles[property];
            return !managed || target.style.getPropertyValue(property) !== managed.last.value || target.style.getPropertyPriority(property) !== managed.last.priority;
          });
          if (!nativeChange) continue;
        } else {
          const state = ManagedDom.elements.get(target);
          if (state && state.attrs[name] && state.attrs[name].last === value) continue;
        }
        scheduleApply();
        return;
      }
    });
    exclusionObs.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeOldValue: true });
  }

  let mainObs = null;
  const observedContainers = new Set();
  let cdObs = null;
  let cdActive = true;

  function ensureContainersObserved() {
    if (!mainObs) return;
    for (const g of GROUPS) {
      const conts = (g.containers || []).concat(g.observe || []);
      for (const sel of conts) {
        const el = doc.querySelector(sel);
        if (el && !observedContainers.has(el)) {
          observedContainers.add(el);
          mainObs.observe(el, { childList: true, subtree: true });
          if (cdActive && cdObs) cdObs.observe(el, { characterData: true, subtree: true });
        }
      }
    }
  }

  function scheduleApply() {
    ensureContainersObserved();
    if (applyTimer) win.clearTimeout(applyTimer);
    applyTimer = win.setTimeout(() => {
      applyTimer = null;
      if (!suppressObserver) applyAll();
    }, 300);
  }

  function setupObserver() {
    mainObs = new win.MutationObserver((muts) => {
      if (suppressObserver) return;
      for (const m of muts) {
        if (m.addedNodes.length || m.removedNodes.length) { scheduleApply(); return; }
      }
    });

    // 此部分用于捕获vue组件先插入占位符再注入文字的情况
    cdObs = new win.MutationObserver(() => { if (!suppressObserver) scheduleApply(); });
    win.setTimeout(() => {
      cdActive = false;
      if (cdObs) { cdObs.disconnect(); cdObs = null; }
    }, 20000);

    ensureContainersObserved();

    const bodyObs = new win.MutationObserver((muts) => {
      if (suppressObserver) return;
      for (const m of muts) {
        if (m.addedNodes.length || m.removedNodes.length) {
          ensureContainersObserved();
          scheduleApply();
          return;
        }
      }
    });
    if (doc.body) {
      bodyObs.observe(doc.body, { childList: true });
    } else if (doc.documentElement) {
      bodyObs.observe(doc.documentElement, { childList: true });
    }

    // 适配TT2.3.0水合，在触发水合时应用重排序
    const extBlock = doc.getElementById('rm_extensions_block');
    if (extBlock) {
      const drawerObs = new win.MutationObserver(() => {
        if (extBlock.classList.contains('openDrawer')) {
          ensureContainersObserved();
          scheduleApply();
        }
      });
      drawerObs.observe(extBlock, { attributes: true, attributeFilter: ['class'] });
    }

    // 适应tt重写的魔棒菜单的关闭事件监听的策略，在父文档提前处理自己的分组标题
    doc.addEventListener('click', (e) => {
      if (e.target && e.target.closest) {
        if (settings.wandSubgroupClickFixEnabled && isGroupEnabled('extensionsMenu')) {
          const header = e.target.closest('#extensionsMenu button.mc3-native-subgroup-header[data-action="toggle-native-subgroup"][data-gid="extensionsMenu"]');
          if (header && !isProtected(header.closest('#extensionsMenu')) && Subgroups.getById('extensionsMenu', header.getAttribute('data-sgid'))) {
            e.preventDefault();
            e.stopPropagation();
            toggleNativeSubgroup(header);
            return;
          }
        }
        if (e.target.closest('.extraMesButtonsHint')) {
          ensureContainersObserved();
          applyAll();
        } else if (e.target.closest('#extensionsMenuButton, #options_button, #extensions-settings-button')) {
          ensureContainersObserved();
          scheduleApply();
        }
      }
    }, { capture: true, passive: false });

    try {
      const ctx = getCtx();
      const evSource = (ctx && ctx.eventSource) || win.eventSource;
      const event_types = (ctx && (ctx.eventTypes || ctx.event_types)) || win.event_types;
      if (evSource && event_types) {
        if (event_types.CHAT_CHANGED) {
          evSource.on(event_types.CHAT_CHANGED, () => {
            scheduleApply();
            [350, 700, 1200].forEach((d) => {
              win.setTimeout(() => { ensureContainersObserved(); applyAll(); }, d);
            });
          });
        }
        if (event_types.APP_READY) evSource.on(event_types.APP_READY, () => {
          const eb = doc.getElementById('rm_extensions_block');
          if (eb && eb.classList.contains('openDrawer')) {
            ensureExtensionsHydrated();
          }
          ensureContainersObserved();
          scheduleApply();
        });
        if (event_types.EXTENSIONS_FIRST_LOAD) evSource.on(event_types.EXTENSIONS_FIRST_LOAD, () => {
          const eb = doc.getElementById('rm_extensions_block');
          if (eb && eb.classList.contains('openDrawer')) {
            ensureExtensionsHydrated();
          }
          ensureContainersObserved();
          scheduleApply();
        });

        const onFloorRendered = () => {
          scheduleApply();
          win.setTimeout(() => { ensureContainersObserved(); applyAll(); }, 200);
          win.setTimeout(() => { ensureContainersObserved(); applyAll(); }, 500);
        };
        if (event_types.CHARACTER_MESSAGE_RENDERED) evSource.on(event_types.CHARACTER_MESSAGE_RENDERED, onFloorRendered);
        if (event_types.USER_MESSAGE_RENDERED) evSource.on(event_types.USER_MESSAGE_RENDERED, onFloorRendered);
        if (event_types.MESSAGE_SWIPED) evSource.on(event_types.MESSAGE_SWIPED, onFloorRendered);
        if (event_types.MESSAGE_UPDATED) evSource.on(event_types.MESSAGE_UPDATED, onFloorRendered);
        if (event_types.MESSAGE_EDITED) evSource.on(event_types.MESSAGE_EDITED, onFloorRendered);
      }
    } catch (e) {}
  }

  // ─── §8  REORDER ENGINE ──────────────────────────────────────────────────────

  function commitReorder(groupId, orderedKeys) {
    const map = settings.order[groupId] || (settings.order[groupId] = {});
    const sgList = Subgroups.list(groupId);

    const keyToSg = {};
    const sgMembers = {}; 
    for (const sg of sgList) {
      sgMembers[sg.id] = sg.memberKeys.slice();
      for (const mk of sg.memberKeys) keyToSg[mk] = sg.id;
    }

    const newMap = {};
    let slot = 0;
    const processedSg = {};
    const present = {};

    for (const key of orderedKeys) {
      const sgId = keyToSg[key];
      if (sgId && !processedSg[sgId]) {
        const memberSet = {};
        for (const mk of sgMembers[sgId]) memberSet[mk] = 1;
        const members = [];
        const seen = {};
        for (const ok of orderedKeys) {
          if (memberSet[ok] && !seen[ok]) { members.push(ok); seen[ok] = 1; }
        }
        const rest = sgMembers[sgId].filter((k) => !seen[k]).sort((a, b) => (map[a] || 0) - (map[b] || 0));
        const allMembers = members.concat(rest);
        for (const m of allMembers) { newMap[m] = slot++; present[m] = 1; }
        processedSg[sgId] = true;
      } else if (!sgId) {
        newMap[key] = slot++;
        present[key] = 1;
      }
    }

    const absent = Object.keys(map).filter((k) => !present[k]).sort((a, b) => map[a] - map[b]);
    for (const k of absent) newMap[k] = slot++;
    settings.order[groupId] = newMap;
  }

  // 似乎是对子分组位置的排序逻辑
  function insertEmptySubgroupUnits(units, sgList, sgData) {
    const emptyUnits = [];
    for (let i = 0; i < sgList.length; i++) {
      const sg = sgList[i];
      if (sgData[sg.id] && sgData[sg.id].records.length > 0) continue;
      let requested = Number(sg.popupPosition);
      if (!isFinite(requested) || requested < 0) requested = 0;
      emptyUnits.push({ requested: Math.floor(requested), sourceIndex: i, unit: { type: 'subgroup', data: sgData[sg.id] } });
    }
    emptyUnits.sort((a, b) => a.requested - b.requested || a.sourceIndex - b.sourceIndex);

    let previousRequested = -1;
    let samePositionOffset = 0;
    for (const entry of emptyUnits) {
      if (entry.requested === previousRequested) samePositionOffset++;
      else samePositionOffset = 0;
      previousRequested = entry.requested;
      const insertionIndex = Math.min(entry.requested + samePositionOffset, units.length);
      units.splice(insertionIndex, 0, entry.unit);
    }
    return units;
  }

  function persistSubgroupPositions(list, groupId) {
    let position = 0;
    for (const child of list.children) {
      if (!child.classList.contains('mc3-row') && !child.classList.contains('mc3-subgroup')) continue;
      if (child.classList.contains('mc3-subgroup')) {
        const sg = Subgroups.getById(groupId, child.getAttribute('data-sgid'));
        if (sg) sg.popupPosition = position;
      }
      position++;
    }
  }

  function resetAll() {
    for (const item of settings.customSelectors || []) {
      if (isValidCssSelector(item.selector)) {
        try { for (const el of doc.querySelectorAll(item.selector)) ManagedDom.toggle(el, 'mc3-hidden', false); }
        catch (_) {}
      }
    }
    const nativeOrder = settings.nativeOrder || {};
    const nativeColumn = settings.nativeColumn || {};
    const activeTab = settings.activeTab; 
    settings = Store.freshDefaults();
    settings.order = JSON.parse(JSON.stringify(nativeOrder));
    settings.column = Object.assign({}, nativeColumn);
    settings.nativeOrder = JSON.parse(JSON.stringify(nativeOrder));
    settings.nativeColumn = Object.assign({}, nativeColumn);
    if (activeTab) settings.activeTab = activeTab;
    Store.normalize(settings);
    if (win.__mc3) win.__mc3.settings = settings;
    saveSettings(); applyAll(); renderPopup();
  }

  // ─── §9  UI — STYLE ──────────────────────────────────────────────────────────

  const POPUP_CSS =
    '#mc3-overlay{position:fixed;top:0;left:0;width:100vw;height:100vh;width:100dvw;height:100dvh;z-index:99999;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.5);}' +
    // 半透明主题色铺在不透明底色上，避免酒馆内容透进弹窗。
    '#mc3-popup{' +
      '--mc3-popup-tint:var(--SmartThemeBlurTintColor,#1e1e1e);' +
      'display:flex;flex-direction:column;width:min(600px,94vw);max-height:86vh;' +
      'background:#1e1e1e linear-gradient(var(--mc3-popup-tint),var(--mc3-popup-tint));' +
      'color:var(--mc3-font-color,var(--SmartThemeBodyColor,#eee));border:1px solid var(--SmartThemeBorderColor,#555);border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.5);overflow:hidden;' +
    '}' +
    // 主题色完全透明时，按文字明暗选择浅底或深底。
    '@supports (color:oklch(from #eee l c h)){' +
      '#mc3-popup{background-color:oklch(from var(--mc3-font-color,var(--SmartThemeBodyColor,#eee)) clamp(.12,calc((.56 - l) * 100),.97) 0 0 / 1);}' +
    '}' +
    '#mc3-head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--SmartThemeBorderColor,#555);font-weight:bold;}' +
    '#mc3-head .mc3-head-title{display:flex;align-items:center;gap:12px;}' +
    '#mc3-head .mc3-x{cursor:pointer;background:none;border:none;color:inherit;font-size:18px;}' +
    '#mc3-tabs{display:flex;gap:4px;}' +
    '.mc3-tab{cursor:pointer;background:transparent;border:1px solid transparent;color:inherit;opacity:.6;padding:4px 12px;border-radius:6px;font-size:13px;font-weight:normal;transition:all .15s;}' +
    '.mc3-tab:hover{opacity:.9;background:var(--black20a,rgba(255,255,255,.05));}' +
    '.mc3-tab.active{opacity:1;font-weight:bold;background:var(--black30a,rgba(0,0,0,.3));border-color:var(--SmartThemeBorderColor,#555);color:var(--SmartThemeQuoteColor,#3a6);}' +
    '#mc3-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 14px;border-bottom:1px solid var(--SmartThemeBorderColor,#555);}' +
    '#mc3-tools .mc3-tip{opacity:.6;font-size:11px;margin-left:auto;text-align:right;}' +
    '#mc3-body{overflow-y:auto;padding:6px 10px 12px;}' +
    // 设置界面样式
    '.mc3-settings-panel{padding:12px 16px;display:flex;flex-direction:column;gap:12px;}' +
    '.mc3-setting-row{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:var(--black20a,rgba(255,255,255,.02));border:1px solid var(--SmartThemeBorderColor,#444);border-radius:8px;font-size:13px;}' +
    '.mc3-setting-row .mc3-setting-label{font-weight:500;display:flex;align-items:center;gap:8px;cursor:pointer;}' +
    '.mc3-checkbox{width:28px;height:28px;cursor:pointer;accent-color:var(--SmartThemeQuoteColor,#3a6);}' +
    '.mc3-segment-switch{display:flex;background:var(--black30a,rgba(0,0,0,.3));border:1px solid var(--SmartThemeBorderColor,#555);border-radius:6px;padding:2px;gap:2px;}' +
    '.mc3-segment-btn{cursor:pointer;background:transparent;border:none;color:inherit;padding:3px 12px;border-radius:4px;font-size:12px;opacity:.7;transition:all .15s;}' +
    '.mc3-segment-btn.active{background:var(--SmartThemeQuoteColor,#3a6);color:#fff;opacity:1;font-weight:bold;}' +
    '.mc3-danger-btn{cursor:pointer;background:rgba(220,53,69,.15);color:#ff6b6b;border:1px solid rgba(220,53,69,.4);border-radius:6px;padding:6px 14px;font-size:12px;font-weight:bold;transition:all .15s;}' +
    '.mc3-danger-btn:hover{background:rgba(220,53,69,.3);border-color:#dc3545;color:#fff;}' +
    '.mc3-btn{cursor:pointer;background:var(--black30a,rgba(0,0,0,.3));color:inherit;border:1px solid var(--SmartThemeBorderColor,#555);border-radius:6px;padding:5px 12px;font-size:12px;font-weight:500;transition:all .15s;}' +
    '.mc3-btn:hover{background:var(--black50a,rgba(128,128,128,.3));border-color:var(--SmartThemeQuoteColor,#3a6);}' +
    '.mc3-btn:active{transform:scale(.97);}' +
    '.mc3-select-wrap{position:relative;display:inline-flex;align-items:center;min-width:min(176px,58%);max-width:58%;flex-shrink:0;}' +
    '.mc3-select-wrap.mc3-open{z-index:30;}' +
    '.mc3-select{box-sizing:border-box;width:100%;min-height:0;margin:0;display:inline-flex;align-items:center;justify-content:space-between;gap:8px;-webkit-appearance:none;appearance:none;background:var(--black30a,rgba(0,0,0,.3));color:inherit;border:1px solid var(--SmartThemeBorderColor,#555);border-radius:6px;padding:5px 9px 5px 10px;font-size:12px;font-family:inherit;line-height:1.35;box-shadow:none;text-shadow:none;outline:none;cursor:pointer;transition:border-color .15s,background .15s;}' +
    '.mc3-select:hover,.mc3-select:focus-visible,.mc3-select-wrap.mc3-open .mc3-select{border-color:var(--SmartThemeQuoteColor,#3a6);}' +
    '.mc3-select-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;}' +
    '.mc3-select-arrow{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:12px;height:12px;line-height:1;opacity:.75;pointer-events:none;transform:rotate(0deg);transform-origin:center;transition:transform .2s cubic-bezier(.4,0,.2,1),opacity .15s,color .15s;}' +
    '.mc3-select-arrow svg{display:block;width:12px;height:12px;}' +
    '.mc3-select-wrap:hover .mc3-select-arrow,.mc3-select:focus-visible .mc3-select-arrow,.mc3-select-wrap.mc3-open .mc3-select-arrow{opacity:1;color:var(--SmartThemeQuoteColor,#3a6);}' +
    '.mc3-select-wrap.mc3-open .mc3-select-arrow{transform:rotate(180deg);}' +
    '.mc3-select-menu{position:absolute;top:calc(100% + 4px);right:0;min-width:100%;width:max-content;max-width:min(240px,calc(94vw - 48px));z-index:31;padding:4px;box-sizing:border-box;border-radius:8px;border:1px solid var(--SmartThemeBorderColor,#555);background:#1e1e1e linear-gradient(var(--mc3-popup-tint),var(--mc3-popup-tint));color:var(--mc3-font-color,var(--SmartThemeBodyColor,#eee));box-shadow:0 8px 24px rgba(0,0,0,.42);display:flex;flex-direction:column;gap:2px;opacity:0;visibility:hidden;pointer-events:none;transform:translateY(-4px) scale(.98);transform-origin:top right;transition:opacity .16s ease,transform .18s cubic-bezier(.4,0,.2,1),visibility 0s linear .18s;}' +
    '.mc3-select-wrap.mc3-open .mc3-select-menu{opacity:1;visibility:visible;pointer-events:auto;transform:translateY(0) scale(1);transition:opacity .16s ease,transform .18s cubic-bezier(.4,0,.2,1),visibility 0s linear 0s;}' +
    '.mc3-select-wrap.mc3-select-up .mc3-select-menu{top:auto;bottom:calc(100% + 4px);transform:translateY(4px) scale(.98);transform-origin:bottom right;}' +
    '.mc3-select-wrap.mc3-select-up.mc3-open .mc3-select-menu{transform:translateY(0) scale(1);}' +
    '.mc3-select-option{box-sizing:border-box;width:100%;min-height:0;margin:0;padding:6px 10px;border:none;border-radius:5px;-webkit-appearance:none;appearance:none;background:transparent;color:inherit;font-size:12px;font-family:inherit;line-height:1.35;text-align:left;box-shadow:none;text-shadow:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;white-space:nowrap;transition:background .12s,color .12s;}' +
    '.mc3-select-option:hover,.mc3-select-option:focus-visible{background:var(--black30a,rgba(128,128,128,.22));outline:none;}' +
    '.mc3-select-option.active,.mc3-select-option.active:hover{background:var(--SmartThemeQuoteColor,#3a6);color:#fff;font-weight:600;}' +
    '.mc3-select-option-check{font-size:11px;line-height:1;opacity:0;flex-shrink:0;}' +
    '.mc3-select-option.active .mc3-select-option-check{opacity:1;}' +
    '@supports (color:oklch(from #eee l c h)){.mc3-select-menu{background-color:oklch(from var(--mc3-font-color,var(--SmartThemeBodyColor,#eee)) clamp(.12,calc((.56 - l) * 100),.97) 0 0 / 1);}}' +
    '@media (prefers-reduced-motion:reduce){.mc3-select-arrow,.mc3-select-menu{transition:none !important;}}' +
    // RGB 拾色器样式
    '.mc3-color-picker-box{display:flex;flex-direction:column;gap:10px;margin-top:10px;padding:12px;background:var(--black30a,rgba(0,0,0,.25));border:1px solid var(--SmartThemeBorderColor,#444);border-radius:8px;box-sizing:border-box;}' +
    '.mc3-rgb-row{display:flex;align-items:center;gap:10px;}' +
    '.mc3-rgb-badge{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:4px;font-size:11px;font-weight:bold;color:#fff;flex-shrink:0;user-select:none;}' +
    '.mc3-rgb-badge.r{background:#e74c3c;}' +
    '.mc3-rgb-badge.g{background:#2ecc71;}' +
    '.mc3-rgb-badge.b{background:#3498db;}' +
    '.mc3-rgb-slider{flex:1;-webkit-appearance:none;appearance:none;height:8px;border-radius:4px;outline:none;cursor:pointer;margin:0;border:1px solid rgba(255,255,255,.15);}' +
    '.mc3-rgb-slider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:16px;height:16px;border-radius:50%;background:#fff;border:1px solid rgba(0,0,0,.3);cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.5);}' +
    '.mc3-rgb-slider::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:#fff;border:1px solid rgba(0,0,0,.3);cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.5);}' +
    '.mc3-rgb-val{width:32px;text-align:right;font-size:12px;font-family:monospace;font-weight:600;opacity:.85;flex-shrink:0;}' +
    '.mc3-color-preview-row{display:flex;align-items:center;justify-content:space-between;padding-top:6px;border-top:1px solid var(--SmartThemeBorderColor,#444);gap:8px;}' +
    '.mc3-color-preview-left{display:flex;align-items:center;gap:8px;min-width:0;flex:1;}' +
    '.mc3-color-swatch{width:22px;height:22px;border-radius:4px;border:1px solid rgba(255,255,255,.25);box-shadow:0 1px 3px rgba(0,0,0,.3);flex-shrink:0;}' +
    '.mc3-color-preview-text{font-size:12px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
    '.mc3-color-preview-right{display:flex;align-items:center;gap:8px;flex-shrink:0;}' +
    '.mc3-color-code{font-family:monospace;font-size:11px;opacity:.7;}' +
    '.mc3-reset-color-btn{cursor:pointer;background:var(--black30a,rgba(0,0,0,.3));color:inherit;border:1px solid var(--SmartThemeBorderColor,#555);border-radius:4px;padding:2px 8px;font-size:11px;opacity:.8;transition:all .15s;}' +
    '.mc3-reset-color-btn:hover{opacity:1;background:var(--black50a,rgba(128,128,128,.3));}' +
    // 色彩流动小字样式
    '@keyframes mc3-flow-anim{0%{background-position:100% 0;}100%{background-position:0% 0;}}' +
    '.mc3-flow-text{font-size:11px;font-weight:normal;line-height:1.2;background:linear-gradient(90deg,#ff6b6b,#feca57,#48dbfb,#ff9ff3,#54a0ff,#1dd1a1,#ff6b6b,#feca57,#48dbfb,#ff9ff3,#54a0ff,#1dd1a1,#ff6b6b);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;animation:mc3-flow-anim 3.5s linear infinite;display:block;user-select:none;}' +
    // 折叠箭头与动画
    '.mc3-chevron{display:inline-block;transition:transform var(--mc3-dur,.25s) cubic-bezier(.4,0,.2,1);transform:rotate(0deg);line-height:1;font-size:28px;}' +
    // 卡片样式
    '.mc3-card{background:var(--black20a,rgba(255,255,255,.02));border:1px solid var(--SmartThemeBorderColor,#444);border-radius:10px;margin:8px 4px;overflow:hidden;}' +
    '.mc3-card-header{display:flex;align-items:center;gap:6px;padding:8px 10px;background:var(--black30a,rgba(0,0,0,.2));font-weight:bold;font-size:13px;border-bottom:1px solid var(--SmartThemeBorderColor,#444);transition:border-bottom-color var(--mc3-dur,.25s) ease;cursor:pointer;user-select:none;}' +
    '.mc3-card.mc3-collapsed .mc3-card-header{border-bottom-color:transparent;}' +
    '.mc3-card-header small{opacity:.5;font-weight:normal;margin-right:auto;cursor:pointer;}' +
    '.mc3-card-disabled .mc3-card-title{opacity:.5;}' +
    '.mc3-user-options{padding:8px 10px;border-bottom:1px solid var(--SmartThemeBorderColor,#444);}' +
    '.mc3-user-options .mc3-setting-label{min-width:0;flex:1;}' +
    '.mc3-user-options .mc3-checkbox{flex-shrink:0;}' +
    '.mc3-card-collapse,.mc3-subgroup-collapse{cursor:pointer;background:none;border:0;color:inherit;padding:0;line-height:1;opacity:.7;flex-shrink:0;width:18px;height:18px;text-align:center;display:inline-flex;align-items:center;justify-content:center;}' +
    '.mc3-card-collapse:hover,.mc3-subgroup-collapse:hover{opacity:1;}' +
    '.mc3-card-title{opacity:.9;cursor:pointer;}' +
    '.mc3-card-body{display:grid;grid-template-rows:1fr;opacity:1;transition:grid-template-rows var(--mc3-dur,.25s) ease,opacity calc(var(--mc3-dur,.25s) * .8) ease;}' +
    '.mc3-card-body-inner{min-height:0;overflow:hidden;}' +
    '.mc3-card.mc3-collapsed .mc3-card-body{grid-template-rows:0fr;opacity:0;}' +
    '.mc3-card.mc3-collapsed .mc3-card-collapse .mc3-chevron{transform:rotate(-90deg);}' +
    // 图标按钮
    '.mc3-icon-btn{cursor:pointer;background:none;border:none;color:inherit;opacity:.6;font-size:14px;padding:0 4px;line-height:1;transition:opacity .15s;}' +
    '.mc3-icon-btn:hover{opacity:1;}' +
    // 列表
    '.mc3-list{padding:2px 0;}' +
    // 行样式
    '.mc3-row{display:flex;align-items:center;gap:8px;padding:5px 10px;margin:0;border:none;border-radius:0;background:transparent;}' +
    '.mc3-row:hover{background:var(--black20a,rgba(255,255,255,.03));}' +
    '.mc3-row.mc3-off{opacity:.4;}' +
    '.mc3-row.mc3-drag{background:var(--SmartThemeQuoteColor,#3a6);opacity:.9;border-radius:6px;}' +
    '.mc3-handle{cursor:grab;touch-action:none;opacity:.5;user-select:none;font-size:14px;flex-shrink:0;}' +
    '.mc3-handle:hover{opacity:.9;}' +
    '.mc3-label{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;}' +
    // Toggle 按钮
    '.mc3-toggle{cursor:pointer;background:var(--black30a,rgba(0,0,0,.25));color:inherit;border:1px solid var(--SmartThemeBorderColor,#555);border-radius:5px;padding:2px 10px;font-size:11px;white-space:nowrap;flex-shrink:0;min-width:34px;text-align:center;transition:background .15s;}' +
    '.mc3-toggle:hover{background:var(--black50a,rgba(128,128,128,.3));}' +
    '.mc3-toggle.on{background:var(--SmartThemeQuoteColor,#3a6);border-color:transparent;color:#fff;}' +
    // 子分组
    '.mc3-subgroup{margin:2px 6px;border:1px dashed var(--SmartThemeBorderColor,#444);border-radius:8px;overflow:hidden;}' +
    '.mc3-subgroup-header{display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--black20a,rgba(255,255,255,.02));cursor:pointer;user-select:none;}' +
    '.mc3-subgroup-header .mc3-sg-handle{cursor:grab;touch-action:none;opacity:.5;user-select:none;font-size:14px;flex-shrink:0;}' +
    '.mc3-subgroup-header .mc3-sg-handle:hover{opacity:.9;}' +
    '.mc3-subgroup-name{font-weight:bold;font-size:12px;opacity:.85;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;}' +
    '.mc3-subgroup-body{display:grid;grid-template-rows:1fr;opacity:1;transition:grid-template-rows var(--mc3-dur,.25s) ease,opacity calc(var(--mc3-dur,.25s) * .8) ease;}' +
    '.mc3-subgroup-body-inner{min-height:0;overflow:hidden;}' +
    '.mc3-subgroup.mc3-collapsed .mc3-subgroup-body{grid-template-rows:0fr;opacity:0;}' +
    '.mc3-subgroup.mc3-collapsed .mc3-subgroup-collapse .mc3-chevron{transform:rotate(-90deg);}' +
    '.mc3-subgroup-items{padding:0;}' +
    '.mc3-subgroup-items .mc3-row{padding-left:18px;}' +
    // 重命名输入框
    '.mc3-rename-input{background:var(--black30a,rgba(0,0,0,.3));color:inherit;border:1px solid var(--SmartThemeBorderColor,#555);border-radius:4px;padding:2px 6px;font-size:12px;width:120px;flex:1;}' +
    // 子分组拖入高亮
    '.mc3-subgroup.mc3-drop-target{border-color:var(--SmartThemeQuoteColor,#3a6);border-style:solid;background:rgba(58,170,102,.08);}' +
    // 自定义 Selector样式
    '.mc3-custom-add-row{display:flex;gap:6px;align-items:center;margin-bottom:8px;}' +
    '.mc3-custom-input{flex:1;background:var(--black30a,rgba(0,0,0,.3));color:inherit;border:1px solid var(--SmartThemeBorderColor,#555);border-radius:6px;padding:4px 8px;font-size:12px;outline:none;}' +
    '.mc3-custom-input:focus{border-color:var(--SmartThemeQuoteColor,#3a6);}' +
    // 自定义 Selector 中段省略样式
    '.mc3-mid-truncate{display:flex !important;align-items:center;min-width:0;overflow:hidden;font-family:monospace;font-size:12px;}' +
    '.mc3-mid-start{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto;min-width:0;}' +
    '.mc3-mid-end{flex:0 0 auto;white-space:nowrap;}' +
    '.mc3-match-badge{flex:0 0 auto;opacity:.5;font-size:11px;margin-left:6px;white-space:nowrap;}' +
    // 消息操作双栏样式
    '.mc3-mes-columns{display:flex;gap:8px;padding:8px 6px;}' +
    '.mc3-mes-column{flex:1;min-width:0;display:flex;flex-direction:column;background:var(--black20a,rgba(255,255,255,.015));border:1px solid var(--SmartThemeBorderColor,#444);border-radius:8px;overflow:hidden;}' +
    '.mc3-mes-col-header{display:flex;align-items:center;gap:6px;padding:6px 10px;background:var(--black30a,rgba(0,0,0,.2));border-bottom:1px solid var(--SmartThemeBorderColor,#444);font-size:12px;font-weight:600;}' +
    '.mc3-mes-col-title{opacity:.9;}' +
    '.mc3-mes-col-count{opacity:.5;font-size:11px;margin-left:auto;}' +
    '.mc3-mes-list{min-height:56px;padding:4px 0;flex:1;transition:background .15s;}' +
    '.mc3-mes-list.mc3-drop-target{background:rgba(58,170,102,.12);border-radius:4px;}' +
    '@media screen and (max-width:480px){.mc3-mes-columns{flex-direction:column;}}';

  function injectPopupCSS() {
    if (doc.getElementById('mc3-popup-style')) return;
    const st = doc.createElement('style'); st.id = 'mc3-popup-style'; st.textContent = POPUP_CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  function detectInitialRgb(popup) {
    try {
      if (popup && popup.style) {
        const prev = popup.style.getPropertyValue('--mc3-font-color');
        popup.style.removeProperty('--mc3-font-color');
        const col = win.getComputedStyle(popup).color;
        if (prev) popup.style.setProperty('--mc3-font-color', prev);
        const m = col && col.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
        if (m) {
          return {
            r: clampRgb(m[1], 238),
            g: clampRgb(m[2], 238),
            b: clampRgb(m[3], 238),
          };
        }
      }
      if (doc.body && win.getComputedStyle) {
        const col = win.getComputedStyle(doc.body).color;
        const m = col && col.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
        if (m) {
          return {
            r: clampRgb(m[1], 238),
            g: clampRgb(m[2], 238),
            b: clampRgb(m[3], 238),
          };
        }
      }
    } catch (_) {}
    return { r: 238, g: 238, b: 238 };
  }

  function applyFontColor() {
    const popup = doc.getElementById('mc3-popup');
    if (!popup) return;
    if (settings.customFontColorEnabled && settings.customFontColor) {
      const { r, g, b } = settings.customFontColor;
      popup.style.setProperty('--mc3-font-color', 'rgb(' + r + ',' + g + ',' + b + ')');
    } else {
      popup.style.removeProperty('--mc3-font-color');
    }
  }

  // ─── §10  UI — RENDER ────────────────────────────────────────────────────────

  // 卡片壳
  function renderCard(gid, titleText, count, collapsed, dur, bodyHtml, headerExtra) {
    const enabled = settings.groupEnabled[gid] !== false;
    const buttonLabel = '插件介入：' + titleText;
    return '<div class="mc3-card' + (collapsed ? ' mc3-collapsed' : '') + (enabled ? '' : ' mc3-card-disabled') + '" style="--mc3-dur:' + dur + 's;">' +
      '<div class="mc3-card-header" data-action="toggle-group" data-gid="' + gid + '" title="折叠或展开父分组">' +
        '<button type="button" class="mc3-card-collapse" title="折叠或展开父分组"><span class="mc3-chevron">▾</span></button>' +
        '<span class="mc3-card-title">' + escHtml(titleText) + '</span>' +
        '<small>(' + count + ')</small>' +
        (headerExtra || '') +
        '<button type="button" class="mc3-toggle' + (enabled ? ' on' : '') + '" aria-label="' + escHtml(buttonLabel) + '" aria-pressed="' + enabled + '" data-action="set-group-enabled" data-gid="' + gid + '" title="' + escHtml((enabled ? '停用' : '启用') + titleText + '区域的插件介入') + '">' + (enabled ? '启用' : '停用') + '</button>' +
      '</div>' +
      '<div class="mc3-card-body"><div class="mc3-card-body-inner">' + bodyHtml + '</div></div>' +
    '</div>';
  }

  // 子分组标题栏
  function renderSubgroupHeader(sg, group, recs) {
    const allHidden = recs.length > 0 && recs.every((r) => !!settings.hidden[r.key]);
    const hideLabel = allHidden ? '隐藏' : '显示';
    let html = '<div class="mc3-subgroup-header" data-action="toggle-subgroup" data-sgid="' + sg.id + '" data-gid="' + group.id + '" title="折叠或展开子分组">';
    html += '<span class="mc3-handle mc3-sg-handle" title="拖动子分组排序">⠿</span>';
    html += '<button type="button" class="mc3-subgroup-collapse" title="折叠或展开子分组"><span class="mc3-chevron">▾</span></button>';
    html += '<span class="mc3-subgroup-name" data-sgid="' + sg.id + '" data-gid="' + group.id + '">' + escHtml(sg.name) + '</span>';
    html += '<button class="mc3-icon-btn" data-action="start-rename-sg" data-sgid="' + sg.id + '" data-gid="' + group.id + '" title="重命名">✎</button>';
    if (group.id === 'extensionsSettings') {
      const sgCol = sg.column !== undefined ? sg.column : 0;
      const colTitle = sgCol === 1 ? '点击移至左栏' : '点击移至右栏';
      html += '<button class="mc3-toggle' + (sgCol === 1 ? ' on' : '') + '" data-action="toggle-sg-col" data-sgid="' + sg.id + '" data-gid="' + group.id + '" data-col="' + sgCol + '" title="' + colTitle + '">' + (sgCol === 1 ? '右' : '左') + '</button>';
    }
    html += '<button class="mc3-toggle' + (allHidden ? '' : ' on') + '" data-action="toggle-sg-hide" data-sgid="' + sg.id + '" data-gid="' + group.id + '">' + hideLabel + '</button>';
    html += '<button class="mc3-icon-btn" data-action="delete-subgroup" data-sgid="' + sg.id + '" data-gid="' + group.id + '" title="删除分组">✕</button>';
    html += '</div>';
    return html;
  }

  // 渲染单行条目
  function renderItemRow(r, group, inSubgroup) {
    const hidden = !!settings.hidden[r.key];
    const col = (settings.column[r.key] !== undefined ? settings.column[r.key] : r.column);
    let html = '<div class="mc3-row' + (hidden ? ' mc3-off' : '') + '" data-key="' + escHtml(r.key) + '" data-gid="' + group.id + '">';
    if (r.curated) {
      html += '<span style="visibility:hidden;width:16px;flex-shrink:0"></span>';
    } else {
      html += '<span class="mc3-handle" title="拖动排序">⠿</span>';
    }
    html += '<span class="mc3-label">' + escHtml(r.label) + '</span>';
    if (r.column !== undefined && (group.id === 'extensionsSettings' || group.id === 'sendForm') && !inSubgroup) {
      const colLabel = col === 1 ? '右' : '左';
      const colTitle = col === 1 ? '点击移至左栏' : '点击移至右栏';
      html += '<button class="mc3-toggle' + (col === 1 ? ' on' : '') + '" data-action="toggle-col" data-key="' + escHtml(r.key) + '" data-col="' + col + '" title="' + colTitle + '">' + colLabel + '</button>';
    }
    html += '<button class="mc3-toggle' + (hidden ? '' : ' on') + '" data-action="toggle-hide" data-key="' + escHtml(r.key) + '">' + (hidden ? '隐藏' : '显示') + '</button>';
    html += '</div>';
    return html;
  }

  // 渲染消息操作单行条目
  function renderMesRow(r) {
    const hidden = !!settings.hidden[r.key];
    const col = (settings.column[r.key] !== undefined ? settings.column[r.key] : r.nativeColumn);
    let html = '<div class="mc3-row' + (hidden ? ' mc3-off' : '') + '" data-key="' + escHtml(r.key) + '" data-gid="mesButtons" data-col="' + col + '">';
    html += '<span class="mc3-handle" title="拖动排序或跨栏拖动">⠿</span>';
    html += '<span class="mc3-label">' + escHtml(r.label) + '</span>';
    const colLabel = col === 1 ? '外显' : '收纳';
    const colTitle = col === 1 ? '点击收纳至...内' : '点击移至始终外显';
    html += '<button class="mc3-toggle' + (col === 1 ? ' on' : '') + '" data-action="toggle-col" data-key="' + escHtml(r.key) + '" data-col="' + col + '" title="' + colTitle + '">' + colLabel + '</button>';
    html += '<button class="mc3-toggle' + (hidden ? '' : ' on') + '" data-action="toggle-hide" data-key="' + escHtml(r.key) + '">' + (hidden ? '隐藏' : '显示') + '</button>';
    html += '</div>';
    return html;
  }

  // 渲染扩展菜单专属双栏卡片
  function renderExtensionsSettingsCard(group, recs, map) {
    const isCollapsed = !!settings.groupCollapsed[group.id];
    const cardDur = calcCollapseDuration(recs.length);
    const sgList = Subgroups.list(group.id);

    const keyToSg = {};
    const sgData = {}; // sgId -> { subgroup, records[], minSlot }
    for (const sg of sgList) {
      sgData[sg.id] = { subgroup: sg, records: [], minSlot: Infinity };
      for (const mk of sg.memberKeys) keyToSg[mk] = sg.id;
    }

    recs.sort((a, b) => (map[a.key] || 0) - (map[b.key] || 0));

    const col0Units = [];
    const col1Units = [];
    let col0Count = 0;
    let col1Count = 0;

    for (const r of recs) {
      const sgId = keyToSg[r.key];
      if (sgId && sgData[sgId]) {
        sgData[sgId].records.push(r);
        const slot = map[r.key] || 0;
        if (slot < sgData[sgId].minSlot) sgData[sgId].minSlot = slot;
      } else {
        const col = settings.column[r.key] !== undefined ? settings.column[r.key] : (r.column !== undefined ? r.column : 0);
        const unit = { type: 'item', record: r, slot: map[r.key] || 0 };
        if (col === 1) { col1Units.push(unit); col1Count++; }
        else { col0Units.push(unit); col0Count++; }
      }
    }

    for (const sid in sgData) {
      const data = sgData[sid];
      const sgCol = data.subgroup.column !== undefined ? data.subgroup.column : 0;
      if (data.records.length > 0) {
        const unit = { type: 'subgroup', data: data, slot: data.minSlot };
        if (sgCol === 1) { col1Units.push(unit); col1Count += data.records.length; }
        else { col0Units.push(unit); col0Count += data.records.length; }
      }
    }

    col0Units.sort((a, b) => a.slot - b.slot);
    col1Units.sort((a, b) => a.slot - b.slot);

    // 插回空子分组
    const col0SgList = sgList.filter((s) => (s.column !== 1));
    const col1SgList = sgList.filter((s) => (s.column === 1));
    insertEmptySubgroupUnits(col0Units, col0SgList, sgData);
    insertEmptySubgroupUnits(col1Units, col1SgList, sgData);

    const renderUnit = (unit) => {
      if (unit.type === 'item') {
        return renderItemRow(unit.record, group, false);
      } else {
        const sg = unit.data.subgroup;
        const sgRecs = unit.data.records;
        sgRecs.sort((a, b) => (map[a.key] || 0) - (map[b.key] || 0));
        const isSgCollapsed = !!sg.collapsed;
        const sgDur = calcCollapseDuration(sgRecs.length);

        let html = '<div class="mc3-subgroup' + (isSgCollapsed ? ' mc3-collapsed' : '') + '" data-sgid="' + sg.id + '" data-gid="' + group.id + '" style="--mc3-dur:' + sgDur + 's;">';
        html += renderSubgroupHeader(sg, group, sgRecs);
        html += '<div class="mc3-subgroup-body"><div class="mc3-subgroup-body-inner">';
        html += '<div class="mc3-subgroup-items" data-sgid="' + sg.id + '" data-gid="' + group.id + '">';
        if (sgRecs.length === 0) {
          html += '<div class="mc3-row" style="opacity:.25;font-style:italic;justify-content:center;padding:10px;font-size:12px">拖动条目到此处加入分组</div>';
        } else {
          for (const sr of sgRecs) html += renderItemRow(sr, group, true);
        }
        html += '</div></div></div></div>';
        return html;
      }
    };

    const emptyTip = (txt) => '<div class="mc3-row mc3-empty-tip" style="opacity:.25;font-style:italic;justify-content:center;padding:12px;font-size:12px">' + txt + '</div>';

    let cols = '<div class="mc3-mes-columns" data-gid="' + group.id + '">';

    cols += '<div class="mc3-mes-column" data-col="0">';
    cols += '<div class="mc3-mes-col-header"><span class="mc3-mes-col-title">左栏</span><span class="mc3-mes-col-count">(' + col0Count + ')</span></div>';
    cols += '<div class="mc3-list mc3-mes-list" data-gid="' + group.id + '" data-col="0">';
    cols += col0Units.length === 0 ? emptyTip('拖动条目到此处 (左栏)') : col0Units.map(renderUnit).join('');
    cols += '</div></div>';

    cols += '<div class="mc3-mes-column" data-col="1">';
    cols += '<div class="mc3-mes-col-header"><span class="mc3-mes-col-title">右栏</span><span class="mc3-mes-col-count">(' + col1Count + ')</span></div>';
    cols += '<div class="mc3-list mc3-mes-list" data-gid="' + group.id + '" data-col="1">';
    cols += col1Units.length === 0 ? emptyTip('拖动条目到此处 (右栏)') : col1Units.map(renderUnit).join('');
    cols += '</div></div>';
    cols += '</div>';

    const headerExtra = '<button class="mc3-icon-btn" data-action="add-subgroup" data-gid="' + group.id + '" title="新建子分组" style="font-size:18px;font-weight:bold">+</button>';

    return renderCard(group.id, group.name, recs.length, isCollapsed, cardDur, cols, headerExtra);
  }

  // 渲染输入框区域专属双栏卡片
  function renderSendFormCard(group, recs, map) {
    const isCollapsed = !!settings.groupCollapsed[group.id];
    const cardDur = calcCollapseDuration(recs.length);

    const col0Recs = [];
    const col1Recs = [];
    for (const r of recs) {
      const col = settings.column[r.key] !== undefined ? settings.column[r.key] : (r.column !== undefined ? r.column : 0);
      if (col === 0) col0Recs.push(r); else col1Recs.push(r);
    }
    col0Recs.sort((a, b) => (map[a.key] || 0) - (map[b.key] || 0));
    col1Recs.sort((a, b) => (map[a.key] || 0) - (map[b.key] || 0));

    const emptyTip = (txt) => '<div class="mc3-row mc3-empty-tip" style="opacity:.25;font-style:italic;justify-content:center;padding:12px;font-size:12px">' + txt + '</div>';
    let cols = '<div class="mc3-mes-columns" data-gid="' + group.id + '">';

    cols += '<div class="mc3-mes-column" data-col="0">';
    cols += '<div class="mc3-mes-col-header"><span class="mc3-mes-col-title">输入框左侧</span><span class="mc3-mes-col-count">(' + col0Recs.length + ')</span></div>';
    cols += '<div class="mc3-list mc3-mes-list" data-gid="' + group.id + '" data-col="0">';
    cols += col0Recs.length === 0 ? emptyTip('拖动条目到此处 (左侧)') : col0Recs.map((r) => renderItemRow(r, group, false)).join('');
    cols += '</div></div>';

    cols += '<div class="mc3-mes-column" data-col="1">';
    cols += '<div class="mc3-mes-col-header"><span class="mc3-mes-col-title">输入框右侧</span><span class="mc3-mes-col-count">(' + col1Recs.length + ')</span></div>';
    cols += '<div class="mc3-list mc3-mes-list" data-gid="' + group.id + '" data-col="1">';
    cols += col1Recs.length === 0 ? emptyTip('拖动条目到此处 (右侧)') : col1Recs.map((r) => renderItemRow(r, group, false)).join('');
    cols += '</div></div>';
    cols += '</div>';

    return renderCard(group.id, group.name, recs.length, isCollapsed, cardDur, cols);
  }

  // 渲染消息操作专属双栏卡片
  function renderMesButtonsCard(group, recs, map) {
    const isCollapsed = !!settings.groupCollapsed[group.id];
    const cardDur = calcCollapseDuration(recs.length);

    const col0Recs = [];
    const col1Recs = [];
    for (const r of recs) {
      const col = settings.column[r.key] !== undefined ? settings.column[r.key] : r.nativeColumn;
      if (col === 0) col0Recs.push(r); else col1Recs.push(r);
    }
    col0Recs.sort((a, b) => (map[a.key] || 0) - (map[b.key] || 0));
    col1Recs.sort((a, b) => (map[a.key] || 0) - (map[b.key] || 0));

    const emptyTip = (txt) => '<div class="mc3-row mc3-empty-tip" style="opacity:.25;font-style:italic;justify-content:center;padding:12px;font-size:12px">' + txt + '</div>';
    let cols = '<div class="mc3-mes-columns" data-gid="' + group.id + '">';

    cols += '<div class="mc3-mes-column" data-col="0">';
    cols += '<div class="mc3-mes-col-header"><span class="mc3-mes-col-title">收纳至...内</span><span class="mc3-mes-col-count">(' + col0Recs.length + ')</span></div>';
    cols += '<div class="mc3-list mc3-mes-list" data-gid="' + group.id + '" data-col="0">';
    cols += col0Recs.length === 0 ? emptyTip('拖动元素到此处收纳') : col0Recs.map(renderMesRow).join('');
    cols += '</div></div>';

    cols += '<div class="mc3-mes-column" data-col="1">';
    cols += '<div class="mc3-mes-col-header"><span class="mc3-mes-col-title">始终外显</span><span class="mc3-mes-col-count">(' + col1Recs.length + ')</span></div>';
    cols += '<div class="mc3-list mc3-mes-list" data-gid="' + group.id + '" data-col="1">';
    cols += col1Recs.length === 0 ? emptyTip('拖动元素到此处外显') : col1Recs.map(renderMesRow).join('');
    cols += '</div></div>';
    cols += '</div>';

    return renderCard(group.id, group.name, recs.length, isCollapsed, cardDur, cols);
  }

  function renderSettingsPanel() {
    let html = '<div class="mc3-settings-panel">';
    html += '<div class="mc3-setting-row">' +
      '<label class="mc3-setting-label" for="mc3-set-enabled"><span>启用插件</span></label>' +
      '<input type="checkbox" id="mc3-set-enabled" class="mc3-checkbox" data-action="set-enabled"' + (settings.enabled ? ' checked' : '') + '>' +
      '</div>';
    html += '<div class="mc3-setting-row">' +
      '<span class="mc3-setting-label">扩展面板状态</span>' +
      '<div class="mc3-segment-switch">' +
        '<button class="mc3-segment-btn' + (settings.columnMode === 'single' ? ' active' : '') + '" data-action="set-colmode" data-val="single">单栏</button>' +
        '<button class="mc3-segment-btn' + (settings.columnMode === 'dual' ? ' active' : '') + '" data-action="set-colmode" data-val="dual">双栏</button>' +
      '</div>' +
      '</div>';
    html += '<div class="mc3-setting-row" style="flex-direction:column;align-items:stretch;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;width:100%;">' +
        '<label class="mc3-setting-label" for="mc3-set-custom-color" style="flex-direction:column;align-items:flex-start;gap:3px;cursor:pointer;">' +
          '<span>指定字体颜色</span>' +
          '<span class="mc3-flow-text">美化导致看不清字开这个喵</span>' +
        '</label>' +
        '<input type="checkbox" id="mc3-set-custom-color" class="mc3-checkbox" data-action="set-custom-color"' + (settings.customFontColorEnabled ? ' checked' : '') + '>' +
      '</div>';
    if (settings.customFontColorEnabled) {
      const c = settings.customFontColor || { r: 238, g: 238, b: 238 };
      const r = c.r, g = c.g, b = c.b;
      const hex = rgbToHex(r, g, b);
      const gradR = 'linear-gradient(to right, rgb(0,' + g + ',' + b + '), rgb(255,' + g + ',' + b + '))';
      const gradG = 'linear-gradient(to right, rgb(' + r + ',0,' + b + '), rgb(' + r + ',255,' + b + '))';
      const gradB = 'linear-gradient(to right, rgb(' + r + ',' + g + ',0), rgb(' + r + ',' + g + ',255))';
      html += '<div class="mc3-color-picker-box">' +
        '<div class="mc3-rgb-row">' +
          '<span class="mc3-rgb-badge r">R</span>' +
          '<input type="range" class="mc3-rgb-slider" data-channel="r" min="0" max="255" value="' + r + '" style="background:' + gradR + ';">' +
          '<span class="mc3-rgb-val" id="mc3-rgb-val-r">' + r + '</span>' +
        '</div>' +
        '<div class="mc3-rgb-row">' +
          '<span class="mc3-rgb-badge g">G</span>' +
          '<input type="range" class="mc3-rgb-slider" data-channel="g" min="0" max="255" value="' + g + '" style="background:' + gradG + ';">' +
          '<span class="mc3-rgb-val" id="mc3-rgb-val-g">' + g + '</span>' +
        '</div>' +
        '<div class="mc3-rgb-row">' +
          '<span class="mc3-rgb-badge b">B</span>' +
          '<input type="range" class="mc3-rgb-slider" data-channel="b" min="0" max="255" value="' + b + '" style="background:' + gradB + ';">' +
          '<span class="mc3-rgb-val" id="mc3-rgb-val-b">' + b + '</span>' +
        '</div>' +
      '</div>';
    }
    
    html += '</div>';
    const curQrMode = settings.qrDisplayMode || 'inputArrow';
    const curQrLabel = (Store.QR_DISPLAY_MODES.find(([v]) => v === curQrMode) || Store.QR_DISPLAY_MODES[1])[1];
    html += '<div class="mc3-setting-row" style="gap:12px;">' +
      '<label id="mc3-set-qr-display-mode-label" class="mc3-setting-label" for="mc3-set-qr-display-mode">QR栏展开方式</label>' +
      '<div class="mc3-select-wrap" data-select-id="mc3-set-qr-display-mode">' +
        '<button type="button" id="mc3-set-qr-display-mode" class="mc3-select" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="mc3-set-qr-display-mode-menu" aria-labelledby="mc3-set-qr-display-mode-label" data-action="toggle-select" data-value="' + escHtml(curQrMode) + '">' +
          '<span class="mc3-select-text">' + escHtml(curQrLabel) + '</span>' +
          '<span class="mc3-select-arrow" aria-hidden="true">' +
            '<svg viewBox="0 0 12 12" width="12" height="12" focusable="false"><path d="M2.5 4.25L6 7.75L9.5 4.25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          '</span>' +
        '</button>' +
        '<div id="mc3-set-qr-display-mode-menu" class="mc3-select-menu" role="listbox" aria-labelledby="mc3-set-qr-display-mode-label">' +
        Store.QR_DISPLAY_MODES.map(([val, text]) => {
          const isActive = curQrMode === val;
          return '<button type="button" class="mc3-select-option' + (isActive ? ' active' : '') + '" role="option" aria-selected="' + (isActive ? 'true' : 'false') + '" data-action="set-qr-display-mode" data-value="' + escHtml(val) + '">' +
            '<span class="mc3-select-option-label">' + escHtml(text) + '</span>' +
            '<span class="mc3-select-option-check" aria-hidden="true">✓</span>' +
          '</button>';
        }).join('') +
        '</div>' +
      '</div>' +
      '</div>';
    html += '<div class="mc3-setting-row" style="gap:12px;">' +
      '<div style="min-width:0;flex:1;">' +
        '<label class="mc3-setting-label" for="mc3-set-wand-subgroup-click-fix">TT魔棒子分组补丁</label>' +
        '<div id="mc3-wand-subgroup-click-fix-desc" style="font-size:11px;line-height:1.5;opacity:.75;margin-top:4px;">修复在TT 2.4.0及以上，展开/收起魔棒内子分组会导致魔棒抽屉收起的问题</div>' +
      '</div>' +
      '<input type="checkbox" id="mc3-set-wand-subgroup-click-fix" class="mc3-checkbox" style="flex-shrink:0;" aria-describedby="mc3-wand-subgroup-click-fix-desc" data-action="set-wand-subgroup-click-fix"' + (settings.wandSubgroupClickFixEnabled ? ' checked' : '') + '>' +
      '</div>';
    html += '<div class="mc3-setting-row">' +
      '<span class="mc3-setting-label">配置备份与迁移</span>' +
      '<div style="display:flex;gap:8px;align-items:center;">' +
        '<button class="mc3-btn" data-action="export-config">导出</button>' +
        '<button class="mc3-btn" data-action="import-config">导入</button>' +
      '</div>' +
      '</div>';
    html += '<div class="mc3-setting-row">' +
      '<span class="mc3-setting-label">恢复配置初始状态</span>' +
      '<button class="mc3-danger-btn" data-action="clear-data">清除插件数据</button>' +
      '</div>';
    html += '</div>';
    return html;
  }

  function renderSortPanel() {
    const all = scanAll();
    let html = '<div id="mc3-tools">' +
    '<span class="mc3-tip">点击 + 号新建一个子分组<br>各功能区可独立开关，如果遇到奇怪问题可以暂时停用对应区域<br>以及随时欢迎到帖子下反映问题</span>' +
    '</div>';

    for (const group of GROUPS) {
      const recs = (all[group.id] || []).slice();
      const map = settings.order[group.id] || {};

      if (group.customApply) { html += renderMesButtonsCard(group, recs, map); continue; }
      if (group.id === 'extensionsSettings') { html += renderExtensionsSettingsCard(group, recs, map); continue; }
      if (group.id === 'sendForm') { html += renderSendFormCard(group, recs, map); continue; }

      const supportsSg = supportsPseudoSubgroups(group);
      const sgList = supportsSg ? Subgroups.list(group.id) : [];

      recs.sort((a, b) => (map[a.key] || 0) - (map[b.key] || 0));

      const keyToSg = {};
      const sgData = {}; 
      for (const sg of sgList) {
        sgData[sg.id] = { subgroup: sg, records: [], minSlot: Infinity };
        for (const mk of sg.memberKeys) keyToSg[mk] = sg.id;
      }

      // 构建展示单元
      const units = [];
      for (const r of recs) {
        const sgId = keyToSg[r.key];
        if (sgId && sgData[sgId]) {
          sgData[sgId].records.push(r);
          const slot = map[r.key] || 0;
          if (slot < sgData[sgId].minSlot) sgData[sgId].minSlot = slot;
        } else {
          units.push({ type: 'item', record: r, slot: map[r.key] || 0 });
        }
      }
      for (const sid in sgData) {
        if (sgData[sid].records.length > 0) units.push({ type: 'subgroup', data: sgData[sid], slot: sgData[sid].minSlot });
      }
      units.sort((a, b) => a.slot - b.slot);
      insertEmptySubgroupUnits(units, sgList, sgData);

      // 卡片 body
      let body = '<div class="mc3-list" data-gid="' + group.id + '">';
      for (const unit of units) {
        if (unit.type === 'item') {
          body += renderItemRow(unit.record, group, false);
        } else {
          const sg = unit.data.subgroup;
          const sgRecs = unit.data.records;
          sgRecs.sort((a, b) => (map[a.key] || 0) - (map[b.key] || 0));
          const isSgCollapsed = !!sg.collapsed;
          const sgDur = calcCollapseDuration(sgRecs.length);

          body += '<div class="mc3-subgroup' + (isSgCollapsed ? ' mc3-collapsed' : '') + '" data-sgid="' + sg.id + '" data-gid="' + group.id + '" style="--mc3-dur:' + sgDur + 's;">';
          body += renderSubgroupHeader(sg, group, sgRecs);
          body += '<div class="mc3-subgroup-body"><div class="mc3-subgroup-body-inner">';
          body += '<div class="mc3-subgroup-items" data-sgid="' + sg.id + '" data-gid="' + group.id + '">';
          if (sgRecs.length === 0) {
            body += '<div class="mc3-row" style="opacity:.25;font-style:italic;justify-content:center;padding:10px;font-size:12px">拖动条目到此处加入分组</div>';
          } else {
            for (const sr of sgRecs) body += renderItemRow(sr, group, true);
          }
          body += '</div></div></div></div>';
        }
      }
      body += '</div>';
      if (group.id === 'userSettings') {
        body = '<div class="mc3-user-options mc3-setting-row">' +
          '<label class="mc3-setting-label" for="mc3-set-customcss"><span>将"自定义CSS"从杂项中独立出来</span></label>' +
          '<input type="checkbox" id="mc3-set-customcss" class="mc3-checkbox" data-action="set-customcss"' + (settings.isolateCustomCss ? ' checked' : '') + '>' +
          '</div>' + body;
      }

      const headerExtra = supportsSg
        ? '<button class="mc3-icon-btn" data-action="add-subgroup" data-gid="' + group.id + '" title="新建子分组" style="font-size:18px;font-weight:bold">+</button>'
        : '';
      html += renderCard(group.id, group.name, recs.length, !!settings.groupCollapsed[group.id], calcCollapseDuration(recs.length), body, headerExtra);
    }

    // 自定义 Selector 卡片
    const customList = settings.customSelectors || [];
    const customCollapsed = settings.groupCollapsed['customSelectors'] !== false;
    let cbody = '<div style="padding:8px 10px;">';
    cbody += '<div class="mc3-custom-add-row">' +
      '<input type="text" id="mc3-custom-selector-input" class="mc3-custom-input" placeholder="输入 CSS Selector，然后将它们送入虚空">' +
      '<button type="button" class="mc3-toggle on" data-action="add-custom-selector" style="padding:4px 12px;font-size:12px;cursor:pointer;">+ 添加</button>' +
      '</div>';
    cbody += '<div class="mc3-list">';
    if (customList.length === 0) {
      cbody += '<div class="mc3-row" style="opacity:.35;font-style:italic;justify-content:center;padding:10px;font-size:12px">暂无自定义 Selector，在上方输入后点击添加喵～</div>';
    } else {
      for (const cItem of customList) {
        const cHidden = !!settings.hidden[cItem.id];
        let matchedCount = 0;
        if (isValidCssSelector(cItem.selector)) {
          try {
            for (const m of doc.querySelectorAll(cItem.selector)) {
              if (!isSelf(m) && !m.closest('#mc3-overlay') && !m.closest('#mc3-popup')) matchedCount++;
            }
          } catch (_) {}
        }
        cbody += '<div class="mc3-row' + (cHidden ? ' mc3-off' : '') + '" data-custom-id="' + escHtml(cItem.id) + '">';
        cbody += '<span class="mc3-label mc3-mid-truncate" title="' + escHtml(cItem.selector) + '">' +
                renderSelectorLabelHtml(cItem.label || cItem.selector, matchedCount) + '</span>';
        cbody += '<button class="mc3-toggle' + (cHidden ? '' : ' on') + '" data-action="toggle-custom-hide" data-custom-id="' + escHtml(cItem.id) + '">' + (cHidden ? '隐藏' : '显示') + '</button>';
        cbody += '<button class="mc3-icon-btn" data-action="delete-custom-selector" data-custom-id="' + escHtml(cItem.id) + '" title="删除此selector" style="font-size:14px;padding:2px 6px;margin-left:4px;">✕</button>';
        cbody += '</div>';
      }
    }
    cbody += '</div></div>';
    html += renderCard('customSelectors', '指哪消哪', customList.length, customCollapsed, calcCollapseDuration(customList.length), cbody);
    html += renderExcludedSelectorsCard();

    return html;
  }

  function renderExcludedSelectorsCard() {
    const list = settings.excludedSelectors || [];
    let body = '<div style="padding:8px 10px;">' +
      '<div class="mc3-custom-add-row">' +
        '<input type="text" id="mc3-excluded-selector-input" class="mc3-custom-input" placeholder="输入 CSS Selector，随后插件不会干涉这些元素">' +
        '<button type="button" class="mc3-toggle on" data-action="add-excluded-selector" style="padding:4px 12px;font-size:12px;cursor:pointer;">+ 添加</button>' +
      '</div><div class="mc3-list">';
    if (!list.length) body += '<div class="mc3-row" style="opacity:.35;font-style:italic;justify-content:center;padding:10px;font-size:12px">暂无排除的 Selector，在上方输入后点击添加喵～</div>';
    for (const item of list) {
      let count = 0;
      if (isValidCssSelector(item.selector)) {
        for (const el of doc.querySelectorAll(item.selector)) {
          if (!isSelf(el) && !el.closest('#mc3-overlay')) count++;
        }
      }
      body += '<div class="mc3-row" data-excluded-id="' + escHtml(item.id) + '">' +
        '<span class="mc3-label mc3-mid-truncate" title="' + escHtml(item.selector) + '">' + renderSelectorLabelHtml(item.label || item.selector, count) + '</span>' +
        '<button type="button" class="mc3-icon-btn" data-action="delete-excluded-selector" data-excluded-id="' + escHtml(item.id) + '" title="删除此排除规则" style="font-size:14px;padding:2px 6px;margin-left:4px;">删除</button></div>';
    }
    body += '</div></div>';
    return renderCard('excludedSelectors', '始终排除', list.length, settings.groupCollapsed.excludedSelectors !== false, calcCollapseDuration(list.length), body);
  }

  function renderPopup() {
    const body = doc.getElementById('mc3-body'); if (!body) return;
    applyFontColor();
    const activeTab = settings.activeTab || 'sort';
    for (const tab of doc.querySelectorAll('#mc3-head .mc3-tab')) {
      tab.classList.toggle('active', tab.getAttribute('data-tab') === activeTab);
    }
    body.innerHTML = activeTab === 'settings' ? renderSettingsPanel() : renderSortPanel();
  }

  function buildPopup() {
    if (doc.getElementById('mc3-overlay')) return;
    injectPopupCSS();
    const ov = doc.createElement('div'); ov.id = 'mc3-overlay';
    ov.innerHTML = '<div id="mc3-popup">' +
      '<div id="mc3-head">' +
        '<div class="mc3-head-title">' +
          '<span>菜单精简器</span>' +
          '<div class="mc3-tabs">' +
            '<button type="button" class="mc3-tab" data-action="switch-tab" data-tab="sort">菜单排序</button>' +
            '<button type="button" class="mc3-tab" data-action="switch-tab" data-tab="settings">插件设置</button>' +
          '</div>' +
        '</div>' +
        '<button class="mc3-x" data-action="close">✕</button>' +
      '</div>' +
      '<div id="mc3-body"></div></div>';
    (doc.documentElement || doc.body).appendChild(ov); // 挂到 html，规避主题祖先 transform/filter 致 fixed 偏移
    ov.addEventListener('click', (e) => { if (e.target === ov) closePopup(); });
    const popup = ov.querySelector('#mc3-popup');
    popup.addEventListener('click', onPopupClick);
    popup.addEventListener('pointerdown', onPopupPointerDown);
    popup.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && (e.target.id === 'mc3-custom-selector-input' || e.target.id === 'mc3-excluded-selector-input')) {
        e.preventDefault();
        const selectors = e.target.id === 'mc3-excluded-selector-input' ? ExcludedSelectors : CustomSelectors;
        const res = selectors.add(e.target.value.trim());
        if (!res.success) { alert(res.error); e.target.focus(); } else { renderPopup(); }
        return;
      }
      const wrap = e.target && e.target.closest ? e.target.closest('.mc3-select-wrap') : null;
      if (wrap) {
        const isOpen = wrap.classList.contains('mc3-open');
        const trigger = wrap.querySelector('.mc3-select');
        const opts = Array.from(wrap.querySelectorAll('.mc3-select-option'));
        if (e.key === 'Escape' && isOpen) {
          e.preventDefault();
          e.stopPropagation();
          closeCustomSelects();
          if (trigger) trigger.focus();
          return;
        }
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opts.length) {
          e.preventDefault();
          const curIdx = opts.indexOf(doc.activeElement);
          if (!isOpen) {
            openCustomSelect(wrap);
            const activeOpt = wrap.querySelector('.mc3-select-option.active');
            const targetOpt = activeOpt || (e.key === 'ArrowUp' ? opts[opts.length - 1] : opts[0]);
            if (targetOpt) targetOpt.focus();
          } else if (curIdx === -1) {
            const targetOpt = e.key === 'ArrowUp' ? opts[opts.length - 1] : opts[0];
            if (targetOpt) targetOpt.focus();
          } else {
            const nextIdx = (curIdx + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
            opts[nextIdx].focus();
          }
          return;
        }
        if ((e.key === 'Home' || e.key === 'End') && isOpen && opts.length) {
          e.preventDefault();
          opts[e.key === 'Home' ? 0 : opts.length - 1].focus();
          return;
        }
        if (e.key === 'Tab' && isOpen) {
          closeCustomSelects();
        }
      }
    });
    popup.addEventListener('input', (e) => {
      const slider = e.target.closest('.mc3-rgb-slider');
      if (!slider) return;
      const channel = slider.getAttribute('data-channel');
      const val = clampRgb(slider.value, 0);
      if (!settings.customFontColor) settings.customFontColor = { r: 238, g: 238, b: 238 };
      settings.customFontColor[channel] = val;
      const { r, g, b } = settings.customFontColor;

      const valEl = doc.getElementById('mc3-rgb-val-' + channel);
      if (valEl) valEl.textContent = String(val);

      applyFontColor();

      const swatch = doc.getElementById('mc3-color-swatch');
      if (swatch) swatch.style.backgroundColor = 'rgb(' + r + ',' + g + ',' + b + ')';
      const previewText = doc.getElementById('mc3-color-preview-text');
      if (previewText) previewText.style.color = 'rgb(' + r + ',' + g + ',' + b + ')';
      const codeEl = doc.getElementById('mc3-color-code');
      if (codeEl) codeEl.textContent = rgbToHex(r, g, b);

      const rSlider = popup.querySelector('.mc3-rgb-slider[data-channel="r"]');
      if (rSlider) rSlider.style.background = 'linear-gradient(to right, rgb(0,' + g + ',' + b + '), rgb(255,' + g + ',' + b + '))';
      const gSlider = popup.querySelector('.mc3-rgb-slider[data-channel="g"]');
      if (gSlider) gSlider.style.background = 'linear-gradient(to right, rgb(' + r + ',0,' + b + '), rgb(' + r + ',255,' + b + '))';
      const bSlider = popup.querySelector('.mc3-rgb-slider[data-channel="b"]');
      if (bSlider) bSlider.style.background = 'linear-gradient(to right, rgb(' + r + ',' + g + ',0), rgb(' + r + ',' + g + ',255))';
    });
    popup.addEventListener('change', (e) => {
      if (e.target && e.target.classList.contains('mc3-rgb-slider')) {
        saveSettings();
        return;
      }
      const select = e.target && e.target.closest ? e.target.closest('select[data-action]') : null;
      if (select) {
        const handler = POPUP_ACTIONS[select.getAttribute('data-action')];
        if (handler) handler(select, e);
      }
    });
  }

  function isTargetInSelectWrap(target, wrap) {
    if (!target || !wrap) return false;
    if (wrap.contains(target)) return true;
    const selectId = wrap.getAttribute('data-select-id');
    const label = target.closest ? target.closest('label[for]') : null;
    return !!(selectId && label && label.getAttribute('for') === selectId);
  }

  function closeCustomSelects(exceptWrap) {
    const popup = doc.getElementById('mc3-popup');
    if (!popup) return;
    for (const wrap of popup.querySelectorAll('.mc3-select-wrap.mc3-open')) {
      if (exceptWrap && wrap === exceptWrap) continue;
      wrap.classList.remove('mc3-open');
      const trigger = wrap.querySelector('.mc3-select');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    }
  }

  function closeCustomSelectsOutside(target) {
    const popup = doc.getElementById('mc3-popup');
    if (!popup) return;
    for (const wrap of popup.querySelectorAll('.mc3-select-wrap.mc3-open')) {
      if (!isTargetInSelectWrap(target, wrap)) {
        wrap.classList.remove('mc3-open');
        const trigger = wrap.querySelector('.mc3-select');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      }
    }
  }

  function openCustomSelect(wrap) {
    if (!wrap) return;
    closeCustomSelects(wrap);
    const trigger = wrap.querySelector('.mc3-select');
    const menu = wrap.querySelector('.mc3-select-menu');
    if (trigger && menu) {
      const body = doc.getElementById('mc3-body');
      const bounds = body ? body.getBoundingClientRect() : { top: 0, bottom: win.innerHeight || doc.documentElement.clientHeight || 0 };
      const rect = trigger.getBoundingClientRect();
      const menuHeight = menu.offsetHeight || 110;
      const spaceBelow = bounds.bottom - rect.bottom;
      const spaceAbove = rect.top - bounds.top;
      wrap.classList.toggle('mc3-select-up', spaceBelow < menuHeight + 8 && spaceAbove > spaceBelow);
    }
    wrap.classList.add('mc3-open');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
  }

  function openPopup() { ensureExtensionsHydrated(); buildPopup(); renderPopup(); doc.getElementById('mc3-overlay').style.display = 'flex'; }
  function closePopup() { closeCustomSelects(); const o = doc.getElementById('mc3-overlay'); if (o) o.style.display = 'none'; }

  // ─── §11  UI — INTERACT ──────────────────────────────────────────────────────

  const POPUP_ACTIONS = {
    'close': () => closePopup(),

    'switch-tab': (t) => {
      settings.activeTab = t.getAttribute('data-tab');
      saveSettings(); renderPopup();
    },

    'set-enabled': (t) => {
      settings.enabled = t.checked; saveSettings(); applyAll(); renderPopup();
    },

    'set-wand-subgroup-click-fix': (t) => {
      settings.wandSubgroupClickFixEnabled = !!t.checked;
      saveSettings();
    },

    'toggle-select': (t) => {
      const wrap = t.closest('.mc3-select-wrap');
      if (!wrap) return;
      if (wrap.classList.contains('mc3-open')) closeCustomSelects();
      else openCustomSelect(wrap);
    },

    'set-qr-display-mode': (t, e) => {
      const val = t.getAttribute('data-value') || t.value;
      if (!Store.isValidQrDisplayMode(val)) return;
      settings.qrDisplayMode = val;
      saveSettings();
      applyAll();
      const wrap = t.closest ? t.closest('.mc3-select-wrap') : null;
      if (wrap) {
        const trigger = wrap.querySelector('.mc3-select');
        const textEl = wrap.querySelector('.mc3-select-text');
        const modeEntry = Store.QR_DISPLAY_MODES.find(([k]) => k === val);
        if (trigger) trigger.setAttribute('data-value', val);
        if (textEl && modeEntry) textEl.textContent = modeEntry[1];
        for (const opt of wrap.querySelectorAll('.mc3-select-option')) {
          const isActive = opt.getAttribute('data-value') === val;
          opt.classList.toggle('active', isActive);
          opt.setAttribute('aria-selected', isActive ? 'true' : 'false');
        }
        closeCustomSelects();
        if (e && e.detail === 0 && trigger) trigger.focus();
      }
    },

    'set-colmode': (t) => { setColumnMode(t.getAttribute('data-val')); renderPopup(); },

    'set-group-enabled': (t) => {
      const gid = t.getAttribute('data-gid');
      settings.groupEnabled[gid] = settings.groupEnabled[gid] === false;
      saveSettings(); applyAll(); renderPopup();
    },

    'set-customcss': (t) => { settings.isolateCustomCss = t.checked; saveSettings(); applyAll(); renderPopup(); },

    'set-custom-color': (t) => {
      settings.customFontColorEnabled = !!t.checked;
      if (settings.customFontColorEnabled) {
        if (!settings.customFontColor) {
          settings.customFontColor = detectInitialRgb(doc.getElementById('mc3-popup'));
        }
      }
      saveSettings();
      applyFontColor();
      renderPopup();
    },

    'reset-custom-color': () => {
      settings.customFontColor = detectInitialRgb(doc.getElementById('mc3-popup'));
      saveSettings();
      applyFontColor();
      renderPopup();
    },

    'export-config': () => {
      Store.exportJSON();
    },

    'import-config': () => {
      const fileInput = doc.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = '.json,application/json';
      fileInput.style.display = 'none';
      const cleanup = () => {
        if (fileInput && fileInput.parentNode) {
          fileInput.parentNode.removeChild(fileInput);
        }
      };
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) {
          cleanup();
          return;
        }
        const reader = new FileReader();
        reader.onload = (evt) => {
          try {
            Store.importJSON(evt.target.result);
            alert('配置已成功导入并覆盖生效喵！');
          } catch (err) {
            alert('导入失败喵：' + (err.message || '未知错误'));
          } finally {
            cleanup();
          }
        };
        reader.onerror = () => {
          alert('读取文件失败喵！');
          cleanup();
        };
        reader.readAsText(file);
      });
      fileInput.addEventListener('cancel', cleanup);
      doc.body.appendChild(fileInput);
      fileInput.click();
      setTimeout(cleanup, 60000);
    },

    'clear-data': () => { if (confirm('确定要清除所有插件数据并恢复原始状态吗？')) resetAll(); },

    'toggle-group': (t, e) => {
      if (e && e.target && e.target.closest('.mc3-icon-btn, .mc3-toggle, input')) return;
      const groupId = t.getAttribute('data-gid');
      const card = t.closest('.mc3-card');
      const willCollapse = card ? !card.classList.contains('mc3-collapsed') : !settings.groupCollapsed[groupId];
      settings.groupCollapsed[groupId] = willCollapse;
      if (card) {
        const rowCount = card.querySelectorAll('.mc3-row').length;
        card.style.setProperty('--mc3-dur', calcCollapseDuration(rowCount) + 's');
        card.classList.toggle('mc3-collapsed', willCollapse);
      }
      saveSettings();
    },

    'toggle-hide': (t) => {
      const k = t.getAttribute('data-key');
      if (settings.hidden[k]) delete settings.hidden[k]; else settings.hidden[k] = true;
      saveSettings(); applyAll(); renderPopup();
    },

    'toggle-col': (t) => {
      const k = t.getAttribute('data-key');
      const newCol = Number(t.getAttribute('data-col')) === 1 ? 0 : 1;
      settings.column[k] = newCol;
      if (newCol === 1 && settings.columnMode === 'single') settings.columnMode = 'dual';
      saveSettings(); applyAll(); renderPopup();
    },

    'add-subgroup': (t) => { Subgroups.add(t.getAttribute('data-gid')); renderPopup(); },

    'delete-subgroup': (t) => {
      const gid = t.getAttribute('data-gid');
      const sgId = t.getAttribute('data-sgid');
      const sg = Subgroups.getById(gid, sgId);
      const name = sg ? sg.name : '未知分组';
      if (!confirm('确定要删除子分组"' + name + '"吗？\n分组内所有条目将按当前顺序回到列表中。')) return;
      Subgroups.remove(gid, sgId);
      applyAll(); renderPopup();
    },

    'toggle-subgroup': (t, e) => {
      if (e && e.target && e.target.closest('.mc3-handle, .mc3-icon-btn, .mc3-toggle, input')) return;
      const gid = t.getAttribute('data-gid');
      const sgId = t.getAttribute('data-sgid');
      const sg = Subgroups.getById(gid, sgId);
      const sgEl = t.closest('.mc3-subgroup');
      if (!sg) return;
      sg.collapsed = sgEl ? !sgEl.classList.contains('mc3-collapsed') : !sg.collapsed;
      if (sgEl) {
        const sgRowCount = sgEl.querySelectorAll('.mc3-row').length;
        sgEl.style.setProperty('--mc3-dur', calcCollapseDuration(sgRowCount) + 's');
        sgEl.classList.toggle('mc3-collapsed', sg.collapsed);
      }
      saveSettings(); applyAll();
    },

    'toggle-sg-hide': (t) => {
      const sg = Subgroups.getById(t.getAttribute('data-gid'), t.getAttribute('data-sgid'));
      if (!sg) return;
      const allHidden = sg.memberKeys.length > 0 && sg.memberKeys.every((k) => !!settings.hidden[k]);
      for (const k of sg.memberKeys) {
        if (allHidden) delete settings.hidden[k]; else settings.hidden[k] = true;
      }
      saveSettings(); applyAll(); renderPopup();
    },

    'toggle-sg-col': (t) => {
      const sg = Subgroups.getById(t.getAttribute('data-gid'), t.getAttribute('data-sgid'));
      if (sg) {
        sg.column = sg.column === 1 ? 0 : 1;
        if (sg.column === 1 && settings.columnMode === 'single') settings.columnMode = 'dual';
        saveSettings(); applyAll(); renderPopup();
      }
    },

    'start-rename-sg': (t) => {
      const gid = t.getAttribute('data-gid');
      const sgId = t.getAttribute('data-sgid');
      const header = t.closest('.mc3-subgroup-header');
      const nameSpan = (header && header.querySelector('.mc3-subgroup-name')) ||
        doc.querySelector('.mc3-subgroup-name[data-sgid="' + sgId + '"][data-gid="' + gid + '"]');
      const sg = Subgroups.getById(gid, sgId);
      if (!nameSpan || !sg) return;
      const input = doc.createElement('input');
      input.type = 'text';
      input.className = 'mc3-rename-input';
      input.value = sg.name;
      nameSpan.replaceWith(input);
      input.focus();
      input.select();
      input.addEventListener('click', (ev) => ev.stopPropagation());
      input.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      let done = false;
      const finishRename = () => {
        if (done) return;
        done = true;
        Subgroups.rename(gid, sgId, input.value.trim() || '新建分组');
        applyAll(); renderPopup();
      };
      input.addEventListener('blur', finishRename);
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); }
        if (ev.key === 'Escape') { ev.preventDefault(); done = true; renderPopup(); }
      });
    },

    'add-custom-selector': () => {
      const input = doc.getElementById('mc3-custom-selector-input');
      const res = CustomSelectors.add(input ? input.value.trim() : '');
      if (!res.success) { alert(res.error); if (input) input.focus(); } else { renderPopup(); }
    },

    'delete-custom-selector': (t) => { CustomSelectors.remove(t.getAttribute('data-custom-id')); renderPopup(); },

    'add-excluded-selector': () => {
      const input = doc.getElementById('mc3-excluded-selector-input');
      const res = ExcludedSelectors.add(input ? input.value : '');
      if (!res.success) { alert(res.error); if (input) input.focus(); } else { renderPopup(); }
    },
    'delete-excluded-selector': (t) => { ExcludedSelectors.remove(t.getAttribute('data-excluded-id')); renderPopup(); },

    'toggle-custom-hide': (t) => {
      const id = t.getAttribute('data-custom-id');
      if (settings.hidden[id]) delete settings.hidden[id]; else settings.hidden[id] = true;
      saveSettings(); applyAll(); renderPopup();
    },
  };

  function onPopupClick(e) {
    closeCustomSelectsOutside(e.target);
    const t = e.target.closest('[data-action]'); if (!t || t.tagName === 'SELECT') return;
    const handler = POPUP_ACTIONS[t.getAttribute('data-action')];
    if (handler) handler(t, e);
  }

  // ── 拖拽 ──
  let dragMeta = null; // { row, list, gid, key, startSgId, isSg }

  function findDropTarget(ev) {
    const el = doc.elementFromPoint(ev.clientX, ev.clientY);
    if (!el) return null;
    const items = el.closest('.mc3-subgroup-items');
    if (items) return items;
    const sg = el.closest('.mc3-subgroup');
    if (sg) { const sgItems = sg.querySelector('.mc3-subgroup-items'); if (sgItems) return sgItems; }
    return null;
  }

  function findInsertAfter(container, row, clientY) {
    let after = null;
    for (const child of container.children) {
      if (child === row) continue;
      if (!child.classList.contains('mc3-row') && !child.classList.contains('mc3-subgroup')) continue;
      if (child.classList.contains('mc3-empty-tip')) continue;
      const rc = child.getBoundingClientRect();
      if (clientY < rc.top + rc.height / 2) { after = child; break; }
    }
    if (after) container.insertBefore(row, after);
    else container.appendChild(row);
  }

  function onPopupPointerDown(e) {
    closeCustomSelectsOutside(e.target);
    const handle = e.target.closest('.mc3-handle'); if (!handle) return;
    const isSgHandle = handle.classList.contains('mc3-sg-handle');
    let dragEl, list;
    if (isSgHandle) {
      dragEl = handle.closest('.mc3-subgroup'); if (!dragEl) return;
      list = dragEl.closest('.mc3-list'); if (!list) return;
    } else {
      dragEl = handle.closest('.mc3-row'); if (!dragEl) return;
      list = dragEl.closest('.mc3-list'); if (!list) return;
    }
    e.preventDefault();

    const gid = list.getAttribute('data-gid');
    const key = isSgHandle ? null : dragEl.getAttribute('data-key');
    const startSg = key ? Subgroups.getForKey(gid, key) : null;
    const startSgId = startSg ? startSg.id : null;

    dragEl.classList.add('mc3-drag');
    try { dragEl.setPointerCapture(e.pointerId); } catch (_) {}

    dragMeta = { row: dragEl, list, gid, key, startSgId, isSg: isSgHandle };
    const allSubgroups = list.querySelectorAll('.mc3-subgroup');

    const move = (ev) => {
      if (gid === 'mesButtons' || gid === 'sendForm') {
        const elAtPoint = doc.elementFromPoint(ev.clientX, ev.clientY);
        const mesList = elAtPoint ? elAtPoint.closest('.mc3-mes-list[data-gid="' + gid + '"]') : null;
        for (const ml of doc.querySelectorAll('.mc3-mes-list[data-gid="' + gid + '"]')) ml.classList.remove('mc3-drop-target');
        if (mesList) {
          mesList.classList.add('mc3-drop-target');
          if (dragEl.parentNode !== mesList) mesList.appendChild(dragEl);
          findInsertAfter(mesList, dragEl, ev.clientY);
        }
        dragMeta._lastX = ev.clientX; dragMeta._lastY = ev.clientY;
        return;
      }

      if (gid === 'extensionsSettings') {
        const elAtPoint = doc.elementFromPoint(ev.clientX, ev.clientY);
        for (const ml of doc.querySelectorAll('.mc3-mes-list[data-gid="extensionsSettings"]')) ml.classList.remove('mc3-drop-target');
        for (const s of doc.querySelectorAll('.mc3-subgroup[data-gid="extensionsSettings"]')) s.classList.remove('mc3-drop-target');

        if (isSgHandle) {
          const extList = elAtPoint ? elAtPoint.closest('.mc3-mes-list[data-gid="extensionsSettings"]') : null;
          if (extList) {
            extList.classList.add('mc3-drop-target');
            if (dragEl.parentNode !== extList) extList.appendChild(dragEl);
            findInsertAfter(extList, dragEl, ev.clientY);
          }
        } else {
          const dropTarget = findDropTarget(ev);
          if (dropTarget) {
            const parentSg = dropTarget.closest('.mc3-subgroup');
            if (parentSg) parentSg.classList.add('mc3-drop-target');
            findInsertAfter(dropTarget, dragEl, ev.clientY);
          } else {
            const extList = elAtPoint ? elAtPoint.closest('.mc3-mes-list[data-gid="extensionsSettings"]') : null;
            if (extList) {
              extList.classList.add('mc3-drop-target');
              if (dragEl.parentNode !== extList) extList.appendChild(dragEl);
              findInsertAfter(extList, dragEl, ev.clientY);
            }
          }
        }
        dragMeta._lastX = ev.clientX; dragMeta._lastY = ev.clientY;
        return;
      }

      if (isSgHandle) {
        findInsertAfter(list, dragEl, ev.clientY);
      } else {
        const dropTarget = findDropTarget(ev);
        for (const s of allSubgroups) s.classList.remove('mc3-drop-target');
        if (dropTarget) {
          const parentSg = dropTarget.closest('.mc3-subgroup');
          if (parentSg) parentSg.classList.add('mc3-drop-target');
          findInsertAfter(dropTarget, dragEl, ev.clientY);
        } else {
          if (dragEl.parentNode !== list) list.appendChild(dragEl);
          findInsertAfter(list, dragEl, ev.clientY);
        }
      }
      dragMeta._lastX = ev.clientX; dragMeta._lastY = ev.clientY;
    };

    const up = (ev) => {
      doc.removeEventListener('pointermove', move);
      doc.removeEventListener('pointerup', up);
      try { dragEl.releasePointerCapture(ev ? ev.pointerId : 0); } catch (_) {}
      dragEl.classList.remove('mc3-drag');

      const lastX = (ev && ev.clientX !== undefined) ? ev.clientX : (dragMeta._lastX || 0);
      const lastY = (ev && ev.clientY !== undefined) ? ev.clientY : (dragMeta._lastY || 0);

      if (gid === 'mesButtons' || gid === 'sendForm') {
        for (const ml of doc.querySelectorAll('.mc3-mes-list[data-gid="' + gid + '"]')) ml.classList.remove('mc3-drop-target');
        let finalColList = dragEl.closest('.mc3-mes-list');
        if (!finalColList) {
          const elAtPoint = doc.elementFromPoint(lastX, lastY);
          finalColList = elAtPoint ? elAtPoint.closest('.mc3-mes-list[data-gid="' + gid + '"]') : null;
        }
        if (finalColList) settings.column[dragMeta.key] = Number(finalColList.getAttribute('data-col'));

        const orderedKeys = [];
        for (const colSel of ['.mc3-mes-list[data-gid="' + gid + '"][data-col="0"]', '.mc3-mes-list[data-gid="' + gid + '"][data-col="1"]']) {
          const colList = doc.querySelector(colSel);
          if (!colList) continue;
          for (const row of colList.querySelectorAll('.mc3-row[data-key]')) {
            const k = row.getAttribute('data-key');
            if (k && orderedKeys.indexOf(k) === -1) orderedKeys.push(k);
          }
        }
        commitReorder(gid, orderedKeys);
        saveSettings(); applyAll(); renderPopup();
        dragMeta = null;
        return;
      }

      if (gid === 'extensionsSettings') {
        for (const ml of doc.querySelectorAll('.mc3-mes-list[data-gid="extensionsSettings"], .mc3-subgroup[data-gid="extensionsSettings"]')) {
          ml.classList.remove('mc3-drop-target');
        }

        if (isSgHandle) {
          let finalColList = dragEl.closest('.mc3-mes-list[data-col]');
          if (!finalColList) {
            const elAtPoint = doc.elementFromPoint(lastX, lastY);
            finalColList = elAtPoint ? elAtPoint.closest('.mc3-mes-list[data-col]') : null;
          }
          if (finalColList) {
            const colNum = Number(finalColList.getAttribute('data-col'));
            const sgId = dragEl.getAttribute('data-sgid');
            const sg = Subgroups.getById('extensionsSettings', sgId);
            if (sg) {
              sg.column = colNum;
              if (colNum === 1 && settings.columnMode === 'single') settings.columnMode = 'dual';
            }
          }
        } else {
          const finalTarget = findDropTarget({ clientX: lastX, clientY: lastY }) || dragEl.closest('.mc3-subgroup-items');
          const targetSgId = finalTarget ? finalTarget.getAttribute('data-sgid') : null;
          if (targetSgId && targetSgId !== dragMeta.startSgId) {
            Subgroups.addKey(gid, targetSgId, dragMeta.key);
            const targetSg = Subgroups.getById(gid, targetSgId);
            if (targetSg && targetSg.column !== undefined) {
              settings.column[dragMeta.key] = targetSg.column;
              if (targetSg.column === 1 && settings.columnMode === 'single') settings.columnMode = 'dual';
            }
          } else if (!targetSgId && dragMeta.startSgId) {
            Subgroups.removeKey(gid, dragMeta.key);
            let finalColList = dragEl.closest('.mc3-mes-list[data-col]');
            if (!finalColList) {
              const elAtPoint = doc.elementFromPoint(lastX, lastY);
              finalColList = elAtPoint ? elAtPoint.closest('.mc3-mes-list[data-col]') : null;
            }
            if (finalColList) {
              const colNum = Number(finalColList.getAttribute('data-col'));
              settings.column[dragMeta.key] = colNum;
              if (colNum === 1 && settings.columnMode === 'single') settings.columnMode = 'dual';
            }
          } else if (!targetSgId && !dragMeta.startSgId) {
            let finalColList = dragEl.closest('.mc3-mes-list[data-col]');
            if (!finalColList) {
              const elAtPoint = doc.elementFromPoint(lastX, lastY);
              finalColList = elAtPoint ? elAtPoint.closest('.mc3-mes-list[data-col]') : null;
            }
            if (finalColList) {
              const colNum = Number(finalColList.getAttribute('data-col'));
              settings.column[dragMeta.key] = colNum;
              if (colNum === 1 && settings.columnMode === 'single') settings.columnMode = 'dual';
            }
          }
        }

        const orderedKeys = [];
        const collectKeys = (el) => {
          if (el.classList.contains('mc3-row')) {
            const rk = el.getAttribute('data-key');
            if (rk && orderedKeys.indexOf(rk) === -1) orderedKeys.push(rk);
          } else if (el.classList.contains('mc3-subgroup')) {
            const sg = Subgroups.getById('extensionsSettings', el.getAttribute('data-sgid'));
            if (sg && sg.collapsed) {
              const oldMap = settings.order['extensionsSettings'] || {};
              const members = sg.memberKeys.slice().sort((a, b) => (oldMap[a] || 0) - (oldMap[b] || 0));
              for (const m of members) if (orderedKeys.indexOf(m) === -1) orderedKeys.push(m);
            } else {
              for (const child of el.children) collectKeys(child);
            }
          } else {
            for (const child of el.children) collectKeys(child);
          }
        };

        for (const colSel of ['.mc3-mes-list[data-gid="extensionsSettings"][data-col="0"]', '.mc3-mes-list[data-gid="extensionsSettings"][data-col="1"]']) {
          const colList = doc.querySelector(colSel);
          if (colList) {
            persistSubgroupPositions(colList, 'extensionsSettings');
            for (const child of colList.children) collectKeys(child);
          }
        }

        commitReorder('extensionsSettings', orderedKeys);
        saveSettings(); applyAll(); renderPopup();
        dragMeta = null;
        return;
      }

      for (const s of allSubgroups) s.classList.remove('mc3-drop-target');

      if (!isSgHandle) {
        const finalTarget = findDropTarget({ clientX: lastX, clientY: lastY });
        const targetSgId = finalTarget ? finalTarget.getAttribute('data-sgid') : null;
        if (targetSgId && targetSgId !== dragMeta.startSgId) {
          Subgroups.addKey(dragMeta.gid, targetSgId, dragMeta.key);
        } else if (!targetSgId && dragMeta.startSgId) {
          Subgroups.removeKey(dragMeta.gid, dragMeta.key);
        }
      }

      const orderedKeys = [];
      const collectKeys = (el) => {
        if (el.classList.contains('mc3-row')) {
          const rk = el.getAttribute('data-key');
          if (rk) orderedKeys.push(rk);
        } else if (el.classList.contains('mc3-subgroup')) {
          const sg = Subgroups.getById(dragMeta.gid, el.getAttribute('data-sgid'));
          if (sg && sg.collapsed) {
            const oldMap = settings.order[dragMeta.gid] || {};
            const members = sg.memberKeys.slice().sort((a, b) => (oldMap[a] || 0) - (oldMap[b] || 0));
            for (const m of members) orderedKeys.push(m);
          } else {
            for (const child of el.children) collectKeys(child);
          }
        } else {
          for (const child of el.children) collectKeys(child);
        }
      };
      collectKeys(list);
      persistSubgroupPositions(list, dragMeta.gid);
      commitReorder(dragMeta.gid, orderedKeys);
      saveSettings(); applyAll(); renderPopup();
      dragMeta = null;
    };

    doc.addEventListener('pointermove', move);
    doc.addEventListener('pointerup', up);
  }

  // ─── §12  LAUNCHERS ──────────────────────────────────────────────────────────

  function makeWandLauncher() {
    const el = doc.createElement('div');
    el.id = 'mc3-launcher-wand';
    el.className = 'list-group-item flex-container flexGap5 interactable';
    el.style.cursor = 'pointer';
    el.innerHTML = '<i class="fa-solid fa-bars-staggered"></i><span>菜单精简器</span>';
    el.addEventListener('click', openPopup);
    return el;
  }

  function makePanelLauncher() {
    const d = doc.createElement('div');
    d.id = 'mc3-launcher-panel';
    d.className = 'inline-drawer';
    d.innerHTML =
      '<div class="inline-drawer-toggle inline-drawer-header">' +
        '<b>菜单精简器</b>' +
        '<div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>' +
      '</div>' +
      '<div class="inline-drawer-content" style="display:none">' +
        '<label class="checkbox_label" style="display:flex;gap:6px;align-items:center;margin:4px 2px"><input type="checkbox" id="mc3-enable-cb"><span>启用插件</span></label>' +
        '<div id="mc3-open-btn" class="menu_button" style="cursor:pointer;width:fit-content">打开操作面板</div>' +
      '</div>';
    const content = d.querySelector('.inline-drawer-content');
    const icon = d.querySelector('.inline-drawer-icon');
    d.querySelector('.inline-drawer-header').addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      const openNow = content.style.display !== 'none';
      content.style.display = openNow ? 'none' : 'block';
      icon.classList.toggle('up', !openNow); icon.classList.toggle('down', openNow);
    });
    d.querySelector('#mc3-enable-cb').addEventListener('change', (e) => { settings.enabled = e.target.checked; saveSettings(); applyAll(); });
    d.querySelector('#mc3-open-btn').addEventListener('click', (e) => { e.stopPropagation(); openPopup(); });
    return d;
  }

  let slashRegistered = false;
  function setupLaunchers() {
    const wand = doc.getElementById('extensionsMenu');
    if (wand && !isExcluded(wand) && !doc.getElementById('mc3-launcher-wand')) wand.appendChild(makeWandLauncher());
    const panel = doc.getElementById('extensions_settings');
    if (panel && !isExcluded(panel) && !doc.getElementById('mc3-launcher-panel')) panel.insertBefore(makePanelLauncher(), panel.firstChild);
    const cb = doc.getElementById('mc3-enable-cb'); if (cb) cb.checked = !!settings.enabled;
    if (!slashRegistered) {
      try {
        const ctx = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null;
        if (ctx && typeof ctx.registerSlashCommand === 'function') {
          ctx.registerSlashCommand('menucleaner', () => { openPopup(); return ''; }, [], '打开菜单精简器', true, true);
          slashRegistered = true;
        }
      } catch (e) {}
    }
  }

  // ─── §13  BOOTSTRAP ──────────────────────────────────────────────────────────

  function init() {
    Store.load();
    doc.addEventListener('focusin', onQrFocusChange, true);
    doc.addEventListener('focusout', onQrFocusChange, true);
    setupObserver();
    const records = applyAll();
    setupLaunchers();
    [600, 1800, 4000, 8000, 12000, 16000].forEach((d) => {
      win.setTimeout(() => {
        if (!suppressObserver) {
          ensureContainersObserved();
          applyAll();
        }
      }, d);
    });
    win.__mc3 = {
      version: VERSION,
      settings,
      groups: GROUPS,
      getGroup,
      scanGroup, scanMesButtons, scanCurated, scanAll,
      applyAll, applyMesButtons, clearMesButtons,
      ensureContainersObserved,
      renderMesButtonsCard, applyPseudoSubgroups, applyCustomSelectors,
      addCustomSelector: (sel, label) => CustomSelectors.add(sel, label),
      deleteCustomSelector: (id) => CustomSelectors.remove(id),
      addExcludedSelector: (sel, label) => ExcludedSelectors.add(sel, label),
      deleteExcludedSelector: (id) => ExcludedSelectors.remove(id),
      isExcluded,
      setColumnMode,
      openPopup, closePopup, resetAll, applyFontColor,
      save: saveSettings,
      exportConfig: (opts) => Store.exportJSON(opts),
      importConfig: (jsonOrObj) => {
        const text = typeof jsonOrObj === 'string' ? jsonOrObj : JSON.stringify(jsonOrObj);
        return Store.importJSON(text);
      },
      validateConfig: (obj) => Store.validate(obj),
      addSubgroup: (gid) => Subgroups.add(gid),
      deleteSubgroup: (gid, sgId) => Subgroups.remove(gid, sgId),
      renameSubgroup: (gid, sgId, name) => Subgroups.rename(gid, sgId, name),
      getSubgroupForKey: (gid, key) => Subgroups.getForKey(gid, key),
      records,
      extensionRecordsCache,
    };
    console.log('[菜单精简器] 初始化完成：管理 UI 就绪（魔棒"菜单精简器"或 /menucleaner 打开）');
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
