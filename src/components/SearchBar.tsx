import { useState, useRef, useEffect, useCallback, memo, useMemo, lazy, Suspense } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import {
  EASE_EXIT,
  EASE_FLUENT,
  prefersReducedMotion,
  startParticleLoop,
  useMotionPresets,
} from '@/lib/motionPresets';
import { useTransparency } from '@/contexts/TransparencyContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { processFaviconUrl, isAutoFaviconUrl } from '@/lib/faviconUtils';
import { faviconCache } from '@/lib/faviconCache';
import { loadPinyin, getPinyinModule } from '@/lib/pinyinLoader';
import { userStatsManager } from '@/hooks/useUserStats';
import { useSearchEngine } from '@/contexts/SearchEngineContext';
import { SearchEngineIcon } from '@/components/SearchEngineIcon';
import { buildSearchUrl } from '@/types/searchEngine';
import { WorkspaceFavicon, extractHostname } from '@/components/Workspace/WorkspaceFavicon';
import { highlightMatch, getCategoryDisplayName } from '@/components/Workspace/WorkspaceIcons';
import {
  isSlashCommandQuery,
  resolveSlashCommands,
  SlashCommandAccent,
  SlashCommandItem,
} from '@/lib/searchCommands';
import { getElementCenterOrigin } from '@/lib/radialTransition';

const TodoModal = lazy(() =>
  import('./TodoModal').then((m) => ({ default: m.TodoModal }))
);

const triggerTomatoRain = () => {
  import('./effects/TomatoRain')
    .then((m) => m.createTomatoRain())
    .catch(() => {});
};

// 搜索建议站点图标：优先复用本地 IndexedDB / 内存 Blob 缓存，离线不破图
const SuggestionWebsiteFavicon = memo(function SuggestionWebsiteFavicon({
  url,
  favicon,
  name,
}: {
  url: string;
  favicon: string;
  name: string;
}) {
  const isCustom = !isAutoFaviconUrl(favicon);
  const [src, setSrc] = useState<string>(() => {
    if (isCustom) {
      return processFaviconUrl(favicon, url, favicon);
    }
    const cached = faviconCache.getCachedFavicon(url, false);
    if (cached && cached.startsWith('blob:')) {
      return cached;
    }
    return '';
  });

  useEffect(() => {
    if (isCustom) {
      setSrc(processFaviconUrl(favicon, url, favicon));
      return;
    }
    const memCached = faviconCache.getCachedFavicon(url, false);
    if (memCached && memCached.startsWith('blob:')) {
      setSrc(memCached);
      return;
    }
    let cancelled = false;
    faviconCache
      .getFavicon(url, favicon, false)
      .then((resolved) => {
        if (!cancelled) {
          setSrc(resolved || '/icon/favicon.png');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSrc('/icon/favicon.png');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [url, favicon, isCustom]);

  if (!src) {
    return <div className="w-5 h-5 rounded bg-slate-400/20" aria-hidden="true" />;
  }

  return (
    <img
      src={src}
      alt={name}
      className="w-5 h-5 object-contain"
      loading="lazy"
      draggable="false"
      onError={(e) => {
        const img = e.currentTarget as HTMLImageElement;
        if (!img.dataset.fallbackApplied) {
          img.dataset.fallbackApplied = '1';
          img.src = '/icon/favicon.png';
        }
      }}
    />
  );
});

function getWorkspaceCategoryPillClass(category: string, darkMode: boolean): string {
  if (category === '工作链接') {
    return darkMode
      ? 'bg-blue-400/15 text-blue-300 border-blue-400/20 whitespace-nowrap flex-shrink-0'
      : 'bg-blue-500/10 text-blue-700 border-blue-500/15 whitespace-nowrap flex-shrink-0';
  }
  if (category === '工具链接') {
    return darkMode
      ? 'bg-amber-400/15 text-amber-300 border-amber-400/20 whitespace-nowrap flex-shrink-0'
      : 'bg-amber-500/10 text-amber-700 border-amber-500/15 whitespace-nowrap flex-shrink-0';
  }
  return darkMode
    ? 'bg-white/[0.08] text-slate-300 border-white/[0.1] whitespace-nowrap flex-shrink-0'
    : 'bg-slate-500/10 text-slate-600 border-slate-900/[0.06] whitespace-nowrap flex-shrink-0';
}

function getDistinctDescription(title: string, description?: string): string {
  const desc = (description || '').trim();
  if (!desc) return '';
  const lowerTitle = (title || '').trim().toLowerCase();
  const lowerDesc = desc.toLowerCase();
  if (lowerTitle.includes(lowerDesc) || lowerDesc === lowerTitle) {
    return '';
  }
  return desc;
}

interface WebsiteData {
  id: string;
  name: string;
  url: string;
  favicon: string;
  tags: string[];
  visitCount: number;
  lastVisit: string;
  note?: string;
}

interface WorkspaceSuggestionData {
  id: string;
  title: string;
  url: string;
  description?: string;
  icon?: string;
  category: string;
}

interface AiToolMeta {
  id: string;
  name: string;
  displayName: string;
  subtitle: string;
  link: string;
  icon: string;
  accent: string;
  aliases: string[];
}

type AiSuggestionData = AiToolMeta;

const AI_TOOL_CATALOG: Record<string, AiToolMeta> = {
  chatGPT: {
    id: 'chatGPT',
    name: 'chatGPT',
    displayName: 'ChatGPT',
    subtitle: 'OpenAI 对话助手',
    link: 'https://chatgpt.com/',
    icon: '/icon/chatgpt.svg',
    accent: '#10a37f',
    aliases: ['chatgpt', 'gpt', 'openai', 'chat', 'ai'],
  },
  Gemini: {
    id: 'Gemini',
    name: 'Gemini',
    displayName: 'Gemini',
    subtitle: 'Google 多模态 AI',
    link: 'https://gemini.google.com/',
    icon: '/icon/gemini.svg',
    accent: '#4285f4',
    aliases: ['gemini', 'google ai', 'bard', '双子座', 'ai'],
  },
  Deepseek: {
    id: 'Deepseek',
    name: 'Deepseek',
    displayName: 'DeepSeek',
    subtitle: '深度求索推理模型',
    link: 'https://chat.deepseek.com/',
    icon: '/icon/deepseek.svg',
    accent: '#4d6bfe',
    aliases: ['deepseek', 'ds', '深度求索', 'ai'],
  },
  Kimi: {
    id: 'Kimi',
    name: 'Kimi',
    displayName: 'Kimi',
    subtitle: '月之暗面长文本 AI',
    link: 'https://www.kimi.com/',
    icon: '/icon/kimi.svg',
    accent: '#0ea5e9',
    aliases: ['kimi', 'moonshot', '月之暗面', 'ai'],
  },
  Grok: {
    id: 'Grok',
    name: 'Grok',
    displayName: 'Grok',
    subtitle: 'xAI 实时智能助手',
    link: 'https://grok.x.ai/',
    icon: '/icon/grok.svg',
    accent: '#6366f1',
    aliases: ['grok', 'xai', '马斯克', 'ai'],
  },
  Claude: {
    id: 'Claude',
    name: 'Claude',
    displayName: 'Claude',
    subtitle: 'Anthropic 智能助手',
    link: 'https://claude.ai/',
    icon: '/icon/claude.svg',
    accent: '#d97757',
    aliases: ['claude', 'anthropic', 'cla', 'ai'],
  },
  Mimo: {
    id: 'Mimo',
    name: 'Mimo',
    displayName: 'Xiaomi MiMo',
    subtitle: '小米 AI Studio',
    link: 'https://aistudio.xiaomimimo.com/',
    icon: '/icon/mimo.svg',
    accent: '#f97316',
    aliases: ['mimo', 'xiaomi', '小米', 'ai'],
  },
  Zhipu: {
    id: 'Zhipu',
    name: 'Zhipu',
    displayName: '智谱清言',
    subtitle: 'GLM 大模型助手',
    link: 'https://chatglm.cn/',
    icon: '/icon/zhipu.svg',
    accent: '#3b82f6',
    aliases: ['zhipu', 'glm', 'chatglm', '智谱', '清言', '智谱清言', 'ai'],
  },
  Qwen: {
    id: 'Qwen',
    name: 'Qwen',
    displayName: '通义千问',
    subtitle: '阿里 Qwen 大模型',
    link: 'https://tongyi.com/',
    icon: '/icon/qwen.svg',
    accent: '#7c3aed',
    aliases: ['qwen', 'tongyi', '千问', '通义', '通义千问', '阿里', 'ai'],
  },
};

const COMMAND_ACCENT_STYLES: Record<
  SlashCommandAccent,
  { iconLight: string; iconDark: string; rowLight: string; rowDark: string; badgeLight: string; badgeDark: string }
> = {
  blue: {
    iconLight: 'bg-blue-500/12 text-blue-600 border-blue-500/20',
    iconDark: 'bg-blue-400/15 text-blue-300 border-blue-400/25',
    rowLight: 'bg-blue-500/[0.11] ring-1 ring-inset ring-blue-500/20',
    rowDark: 'bg-blue-400/[0.15] ring-1 ring-inset ring-blue-400/25',
    badgeLight: 'bg-blue-500/12 text-blue-700 border-blue-500/20',
    badgeDark: 'bg-blue-400/15 text-blue-300 border-blue-400/25',
  },
  emerald: {
    iconLight: 'bg-emerald-500/12 text-emerald-600 border-emerald-500/20',
    iconDark: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/25',
    rowLight: 'bg-emerald-500/[0.11] ring-1 ring-inset ring-emerald-500/20',
    rowDark: 'bg-emerald-400/[0.15] ring-1 ring-inset ring-emerald-400/25',
    badgeLight: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/20',
    badgeDark: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/25',
  },
  purple: {
    iconLight: 'bg-purple-500/12 text-purple-600 border-purple-500/20',
    iconDark: 'bg-purple-400/15 text-purple-300 border-purple-400/25',
    rowLight: 'bg-purple-500/[0.11] ring-1 ring-inset ring-purple-500/20',
    rowDark: 'bg-purple-400/[0.15] ring-1 ring-inset ring-purple-400/25',
    badgeLight: 'bg-purple-500/12 text-purple-700 border-purple-500/20',
    badgeDark: 'bg-purple-400/15 text-purple-300 border-purple-400/25',
  },
  amber: {
    iconLight: 'bg-amber-500/12 text-amber-600 border-amber-500/20',
    iconDark: 'bg-amber-400/15 text-amber-300 border-amber-400/25',
    rowLight: 'bg-amber-500/[0.11] ring-1 ring-inset ring-amber-500/20',
    rowDark: 'bg-amber-400/[0.15] ring-1 ring-inset ring-amber-400/25',
    badgeLight: 'bg-amber-500/12 text-amber-700 border-amber-500/20',
    badgeDark: 'bg-amber-400/15 text-amber-300 border-amber-400/25',
  },
  rose: {
    iconLight: 'bg-rose-500/12 text-rose-600 border-rose-500/20',
    iconDark: 'bg-rose-400/15 text-rose-300 border-rose-400/25',
    rowLight: 'bg-rose-500/[0.11] ring-1 ring-inset ring-rose-500/20',
    rowDark: 'bg-rose-400/[0.15] ring-1 ring-inset ring-rose-400/25',
    badgeLight: 'bg-rose-500/12 text-rose-700 border-rose-500/20',
    badgeDark: 'bg-rose-400/15 text-rose-300 border-rose-400/25',
  },
  indigo: {
    iconLight: 'bg-indigo-500/12 text-indigo-600 border-indigo-500/20',
    iconDark: 'bg-indigo-400/15 text-indigo-300 border-indigo-400/25',
    rowLight: 'bg-indigo-500/[0.11] ring-1 ring-inset ring-indigo-500/20',
    rowDark: 'bg-indigo-400/[0.15] ring-1 ring-inset ring-indigo-400/25',
    badgeLight: 'bg-indigo-500/12 text-indigo-700 border-indigo-500/20',
    badgeDark: 'bg-indigo-400/15 text-indigo-300 border-indigo-400/25',
  },
  teal: {
    iconLight: 'bg-teal-500/12 text-teal-600 border-teal-500/20',
    iconDark: 'bg-teal-400/15 text-teal-300 border-teal-400/25',
    rowLight: 'bg-teal-500/[0.11] ring-1 ring-inset ring-teal-500/20',
    rowDark: 'bg-teal-400/[0.15] ring-1 ring-inset ring-teal-400/25',
    badgeLight: 'bg-teal-500/12 text-teal-700 border-teal-500/20',
    badgeDark: 'bg-teal-400/15 text-teal-300 border-teal-400/25',
  },
};

const ATMOSPHERE_FEEDBACK_LABELS: Record<string, string> = {
  auto: '四季自动',
  snow: '雪花飘落',
  cherry: '樱花飘落',
  leaf: '落叶纷飞',
  firefly: '萤火微光',
  off: '已关闭氛围',
};

interface SearchBarProps {
  websites?: WebsiteData[];
  onOpenSettings?: () => void;
  onTriggerSync?: () => void;
  onOpenFocus?: (minutes?: number) => void;
  onToggleCat?: () => void;
}

// 模块级拼音索引缓存：以原文为 key，跨组件重挂载复用，避免重复计算
const pinyinIndexCache = new Map<string, { full: string; first: string; original: string }>();

function getPinyinIndex(text: string) {
  const cached = pinyinIndexCache.get(text);
  if (cached) return cached;

  const py = getPinyinModule();
  if (!py) {
    // 拼音模块尚未加载完成：仅用原文兜底，不写缓存（加载后会重新计算完整索引）
    return { full: '', first: '', original: text.toLowerCase() };
  }

  const result = {
    full: py.pinyin(text, { toneType: 'none', type: 'array' }).join('').toLowerCase(),
    first: py.pinyin(text, { pattern: 'first', type: 'array' }).join('').toLowerCase(),
    original: text.toLowerCase(),
  };
  pinyinIndexCache.set(text, result);
  return result;
}

function SearchBarComponent(props: SearchBarProps = {}) {
  const { websites = [], onOpenSettings, onTriggerSync, onOpenFocus, onToggleCat } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const engineButtonRef = useRef<HTMLButtonElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const {
    searchBarOpacity,
    effectiveSearchBarColor,
    monetColorEnabled,
    monetPalette,
    setMonetColorEnabled,
    atmosphereMode,
    setAtmosphereMode,
    darkModePreference,
    setDarkModePreferenceWithTransition,
    setIsSearchFocused,
    searchInNewTab,
    isSettingsOpen,
    searchBarBorderRadius,
    animationStyle,
    aiIconDisplayMode,
    aiIconOrder,
    darkMode,
  } = useTransparency();
  const { isMobile } = useResponsiveLayout();
  const { isWorkspaceOpen, setIsWorkspaceOpen, workspaceItems } = useWorkspace();
  const { currentEngine, enabledEngines, cycleToNext } = useSearchEngine();

  // 状态变量声明移到useEffect之前
  const [searchQuery, setSearchQuery] = useState('');
  const [isHovered, setIsHovered] = useState(false);
  const [commandSuggestions, setCommandSuggestions] = useState<SlashCommandItem[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [aiSuggestions, setAiSuggestions] = useState<AiSuggestionData[]>([]);
  const [websiteSuggestions, setWebsiteSuggestions] = useState<WebsiteData[]>([]);
  const [workspaceSuggestions, setWorkspaceSuggestions] = useState<WorkspaceSuggestionData[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);
  const searchBtnRef = useRef<HTMLButtonElement>(null);
  const suggestionsScrollRef = useRef<HTMLDivElement>(null);
  const selectionSourceRef = useRef<'keyboard' | 'pointer'>('keyboard');
  const isCommandMode = isSlashCommandQuery(searchQuery);

  // 键盘上下导航时自动滚动建议列表，保持选中项始终处于可视边界内
  useEffect(() => {
    if (!showSuggestions || selectionSourceRef.current !== 'keyboard') return;
    const container = suggestionsScrollRef.current;
    if (!container) return;

    if (selectedSuggestionIndex <= 0) {
      container.scrollTop = 0;
      return;
    }

    const activeItem = container.querySelector(
      `[data-suggestion-index="${selectedSuggestionIndex}"]`
    ) as HTMLElement | null;
    if (!activeItem) return;

    const itemRect = activeItem.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const padding = 6;

    if (itemRect.bottom > containerRect.bottom - padding) {
      container.scrollTop += itemRect.bottom - containerRect.bottom + padding;
    } else if (itemRect.top < containerRect.top + padding) {
      container.scrollTop -= containerRect.top - itemRect.top + padding;
    }
  }, [selectedSuggestionIndex, showSuggestions]);

  // 输入内容改变时重置建议列表滚动位置到顶部
  useEffect(() => {
    if (suggestionsScrollRef.current) {
      suggestionsScrollRef.current.scrollTop = 0;
    }
  }, [searchQuery]);

  // 拼音模块按需懒加载：首次聚焦搜索框或开始输入时再加载，避免首屏空闲即下载 ~300KB 字典
  const [pinyinReady, setPinyinReady] = useState(() => getPinyinModule() !== null);
  const pinyinLoadingRef = useRef(false);
  const suggestionCacheRef = useRef<Map<string, any[]>>(new Map());

  const ensurePinyinLoaded = useCallback(() => {
    if (pinyinReady || pinyinLoadingRef.current) return;
    pinyinLoadingRef.current = true;
    loadPinyin()
      .then(() => {
        setPinyinReady(true);
      })
      .catch(() => {
        pinyinLoadingRef.current = false;
      });
  }, [pinyinReady]);

  // 拼音就绪后在空闲时预热网站索引，消除首次输入时的计算尖峰
  useEffect(() => {
    if (!pinyinReady || websites.length === 0) return;

    const warmUp = () => {
      websites.forEach((site) => {
        getPinyinIndex(site.name);
        site.tags?.forEach((tag) => getPinyinIndex(tag));
        if (site.note) getPinyinIndex(site.note);
      });
    };

    if ('requestIdleCallback' in window) {
      const id = (window as any).requestIdleCallback(warmUp, { timeout: 5000 });
      return () => (window as any).cancelIdleCallback?.(id);
    }
    const timer = setTimeout(warmUp, 300);
    return () => clearTimeout(timer);
  }, [pinyinReady, websites]);
  const [hoveredEmojiIdx, setHoveredEmojiIdx] = useState<number | null>(null);
  const [showEngineTooltip, setShowEngineTooltip] = useState(false);
  const searchBarRef = useRef<HTMLFormElement>(null);
  const activeParticleStopsRef = useRef<Set<() => void>>(new Set());
  const {
    searchWidthTransition,
    popoverTransition,
    indicatorTransition,
    backdropTransition,
    modalExitTransition,
  } = useMotionPresets();

  useEffect(() => {
    const stops = activeParticleStopsRef.current;
    return () => {
      stops.forEach((stop) => stop());
      stops.clear();
    };
  }, []);

  // TODO / 指令反馈相关状态
  const [showTodoModal, setShowTodoModal] = useState(false);
  const [todoEverOpened, setTodoEverOpened] = useState(false);
  const [todoFeedback, setTodoFeedback] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const showFeedback = useCallback((message: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setTodoFeedback(message);
    feedbackTimerRef.current = window.setTimeout(() => {
      setTodoFeedback(null);
      feedbackTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // 添加TODO到存储
  const addTodoToStorage = useCallback((todoText: string) => {
    const STORAGE_KEY = 'time-display-todos';
    const stored = localStorage.getItem(STORAGE_KEY);
    let todos = [];

    if (stored) {
      try {
        todos = JSON.parse(stored);
      } catch {
        todos = [];
      }
    }

    const newTodo = {
      id: Date.now().toString(),
      text: todoText.trim(),
      completed: false,
      createdAt: Date.now(),
      order: Math.max(0, ...todos.map((todo: any) => todo.order || 0)) + 1,
    };

    todos = [newTodo, ...todos].slice(0, 1000); // 限制为1000条
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));

    showFeedback(`已添加到 TODO：${todoText}`);
  }, [showFeedback]);

  // 创建彩带动画效果 - GPU translate3d + 帧率无关 dt 物理循环
  const createFireworkEffect = useCallback((centerX: number, centerY: number) => {
    if (typeof document === 'undefined' || prefersReducedMotion()) {
      return;
    }

    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FECA57', '#FF9FF3',
      '#54A0FF', '#5F27CD', '#00D2D3', '#FF9F43', '#EE5A24', '#FD79A8',
      '#0FB9B1', '#A55EEA', '#26D0CE', '#FDCB6E', '#6C5CE7', '#74B9FF',
      '#E17055', '#F39C12', '#E74C3C', '#3498DB', '#9B59B6', '#1ABC9C',
    ];

    const ribbonPaths = [
      'M2,5 Q12,2 22,5 Q32,8 42,5 L42,8 Q32,11 22,8 Q12,5 2,8 Z',
      'M20,2 L38,2 L29,12 Z',
      'M20,7 A6,6 0,1,1 20,7.1 Z',
      'M20,2 L30,7 L20,12 L10,7 Z',
      'M20,2 L22,8 L28,8 L23,11 L25,17 L20,14 L15,17 L17,11 L12,8 L18,8 Z',
      'M2,6 Q15,2 28,6 Q41,10 54,6 L54,9 Q41,13 28,9 Q15,5 2,9 Z',
    ];

    interface RibbonParticle {
      svg: SVGSVGElement;
      x: number;
      y: number;
      vx: number;
      vy: number;
      rotation: number;
      rotSpeed: number;
      delay: number;
      active: boolean;
    }

    const particles: RibbonParticle[] = [];

    for (let i = 0; i < 28; i++) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

      const pathData = ribbonPaths[Math.floor(Math.random() * ribbonPaths.length)];
      const color = colors[Math.floor(Math.random() * colors.length)];
      const width = Math.random() * 24 + 14;
      const height = Math.random() * 14 + 8;

      svg.setAttribute('width', width.toString());
      svg.setAttribute('height', height.toString());
      svg.setAttribute('viewBox', '0 0 44 14');
      svg.style.position = 'fixed';
      svg.style.pointerEvents = 'none';
      svg.style.zIndex = '9999';
      svg.style.left = '0px';
      svg.style.top = '0px';
      svg.style.opacity = '0';
      svg.style.willChange = 'transform, opacity';

      path.setAttribute('d', pathData);
      path.setAttribute('fill', color);
      path.setAttribute('opacity', '0.92');

      svg.appendChild(path);
      document.body.appendChild(svg);

      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 260 + 130;
      const x = centerX - width / 2;
      const y = centerY - height / 2;
      const rotation = Math.random() * 360;
      svg.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rotation.toFixed(1)}deg)`;

      particles.push({
        svg,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        rotation,
        rotSpeed: (Math.random() - 0.5) * 260,
        delay: Math.random() * 0.12,
        active: true,
      });
    }

    const gravity = 460;
    const maxY = window.innerHeight + 80;
    const stopsSet = activeParticleStopsRef.current;

    const cleanupDom = () => {
      for (const p of particles) {
        p.svg.parentNode?.removeChild(p.svg);
      }
    };

    const stop = startParticleLoop((dt, elapsedSec) => {
      const drag = Math.pow(0.82, dt);
      let alive = 0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!p.active) continue;

        if (elapsedSec < p.delay) {
          alive++;
          continue;
        }

        const localElapsed = elapsedSec - p.delay;
        p.vy += gravity * dt;
        p.vx *= drag;
        p.vy *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.rotSpeed * dt;

        const opacity = Math.max(0, 1 - localElapsed / 2.2);
        if (opacity > 0.01 && p.y < maxY) {
          p.svg.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.rotation.toFixed(1)}deg)`;
          p.svg.style.opacity = opacity.toFixed(3);
          alive++;
        } else {
          p.active = false;
          p.svg.parentNode?.removeChild(p.svg);
        }
      }

      if (alive === 0) {
        stopsSet.delete(stopAndClean);
        return false;
      }
      return true;
    });

    const stopAndClean = () => {
      stop();
      cleanupDom();
    };
    stopsSet.add(stopAndClean);
  }, []);

  // 全局监听空格键，未聚焦输入框时聚焦搜索框
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const isTabSwitch = e.key === 'Tab' && !e.shiftKey;
      const isSpaceToggle = e.code === 'Space' || e.key === ' ' || e.keyCode === 32;
      if (!isTabSwitch && !isSpaceToggle) {
        return;
      }

      // 仅在实际按下 Tab / Space 时再轻量检测阻塞性模态框，避免普通打字触发样式重算
      const hasBlockingModalBackdrop = Boolean(
        document.querySelector(
          '.acrylic-backdrop:not([data-search-backdrop="true"]):not([data-workspace-backdrop="true"])'
        )
      );
      const isFocusPodExpanded = Boolean(document.querySelector('[data-focus-pod="true"]'));
      if (isSettingsOpen || showTodoModal || hasBlockingModalBackdrop || isFocusPodExpanded) {
        return; // 有阻止性模态框或全屏专注舱打开时，不处理快捷键
      }

      // 处理Tab键：指令模式下优先补全指令，否则切换搜索引擎
      if (isTabSwitch) {
        // 判断当前聚焦元素是否是输入框/textarea/可编辑内容
        const active = document.activeElement;
        const isInput =
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            (active as HTMLElement).isContentEditable);

        const isOurSearchInput = active === inputRef.current;

        // 指令模式下 Tab 补全当前选中指令，不切换搜索引擎
        if (isOurSearchInput && isSlashCommandQuery(searchQuery) && commandSuggestions.length > 0) {
          e.preventDefault();
          const idx =
            selectedSuggestionIndex >= 0 && selectedSuggestionIndex < commandSuggestions.length
              ? selectedSuggestionIndex
              : 0;
          const cmd = commandSuggestions[idx];
          if (cmd && cmd.actionType !== 'fallback-search') {
            const nextText = cmd.autocompleteText || cmd.command;
            setSearchQuery(nextText);
          }
          return;
        }

        // 如果是我们的搜索框或者不在任何输入框中，则切换搜索引擎
        if (!isInput || isOurSearchInput) {
          e.preventDefault();
          // 切换引擎并触发彩带动画
          cycleToNext();

          // 触发彩带动画 - 从搜索引擎按钮位置
          const engineButton = engineButtonRef.current;
          if (engineButton) {
            const rect = engineButton.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            createFireworkEffect(centerX, centerY);
          }
          return;
        }
      }

      // 处理空格键
      if (isSpaceToggle) {
        // 判断当前聚焦元素是否是输入框/textarea/可编辑内容
        const active = document.activeElement;
        const isInput =
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            (active as HTMLElement).isContentEditable);

        // 如果当前聚焦在搜索框上且输入框是空的，则退出聚焦状态
        if (isInput && active === inputRef.current && searchQuery.trim() === '' && isFocused) {
          e.preventDefault(); // 阻止输入空格
          setIsFocused(false);
          setIsHovered(false);
          setIsSearchFocused(false);
          inputRef.current?.blur(); // 失去焦点
          return;
        }

        // 如果工作空间打开，让工作空间处理空格键逻辑，不在这里处理
        if (isWorkspaceOpen) {
          return;
        }

        // 如果当前不在输入框中，则聚焦搜索框
        if (!isInput && inputRef.current) {
          e.preventDefault(); // 阻止页面滚动
          ensurePinyinLoaded();
          inputRef.current.focus();
          setIsFocused(true);
          setIsHovered(true); // 添加这行让搜索框变宽
          setIsSearchFocused(true);
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown, { capture: true });
    return () =>
      window.removeEventListener('keydown', handleGlobalKeyDown, { capture: true } as any);
  }, [
    setIsSearchFocused,
    searchQuery,
    commandSuggestions,
    selectedSuggestionIndex,
    isFocused,
    createFireworkEffect,
    isSettingsOpen,
    isWorkspaceOpen,
    showTodoModal,
    cycleToNext,
    ensurePinyinLoaded,
  ]);

  // 切换搜索引擎并触发动画
  const switchEngine = () => {
    cycleToNext();

    // 触发彩带动画 - 从搜索引擎按钮位置
    const engineButton = engineButtonRef.current;
    if (engineButton) {
      const rect = engineButton.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      createFireworkEffect(centerX, centerY);
    }
  };

  // 根据 aiIconOrder 生成排序后的数组（复用模块级 AI_TOOL_CATALOG）
  const orderedIcons = useMemo(
    () =>
      aiIconOrder
        .filter((id) => AI_TOOL_CATALOG[id])
        .map((id) => AI_TOOL_CATALOG[id]),
    [aiIconOrder]
  );

  const emojiNames = useMemo(() => orderedIcons.map((o) => o.name), [orderedIcons]);
  const emojiLinks = useMemo(() => orderedIcons.map((o) => o.link), [orderedIcons]);
  const emojiList = useMemo(
    () =>
      orderedIcons.map((o) => (
        <span
          key={o.id}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 22,
            height: 22,
            verticalAlign: 'middle',
            position: 'relative',
            top: '1px',
            userSelect: 'none',
          }}
        >
          <img
            src={import.meta.env.BASE_URL + o.icon.replace(/^\//, '')}
            alt={o.name}
            style={{ width: 20, height: 20, display: 'block', userSelect: 'none' }}
          />
        </span>
      )),
    [orderedIcons]
  );

  // 执行搜索并记录统计
  const performSearchWithStats = (query: string) => {
    userStatsManager.recordSearch();
    openUrl(buildSearchUrl(currentEngine, query));
  };

  // 根据设置打开链接的辅助函数
  const openUrl = (url: string) => {
    if (searchInNewTab) {
      window.open(url, '_blank');
    } else {
      window.location.href = url;
    }
  };

  // 检测输入是否为URL（原生 URL 解析与域名校验，替代全量 validator 库）
  const isValidURL = (input: string): boolean => {
    const trimmedInput = input.trim();
    if (!trimmedInput || /\s/.test(trimmedInput)) return false;

    const hasProtocol = /^https?:\/\//i.test(trimmedInput);
    if (!hasProtocol && trimmedInput.includes('@')) {
      return false;
    }

    try {
      const urlToCheck = hasProtocol ? trimmedInput : `https://${trimmedInput}`;
      const url = new URL(urlToCheck);

      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return false;
      }
      if (!hasProtocol && (url.username || url.password)) {
        return false;
      }

      const hostname = url.hostname.toLowerCase();
      if (!hostname) return false;

      if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return true;
      }

      if (!hostname.includes('.')) return false;

      // IPv4 校验
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
        return hostname.split('.').every((oct) => Number(oct) <= 255);
      }

      const parts = hostname.split('.');
      if (parts.length < 2) return false;

      const tld = parts[parts.length - 1];
      if (!/^([a-z]{2,}|xn--[a-z0-9]+)$/i.test(tld)) {
        return false;
      }

      return parts.every(
        (label) =>
          label.length >= 1 &&
          label.length <= 63 &&
          /^[a-z0-9_-]+$/i.test(label) &&
          !label.startsWith('-') &&
          !label.endsWith('-')
      );
    } catch {
      return false;
    }
  };

  // 格式化URL，确保有正确的协议
  const formatURL = (input: string): string => {
    const trimmedInput = input.trim();

    // 如果已经有协议，直接返回
    if (trimmedInput.match(/^https?:\/\//i)) {
      return trimmedInput;
    }

    // 否则添加https://
    return `https://${trimmedInput}`;
  };

  // 生成智能搜索建议 - 移出渲染路径
  const generateSmartSuggestions = useCallback((query: string) => {
    const suggestions = [];
    const queryLower = query.toLowerCase();

    // 常见的搜索模式
    const patterns = [
      query, // 原始查询
      `${query} 是什么`,
      `${query} 怎么用`,
      `${query} 教程`,
      `如何 ${query}`,
      `${query} 下载`,
      `${query} 官网`,
      `${query} 价格`,
    ];

    // 根据查询内容智能生成建议
    if (queryLower.includes('什么') || queryLower.includes('how')) {
      suggestions.push(`${query}`, `${query} 详解`, `${query} 原理`);
    } else if (queryLower.includes('怎么') || queryLower.includes('如何')) {
      suggestions.push(`${query}`, `${query} 步骤`, `${query} 方法`);
    } else {
      suggestions.push(...patterns);
    }

    // 移除重复并返回
    return [...new Set(suggestions)];
  }, []);

  // 拼音索引缓存 - 为每个网站生成拼音索引（模块级 Map，跨组件重挂载复用）
  // 拼音匹配函数
  const matchWithPinyin = useCallback((query: string, text: string): { matched: boolean; score: number; matchType: string } => {
    const queryLower = query.toLowerCase();
    const index = getPinyinIndex(text);

    // 1. 原文完全匹配 (最高分)
    if (index.original === queryLower) {
      return { matched: true, score: 150, matchType: '完全匹配' };
    }

    // 2. 原文开头匹配
    if (index.original.startsWith(queryLower)) {
      return { matched: true, score: 130, matchType: '开头匹配' };
    }

    // 3. 原文包含匹配
    if (index.original.includes(queryLower)) {
      return { matched: true, score: 100, matchType: '包含匹配' };
    }

    // 4. 拼音首字母完全匹配 (如: bd -> 百度)
    if (index.first === queryLower) {
      return { matched: true, score: 120, matchType: '首字母' };
    }

    // 5. 拼音首字母开头匹配
    if (index.first.startsWith(queryLower)) {
      return { matched: true, score: 95, matchType: '首字母' };
    }

    // 6. 全拼完全匹配 (如: baidu -> 百度)
    if (index.full === queryLower) {
      return { matched: true, score: 110, matchType: '全拼' };
    }

    // 7. 全拼开头匹配
    if (index.full.startsWith(queryLower)) {
      return { matched: true, score: 90, matchType: '全拼' };
    }

    // 8. 全拼包含匹配
    if (index.full.includes(queryLower) && queryLower.length >= 2) {
      return { matched: true, score: 70, matchType: '全拼' };
    }

    // 9. 智能拼音匹配 (支持部分匹配，如: baid -> 百度)
    const py = getPinyinModule();
    if (py) {
      const smartMatch = py.match(text, query, { continuous: true });
      if (smartMatch !== null) {
        return { matched: true, score: 85, matchType: '智能拼音' };
      }
    }

    return { matched: false, score: 0, matchType: '' };
  }, [pinyinReady]); // eslint-disable-line react-hooks/exhaustive-deps -- pinyinReady 变化时刷新匹配能力

  const generateSuggestions = useCallback(async (query: string): Promise<any[]> => {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const cacheKey = trimmed.toLowerCase();
    const cached = suggestionCacheRef.current.get(cacheKey);
    if (cached) {
      return cached;
    }

    const buildLocalFallback = () =>
      generateSmartSuggestions(query).slice(0, 5).map((suggestion, index) => ({
        id: `local-${index}`,
        text: suggestion,
        query: suggestion,
      }));

    // 离线时立刻返回本地智能建议，避免白等 2 秒超时
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return buildLocalFallback();
    }

    try {
      // 尝试使用百度联想API，通过JSONP方式绕过CORS
      const script = document.createElement('script');
      const callbackName = `baiduCallback_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      return new Promise<any[]>((resolve) => {
        let settled = false;
        const cleanup = () => {
          if (document.head.contains(script)) {
            document.head.removeChild(script);
          }
          delete (window as any)[callbackName];
        };

        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(buildLocalFallback());
        }, 2000);

        // 设置全局回调函数
        (window as any)[callbackName] = (data: any) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          cleanup();
          if (data && data.s && Array.isArray(data.s)) {
            const suggestions = data.s.slice(0, 5).map((suggestion: string, index: number) => ({
              id: `baidu-${index}`,
              text: suggestion,
              query: suggestion,
            }));
            if (suggestionCacheRef.current.size >= 60) {
              const firstKey = suggestionCacheRef.current.keys().next().value;
              if (firstKey !== undefined) {
                suggestionCacheRef.current.delete(firstKey);
              }
            }
            suggestionCacheRef.current.set(cacheKey, suggestions);
            resolve(suggestions);
          } else {
            resolve(buildLocalFallback());
          }
        };

        // 创建JSONP请求
        script.src = `https://suggestion.baidu.com/su?wd=${encodeURIComponent(query)}&cb=${callbackName}`;
        script.onerror = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          cleanup();
          resolve(buildLocalFallback());
        };

        document.head.appendChild(script);
      });
    } catch (error) {
      console.warn('Failed to fetch Baidu suggestions:', error);
      return buildLocalFallback();
    }
  }, [generateSmartSuggestions]);

  // 搜索网站卡片 - 智能匹配算法（支持拼音搜索）
  const searchWebsites = useCallback((query: string): WebsiteData[] => {
    if (!query.trim() || websites.length === 0 || query.trim().length < 1) return [];

    const queryLower = query.toLowerCase();
    const matches: Array<{ website: WebsiteData; score: number; matchType: string }> = [];

    websites.forEach((website) => {
      let score = 0;
      let matchType = '';

      // 提取URL域名
      const domain = (() => {
        try {
          return new URL(website.url).hostname.replace(/^www\./, '');
        } catch {
          return website.url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
        }
      })();

      // 1. 网站名称匹配 (支持拼音) - 权重最高
      const nameMatch = matchWithPinyin(queryLower, website.name);
      if (nameMatch.matched) {
        score += nameMatch.score;
        matchType = nameMatch.matchType;
      }

      // 2. 标签匹配 (支持拼音)
      website.tags.forEach((tag) => {
        const tagMatch = matchWithPinyin(queryLower, tag);
        if (tagMatch.matched) {
          score += tagMatch.score * 0.8;
          matchType = matchType || `标签${tagMatch.matchType}`;
        }
      });

      // 3. 域名匹配 (权重中等)
      if (domain.toLowerCase().includes(queryLower) && queryLower.length >= 2) {
        score += 60;
        matchType = matchType || '域名';
        if (domain.toLowerCase().startsWith(queryLower)) {
          score += 20;
        }
      }

      // 4. 备注匹配 (支持拼音)
      if (website.note && queryLower.length >= 2) {
        const noteMatch = matchWithPinyin(queryLower, website.note);
        if (noteMatch.matched) {
          score += noteMatch.score * 0.4;
          matchType = matchType || `备注${noteMatch.matchType}`;
        }
      }

      // 5. 访问频率加权 (常用网站优先)
      score += Math.min(website.visitCount * 2, 20);

      // 6. 模糊匹配加分 (处理输入错误)
      if (score === 0 && queryLower.length >= 3) {
        const similarity = calculateSimilarity(queryLower, website.name.toLowerCase());
        if (similarity > 0.7) {
          score += similarity * 30;
          matchType = matchType || '模糊匹配';
        }
      }

      // 设置最低分数阈值
      const MIN_SCORE_THRESHOLD = 50;
      if (score >= MIN_SCORE_THRESHOLD) {
        matches.push({ website, score, matchType });
      }
    });

    // 按分数排序并限制为最多5个（拼音搜索可能有更多相关结果）
    return matches
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((match) => ({
        ...match.website,
        matchType: match.matchType,
      }));
  }, [websites, matchWithPinyin]);

  // 计算字符串相似度 (简化版Levenshtein距离)
  const calculateSimilarity = (str1: string, str2: string): number => {
    const len1 = str1.length;
    const len2 = str2.length;

    if (len1 === 0) return len2 === 0 ? 1 : 0;
    if (len2 === 0) return 0;

    const matrix = Array(len1 + 1)
      .fill(null)
      .map(() => Array(len2 + 1).fill(null));

    for (let i = 0; i <= len1; i++) {
      matrix[i][0] = i;
    }

    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
      }
    }

    const distance = matrix[len1][len2];
    return 1 - distance / Math.max(len1, len2);
  };

  // 搜索工作空间内容 - 智能匹配算法（支持拼音搜索）
  const searchWorkspace = (query: string): WorkspaceSuggestionData[] => {
    if (!query.trim() || workspaceItems.length === 0 || query.trim().length < 1) return [];

    const queryLower = query.toLowerCase();
    const matches: Array<{ item: WorkspaceSuggestionData; score: number; matchType: string }> = [];

    workspaceItems.forEach((item) => {
      let score = 0;
      let matchType = '';

      // 1. 标题匹配 (支持拼音) - 权重最高
      const titleMatch = matchWithPinyin(queryLower, item.title);
      if (titleMatch.matched) {
        score += titleMatch.score;
        matchType = titleMatch.matchType;
      }

      // 2. 分类匹配 (支持拼音)
      if (item.category) {
        const categoryMatch = matchWithPinyin(queryLower, item.category);
        if (categoryMatch.matched) {
          score += categoryMatch.score * 0.8;
          matchType = matchType || `分类${categoryMatch.matchType}`;
        }
      }

      // 3. 描述匹配 (支持拼音)
      if (item.description && queryLower.length >= 2) {
        const descMatch = matchWithPinyin(queryLower, item.description);
        if (descMatch.matched) {
          score += descMatch.score * 0.6;
          matchType = matchType || `描述${descMatch.matchType}`;
        }
      }

      // 4. URL匹配
      if (item.url.toLowerCase().includes(queryLower) && queryLower.length >= 2) {
        score += 40;
        matchType = matchType || 'URL';
      }

      // 5. 模糊匹配加分
      if (score === 0 && queryLower.length >= 3) {
        const similarity = calculateSimilarity(queryLower, item.title.toLowerCase());
        if (similarity > 0.7) {
          score += similarity * 30;
          matchType = matchType || '模糊匹配';
        }
      }

      // 设置最低分数阈值
      const MIN_SCORE_THRESHOLD = 50;
      if (score >= MIN_SCORE_THRESHOLD) {
        matches.push({
          item: {
            id: item.id,
            title: item.title,
            url: item.url,
            description: item.description,
            icon: item.icon,
            category: item.category,
          },
          score,
          matchType,
        });
      }
    });

    // 按分数排序并限制为最多5个
    return matches
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((match) => ({
        ...match.item,
        matchType: match.matchType,
      }));
  };

  // 搜索右侧 AI 工具直达链接（支持英文前缀、别名与拼音）
  const searchAiTools = useCallback(
    (query: string): AiSuggestionData[] => {
      const q = query.trim().toLowerCase();
      if (!q) return [];

      // 输入 "ai" 时直接展示前 4 个旗舰 AI 助手，避免列表过长
      if (q === 'ai') {
        return orderedIcons.slice(0, 4);
      }

      const scored: Array<{ item: AiSuggestionData; score: number; order: number }> = [];

      orderedIcons.forEach((tool, order) => {
        let best = 0;
        const host = extractHostname(tool.link).toLowerCase();
        const terms = [
          tool.id,
          tool.name,
          tool.displayName,
          ...tool.aliases.filter((a) => a !== 'ai'),
          host,
        ];

        for (const rawTerm of terms) {
          const term = rawTerm.toLowerCase();
          if (term === q) {
            best = Math.max(best, 100);
          } else if (term.startsWith(q)) {
            best = Math.max(best, 85);
          } else if (q.length >= 2 && term.includes(q)) {
            best = Math.max(best, 65);
          }
        }

        if (tool.subtitle.toLowerCase().includes(q) && q.length >= 2) {
          best = Math.max(best, 60);
        }

        // 中文名称拼音（全拼与首字母）兜底匹配
        if (best < 55) {
          const pyMatch = matchWithPinyin(q, `${tool.displayName} ${tool.subtitle}`);
          if (pyMatch.matched) {
            best = Math.max(best, 55);
          }
        }

        if (best > 0) {
          scored.push({ item: tool, score: best, order });
        }
      });

      return scored
        .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.order - b.order))
        .slice(0, 5)
        .map((entry) => entry.item);
    },
    [orderedIcons]
  );

  // 统一执行 `/` 斜杠指令
  const executeSlashCommand = useCallback(
    (cmd: SlashCommandItem) => {
      const clearAndClose = (blurInput = false) => {
        setSearchQuery('');
        setCommandSuggestions([]);
        setAiSuggestions([]);
        setWebsiteSuggestions([]);
        setWorkspaceSuggestions([]);
        setSuggestions([]);
        setShowSuggestions(false);
        setSelectedSuggestionIndex(-1);
        if (blurInput) {
          setIsFocused(false);
          setIsHovered(false);
          setIsSearchFocused(false);
          inputRef.current?.blur();
        }
      };

      switch (cmd.actionType) {
        case 'open-todo':
          setTodoEverOpened(true);
          setShowTodoModal(true);
          clearAndClose(true);
          break;
        case 'add-todo':
          if (cmd.payload) {
            addTodoToStorage(cmd.payload);
          }
          clearAndClose(false);
          break;
        case 'open-focus': {
          const mins = cmd.payload ? parseInt(cmd.payload, 10) : undefined;
          onOpenFocus?.(Number.isFinite(mins) ? mins : undefined);
          clearAndClose(true);
          break;
        }
        case 'open-workspace':
          setIsWorkspaceOpen(true);
          clearAndClose(true);
          break;
        case 'open-settings':
          onOpenSettings?.();
          clearAndClose(true);
          break;
        case 'toggle-theme': {
          const nextPref = darkMode ? 'off' : 'on';
          setDarkModePreferenceWithTransition(nextPref, getElementCenterOrigin(searchBarRef.current));
          showFeedback(nextPref === 'on' ? '已切换至深色模式' : '已切换至浅色模式');
          clearAndClose(false);
          break;
        }
        case 'set-theme': {
          const pref = (cmd.payload || 'system') as 'system' | 'on' | 'off' | 'scheduled';
          setDarkModePreferenceWithTransition(pref, getElementCenterOrigin(searchBarRef.current));
          const label = pref === 'on' ? '始终深色' : pref === 'off' ? '始终浅色' : '跟随系统';
          showFeedback(`主题已切换：${label}`);
          clearAndClose(false);
          break;
        }
        case 'toggle-monet': {
          const next = !monetColorEnabled;
          setMonetColorEnabled(next);
          showFeedback(next ? '已开启莫奈壁纸取色' : '已关闭莫奈壁纸取色');
          clearAndClose(false);
          break;
        }
        case 'set-atmosphere': {
          const mode = (cmd.payload || 'auto') as
            | 'auto'
            | 'snow'
            | 'leaf'
            | 'cherry'
            | 'firefly'
            | 'off';
          setAtmosphereMode(mode);
          showFeedback(`氛围已切换：${ATMOSPHERE_FEEDBACK_LABELS[mode] || mode}`);
          clearAndClose(false);
          break;
        }
        case 'trigger-sync':
          if (onTriggerSync) {
            onTriggerSync();
            showFeedback('已触发云端同步');
          } else {
            showFeedback('当前环境未启用云端同步');
          }
          clearAndClose(false);
          break;
        case 'tomato-rain':
          triggerTomatoRain();
          showFeedback('番茄雨来啦');
          clearAndClose(true);
          break;
        case 'toggle-cat':
          onToggleCat?.();
          clearAndClose(true);
          break;
        case 'open-help':
          openUrl('/help/');
          clearAndClose(true);
          break;
        case 'open-developer':
          openUrl('/me/');
          clearAndClose(true);
          break;
        case 'fallback-search':
          performSearchWithStats(cmd.payload || searchQuery);
          clearAndClose(false);
          break;
      }
    },
    [
      addTodoToStorage,
      darkMode,
      monetColorEnabled,
      onOpenFocus,
      onOpenSettings,
      onToggleCat,
      onTriggerSync,
      searchQuery,
      setAtmosphereMode,
      setDarkModePreferenceWithTransition,
      setIsSearchFocused,
      setIsWorkspaceOpen,
      setMonetColorEnabled,
      showFeedback,
    ]
  );

  const computeSlashCommands = useCallback(
    (query: string) =>
      resolveSlashCommands(
        query,
        {
          darkMode,
          darkModePreference,
          monetColorEnabled,
          atmosphereMode,
          currentEngineName: currentEngine.name,
        },
        matchWithPinyin
      ),
    [darkMode, darkModePreference, monetColorEnabled, atmosphereMode, currentEngine.name, matchWithPinyin]
  );

  // 监听搜索查询变化：斜杠指令零防抖即时响应，普通查询走正常联想流程
  useEffect(() => {
    if (isSlashCommandQuery(searchQuery)) {
      const cmds = computeSlashCommands(searchQuery);
      setCommandSuggestions(cmds);
      setAiSuggestions([]);
      setWebsiteSuggestions([]);
      setWorkspaceSuggestions([]);
      setSuggestions([]);
      setShowSuggestions(cmds.length > 0);
      setSelectedSuggestionIndex(cmds.length > 0 ? 0 : -1);
      return;
    }

    setCommandSuggestions([]);

    const debounceTimer = setTimeout(() => {
      if (searchQuery.trim()) {
        // 同时搜索 AI 助手、网站、工作空间和生成搜索建议
        const matchedAi = searchAiTools(searchQuery);
        const matchedWebsites = searchWebsites(searchQuery);
        const matchedWorkspace = searchWorkspace(searchQuery);
        setAiSuggestions(matchedAi);
        setWebsiteSuggestions(matchedWebsites);
        setWorkspaceSuggestions(matchedWorkspace);

        // 检测是否为URL输入
        const isURL = isValidURL(searchQuery);

        if (isURL) {
          // 如果是URL，优先显示直接访问选项
          const formattedURL = formatURL(searchQuery);
          const urlSuggestion = {
            id: 'direct-visit',
            text: `直接访问: ${formattedURL}`,
            query: formattedURL,
            isDirectVisit: true,
            displayUrl: formattedURL,
          };

          // 生成常规搜索建议作为备选
          generateSuggestions(searchQuery).then((newSuggestions) => {
            // URL建议放在最前面
            const allSuggestions = [urlSuggestion, ...newSuggestions];
            setSuggestions(allSuggestions);
            // 只要有任一类型的建议就显示下拉框
            setShowSuggestions(
              matchedAi.length > 0 ||
                matchedWebsites.length > 0 ||
                matchedWorkspace.length > 0 ||
                allSuggestions.length > 0
            );
            setSelectedSuggestionIndex(-1);
          });
        } else {
          // 总是生成搜索建议，与网站卡片并存
          generateSuggestions(searchQuery).then((newSuggestions) => {
            setSuggestions(newSuggestions);
            // 只要有任一类型的建议就显示下拉框
            setShowSuggestions(
              matchedAi.length > 0 ||
                matchedWebsites.length > 0 ||
                matchedWorkspace.length > 0 ||
                newSuggestions.length > 0
            );
            setSelectedSuggestionIndex(-1);
          });
        }
      } else {
        setSuggestions([]);
        setAiSuggestions([]);
        setWebsiteSuggestions([]);
        setWorkspaceSuggestions([]);
        setShowSuggestions(false);
        setSelectedSuggestionIndex(-1);
      }
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [searchQuery, websites, workspaceItems, orderedIcons, computeSlashCommands]);

  const handleSearch = (
    e: React.FormEvent,
    suggestionQuery?: string,
    website?: WebsiteData,
    isDirectVisit?: boolean
  ) => {
    e.preventDefault();

    // 如果是网站建议，直接打开网站
    if (website) {
      openUrl(website.url);
      setSearchQuery('');
      setShowSuggestions(false);
      setAiSuggestions([]);
      setWebsiteSuggestions([]);
      setWorkspaceSuggestions([]);
      return;
    }

    // 如果是直接访问URL
    if (isDirectVisit && suggestionQuery) {
      openUrl(suggestionQuery);
      setSearchQuery('');
      setShowSuggestions(false);
      setAiSuggestions([]);
      setWebsiteSuggestions([]);
      setWorkspaceSuggestions([]);
      return;
    }

    // 指令模式：回车执行当前高亮或首条匹配指令
    if (isSlashCommandQuery(searchQuery) && !suggestionQuery && !website && !isDirectVisit) {
      const cmds =
        commandSuggestions.length > 0 ? commandSuggestions : computeSlashCommands(searchQuery);
      if (cmds.length > 0) {
        const idx =
          selectedSuggestionIndex >= 0 && selectedSuggestionIndex < cmds.length
            ? selectedSuggestionIndex
            : 0;
        executeSlashCommand(cmds[idx]);
        return;
      }
    }

    // 处理选中的建议
    const totalSuggestions =
      aiSuggestions.length +
      websiteSuggestions.length +
      workspaceSuggestions.length +
      suggestions.length;
    if (selectedSuggestionIndex >= 0 && selectedSuggestionIndex < totalSuggestions) {
      if (selectedSuggestionIndex < aiSuggestions.length) {
        // 选中的是 AI 助手直达建议
        const selectedAi = aiSuggestions[selectedSuggestionIndex];
        openUrl(selectedAi.link);
        userStatsManager.recordSiteVisit();
        setSearchQuery('');
        setShowSuggestions(false);
        setAiSuggestions([]);
        setWebsiteSuggestions([]);
        setWorkspaceSuggestions([]);
        return;
      } else if (selectedSuggestionIndex < aiSuggestions.length + websiteSuggestions.length) {
        // 选中的是网站建议
        const websiteIndex = selectedSuggestionIndex - aiSuggestions.length;
        const selectedWebsite = websiteSuggestions[websiteIndex];
        openUrl(selectedWebsite.url);
        setSearchQuery('');
        setShowSuggestions(false);
        setAiSuggestions([]);
        setWebsiteSuggestions([]);
        setWorkspaceSuggestions([]);
        return;
      } else if (
        selectedSuggestionIndex <
        aiSuggestions.length + websiteSuggestions.length + workspaceSuggestions.length
      ) {
        // 选中的是工作空间建议
        const workspaceIndex =
          selectedSuggestionIndex - aiSuggestions.length - websiteSuggestions.length;
        const selectedWorkspace = workspaceSuggestions[workspaceIndex];
        openUrl(selectedWorkspace.url);
        setSearchQuery('');
        setShowSuggestions(false);
        setAiSuggestions([]);
        setWebsiteSuggestions([]);
        setWorkspaceSuggestions([]);
        return;
      } else {
        // 选中的是搜索引擎建议
        const suggestionIndex =
          selectedSuggestionIndex -
          aiSuggestions.length -
          websiteSuggestions.length -
          workspaceSuggestions.length;
        const selectedSuggestion = suggestions[suggestionIndex];

        // 检查是否是直接访问建议
        if (selectedSuggestion?.isDirectVisit) {
          openUrl(selectedSuggestion.query);
          setSearchQuery('');
          setShowSuggestions(false);
          setWebsiteSuggestions([]);
          return;
        }

        // 常规搜索
        const queryToSearch = selectedSuggestion?.query || searchQuery;
        if (queryToSearch.trim()) {
          performSearchWithStats(queryToSearch);
          setSearchQuery('');
          setShowSuggestions(false);
          setWebsiteSuggestions([]);
        }
        return;
      }
    }

    // 默认搜索或直接访问（不再拦截无前缀关键词，输入什么就搜什么）
    const queryToSearch = suggestionQuery || searchQuery;
    if (queryToSearch.trim()) {
      // 检测是否为URL
      if (isValidURL(queryToSearch)) {
        // 直接访问URL
        openUrl(formatURL(queryToSearch));
        setSearchQuery('');
        setShowSuggestions(false);
        setWebsiteSuggestions([]);
      } else {
        // 搜索引擎搜索
        performSearchWithStats(queryToSearch);
        setSearchQuery('');
        setShowSuggestions(false);
        setWebsiteSuggestions([]);
      }
    }
  };

  // 处理键盘导航
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const totalSuggestions = isCommandMode
      ? commandSuggestions.length
      : aiSuggestions.length +
        websiteSuggestions.length +
        workspaceSuggestions.length +
        suggestions.length;

    switch (e.key) {
      case 'ArrowDown':
        if (!showSuggestions || totalSuggestions === 0) return;
        e.preventDefault();
        selectionSourceRef.current = 'keyboard';
        setSelectedSuggestionIndex((prev) => (prev < totalSuggestions - 1 ? prev + 1 : prev));
        break;
      case 'ArrowUp':
        if (!showSuggestions) return;
        e.preventDefault();
        selectionSourceRef.current = 'keyboard';
        setSelectedSuggestionIndex((prev) => (prev > (isCommandMode ? 0 : -1) ? prev - 1 : isCommandMode ? 0 : -1));
        break;
      case 'Escape':
        setShowSuggestions(false);
        setCommandSuggestions([]);
        setAiSuggestions([]);
        setWebsiteSuggestions([]);
        setWorkspaceSuggestions([]);
        setSelectedSuggestionIndex(-1);
        break;
      // Tab键处理已移至全局键盘监听，避免冲突
    }
  };

  // AI图标位置不需要复杂计算，直接相对于搜索按钮定位
  // useLayoutEffect 已移除，使用CSS直接定位

  return (
    <>
      {/* 聚焦时的背景模糊遮罩 */}
      <AnimatePresence>
        {isFocused && (
          <motion.div
            data-search-backdrop="true"
            className="fixed inset-0 acrylic-backdrop z-10"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: backdropTransition }}
            exit={{ opacity: 0, transition: modalExitTransition }}
            onClick={() => {
              setIsFocused(false);
              setIsSearchFocused(false);
              setIsHovered(false);
              setShowSuggestions(false);
              setWebsiteSuggestions([]);
              inputRef.current?.blur();
            }}
          />
        )}
      </AnimatePresence>

      <div
        className="relative left-0 right-0 z-20 flex justify-center px-4 select-none"
        style={{ transform: 'translateX(-47px)' }}
      >
        <motion.div
          className="w-full flex justify-center"
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_FLUENT }}
        >
          <form
            ref={searchBarRef}
            onSubmit={handleSearch}
            className="relative flex items-center justify-center"
            onMouseEnter={() => {
              setIsHovered(true);
            }}
            onMouseLeave={() => {
              // 只有在未聚焦状态下才缩短搜索框
              if (!isFocused) {
                setIsHovered(false);
                // 建议保持显示，只有取消聚焦时才隐藏
              }
            }}
          >
            <motion.div
              animate={{ width: (isHovered || isFocused) ? (isMobile ? 300 : 520) : isMobile ? 200 : 340 }}
              initial={{ width: isMobile ? 200 : 340 }}
              transition={searchWidthTransition}
              style={{ display: 'flex', alignItems: 'center', position: 'relative' }}
            >
              {/* 搜索引擎切换按钮和"搜索"字样 */}
              <div className="relative flex items-center">
                <motion.button
                  type="button"
                  ref={engineButtonRef}
                  whileTap={{ scale: 0.92 }}
                  className="flex items-center gap-2 px-1.5 py-1 text-white/80 hover:text-white bg-transparent border-none outline-none text-lg select-none relative z-20 transition-colors duration-150"
                  style={{
                    pointerEvents: 'auto',
                    height: 36,
                    minWidth: 36,
                    minHeight: 36,
                    justifyContent: 'center',
                    alignItems: 'center',
                    display: 'flex',
                  }}
                  tabIndex={-1}
                  onClick={() => {
                    switchEngine();
                  }}
                  onMouseEnter={() => setShowEngineTooltip(true)}
                  onMouseLeave={() => setShowEngineTooltip(false)}
                >
                  <div className="overflow-hidden flex items-center">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={currentEngine.id}
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{ duration: 0.16, ease: EASE_FLUENT }}
                        className="inline-flex items-center gap-2"
                      >
                        <SearchEngineIcon engine={currentEngine} size={20} />
                        <span className="hidden sm:inline text-base font-semibold select-none">
                          {currentEngine.name}
                        </span>
                      </motion.span>
                    </AnimatePresence>
                  </div>
                </motion.button>

                {/* 自定义美观的 tooltip */}
                <AnimatePresence>
                  {showEngineTooltip && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.94, x: '-50%' }}
                      animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }}
                      exit={{ opacity: 0, y: 3, scale: 0.95, x: '-50%' }}
                      transition={{ duration: 0.14, ease: EASE_FLUENT }}
                      className="acrylic-tooltip absolute bottom-full left-1/2 mb-2 px-3 py-1.5 text-xs rounded-xl whitespace-nowrap z-30 pointer-events-none"
                    >
                      {(() => {
                        const idx = enabledEngines.findIndex(e => e.id === currentEngine.id);
                        const next = enabledEngines[(idx + 1) % enabledEngines.length];
                        return `切换至 ${next?.name || currentEngine.name}`;
                      })()}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              {/* 分隔符 */}
              <span className="mx-2 text-white/30 select-none font-normal text-base z-10">|</span>
              <span className="text-white/60 select-none font-normal text-base z-10"></span>
              <div className="relative flex-1">
                <div
                  data-acrylic-specular
                  data-glass-surface="search"
                  data-snow-surface="search"
                  data-snow-radius={searchBarBorderRadius}
                  className="relative acrylic-tinted w-full ml-3 transition-[box-shadow,border-color,background-color] duration-200"
                  style={{
                    '--acrylic-tint-rgb': effectiveSearchBarColor,
                    '--acrylic-tint-alpha': searchBarOpacity,
                    minWidth: '4rem',
                    maxWidth: '100%',
                    borderRadius: `${searchBarBorderRadius}px`,
                    boxShadow:
                      isFocused && monetColorEnabled && monetPalette
                        ? 'var(--acrylic-shadow-tinted), 0 0 0 1px rgba(var(--monet-accent-rgb), 0.45), 0 8px 28px -8px rgba(var(--monet-accent-rgb), 0.35)'
                        : undefined,
                  } as React.CSSProperties}
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      ensurePinyinLoaded();
                      setSearchQuery(e.target.value);
                    }}
                    onKeyDown={handleKeyDown}
                    onFocus={() => {
                      ensurePinyinLoaded();
                      setIsFocused(true);
                      setIsSearchFocused(true);
                      // 聚焦时如果有搜索内容，重新生成并显示建议
                      if (isSlashCommandQuery(searchQuery)) {
                        const cmds = computeSlashCommands(searchQuery);
                        setCommandSuggestions(cmds);
                        setAiSuggestions([]);
                        setWebsiteSuggestions([]);
                        setWorkspaceSuggestions([]);
                        setSuggestions([]);
                        setShowSuggestions(cmds.length > 0);
                        setSelectedSuggestionIndex(cmds.length > 0 ? 0 : -1);
                      } else if (searchQuery.trim()) {
                        const matchedAi = searchAiTools(searchQuery);
                        const matchedWebsites = searchWebsites(searchQuery);
                        const matchedWorkspace = searchWorkspace(searchQuery);
                        setAiSuggestions(matchedAi);
                        setWebsiteSuggestions(matchedWebsites);
                        setWorkspaceSuggestions(matchedWorkspace);

                        // 检测是否为URL输入
                        const isURL = isValidURL(searchQuery);

                        if (isURL) {
                          // 如果是URL，优先显示直接访问选项
                          const formattedURL = formatURL(searchQuery);
                          const urlSuggestion = {
                            id: 'direct-visit',
                            text: `直接访问: ${formattedURL}`,
                            query: formattedURL,
                            isDirectVisit: true,
                            displayUrl: formattedURL,
                          };

                          // 生成常规搜索建议作为备选
                          generateSuggestions(searchQuery).then((newSuggestions) => {
                            // URL建议放在最前面
                            const allSuggestions = [urlSuggestion, ...newSuggestions];
                            setSuggestions(allSuggestions);
                            // 只要有任一类型的建议就显示下拉框
                            if (
                              matchedAi.length > 0 ||
                              matchedWebsites.length > 0 ||
                              matchedWorkspace.length > 0 ||
                              allSuggestions.length > 0
                            ) {
                              setShowSuggestions(true);
                              setSelectedSuggestionIndex(-1);
                            }
                          });
                        } else {
                          // 重新生成搜索建议
                          generateSuggestions(searchQuery).then((newSuggestions) => {
                            setSuggestions(newSuggestions);
                            // 只要有任一类型的建议就显示下拉框
                            if (
                              matchedAi.length > 0 ||
                              matchedWebsites.length > 0 ||
                              matchedWorkspace.length > 0 ||
                              newSuggestions.length > 0
                            ) {
                              setShowSuggestions(true);
                              setSelectedSuggestionIndex(-1);
                            }
                          });
                        }
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => {
                        setIsFocused(false);
                        setIsSearchFocused(false);
                        // 失去焦点时隐藏建议
                        setShowSuggestions(false);
                        setCommandSuggestions([]);
                        setAiSuggestions([]);
                        setWebsiteSuggestions([]);
                        setWorkspaceSuggestions([]);
                        // 失去焦点时，如果鼠标不在搜索框区域内，则缩短搜索框
                        setIsHovered(false);
                      }, 150);
                    }}
                    placeholder="🧸搜点啥捏..."
                    className="relative z-[3] bg-transparent border-0 pl-4 py-2 text-white placeholder-white/60 outline-none text-base transition-colors duration-200 pr-12 w-full"
                    style={{
                      borderRadius: `${searchBarBorderRadius}px`,
                    }}
                  />
                </div>

                {/* 搜索建议列表 - Win 11 柔光玻璃精简分层版 */}
                <AnimatePresence>
                  {showSuggestions &&
                    (commandSuggestions.length > 0 ||
                      aiSuggestions.length > 0 ||
                      websiteSuggestions.length > 0 ||
                      workspaceSuggestions.length > 0 ||
                      suggestions.length > 0) && (
                    <motion.div
                      data-glass-bevel="true"
                      className="acrylic-elevated absolute top-full left-3 right-0 mt-2 rounded-2xl z-30 overflow-hidden"
                      initial={{ opacity: 0, y: -6, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1, transition: popoverTransition }}
                      exit={{
                        opacity: 0,
                        y: -4,
                        scale: 0.985,
                        transition: { duration: 0.12, ease: EASE_EXIT },
                      }}
                      style={{
                        pointerEvents: 'auto',
                        transformOrigin: 'top center',
                      }}
                    >
                      <LayoutGroup id="search-suggestions">
                      <motion.div
                        layoutScroll
                        ref={suggestionsScrollRef}
                        className={`relative z-[3] overflow-y-auto ws-scroll p-1.5 space-y-1.5 ${isMobile ? 'max-h-72' : 'max-h-96'}`}
                      >
                        {/* `/` 斜杠快捷指令菜单 */}
                        {commandSuggestions.length > 0 && (
                          <section>
                            <div className="px-2.5 pt-1 pb-1 flex items-center justify-between select-none">
                              <div className="flex items-center gap-1.5">
                                <i
                                  className={`fa-solid fa-terminal text-[11px] ${
                                    darkMode ? 'text-amber-300' : 'text-amber-600'
                                  }`}
                                />
                                <span
                                  className={`text-[11px] font-semibold tracking-wider ${
                                    darkMode ? 'text-slate-300' : 'text-slate-600'
                                  }`}
                                >
                                  快捷指令
                                </span>
                              </div>
                              <span
                                className={`text-[10.5px] tabular-nums ${
                                  darkMode ? 'text-slate-500' : 'text-slate-400'
                                }`}
                              >
                                {commandSuggestions.length} 项
                              </span>
                            </div>

                            <div className="space-y-0.5">
                              {commandSuggestions.map((cmd, index) => {
                                const isSelected = index === selectedSuggestionIndex;
                                const accent = COMMAND_ACCENT_STYLES[cmd.accent];
                                const keyword = searchQuery.trimStart().slice(1);

                                return (
                                  <div
                                    key={cmd.id}
                                    data-suggestion-index={index}
                                    className={`relative rounded-xl ${isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'} cursor-pointer transition-colors duration-150 select-none ${
                                      isSelected
                                        ? ''
                                        : darkMode
                                          ? 'hover:bg-white/[0.07]'
                                          : 'hover:bg-slate-900/[0.045]'
                                    }`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      executeSlashCommand(cmd);
                                    }}
                                    onMouseEnter={() => {
                                      selectionSourceRef.current = 'pointer';
                                      setSelectedSuggestionIndex(index);
                                    }}
                                    onMouseDown={(e) => e.preventDefault()}
                                  >
                                    {isSelected && (
                                      <motion.span
                                        layoutId="search-suggestion-pill"
                                        transition={indicatorTransition}
                                        className={`absolute inset-0 rounded-xl pointer-events-none ${
                                          darkMode ? accent.rowDark : accent.rowLight
                                        }`}
                                        aria-hidden="true"
                                      />
                                    )}
                                    <div className={`relative z-[1] flex items-center ${isMobile ? 'gap-2' : 'gap-2.5'} min-w-0`}>
                                      <div
                                        className={`${isMobile ? 'w-7 h-7' : 'w-8 h-8'} rounded-lg border flex-shrink-0 flex items-center justify-center ${
                                          darkMode ? accent.iconDark : accent.iconLight
                                        }`}
                                      >
                                        <i className={`${cmd.icon} ${isMobile ? 'text-xs' : 'text-[13px]'}`} />
                                      </div>

                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span
                                            className={`font-mono ${isMobile ? 'text-xs' : 'text-[13px]'} font-semibold truncate ${
                                              darkMode ? 'text-slate-100' : 'text-slate-900'
                                            }`}
                                          >
                                            {cmd.actionType === 'fallback-search'
                                              ? cmd.label
                                              : keyword
                                                ? highlightMatch(cmd.command, `/${keyword}`)
                                                : cmd.command}
                                          </span>

                                          {cmd.actionType !== 'fallback-search' && (
                                            <span
                                              className={`text-xs font-medium truncate ${
                                                darkMode ? 'text-slate-300' : 'text-slate-600'
                                              }`}
                                            >
                                              {cmd.label}
                                            </span>
                                          )}

                                          {cmd.isActive && (
                                            <span
                                              className={`px-1.5 py-0.5 rounded-md border text-[10px] leading-none font-medium whitespace-nowrap flex-shrink-0 ${
                                                darkMode ? accent.badgeDark : accent.badgeLight
                                              }`}
                                            >
                                              当前
                                            </span>
                                          )}
                                        </div>

                                        <div
                                          className={`mt-0.5 truncate ${isMobile ? 'text-[10px]' : 'text-[11.5px]'} ${
                                            darkMode ? 'text-slate-400' : 'text-slate-500'
                                          }`}
                                        >
                                          {cmd.description}
                                        </div>
                                      </div>

                                      {!isMobile && (
                                        <div className="flex items-center gap-1 flex-shrink-0">
                                          {cmd.autocompleteText &&
                                            cmd.autocompleteText !== searchQuery &&
                                            cmd.actionType !== 'fallback-search' && (
                                              <span
                                                className={`ws-kbd transition-opacity duration-150 ${
                                                  isSelected ? 'opacity-80' : 'opacity-0'
                                                }`}
                                                aria-hidden="true"
                                              >
                                                Tab
                                              </span>
                                            )}
                                          <span
                                            className={`ws-kbd transition-opacity duration-150 ${
                                              isSelected ? 'opacity-100' : 'opacity-0'
                                            }`}
                                            aria-hidden="true"
                                          >
                                            ↵
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        )}

                        {/* AI 直达联想（旗舰极光光学卡片） */}
                        {aiSuggestions.length > 0 && (
                          <section>
                            <div className="px-2.5 pt-1 pb-1 flex items-center justify-between select-none">
                              <div className="flex items-center gap-1.5">
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  className={`w-3.5 h-3.5 ai-sparkle-pulse ${
                                    darkMode ? 'text-indigo-400' : 'text-indigo-600'
                                  }`}
                                  aria-hidden="true"
                                >
                                  <path d="M12 2L14.4 8.6L21 11L14.4 13.4L12 20L9.6 13.4L3 11L9.6 8.6L12 2Z" />
                                </svg>
                                <span className="text-[11px] font-semibold tracking-wider bg-gradient-to-r from-indigo-500 via-sky-500 to-purple-500 bg-clip-text text-transparent">
                                  AI 直达
                                </span>
                              </div>
                              <span className={`text-[10.5px] tabular-nums ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                {aiSuggestions.length} 项
                              </span>
                            </div>

                            <div className="space-y-1">
                              {aiSuggestions.map((ai, index) => {
                                const isSelected = index === selectedSuggestionIndex;
                                const host = extractHostname(ai.link);

                                return (
                                  <motion.div
                                    key={ai.id}
                                    data-suggestion-index={index}
                                    data-selected={isSelected ? 'true' : 'false'}
                                    initial={{ opacity: 0, y: 6, scale: 0.985 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    transition={{
                                      duration: 0.2,
                                      delay: index * 0.035,
                                      ease: [0.22, 1, 0.36, 1],
                                    }}
                                    className={`ai-suggest-card rounded-xl ${isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'} cursor-pointer select-none`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openUrl(ai.link);
                                      userStatsManager.recordSiteVisit();
                                      setSearchQuery('');
                                      setShowSuggestions(false);
                                      setAiSuggestions([]);
                                      setWebsiteSuggestions([]);
                                      setWorkspaceSuggestions([]);
                                    }}
                                    onMouseEnter={() => {
                                      selectionSourceRef.current = 'pointer';
                                      setSelectedSuggestionIndex(index);
                                    }}
                                    onMouseDown={(e) => e.preventDefault()}
                                  >
                                    {/* 斜向玻璃流光扫光层 */}
                                    <span className="ai-suggest-shimmer" aria-hidden="true" />

                                    <div className={`relative z-[2] flex items-center ${isMobile ? 'gap-2' : 'gap-2.5'} min-w-0`}>
                                      <motion.div
                                        animate={{
                                          scale: isSelected ? 1.08 : 1,
                                        }}
                                        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                                        style={{
                                          boxShadow: isSelected
                                            ? `0 6px 16px -4px ${ai.accent}55`
                                            : `0 2px 8px -3px ${ai.accent}30`,
                                        }}
                                        className={`${isMobile ? 'w-7 h-7' : 'w-[34px] h-[34px]'} rounded-xl ${
                                          darkMode
                                            ? 'bg-slate-900/75 border-white/[0.14]'
                                            : 'bg-white/90 border-slate-900/[0.08]'
                                        } border flex-shrink-0 flex items-center justify-center overflow-hidden`}
                                      >
                                        <img
                                          src={import.meta.env.BASE_URL + ai.icon.replace(/^\//, '')}
                                          alt={ai.displayName}
                                          className={`${isMobile ? 'w-4 h-4' : 'w-5 h-5'} object-contain`}
                                          draggable="false"
                                        />
                                      </motion.div>

                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <h4 className={`${isMobile ? 'text-xs' : 'text-[13.5px]'} font-semibold truncate ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                                            {highlightMatch(ai.displayName, searchQuery)}
                                          </h4>
                                          <span className="ai-badge-pill inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] leading-none font-semibold tracking-wide whitespace-nowrap flex-shrink-0">
                                            <span aria-hidden="true">✦</span>
                                            <span>AI</span>
                                          </span>
                                        </div>

                                        <div className={`flex flex-nowrap items-center gap-1.5 mt-0.5 min-w-0 overflow-hidden ${isMobile ? 'text-[10px]' : 'text-[11.5px]'} ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                                          <span className="truncate min-w-0">{ai.subtitle}</span>
                                          <span className="opacity-50 flex-shrink-0">·</span>
                                          <span className="font-mono text-[11px] truncate flex-shrink-0 max-w-[140px]">
                                            {host}
                                          </span>
                                        </div>
                                      </div>

                                      {!isMobile && (
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium border flex-shrink-0 transition-opacity duration-150 ${
                                            darkMode
                                              ? 'bg-indigo-400/15 text-indigo-200 border-indigo-400/25'
                                              : 'bg-indigo-500/10 text-indigo-700 border-indigo-500/20'
                                          } ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                                          aria-hidden="true"
                                        >
                                          直达 ↵
                                        </span>
                                      )}
                                    </div>
                                  </motion.div>
                                );
                              })}
                            </div>
                          </section>
                        )}

                        {/* 快捷卡片（网站建议） */}
                        {websiteSuggestions.length > 0 && (
                          <section
                            className={
                              aiSuggestions.length > 0
                                ? `pt-1 border-t ${darkMode ? 'border-white/[0.08]' : 'border-slate-900/[0.06]'}`
                                : ''
                            }
                          >
                            <div className="px-2.5 pt-1 pb-1 flex items-center justify-between select-none">
                              <div className="flex items-center gap-1.5">
                                <i className={`fa-solid fa-globe text-[11px] ${darkMode ? 'text-purple-400' : 'text-purple-600'}`} />
                                <span className={`text-[11px] font-semibold tracking-wider ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                                  快捷卡片
                                </span>
                              </div>
                              <span className={`text-[10.5px] tabular-nums ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                {websiteSuggestions.length} 项
                              </span>
                            </div>

                            <div className="space-y-0.5">
                              {websiteSuggestions.map((website, index) => {
                                const adjustedIndex = aiSuggestions.length + index;
                                const isSelected = adjustedIndex === selectedSuggestionIndex;
                                const host = extractHostname(website.url);
                                const distinctNote = getDistinctDescription(website.name, website.note);

                                return (
                                  <div
                                    key={website.id}
                                    data-suggestion-index={adjustedIndex}
                                    className={`relative rounded-xl ${isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'} cursor-pointer transition-colors duration-150 select-none ${
                                      isSelected
                                        ? ''
                                        : darkMode
                                          ? 'hover:bg-white/[0.07]'
                                          : 'hover:bg-slate-900/[0.045]'
                                    }`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSearch(e as any, undefined, website);
                                    }}
                                    onMouseEnter={() => {
                                      selectionSourceRef.current = 'pointer';
                                      setSelectedSuggestionIndex(adjustedIndex);
                                    }}
                                    onMouseDown={(e) => e.preventDefault()}
                                  >
                                    {isSelected && (
                                      <motion.span
                                        layoutId="search-suggestion-pill"
                                        transition={indicatorTransition}
                                        className={`absolute inset-0 rounded-xl pointer-events-none ${
                                          darkMode
                                            ? 'bg-purple-400/[0.16] ring-1 ring-inset ring-purple-400/25'
                                            : 'bg-purple-500/[0.12] ring-1 ring-inset ring-purple-500/20'
                                        }`}
                                        aria-hidden="true"
                                      />
                                    )}
                                    <div className={`relative z-[1] flex items-center ${isMobile ? 'gap-2' : 'gap-2.5'} min-w-0`}>
                                      <div
                                        className={`${isMobile ? 'w-7 h-7' : 'w-8 h-8'} rounded-lg overflow-hidden ${darkMode ? 'bg-white/[0.08] border-white/[0.12]' : 'bg-white/85 border-slate-900/[0.08]'} border flex-shrink-0 flex items-center justify-center`}
                                      >
                                        <SuggestionWebsiteFavicon
                                          url={website.url}
                                          favicon={website.favicon}
                                          name={website.name}
                                        />
                                      </div>

                                      <div className="flex-1 min-w-0">
                                        <h4 className={`${isMobile ? 'text-xs' : 'text-[13.5px]'} font-medium truncate ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                                          {highlightMatch(website.name, searchQuery)}
                                        </h4>

                                        <div className={`flex flex-nowrap items-center gap-1.5 mt-0.5 min-w-0 overflow-hidden ${isMobile ? 'text-[10px]' : 'text-[11.5px]'} ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                                          <span className="font-mono text-[11px] truncate flex-shrink-0 max-w-[150px]">
                                            {host}
                                          </span>

                                          {website.tags.length > 0 && !isMobile && (
                                            <>
                                              <span className="opacity-50 flex-shrink-0">·</span>
                                              <div className="flex flex-nowrap items-center gap-1 overflow-hidden min-w-0">
                                                {website.tags.slice(0, 2).map((tag, tagIndex) => (
                                                  <span
                                                    key={tagIndex}
                                                    title={tag}
                                                    className={`px-1.5 py-0.5 rounded-md text-[10.5px] leading-none font-medium whitespace-nowrap truncate max-w-[88px] border ${
                                                      darkMode
                                                        ? 'bg-white/[0.08] text-slate-300 border-white/[0.1]'
                                                        : 'bg-slate-500/10 text-slate-600 border-slate-900/[0.06]'
                                                    }`}
                                                  >
                                                    {tag}
                                                  </span>
                                                ))}
                                              </div>
                                            </>
                                          )}

                                          {website.visitCount > 0 && !isMobile && (
                                            <>
                                              <span className="opacity-50 flex-shrink-0">·</span>
                                              <span className={`flex-shrink-0 tabular-nums text-[11px] ${darkMode ? 'text-emerald-400/90' : 'text-emerald-600'}`}>
                                                {website.visitCount}次
                                              </span>
                                            </>
                                          )}

                                          {distinctNote && !isMobile && (
                                            <>
                                              <span className="opacity-50 flex-shrink-0">·</span>
                                              <span className="truncate min-w-0 opacity-80">
                                                {distinctNote}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>

                                      {!isMobile && (
                                        <span
                                          className={`ws-kbd flex-shrink-0 transition-opacity duration-150 ${
                                            isSelected ? 'opacity-100' : 'opacity-0'
                                          }`}
                                          aria-hidden="true"
                                        >
                                          ↵
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        )}

                        {/* 工作空间建议（极简双行、低饱和徽标与严格单行元数据） */}
                        {workspaceSuggestions.length > 0 && (
                          <section
                            className={
                              aiSuggestions.length > 0 || websiteSuggestions.length > 0
                                ? `pt-1 border-t ${darkMode ? 'border-white/[0.08]' : 'border-slate-900/[0.06]'}`
                                : ''
                            }
                          >
                            <div className="px-2.5 pt-1 pb-1 flex items-center justify-between select-none">
                              <div className="flex items-center gap-1.5">
                                <i className={`fa-solid fa-briefcase text-[11px] ${darkMode ? 'text-blue-400' : 'text-blue-600'}`} />
                                <span className={`text-[11px] font-semibold tracking-wider ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                                  工作空间
                                </span>
                              </div>
                              <span className={`text-[10.5px] tabular-nums ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                {workspaceSuggestions.length} 项
                              </span>
                            </div>

                            <div className="space-y-0.5">
                              {workspaceSuggestions.map((workspace, index) => {
                                const adjustedIndex =
                                  aiSuggestions.length + websiteSuggestions.length + index;
                                const isSelected = adjustedIndex === selectedSuggestionIndex;
                                const host = extractHostname(workspace.url);
                                const categoryLabel = getCategoryDisplayName(workspace.category || 'Default');
                                const distinctDesc = getDistinctDescription(
                                  workspace.title,
                                  workspace.description
                                );

                                return (
                                  <div
                                    key={workspace.id}
                                    data-suggestion-index={adjustedIndex}
                                    className={`relative rounded-xl ${isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'} cursor-pointer transition-colors duration-150 select-none ${
                                      isSelected
                                        ? ''
                                        : darkMode
                                          ? 'hover:bg-white/[0.07]'
                                          : 'hover:bg-slate-900/[0.045]'
                                    }`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openUrl(workspace.url);
                                      setSearchQuery('');
                                      setShowSuggestions(false);
                                      setWebsiteSuggestions([]);
                                      setWorkspaceSuggestions([]);
                                    }}
                                    onMouseEnter={() => {
                                      selectionSourceRef.current = 'pointer';
                                      setSelectedSuggestionIndex(adjustedIndex);
                                    }}
                                    onMouseDown={(e) => e.preventDefault()}
                                  >
                                    {isSelected && (
                                      <motion.span
                                        layoutId="search-suggestion-pill"
                                        transition={indicatorTransition}
                                        className={`absolute inset-0 rounded-xl pointer-events-none ${
                                          darkMode
                                            ? 'bg-blue-400/[0.16] ring-1 ring-inset ring-blue-400/25'
                                            : 'bg-blue-500/[0.12] ring-1 ring-inset ring-blue-500/20'
                                        }`}
                                        aria-hidden="true"
                                      />
                                    )}
                                    <div className={`relative z-[1] flex items-center ${isMobile ? 'gap-2' : 'gap-2.5'} min-w-0`}>
                                      {workspace.icon ? (
                                        <div
                                          className={`${isMobile ? 'w-7 h-7' : 'w-8 h-8'} rounded-lg flex items-center justify-center flex-shrink-0 border ${
                                            darkMode
                                              ? 'bg-white/[0.08] border-white/[0.12]'
                                              : 'bg-white/85 border-slate-900/[0.08]'
                                          }`}
                                        >
                                          <span className="text-base leading-none">{workspace.icon}</span>
                                        </div>
                                      ) : (
                                        <WorkspaceFavicon
                                          url={workspace.url}
                                          title={workspace.title}
                                          size="sm"
                                        />
                                      )}

                                      <div className="flex-1 min-w-0">
                                        <h4 className={`${isMobile ? 'text-xs' : 'text-[13.5px]'} font-medium truncate ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                                          {highlightMatch(workspace.title, searchQuery)}
                                        </h4>

                                        <div className={`flex flex-nowrap items-center gap-1.5 mt-0.5 min-w-0 overflow-hidden ${isMobile ? 'text-[10px]' : 'text-[11.5px]'} ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                                          {workspace.category && (
                                            <span
                                              className={`px-1.5 py-0.5 rounded-md border text-[10.5px] leading-none font-medium ${getWorkspaceCategoryPillClass(
                                                workspace.category,
                                                darkMode
                                              )}`}
                                            >
                                              {categoryLabel}
                                            </span>
                                          )}

                                          {host && (
                                            <>
                                              {workspace.category && (
                                                <span className="opacity-50 flex-shrink-0">·</span>
                                              )}
                                              <span className="font-mono text-[11px] truncate flex-shrink-0 max-w-[140px]">
                                                {host}
                                              </span>
                                            </>
                                          )}

                                          {distinctDesc && !isMobile && (
                                            <>
                                              <span className="opacity-50 flex-shrink-0">·</span>
                                              <span className="truncate min-w-0 opacity-85">
                                                {distinctDesc}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>

                                      {!isMobile && (
                                        <span
                                          className={`ws-kbd flex-shrink-0 transition-opacity duration-150 ${
                                            isSelected ? 'opacity-100' : 'opacity-0'
                                          }`}
                                          aria-hidden="true"
                                        >
                                          ↵
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        )}

                        {/* 搜索建议部分 */}
                        {suggestions.length > 0 && (
                          <section
                            className={
                              aiSuggestions.length > 0 ||
                              websiteSuggestions.length > 0 ||
                              workspaceSuggestions.length > 0
                                ? `pt-1 border-t ${darkMode ? 'border-white/[0.08]' : 'border-slate-900/[0.06]'}`
                                : ''
                            }
                          >
                            <div className="px-2.5 pt-1 pb-1 flex items-center justify-between select-none">
                              <div className="flex items-center gap-1.5">
                                <i className={`fa-solid fa-magnifying-glass text-[11px] ${darkMode ? 'text-emerald-400' : 'text-emerald-600'}`} />
                                <span className={`text-[11px] font-semibold tracking-wider ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                                  搜索建议
                                </span>
                              </div>
                              <span className={`text-[10.5px] tabular-nums ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                {suggestions.length} 项
                              </span>
                            </div>

                            <div className="space-y-0.5">
                              {suggestions.map((suggestion, index) => {
                                const adjustedIndex =
                                  index +
                                  aiSuggestions.length +
                                  websiteSuggestions.length +
                                  workspaceSuggestions.length;
                                const isSelected = adjustedIndex === selectedSuggestionIndex;
                                const isDirectVisit = (suggestion as any).isDirectVisit;

                                return (
                                  <div
                                    key={suggestion.id}
                                    data-suggestion-index={adjustedIndex}
                                    className={`relative rounded-xl ${isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'} cursor-pointer transition-colors duration-150 select-none ${
                                      isSelected
                                        ? ''
                                        : darkMode
                                          ? 'hover:bg-white/[0.07]'
                                          : 'hover:bg-slate-900/[0.045]'
                                    }`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (isDirectVisit) {
                                        handleSearch(e as any, suggestion.query, undefined, true);
                                      } else {
                                        setSearchQuery(suggestion.text);
                                        handleSearch(e as any, suggestion.query);
                                      }
                                    }}
                                    onMouseEnter={() => {
                                      selectionSourceRef.current = 'pointer';
                                      setSelectedSuggestionIndex(adjustedIndex);
                                    }}
                                    onMouseDown={(e) => e.preventDefault()}
                                  >
                                    {isSelected && (
                                      <motion.span
                                        layoutId="search-suggestion-pill"
                                        transition={indicatorTransition}
                                        className={`absolute inset-0 rounded-xl pointer-events-none ${
                                          darkMode
                                            ? 'bg-emerald-400/[0.15] ring-1 ring-inset ring-emerald-400/25'
                                            : 'bg-emerald-500/[0.12] ring-1 ring-inset ring-emerald-500/20'
                                        }`}
                                        aria-hidden="true"
                                      />
                                    )}
                                    <div className="relative z-[1] flex items-center gap-2.5 min-w-0 select-none">
                                      {isDirectVisit ? (
                                        <div className="flex items-center gap-1.5 flex-shrink-0">
                                          <i className="fa-solid fa-external-link-alt text-emerald-500 text-xs w-4 text-center select-none"></i>
                                          <span className={`${darkMode ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-500/15 text-emerald-700'} px-1.5 py-0.5 rounded-md text-[10.5px] font-medium whitespace-nowrap flex-shrink-0`}>
                                            直达
                                          </span>
                                        </div>
                                      ) : (
                                        <i className="fa-solid fa-magnifying-glass text-slate-400 text-xs w-4 text-center flex-shrink-0 select-none"></i>
                                      )}

                                      <div className="flex-1 min-w-0 select-none">
                                        {isDirectVisit ? (
                                          <div className="flex items-center gap-2 min-w-0">
                                            <span className={`font-medium text-[13px] flex-shrink-0 ${darkMode ? 'text-emerald-300' : 'text-emerald-700'}`}>
                                              直接访问
                                            </span>
                                            <span className={`text-xs font-mono truncate ${darkMode ? 'text-emerald-400/80' : 'text-emerald-600'}`}>
                                              {(suggestion as any).displayUrl}
                                            </span>
                                          </div>
                                        ) : (
                                          <div className={`font-medium text-[13px] truncate ${darkMode ? 'text-slate-100' : 'text-slate-800'}`}>
                                            {highlightMatch(suggestion.text, searchQuery)}
                                          </div>
                                        )}
                                      </div>

                                      {!isMobile && (
                                        <span
                                          className={`ws-kbd flex-shrink-0 transition-opacity duration-150 ${
                                            isSelected ? 'opacity-100' : 'opacity-0'
                                          }`}
                                          aria-hidden="true"
                                        >
                                          ↵
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        )}
                      </motion.div>
                      </LayoutGroup>

                      {!isMobile && (
                        <div
                          className={`relative z-[3] px-3 py-1.5 border-t flex items-center justify-between text-[10.5px] select-none ${
                            darkMode
                              ? 'border-white/[0.07] bg-white/[0.02] text-slate-500'
                              : 'border-slate-900/[0.06] bg-white/25 text-slate-400'
                          }`}
                        >
                          <span>
                            {isCommandMode
                              ? '↑↓ 选择 · Tab 补全 · Enter 执行 · Esc 关闭'
                              : '↑↓ 切换 · Enter 打开 · Esc 关闭'}
                          </span>
                          <span className="tabular-nums">
                            共{' '}
                            {isCommandMode
                              ? commandSuggestions.length
                              : aiSuggestions.length +
                                websiteSuggestions.length +
                                workspaceSuggestions.length +
                                suggestions.length}{' '}
                            项
                          </span>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <motion.button
                ref={searchBtnRef}
                type="submit"
                whileTap={{ scale: 0.92 }}
                className="absolute right-3 top-1/2 z-20 p-1 text-white/70 hover:text-white transition-colors bg-transparent border-none outline-none group select-none"
                style={{ pointerEvents: 'auto', y: '-50%' }}
              >
                <motion.i
                  className="fa-solid fa-magnifying-glass text-sm"
                  whileHover={{ scale: 1.22, rotate: 18, color: '#fff' }}
                  whileTap={{ scale: 0.95, rotate: 0 }}
                  animate={{ color: isHovered ? '#fff' : undefined }}
                  transition={{ type: 'spring', stiffness: 350, damping: 6 }}
                  style={{ display: 'inline-block' }}
                />

                {/* 悬停时显示的AI图标（以搜索图标为圆心）- 圆形布局模式 - 移动端隐藏 */}
                <AnimatePresence>
                  {isHovered && !isMobile && aiIconDisplayMode === 'circular' && (
                    <motion.div
                      key="ai-circular-ring"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0, transition: { duration: 0.14 } }}
                      className="absolute z-30"
                      style={{
                        left: '50%', // 按钮中心
                        top: 'calc(50% - 20px)', // 向上调整20px
                        width: 0,
                        height: 0,
                        pointerEvents: 'auto',
                        transform: 'translate(-50%, -50%)',
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <div style={{ position: 'absolute', left: 0, top: 0 }}>
                        {emojiList.map((emoji, i) => {
                          // 双层布局：前4个为内圈，后5个为外圈
                          const isInnerCircle = i < 4; // 前4个是内圈
                          const N = isInnerCircle ? 4 : 5; // 内圈4个，外圈5个
                          const layerIndex = isInnerCircle ? i : i - 4; // 当前层的索引

                          // 内圈半径44px，外圈半径75px
                          const r = isInnerCircle ? 44 : 75;

                          // -60°到60°扇形分布（内圈40°间隔，外圈30°间隔）
                          const angle = (-60 + (120 / (N - 1)) * layerIndex) * (Math.PI / 180);
                          const x = r * Math.cos(angle);
                          const y = r * Math.sin(angle);
                          const rectHeight = 19;
                          const rectWidth = rectHeight * 3.6;
                          return (
                            <motion.span
                              key={i}
                              role="img"
                              aria-label={emojiNames[i]}
                              initial={{ x: 0, y: 0, scale: 0.3, opacity: 0 }}
                              animate={{ x, y, scale: 1.18, opacity: 1 }}
                              exit={{
                                x: 0,
                                y: 0,
                                scale: 0.3,
                                opacity: 0,
                                transition: { duration: 0.13, ease: EASE_EXIT },
                              }}
                              whileHover={{
                                scale: 1.38,
                                transition: {
                                  type: 'spring',
                                  stiffness: animationStyle === 'dynamic' ? 800 : 500,
                                  damping: animationStyle === 'dynamic' ? 20 : 25,
                                },
                              }}
                              transition={{
                                type: 'spring',
                                stiffness: animationStyle === 'dynamic' ? 400 : 300,
                                damping: animationStyle === 'dynamic' ? 8 : 15,
                                delay: 0.08 * i,
                              }}
                              style={{
                                position: 'absolute',
                                left: 0,
                                top: 0,
                                fontSize: 22,
                                cursor: 'pointer',
                                userSelect: 'none',
                                zIndex: hoveredEmojiIdx === i ? 100 : 2,
                                willChange: 'transform, opacity',
                              }}
                              onClick={(e) => { e.stopPropagation(); e.preventDefault(); window.open(emojiLinks[i], '_blank'); }}
                              onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); }}
                              onMouseEnter={() => setHoveredEmojiIdx(i)}
                              onMouseLeave={() => setHoveredEmojiIdx(null)}
                            >
                              {/* 圆形背景 - 动态着色磨砂玻璃 */}
                              <div
                                className="acrylic-tinted rounded-full"
                                style={{
                                  position: 'absolute',
                                  left: '50%',
                                  top: '60%',
                                  transform: 'translate(-50%, -50%)',
                                  width: 25,
                                  height: 25,
                                  '--acrylic-tint-rgb': effectiveSearchBarColor,
                                  '--acrylic-tint-alpha': searchBarOpacity,
                                  zIndex: -1,
                                  pointerEvents: 'none',
                                } as React.CSSProperties}
                              />
                              {emoji}
                              <AnimatePresence>
                                {hoveredEmojiIdx === i && (
                                  <motion.div
                                    initial={{ opacity: 0, x: -4, scale: 0.94, y: '-50%' }}
                                    animate={{ opacity: 1, x: 0, scale: 1, y: '-50%' }}
                                    exit={{ opacity: 0, x: -3, scale: 0.95, y: '-50%' }}
                                    transition={{ duration: 0.12, ease: EASE_FLUENT }}
                                    className="acrylic-tooltip rounded-full flex items-center justify-center px-2.5 whitespace-nowrap"
                                    style={{
                                      position: 'absolute',
                                      left: 28,
                                      top: '50%',
                                      height: rectHeight,
                                      minWidth: rectWidth,
                                      fontSize: 12,
                                      fontWeight: 500,
                                      pointerEvents: 'auto',
                                      zIndex: 10,
                                    }}
                                  >
                                    <span style={{ userSelect: 'none' }}>{emojiNames[i]}</span>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </motion.span>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.button>

              {/* 下拉面板式AI图标 - 移动端隐藏 */}
              <AnimatePresence>
                {isHovered && !isMobile && aiIconDisplayMode === 'dropdown' && !searchQuery && (
                  <motion.div
                    key="ai-dropdown-bar"
                    className="absolute z-30"
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      scale: 1,
                      transition: { delay: 0.16, ...popoverTransition },
                    }}
                    exit={{
                      opacity: 0,
                      y: 4,
                      scale: 0.97,
                      transition: { duration: 0.12, ease: EASE_EXIT },
                    }}
                    style={{
                      top: 'calc(100% + 8px)',
                      left: 0,
                      right: 0,
                      display: 'flex',
                      justifyContent: 'center',
                      pointerEvents: 'none',
                    }}
                  >
                    <div
                      data-acrylic-specular
                      className="relative acrylic-tinted rounded-xl px-2 py-1"
                      style={{
                        '--acrylic-tint-rgb': effectiveSearchBarColor,
                        '--acrylic-tint-alpha': searchBarOpacity,
                        pointerEvents: 'auto',
                        marginLeft: 120,
                      } as React.CSSProperties}
                    >
                      <div className="relative z-[3] flex items-center gap-1.5">
                        {emojiList.map((emoji, i) => (
                          <div
                            key={i}
                            onClick={(e) => { e.stopPropagation(); e.preventDefault(); window.open(emojiLinks[i], '_blank'); }}
                            className="flex items-center justify-center p-1.5 rounded-lg cursor-pointer transition-[background-color,transform] duration-150 hover:bg-white/20 hover:scale-110 active:scale-95"
                            style={{ userSelect: 'none' }}
                          >
                            <div
                              className="flex items-center justify-center"
                              style={{ width: 26, height: 26 }}
                            >
                              {emoji}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </form>
        </motion.div>
      </div>

      {/* TODO模态框（首次打开后保留挂载以播放退出动画） */}
      {todoEverOpened && (
        <Suspense fallback={null}>
          <TodoModal
            isOpen={showTodoModal}
            onClose={() => setShowTodoModal(false)}
          />
        </Suspense>
      )}

      {/* TODO反馈提示 */}
      <AnimatePresence>
        {todoFeedback && (
          <motion.div
            className="fixed top-4 right-4 z-[60] acrylic-elevated rounded-xl px-4 py-2.5 text-slate-900 dark:text-slate-100"
            initial={{ opacity: 0, y: -20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            transition={{ duration: 0.3 }}
          >
            <div className="relative z-[3] flex items-center gap-2">
              <i className="fa-solid fa-check-circle text-emerald-500"></i>
              <span className="text-sm font-medium">{todoFeedback}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export const SearchBar = memo(SearchBarComponent, (prevProps, nextProps) => {
  if (!prevProps || !nextProps) return false;
  return (
    prevProps.websites === nextProps.websites &&
    prevProps.onOpenSettings === nextProps.onOpenSettings &&
    prevProps.onTriggerSync === nextProps.onTriggerSync
  );
});
