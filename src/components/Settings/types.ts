export type SettingsTabId =
  | 'account'
  | 'appearance'
  | 'theme'
  | 'wallpaper'
  | 'general'
  | 'searchEngine'
  | 'time'
  | 'data';

export interface SettingsNavItem {
  id: SettingsTabId;
  label: string;
  description: string;
}

export interface SettingsNavGroup {
  groupLabel: string;
  items: SettingsNavItem[];
}

export const SETTINGS_NAV_GROUPS: SettingsNavGroup[] = [
  {
    groupLabel: '账户',
    items: [
      {
        id: 'account',
        label: '账号与云同步',
        description: '个人资料、账号安全与跨设备数据同步策略',
      },
    ],
  },
  {
    groupLabel: '外观',
    items: [
      {
        id: 'appearance',
        label: '玻璃与外观',
        description: '搜索框与书签卡片的柔光透明度、色调和圆角',
      },
      {
        id: 'theme',
        label: '主题与显示',
        description: '深浅模式切换、页面动效与壁纸暗角遮罩',
      },
      {
        id: 'wallpaper',
        label: '壁纸与图库',
        description: '每日必应高清源、自定义上传与本地壁纸库管理',
      },
    ],
  },
  {
    groupLabel: '体验',
    items: [
      {
        id: 'general',
        label: '基础与交互',
        description: '视差背景、链接打开习惯、氛围粒子与 AI 快捷入口',
      },
      {
        id: 'searchEngine',
        label: '搜索引擎',
        description: '启用内置搜索引擎或配置自定义搜索源',
      },
      {
        id: 'time',
        label: '时间与倒计时',
        description: '时钟样式、日期字段组合以及午休下班倒计时',
      },
    ],
  },
  {
    groupLabel: '系统',
    items: [
      {
        id: 'data',
        label: '数据与隐私',
        description: '卡片快捷新建、使用统计、备份恢复、隐私控制与图标修复',
      },
    ],
  },
];

export const ALL_SETTINGS_TABS: SettingsNavItem[] = SETTINGS_NAV_GROUPS.flatMap((g) => g.items);

export interface SettingsSearchEntry {
  settingId: string;
  tabId: SettingsTabId;
  tabLabel: string;
  title: string;
  description: string;
  keywords: string[];
}

export const SETTINGS_SEARCH_INDEX: SettingsSearchEntry[] = [
  {
    settingId: 'accountProfile',
    tabId: 'account',
    tabLabel: '账号与云同步',
    title: '账号管理与安全',
    description: '登录账号、修改头像昵称、密码与第三方绑定',
    keywords: ['账号管理', '登录', '退出', '安全', '密码', '头像', '邮箱', 'account'],
  },
  {
    settingId: 'autoSync',
    tabId: 'account',
    tabLabel: '账号与云同步',
    title: '自动云端同步',
    description: '切换自动同步模式或手动上传/下载云端数据',
    keywords: ['云端同步', '自动同步', '手动同步', '上传', '下载', 'sync'],
  },
  {
    settingId: 'autoSyncInterval',
    tabId: 'account',
    tabLabel: '账号与云同步',
    title: '变更延迟同步',
    description: '设置数据变化后等待自动同步的延迟秒数',
    keywords: ['同步延迟', '同步间隔', '秒数'],
  },
  {
    settingId: 'searchBarOpacity',
    tabId: 'appearance',
    tabLabel: '玻璃与外观',
    title: '搜索框不透明度',
    description: '调节主搜索框的柔光玻璃透明程度',
    keywords: ['搜索框透明度', '不透明度', '毛玻璃', 'opacity'],
  },
  {
    settingId: 'searchBarColor',
    tabId: 'appearance',
    tabLabel: '玻璃与外观',
    title: '搜索框色调',
    description: '自定义搜索框的柔光染色色调',
    keywords: ['搜索框颜色', '配色', '色调', 'color'],
  },
  {
    settingId: 'searchBarBorderRadius',
    tabId: 'appearance',
    tabLabel: '玻璃与外观',
    title: '搜索框圆角',
    description: '在直角、圆角与全圆胶囊之间自由调节',
    keywords: ['圆角', '边框', '胶囊', 'radius'],
  },
  {
    settingId: 'cardOpacity',
    tabId: 'appearance',
    tabLabel: '玻璃与外观',
    title: '卡片不透明度',
    description: '调节桌面网站书签卡片的背景透明程度',
    keywords: ['卡片透明度', '不透明度', '玻璃'],
  },
  {
    settingId: 'cardColor',
    tabId: 'appearance',
    tabLabel: '玻璃与外观',
    title: '卡片色调',
    description: '自定义网站卡片的玻璃染色色调',
    keywords: ['卡片颜色', '卡片色调', '配色'],
  },
  {
    settingId: 'monetColorEnabled',
    tabId: 'appearance',
    tabLabel: '玻璃与外观',
    title: '跟随壁纸莫奈取色',
    description: '自动提取当前壁纸主色，动态渲染亚克力玻璃、控件与光晕',
    keywords: ['莫奈', '莫奈取色', '壁纸取色', '动态取色', '主题色', 'monet', '跟随壁纸'],
  },
  {
    settingId: 'glassQuality',
    tabId: 'appearance',
    tabLabel: '玻璃与外观',
    title: '液态玻璃渲染模式',
    description: '在流畅性能模式与光学折射质量模式之间切换',
    keywords: ['液态玻璃', '折射', 'liquid', '玻璃渲染', '柔光', '精度', '质量模式', '性能模式', '毛玻璃', '模糊', '粗糙', 'quality', 'performance'],
  },
  {
    settingId: 'glassBlur',
    tabId: 'appearance',
    tabLabel: '玻璃与外观',
    title: '背景模糊度',
    description: '统一调节搜索框与书签卡片的液态玻璃模糊程度',
    keywords: ['模糊度', '模糊程度', '清晰', '磨砂', '液态玻璃', '毛玻璃', 'blur', 'backdrop'],
  },
  {
    settingId: 'darkModePreference',
    tabId: 'theme',
    tabLabel: '主题与显示',
    title: '夜间模式',
    description: '跟随系统、始终开启、始终关闭或按时段自动切换',
    keywords: ['深色模式', '夜间模式', '浅色', '定时', '主题', 'dark'],
  },
  {
    settingId: 'animationStyle',
    tabId: 'theme',
    tabLabel: '主题与显示',
    title: '动画样式',
    description: '选择简约平滑或灵动弹簧交互动效',
    keywords: ['动画', '弹簧', '流畅', '动效'],
  },
  {
    settingId: 'darkOverlayMode',
    tabId: 'theme',
    tabLabel: '主题与显示',
    title: '壁纸暗角遮罩',
    description: '控制背景暗角压暗策略，提升文字可读性',
    keywords: ['壁纸遮罩', '黑色遮罩', '暗角', '智能遮罩'],
  },
  {
    settingId: 'wallpaperSource',
    tabId: 'wallpaper',
    tabLabel: '壁纸与图库',
    title: '每日必应 / 自定义壁纸',
    description: '切换必应高清壁纸源或上传自定义图片、MP4 视频壁纸',
    keywords: ['壁纸', '必应', '4k', '1080p', '自定义壁纸', '视频壁纸', '上传壁纸'],
  },
  {
    settingId: 'wallpaperLibrary',
    tabId: 'wallpaper',
    tabLabel: '壁纸与图库',
    title: '本地壁纸库',
    description: '预览、切换、下载或删除已保存的自定义壁纸',
    keywords: ['壁纸库', '壁纸管理', '画廊', '预览壁纸'],
  },
  {
    settingId: 'parallaxEnabled',
    tabId: 'general',
    tabLabel: '基础与交互',
    title: '视差背景效果',
    description: '控制主页壁纸是否随鼠标移动产生轻微景深偏移',
    keywords: ['视差', '鼠标跟随', '背景移动', '基础功能'],
  },
  {
    settingId: 'searchInNewTab',
    tabId: 'general',
    tabLabel: '基础与交互',
    title: '链接打开方式',
    description: '设置搜索与卡片是在新标签页打开还是当前页跳转',
    keywords: ['新标签页', '跳转', '链接打开'],
  },
  {
    settingId: 'autoSortEnabled',
    tabId: 'general',
    tabLabel: '基础与交互',
    title: '卡片自动排序',
    description: '按访问次数自动排序卡片或保留手动拖拽位置',
    keywords: ['自动排序', '排序', '访问次数'],
  },
  {
    settingId: 'atmosphereMode',
    tabId: 'general',
    tabLabel: '基础与交互',
    title: '氛围效果与粒子',
    description: '选择雪花、落叶、樱花、萤火虫氛围并调整粒子数量与风力',
    keywords: ['氛围效果', '雪花', '落叶', '樱花', '萤火', '粒子数量', '风力'],
  },
  {
    settingId: 'snowParallaxEnabled',
    tabId: 'general',
    tabLabel: '基础与交互',
    title: '粒子鼠标随动',
    description: '控制氛围粒子是否随鼠标实时偏移，关闭时仅按住左键拖动触发',
    keywords: ['雪花', '落叶', '樱花', '萤火', '粒子', '鼠标随动', '视差', '跟随', '左键'],
  },
  {
    settingId: 'aiIconDisplayMode',
    tabId: 'general',
    tabLabel: '基础与交互',
    title: 'AI 图标样式与排序',
    description: '切换圆形环绕或面板视图，并拖拽排序各 AI 助手入口',
    keywords: ['AI图标', 'ai', 'chatgpt', 'gemini', 'claude', '排序'],
  },
  {
    settingId: 'searchEngineManager',
    tabId: 'searchEngine',
    tabLabel: '搜索引擎',
    title: '搜索引擎管理',
    description: '启停内置搜索引擎或添加、编辑、删除自定义搜索源',
    keywords: ['搜索引擎', 'google', 'bing', 'baidu', '自定义引擎'],
  },
  {
    settingId: 'timeComponentEnabled',
    tabId: 'time',
    tabLabel: '时间与倒计时',
    title: '时间与日期显示',
    description: '开关顶部时钟，自定义年、月、日、星期与精确秒数',
    keywords: ['时间设置', '时钟', '日期', '年份', '月份', '星期', '秒数'],
  },
  {
    settingId: 'workCountdownEnabled',
    tabId: 'time',
    tabLabel: '时间与倒计时',
    title: '午休与下班倒计时',
    description: '悬停时间时显示距离午休或下班的剩余时间',
    keywords: ['下班倒计时', '午休时间', '下班时间', '摸鱼'],
  },
  {
    settingId: 'cardsQuickAction',
    tabId: 'data',
    tabLabel: '数据与隐私',
    title: '卡片收藏与统计',
    description: '快速添加新网站卡片或打开详细使用统计报告',
    keywords: ['卡片管理', '添加卡片', '使用统计', '年度报告'],
  },
  {
    settingId: 'dataBackup',
    tabId: 'data',
    tabLabel: '数据与隐私',
    title: '数据导出与导入备份',
    description: '将书签和全部设置导出为 JSON 文件或从备份恢复',
    keywords: ['数据管理', '导出数据', '导入数据', '备份', '恢复'],
  },
  {
    settingId: 'privacyHelp',
    tabId: 'data',
    tabLabel: '数据与隐私',
    title: '隐私设置、教程与修复图标',
    description: '管理 Cookie 与搜索历史、查看使用教程、清除失效图标缓存',
    keywords: ['隐私设置', '使用教程', '帮助', '修复图标', '图标缓存', '版本'],
  },
];
