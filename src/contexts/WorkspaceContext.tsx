import { createContext, useContext, useState, useEffect, ReactNode, useMemo, useCallback, useDeferredValue, useRef } from 'react';
import { workspaceManager } from '@/lib/notionClient';
import { getNotionOAuthToken, hasNotionAuth } from '@/lib/notionOAuthHelper';
import { supabase } from '@/lib/supabase';
import { faviconCache } from '@/lib/faviconCache';

interface WorkspaceItem {
  id: string;
  title: string;
  url: string;
  description?: string;
  icon?: string;
  category: string;
  isActive: boolean;
  lastSync: string;
  notionId: string;
  username?: string;
  password?: string;
}

interface WorkspaceConfig {
  mode: 'api_key' | 'oauth';
  apiKey?: string;
  databaseId: string;
  corsProxy?: string;
  lastConfigured: string;
}

// 视图类型
export type ViewType = 'list' | 'card';

// 排序类型
export type SortType = 'title' | 'category' | 'created_time' | 'last_edited';

// 分类信息
export interface CategoryInfo {
  name: string;
  count: number;
  icon: string;
}

// 搜索建议项
export interface SearchSuggestion {
  id: string;
  title: string;
  description?: string;
  category: string;
  url: string;
  hasCredentials: boolean;
}

interface WorkspaceContextType {
  // 基础状态
  isWorkspaceOpen: boolean;
  workspaceItems: WorkspaceItem[];
  isLoading: boolean;
  error: string | null;
  isConfigured: boolean;
  lastSync: string | null;

  // 视图状态
  viewType: ViewType;

  // 筛选状态
  selectedCategory: string; // 'all' 或具体分类名
  searchQuery: string;
  searchSuggestions: SearchSuggestion[];
  onlyWithCredentials: boolean;

  // 派生状态
  filteredItems: WorkspaceItem[];
  categories: CategoryInfo[];
  credentialCount: number;

  // 键盘导航与行内凭据/轻提示状态
  focusedItemIndex: number;
  expandedCredentialId: string | null;
  copyToast: string | null;

  // 基础操作
  setIsWorkspaceOpen: (open: boolean) => void;
  syncWorkspaceData: () => Promise<void>;
  configureNotion: (apiKey: string, databaseId: string, corsProxy?: string) => void;
  configureWithOAuth: (databaseId: string, corsProxy?: string) => Promise<void>;
  testConnection: () => Promise<boolean>;
  clearConfiguration: () => Promise<void>;
  refreshItems: () => Promise<void>;
  getConfiguration: () => WorkspaceConfig | null;
  hasNotionOAuth: () => Promise<boolean>;
  searchDatabases: () => Promise<Array<{ id: string; title: string; url: string; type?: 'database' | 'page' }>>;

  // 视图操作
  setViewType: (type: ViewType) => void;

  // 筛选操作
  setSelectedCategory: (category: string) => void;
  setSearchQuery: (query: string) => void;
  setOnlyWithCredentials: (value: boolean) => void;
  clearFilters: () => void;

  // 键盘导航与行内凭据/提示操作
  setFocusedItemIndex: (index: number) => void;
  moveFocusUp: () => void;
  moveFocusDown: () => void;
  toggleCredentialExpanded: (id: string | null) => void;
  showCopyToast: (message: string) => void;

  // 工具方法
  openItem: (item: WorkspaceItem) => void;
  copyItemUrl: (item: WorkspaceItem) => Promise<void>;
  copyItemCredentials: (item: WorkspaceItem, type: 'username' | 'password') => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  // 基础状态（直接从本地缓存同步惰性初始化，消除打开工作空间首帧跳变）
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [workspaceItems, setWorkspaceItems] = useState<WorkspaceItem[]>(() =>
    workspaceManager.getCachedWorkspaceItems()
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isConfigured, setIsConfigured] = useState<boolean>(() => {
    const config = workspaceManager.getConfig();
    const isApiKeyConfigured = !!config?.apiKey && !!config?.databaseId;
    const isOAuthConfigured = config?.mode === 'oauth' && !!config?.databaseId;
    return isApiKeyConfigured || isOAuthConfigured;
  });
  const [lastSync, setLastSync] = useState<string | null>(
    () => workspaceManager.getCacheInfo()?.lastSync || null
  );

  // 视图状态 - 从 localStorage 读取上次保存的视图类型
  const [viewType, setViewType] = useState<ViewType>(() => {
    try {
      const savedViewType = localStorage.getItem('workspace-view-type');
      return (savedViewType === 'card' || savedViewType === 'list') ? savedViewType : 'list';
    } catch {
      return 'list';
    }
  });

  // 筛选状态
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [onlyWithCredentials, setOnlyWithCredentials] = useState<boolean>(false);
  const [searchSuggestions, setSearchSuggestions] = useState<SearchSuggestion[]>([]);

  // 键盘导航与行内凭据/轻提示状态
  const [focusedItemIndex, setFocusedItemIndex] = useState<number>(-1);
  const [expandedCredentialId, setExpandedCredentialId] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showCopyToast = useCallback((message: string) => {
    setCopyToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setCopyToast(null);
      toastTimerRef.current = null;
    }, 1800);
  }, []);

  const toggleCredentialExpanded = useCallback((id: string | null) => {
    if (id === null) {
      setExpandedCredentialId(null);
      return;
    }
    setExpandedCredentialId(prev => (prev === id ? null : id));
  }, []);

  // 清理定时器 & 弹窗关闭时重置展开凭据态
  useEffect(() => {
    if (!isWorkspaceOpen) {
      setExpandedCredentialId(null);
    }
  }, [isWorkspaceOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // 含凭据条目统计
  const credentialCount = useMemo(
    () => workspaceItems.filter(item => Boolean(item.username || item.password)).length,
    [workspaceItems]
  );

  // 生成分类信息（icon 使用语义键）
  const categories: CategoryInfo[] = useMemo(() => {
    const categoryMap = new Map<string, number>();

    workspaceItems.forEach(item => {
      const category = item.category || 'Default';
      categoryMap.set(category, (categoryMap.get(category) || 0) + 1);
    });

    const result: CategoryInfo[] = [
      {
        name: 'all',
        count: workspaceItems.length,
        icon: 'all'
      }
    ];

    categoryMap.forEach((count, name) => {
      const iconKey =
        name === '工作链接' ? 'work' :
        name === '工具链接' ? 'tools' :
        name === 'Default' ? 'default' :
        'folder';
      result.push({
        name,
        count,
        icon: iconKey
      });
    });

    return result;
  }, [workspaceItems]);

  // 过滤后的数据（使用 useDeferredValue 保持高速输入无卡顿）
  const filteredItems = useMemo(() => {
    let filtered = workspaceItems;

    // 分类过滤
    if (selectedCategory !== 'all') {
      filtered = filtered.filter(item => (item.category || 'Default') === selectedCategory);
    }

    // 仅看含登录凭据过滤
    if (onlyWithCredentials) {
      filtered = filtered.filter(item => Boolean(item.username || item.password));
    }

    // 搜索过滤
    if (deferredSearchQuery.trim()) {
      const query = deferredSearchQuery.toLowerCase().trim();
      filtered = filtered.filter(item =>
        item.title.toLowerCase().includes(query) ||
        item.description?.toLowerCase().includes(query) ||
        item.url.toLowerCase().includes(query)
      );
    }

    return filtered;
  }, [workspaceItems, selectedCategory, onlyWithCredentials, deferredSearchQuery]);

  // 更新搜索建议
  useEffect(() => {
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matchedItems = workspaceItems
        .filter(item =>
          item.title.toLowerCase().includes(query) ||
          item.description?.toLowerCase().includes(query) ||
          item.url.toLowerCase().includes(query)
        )
        .slice(0, 8) // 最多显示8个建议
        .map(item => ({
          id: item.id,
          title: item.title,
          description: item.description,
          category: item.category,
          url: item.url,
          hasCredentials: !!(item.username || item.password)
        }));
      setSearchSuggestions(matchedItems);
    } else {
      setSearchSuggestions([]);
    }
  }, [searchQuery, workspaceItems]);

  // 重置焦点当筛选结果变化时
  useEffect(() => {
    setFocusedItemIndex(-1);
  }, [filteredItems]);

  // 保存视图类型到 localStorage
  useEffect(() => {
    try {
      localStorage.setItem('workspace-view-type', viewType);
    } catch (error) {
      console.warn('保存视图类型失败:', error);
    }
  }, [viewType]);

  // 挂载后从本地 IndexedDB 预热工作空间首屏站点图标为内存 Blob（0 网络请求，首次点击即零闪烁）
  useEffect(() => {
    if (workspaceItems.length === 0) return;
    const timer = window.setTimeout(() => {
      faviconCache.warmCachedFavicons(workspaceItems.slice(0, 24).map((item) => item.url));
    }, 150);
    return () => window.clearTimeout(timer);
  }, [workspaceItems]);

  // 配置Notion连接
  const configureNotion = useCallback((apiKey: string, databaseId: string, corsProxy?: string) => {
    try {
      workspaceManager.configureNotion(apiKey, databaseId, corsProxy);
      setIsConfigured(true);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : '配置失败');
      setIsConfigured(false);
    }
  }, []);

  // 配置 Notion 连接 (OAuth 模式)
  const configureWithOAuth = useCallback(async (databaseId: string, corsProxy?: string) => {
    try {
      const hasOAuth = await hasNotionAuth();
      if (!hasOAuth) {
        throw new Error('请先使用 Notion 登录');
      }
      workspaceManager.configureWithOAuth(getNotionOAuthToken, databaseId, corsProxy);
      setIsConfigured(true);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : '配置失败');
      setIsConfigured(false);
      throw error;
    }
  }, []);

  // 检查是否有 Notion OAuth 认证
  const checkHasNotionOAuth = useCallback(async (): Promise<boolean> => {
    return await hasNotionAuth();
  }, []);

  // 搜索数据库
  const searchDatabases = useCallback(async () => {
    try {
      // 确保 OAuth 模式下 NotionClient 已初始化
      // 当用户通过 OAuth 登录后首次调用时，workspaceManager.notionClient 可能为空
      const hasOAuth = await hasNotionAuth();
      if (hasOAuth) {
        // 保留已配置的 databaseId，避免搜索/刷新列表时把已有数据源绑定覆盖为空
        const existingConfig = workspaceManager.getConfig();
        workspaceManager.configureWithOAuth(
          getNotionOAuthToken,
          existingConfig?.databaseId || '',
          existingConfig?.corsProxy
        );
      }
      return await workspaceManager.searchDatabases();
    } catch (error) {
      console.error('搜索数据库失败:', error);
      throw error;
    }
  }, []);

  // 同步工作空间数据
  const syncWorkspaceData = useCallback(async () => {
    // 检查配置状态，同时支持 API Key 和 OAuth 两种模式
    const config = workspaceManager.getConfig();
    const hasValidConfig = config && config.databaseId && (config.apiKey || config.mode === 'oauth');

    if (!hasValidConfig) {
      setError('请先配置Notion连接或选择数据库');
      return;
    }

    // 如果是 OAuth 模式，确保客户端已初始化
    if (config.mode === 'oauth') {
      const hasOAuth = await hasNotionAuth();
      if (!hasOAuth) {
        console.log('⚠️ syncWorkspaceData: hasNotionAuth 返回 false');
        setError('Notion 授权已失效，请在设置中重新绑定 Notion 账号');
        return;
      }
      // 确保 OAuth 客户端已配置
      workspaceManager.configureWithOAuth(getNotionOAuthToken, config.databaseId, config.corsProxy);
    }

    setIsLoading(true);
    setError(null);

    try {
      const items = await workspaceManager.syncWorkspaceData();
      setWorkspaceItems(items);
      setLastSync(new Date().toISOString());
      console.log('✅ 工作空间数据同步成功');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '同步失败';

      // 检查是否是认证错误
      if (errorMessage.includes('401') || errorMessage.includes('无效') || errorMessage.includes('过期')) {
        setError('Notion 授权已失效，请在设置中重新绑定 Notion 账号');
      } else {
        setError(errorMessage);
      }
      console.error('❌ 工作空间数据同步失败:', errorMessage);

      // 尝试使用缓存数据
      const cachedItems = workspaceManager.getCachedWorkspaceItems();
      if (cachedItems.length > 0) {
        setWorkspaceItems(cachedItems);
        console.warn('使用缓存的工作空间数据');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 测试连接
  const testConnection = useCallback(async (): Promise<boolean> => {
    // 直接检查 workspaceManager 的配置状态，而不是依赖 React 状态
    // 因为 React 状态更新是异步的，configureNotion 后立即调用 testConnection
    // 此时 isConfigured 状态可能还未更新
    const config = workspaceManager.getConfig();
    if (!config) return false;

    try {
      // 如果是 OAuth 模式，确保客户端已初始化
      if (config.mode === 'oauth') {
        const hasOAuth = await hasNotionAuth();
        if (!hasOAuth) {
          console.log('⚠️ testConnection: hasNotionAuth 返回 false');
          setError('Notion 授权已失效，请在设置中重新绑定 Notion 账号');
          return false;
        }
        // 确保 OAuth 客户端已配置
        workspaceManager.configureWithOAuth(getNotionOAuthToken, config.databaseId || '', config.corsProxy);
      }

      const isConnected = await workspaceManager.testConnection();
      if (!isConnected) {
        setError('无法连接到Notion API，请检查配置是否正确');
      }
      return isConnected;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '连接测试失败';
      if (errorMessage.includes('401') || errorMessage.includes('无效') || errorMessage.includes('过期')) {
        setError('Notion 授权已失效，请在设置中重新绑定 Notion 账号');
      } else {
        setError('连接测试失败');
      }
      return false;
    }
  }, []);

  // 清除配置（包括删除数据库中的 token）
  const clearConfiguration = useCallback(async () => {
    // 删除数据库中的 Notion token
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.id) {
        const { error } = await supabase
          .from('user_notion_tokens')
          .delete()
          .eq('user_id', session.user.id);

        if (error) {
          console.error('删除 Notion token 失败:', error);
        } else {
          console.log('✅ 已删除数据库中的 Notion token');
        }
      }
    } catch (error) {
      console.error('清除 Notion token 时出错:', error);
    }

    // 清除本地配置与数据源列表缓存
    workspaceManager.clearAll();
    try {
      sessionStorage.removeItem('workspace-notion-databases-cache');
    } catch {
      // 忽略存储异常
    }
    setIsConfigured(false);
    setWorkspaceItems([]);
    setError(null);
    setLastSync(null);
  }, []);

  // 刷新项目（重新同步）
  const refreshItems = useCallback(async () => {
    await syncWorkspaceData();
  }, [syncWorkspaceData]);

  // 筛选操作
  const clearFilters = useCallback(() => {
    setSelectedCategory('all');
    setSearchQuery('');
    setOnlyWithCredentials(false);
    setFocusedItemIndex(-1);
    setExpandedCredentialId(null);
  }, []);

  // 键盘导航操作
  const moveFocusUp = useCallback(() => {
    setFocusedItemIndex(prev => Math.max(0, prev - 1));
  }, []);

  const moveFocusDown = useCallback(() => {
    setFocusedItemIndex(prev => Math.min(filteredItems.length - 1, prev + 1));
  }, [filteredItems]);

  // 工具方法
  const openItem = useCallback((item: WorkspaceItem) => {
    window.open(item.url, '_blank', 'noopener,noreferrer');
  }, []);

  const copyItemUrl = useCallback(async (item: WorkspaceItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      showCopyToast(`已复制「${item.title}」链接`);
    } catch (error) {
      console.error('复制 URL 失败:', error);
    }
  }, [showCopyToast]);

  const copyItemCredentials = useCallback(async (item: WorkspaceItem, type: 'username' | 'password') => {
    try {
      const value = type === 'username' ? item.username : item.password;
      if (value) {
        await navigator.clipboard.writeText(value);
        showCopyToast(`已复制${type === 'username' ? '账号' : '密码'}`);
      }
    } catch (error) {
      console.error(`复制${type === 'username' ? '账号' : '密码'}失败:`, error);
    }
  }, [showCopyToast]);

  // 获取当前配置
  const getConfiguration = useCallback(() => workspaceManager.getConfig(), []);

  const value: WorkspaceContextType = useMemo(() => ({
    // 基础状态
    isWorkspaceOpen,
    workspaceItems,
    isLoading,
    error,
    isConfigured,
    lastSync,

    // 视图状态
    viewType,

    // 筛选状态
    selectedCategory,
    searchQuery,
    searchSuggestions,
    onlyWithCredentials,

    // 派生状态
    filteredItems,
    categories,
    credentialCount,

    // 键盘导航与行内凭据/轻提示状态
    focusedItemIndex,
    expandedCredentialId,
    copyToast,

    // 基础操作
    setIsWorkspaceOpen,
    syncWorkspaceData,
    configureNotion,
    configureWithOAuth,
    testConnection,
    clearConfiguration,
    refreshItems,
    getConfiguration,
    hasNotionOAuth: checkHasNotionOAuth,
    searchDatabases,

    // 视图操作
    setViewType,

    // 筛选操作
    setSelectedCategory,
    setSearchQuery,
    setOnlyWithCredentials,
    clearFilters,

    // 键盘导航与行内凭据/提示操作
    setFocusedItemIndex,
    moveFocusUp,
    moveFocusDown,
    toggleCredentialExpanded,
    showCopyToast,

    // 工具方法
    openItem,
    copyItemUrl,
    copyItemCredentials,
  }), [
    // 基础状态
    isWorkspaceOpen,
    workspaceItems,
    isLoading,
    error,
    isConfigured,
    lastSync,
    // 视图状态
    viewType,
    // 筛选状态
    selectedCategory,
    searchQuery,
    searchSuggestions,
    onlyWithCredentials,
    // 派生状态
    filteredItems,
    categories,
    credentialCount,
    // 键盘导航与行内凭据/提示状态
    focusedItemIndex,
    expandedCredentialId,
    copyToast,
    // 方法（已 useCallback 稳定化）
    syncWorkspaceData,
    configureNotion,
    configureWithOAuth,
    testConnection,
    clearConfiguration,
    refreshItems,
    getConfiguration,
    checkHasNotionOAuth,
    searchDatabases,
    clearFilters,
    moveFocusUp,
    moveFocusDown,
    toggleCredentialExpanded,
    showCopyToast,
    openItem,
    copyItemUrl,
    copyItemCredentials,
  ]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
}

// 导出类型
export type { WorkspaceItem, WorkspaceConfig };
