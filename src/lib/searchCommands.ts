export type SlashCommandActionType =
  | 'open-todo'
  | 'add-todo'
  | 'open-focus'
  | 'open-workspace'
  | 'open-settings'
  | 'toggle-theme'
  | 'set-theme'
  | 'toggle-monet'
  | 'set-atmosphere'
  | 'trigger-sync'
  | 'tomato-rain'
  | 'toggle-cat'
  | 'open-help'
  | 'open-developer'
  | 'fallback-search';

export type SlashCommandAccent =
  | 'blue'
  | 'emerald'
  | 'purple'
  | 'amber'
  | 'rose'
  | 'indigo'
  | 'teal';

export type SlashCommandCategory = '常用' | '外观' | '系统' | '彩蛋';

export interface SlashCommandItem {
  id: string;
  command: string;
  label: string;
  description: string;
  usage?: string;
  aliases: string[];
  category: SlashCommandCategory;
  icon: string;
  accent: SlashCommandAccent;
  actionType: SlashCommandActionType;
  payload?: string;
  autocompleteText?: string;
  isActive?: boolean;
}

export interface SlashCommandContext {
  darkMode: boolean;
  darkModePreference: 'system' | 'on' | 'off' | 'scheduled';
  monetColorEnabled: boolean;
  atmosphereMode: 'auto' | 'snow' | 'leaf' | 'cherry' | 'firefly' | 'off';
  currentEngineName: string;
}

export type CommandTextMatcher = (
  query: string,
  text: string
) => { matched: boolean; score: number };

const ATMOSPHERE_LABELS: Record<SlashCommandContext['atmosphereMode'], string> = {
  auto: '四季自动',
  snow: '雪花',
  cherry: '樱花',
  leaf: '落叶',
  firefly: '萤火',
  off: '关闭',
};

const THEME_LABELS: Record<SlashCommandContext['darkModePreference'], string> = {
  system: '跟随系统',
  on: '始终深色',
  off: '始终浅色',
  scheduled: '按时切换',
};

/**
 * 判断输入是否为斜杠指令查询（允许前导空格）
 */
export function isSlashCommandQuery(query: string): boolean {
  return query.trimStart().startsWith('/');
}

function buildCoreCommands(ctx: SlashCommandContext): SlashCommandItem[] {
  return [
    {
      id: 'cmd-todo',
      command: '/todo',
      label: '待办清单',
      description: '打开 TODO，或输入 /todo 买牛奶 快速添加',
      usage: '/todo [待办内容]',
      aliases: ['td', '待办', '待办事项', '清单', 'task'],
      category: '常用',
      icon: 'fa-solid fa-check-square',
      accent: 'amber',
      actionType: 'open-todo',
      autocompleteText: '/todo ',
    },
    {
      id: 'cmd-focus',
      command: '/focus',
      label: '番茄专注舱',
      description: '进入禅意专注钟与四季白噪音声景，支持 /focus 45',
      usage: '/focus [分钟数]',
      aliases: ['pomodoro', 'pomo', 'zen', '专注', '番茄钟', '专注舱', '白噪音', '声景'],
      category: '常用',
      icon: 'fa-solid fa-hourglass-half',
      accent: 'rose',
      actionType: 'open-focus',
      autocompleteText: '/focus ',
    },
    {
      id: 'cmd-workspace',
      command: '/workspace',
      label: '工作空间',
      description: '打开 Notion 工作空间面板',
      aliases: ['ws', 'work', 'job', 'notion', '工作空间', '工作', '办公'],
      category: '常用',
      icon: 'fa-solid fa-briefcase',
      accent: 'blue',
      actionType: 'open-workspace',
      autocompleteText: '/workspace',
    },
    {
      id: 'cmd-settings',
      command: '/settings',
      label: '系统设置',
      description: '打开偏好设置面板',
      aliases: ['set', 'setting', 'config', 'pref', '设置', '配置'],
      category: '系统',
      icon: 'fa-solid fa-sliders',
      accent: 'purple',
      actionType: 'open-settings',
      autocompleteText: '/settings',
    },
    {
      id: 'cmd-theme',
      command: '/theme',
      label: '切换主题',
      description: `当前：${THEME_LABELS[ctx.darkModePreference]} · 回车切至${ctx.darkMode ? '浅色' : '深色'}`,
      usage: '/theme [dark|light|system]',
      aliases: ['dark', 'light', 'mode', '主题', '深色', '浅色', '夜间', '暗色'],
      category: '外观',
      icon: ctx.darkMode ? 'fa-solid fa-sun' : 'fa-solid fa-moon',
      accent: 'indigo',
      actionType: 'toggle-theme',
      autocompleteText: '/theme ',
    },
    {
      id: 'cmd-monet',
      command: '/monet',
      label: '莫奈取色',
      description: ctx.monetColorEnabled
        ? '已开启壁纸动态取色 · 点击关闭'
        : '随壁纸主色自动渲染玻璃与光晕 · 点击开启',
      aliases: ['color', 'palette', '莫奈', '取色', '壁纸取色', '配色', '动态取色'],
      category: '外观',
      icon: 'fa-solid fa-palette',
      accent: 'rose',
      actionType: 'toggle-monet',
      isActive: ctx.monetColorEnabled,
      autocompleteText: '/monet',
    },
    {
      id: 'cmd-atmosphere',
      command: '/atmosphere',
      label: '氛围特效',
      description: `当前：${ATMOSPHERE_LABELS[ctx.atmosphereMode]} · 支持 auto / snow / cherry / leaf / firefly / off`,
      usage: '/atmosphere [模式]',
      aliases: ['atmos', 'fx', 'effect', '氛围', '特效', '粒子'],
      category: '外观',
      icon: 'fa-solid fa-wand-magic-sparkles',
      accent: 'teal',
      actionType: 'set-atmosphere',
      payload: 'auto',
      autocompleteText: '/atmosphere ',
    },
    {
      id: 'cmd-sync',
      command: '/sync',
      label: '云端同步',
      description: '立即同步书签与设置到云端',
      aliases: ['cloud', '同步', '云同步', '备份'],
      category: '系统',
      icon: 'fa-solid fa-cloud-arrow-up',
      accent: 'emerald',
      actionType: 'trigger-sync',
      autocompleteText: '/sync',
    },
    {
      id: 'cmd-rain',
      command: '/rain',
      label: '番茄雨',
      description: '来一场解压的番茄雨彩蛋',
      aliases: ['tomato', '番茄', '番茄雨', '西红柿', '彩蛋'],
      category: '彩蛋',
      icon: 'fa-solid fa-cloud-rain',
      accent: 'rose',
      actionType: 'tomato-rain',
      autocompleteText: '/rain',
    },
    {
      id: 'cmd-cat',
      command: '/cat',
      label: '召唤 / 摸摸小猫',
      description: '召唤桌面小猫回来，或远程摸摸头逗它开心',
      aliases: ['meow', 'kitty', '猫', '小猫', '猫咪', '召唤小猫'],
      category: '彩蛋',
      icon: 'fa-solid fa-cat',
      accent: 'amber',
      actionType: 'toggle-cat',
      autocompleteText: '/cat',
    },
    {
      id: 'cmd-help',
      command: '/help',
      label: '帮助文档',
      description: '查看完整使用手册与技巧',
      aliases: ['doc', 'guide', '帮助', '指南', '教程', '文档'],
      category: '系统',
      icon: 'fa-solid fa-circle-question',
      accent: 'teal',
      actionType: 'open-help',
      autocompleteText: '/help',
    },
    {
      id: 'cmd-me',
      command: '/me',
      label: '关于作者',
      description: '查看开发者信息与彩蛋页',
      aliases: ['author', 'developer', 'about', '作者', '开发者', '关于'],
      category: '系统',
      icon: 'fa-solid fa-user-astronaut',
      accent: 'indigo',
      actionType: 'open-developer',
      autocompleteText: '/me',
    },
  ];
}

function buildAtmosphereSubCommands(ctx: SlashCommandContext): SlashCommandItem[] {
  const items: Array<{
    key: SlashCommandContext['atmosphereMode'];
    label: string;
    description: string;
    icon: string;
    aliases: string[];
  }> = [
    {
      key: 'auto',
      label: '四季自动',
      description: '春樱 · 夏萤 · 秋叶 · 冬雪 自动切换',
      icon: 'fa-solid fa-wand-magic-sparkles',
      aliases: ['auto', 'season', '自动', '四季'],
    },
    {
      key: 'snow',
      label: '雪花飘落',
      description: '冬日双层景深雪花与物理堆叠',
      icon: 'fa-solid fa-snowflake',
      aliases: ['snow', '雪', '雪花', '下雪'],
    },
    {
      key: 'cherry',
      label: '樱花飘落',
      description: '春日柔粉花瓣随风飞舞',
      icon: 'fa-solid fa-spa',
      aliases: ['cherry', 'sakura', '樱', '樱花', '花瓣'],
    },
    {
      key: 'leaf',
      label: '落叶纷飞',
      description: '秋意暖黄落叶飘零',
      icon: 'fa-solid fa-leaf',
      aliases: ['leaf', 'autumn', '叶', '落叶', '秋天'],
    },
    {
      key: 'firefly',
      label: '萤火微光',
      description: '夏夜柔和萤火虫呼吸光晕',
      icon: 'fa-solid fa-fire-flame-simple',
      aliases: ['firefly', 'summer', '萤火', '萤火虫', '夏夜'],
    },
    {
      key: 'off',
      label: '关闭氛围',
      description: '停用背景粒子，节省 GPU 资源',
      icon: 'fa-solid fa-ban',
      aliases: ['off', 'none', 'close', '关闭', '停用'],
    },
  ];

  return items.map((item) => ({
    id: `cmd-atmos-${item.key}`,
    command: `/atmosphere ${item.key}`,
    label: item.label,
    description: item.description,
    aliases: item.aliases,
    category: '外观',
    icon: item.icon,
    accent: 'teal',
    actionType: 'set-atmosphere',
    payload: item.key,
    isActive: ctx.atmosphereMode === item.key,
    autocompleteText: `/atmosphere ${item.key}`,
  }));
}

function buildThemeSubCommands(ctx: SlashCommandContext): SlashCommandItem[] {
  const items: Array<{
    key: 'dark' | 'light' | 'system';
    pref: SlashCommandContext['darkModePreference'];
    label: string;
    description: string;
    icon: string;
    aliases: string[];
  }> = [
    {
      key: 'dark',
      pref: 'on',
      label: '始终深色',
      description: '切换为深色磨砂玻璃质感',
      icon: 'fa-solid fa-moon',
      aliases: ['dark', 'night', 'on', '深色', '夜间', '暗色'],
    },
    {
      key: 'light',
      pref: 'off',
      label: '始终浅色',
      description: '切换为浅色柔光玻璃质感',
      icon: 'fa-solid fa-sun',
      aliases: ['light', 'day', 'off', '浅色', '明亮', '日间'],
    },
    {
      key: 'system',
      pref: 'system',
      label: '跟随系统',
      description: '自动同步操作系统深浅色',
      icon: 'fa-solid fa-desktop',
      aliases: ['system', 'auto', '系统', '跟随系统', '自动'],
    },
  ];

  return items.map((item) => ({
    id: `cmd-theme-${item.key}`,
    command: `/theme ${item.key}`,
    label: item.label,
    description: item.description,
    aliases: item.aliases,
    category: '外观',
    icon: item.icon,
    accent: 'indigo',
    actionType: 'set-theme',
    payload: item.pref,
    isActive: ctx.darkModePreference === item.pref,
    autocompleteText: `/theme ${item.key}`,
  }));
}

function scoreCommand(
  item: SlashCommandItem,
  keyword: string,
  matchText: CommandTextMatcher
): number {
  const q = keyword.toLowerCase();
  const cmdName = item.command.replace(/^\//, '').toLowerCase();
  let best = 0;

  if (cmdName === q) best = Math.max(best, 200);
  else if (cmdName.startsWith(q)) best = Math.max(best, 160);
  else if (cmdName.includes(q)) best = Math.max(best, 110);

  for (const alias of item.aliases) {
    const a = alias.toLowerCase();
    if (a === q) best = Math.max(best, 180);
    else if (a.startsWith(q)) best = Math.max(best, 145);
    else if (a.includes(q)) best = Math.max(best, 100);
    else {
      const py = matchText(q, alias);
      if (py.matched) best = Math.max(best, py.score * 0.85);
    }
  }

  const labelMatch = matchText(q, item.label);
  if (labelMatch.matched) {
    best = Math.max(best, labelMatch.score * 0.9);
  }

  if (item.description.toLowerCase().includes(q) && q.length >= 2) {
    best = Math.max(best, 60);
  }

  return best;
}

/**
 * 解析并筛选 `/` 斜杠指令列表
 */
export function resolveSlashCommands(
  rawQuery: string,
  ctx: SlashCommandContext,
  matchText: CommandTextMatcher
): SlashCommandItem[] {
  const trimmedStart = rawQuery.trimStart();
  if (!trimmedStart.startsWith('/')) return [];

  const body = trimmedStart.slice(1);
  const bodyTrimmed = body.trim();
  const coreCommands = buildCoreCommands(ctx);

  // 1. 仅输入 "/"：返回精炼主指令列表
  if (!bodyTrimmed) {
    return coreCommands;
  }

  // 2. /todo <内容> 或 /todo:<内容> 或 /待办 <内容> → 直接添加待办
  const todoArgMatch = body.match(/^(?:todo|td|待办事项|待办)(?:[\s:：]+)(.*)$/i);
  if (todoArgMatch) {
    const todoText = todoArgMatch[1].trim();
    if (todoText) {
      return [
        {
          id: 'cmd-todo-add-now',
          command: `/todo ${todoText}`,
          label: `添加待办：${todoText}`,
          description: '回车直接加入待办清单，无需打开弹窗',
          aliases: [],
          category: '常用',
          icon: 'fa-solid fa-plus-circle',
          accent: 'emerald',
          actionType: 'add-todo',
          payload: todoText,
          autocompleteText: trimmedStart,
        },
        coreCommands[0],
      ];
    }
    return [
      {
        id: 'cmd-todo-add-hint',
        command: '/todo [内容]',
        label: '继续输入待办内容...',
        description: '回车也可直接打开待办清单',
        aliases: [],
        category: '常用',
        icon: 'fa-solid fa-pencil',
        accent: 'amber',
        actionType: 'open-todo',
        autocompleteText: '/todo ',
      },
    ];
  }

  // 2.5 /focus <分钟数> 快速指定专注时长
  const focusArgMatch = body.match(/^(?:focus|pomodoro|pomo|zen|专注|番茄钟|专注舱)(?:[\s:：]+)(\d{1,3})$/i);
  if (focusArgMatch) {
    const mins = Math.max(1, Math.min(120, parseInt(focusArgMatch[1], 10)));
    return [
      {
        id: 'cmd-focus-custom',
        command: `/focus ${mins}`,
        label: `开始 ${mins} 分钟专注`,
        description: '直接以指定时长开启禅意番茄专注舱',
        aliases: [],
        category: '常用',
        icon: 'fa-solid fa-hourglass-start',
        accent: 'rose',
        actionType: 'open-focus',
        payload: String(mins),
        autocompleteText: `/focus ${mins}`,
      },
      coreCommands.find((c) => c.id === 'cmd-focus')!,
    ];
  }

  // 3. /atmosphere <arg> 或 /atmos <arg> 子命令展开
  const atmosMatch = body.match(/^(?:atmosphere|atmos|fx|氛围|特效)(?:\s+(.*))$/i);
  if (atmosMatch) {
    const subArg = atmosMatch[1].trim();
    const subs = buildAtmosphereSubCommands(ctx);
    if (!subArg) return subs;
    const filtered = subs
      .map((item) => ({ item, score: scoreCommand(item, subArg, matchText) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
    if (filtered.length > 0) return filtered;
  }

  // 4. /theme <arg> 子命令展开
  const themeMatch = body.match(/^(?:theme|主题)(?:\s+(.*))$/i);
  if (themeMatch) {
    const subArg = themeMatch[1].trim();
    const subs = buildThemeSubCommands(ctx);
    if (!subArg) return subs;
    const filtered = subs
      .map((item) => ({ item, score: scoreCommand(item, subArg, matchText) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
    if (filtered.length > 0) return filtered;
  }

  // 5. 常规关键词过滤：主指令 + 可直达的氛围/主题子项
  const subAtmosphere = buildAtmosphereSubCommands(ctx);
  const subThemes = buildThemeSubCommands(ctx);
  const lowerBody = bodyTrimmed.toLowerCase();

  const pool: SlashCommandItem[] = [...coreCommands];
  // 当输入 /atmosphere 或 /theme（无空格）时，同步列出子选项方便直接选择
  if (['atmosphere', 'atmos', 'fx', '氛围', '特效'].includes(lowerBody)) {
    return subAtmosphere;
  }
  if (['theme', '主题'].includes(lowerBody)) {
    return [coreCommands.find((c) => c.id === 'cmd-theme')!, ...subThemes];
  }

  // 其余情况允许直接通过 /snow /雪花 /dark /深色 等直达子项
  pool.push(...subAtmosphere, ...subThemes);

  const scored = pool
    .map((item, order) => ({
      item,
      score: scoreCommand(item, bodyTrimmed, matchText),
      order,
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.order - b.order));

  if (scored.length > 0) {
    return scored.slice(0, 10).map((entry) => entry.item);
  }

  // 6. 无匹配指令时提供回退搜索项
  return [
    {
      id: 'cmd-fallback-search',
      command: trimmedStart,
      label: `使用 ${ctx.currentEngineName} 搜索 "${trimmedStart}"`,
      description: '未找到匹配的快捷指令，按 Enter 直接搜索原文',
      aliases: [],
      category: '系统',
      icon: 'fa-solid fa-magnifying-glass',
      accent: 'emerald',
      actionType: 'fallback-search',
      payload: trimmedStart,
    },
  ];
}
