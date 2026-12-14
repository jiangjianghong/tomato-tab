import { useState, useEffect, useMemo } from 'react';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import NotionGuide from './NotionGuide';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  DatabaseIcon,
  FileTextIcon,
  SearchIcon,
  RefreshIcon,
  ExternalLinkIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  AlertCircleIcon,
  WorkspaceLogoIcon,
} from './WorkspaceIcons';

interface WorkspaceSettingsProps {
  onClose: () => void;
  onConfigured: () => void;
}

interface DatabaseOption {
  id: string;
  title: string;
  url: string;
  type?: 'database' | 'page';
}

const DATABASES_CACHE_KEY = 'workspace-notion-databases-cache';
const DATABASES_CACHE_TTL = 10 * 60 * 1000; // 10 分钟会话缓存
let memoryDatabasesCache: { items: DatabaseOption[]; timestamp: number } | null = null;

function readCachedDatabases(): DatabaseOption[] | null {
  const now = Date.now();
  if (memoryDatabasesCache && now - memoryDatabasesCache.timestamp < DATABASES_CACHE_TTL) {
    return memoryDatabasesCache.items;
  }
  try {
    const raw = sessionStorage.getItem(DATABASES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { items?: DatabaseOption[]; timestamp?: number };
    if (
      Array.isArray(parsed.items) &&
      typeof parsed.timestamp === 'number' &&
      now - parsed.timestamp < DATABASES_CACHE_TTL
    ) {
      memoryDatabasesCache = { items: parsed.items, timestamp: parsed.timestamp };
      return parsed.items;
    }
    sessionStorage.removeItem(DATABASES_CACHE_KEY);
  } catch {
    // 忽略存储异常
  }
  return null;
}

function writeCachedDatabases(items: DatabaseOption[]) {
  const payload = { items, timestamp: Date.now() };
  memoryDatabasesCache = payload;
  try {
    sessionStorage.setItem(DATABASES_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // 忽略存储配额异常
  }
}

function clearCachedDatabases() {
  memoryDatabasesCache = null;
  try {
    sessionStorage.removeItem(DATABASES_CACHE_KEY);
  } catch {
    // 忽略存储异常
  }
}

export default function WorkspaceSettings({ onClose, onConfigured }: WorkspaceSettingsProps) {
  const {
    configureWithOAuth,
    testConnection,
    clearConfiguration,
    isConfigured,
    getConfiguration,
    hasNotionOAuth,
    searchDatabases,
  } = useWorkspace();

  const { linkWithNotion } = useAuth();
  const { isMobile } = useResponsiveLayout();

  const [databases, setDatabases] = useState<DatabaseOption[]>([]);
  const [selectedDatabaseId, setSelectedDatabaseId] = useState('');
  const [isLoadingDatabases, setIsLoadingDatabases] = useState(false);
  const [isNotionConnected, setIsNotionConnected] = useState(false);
  const [dbFilterQuery, setDbFilterQuery] = useState('');
  const [showOtherPages, setShowOtherPages] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    checkNotionConnection();

    const config = getConfiguration();
    if (config && config.mode !== 'api_key') {
      setSelectedDatabaseId(config.databaseId || '');
    }
  }, []);

  const checkNotionConnection = async () => {
    try {
      const connected = await hasNotionOAuth();
      setIsNotionConnected(connected);
      if (connected) {
        loadDatabases();
      }
    } catch (error) {
      console.error('检查 Notion 连接失败:', error);
    }
  };

  const applyAutoSelection = (dbs: DatabaseOption[]) => {
    const realDbs = dbs.filter((d) => d.type !== 'page');
    const namedRealDbs = realDbs.filter((d) => d.title && d.title !== 'Untitled');
    if (namedRealDbs.length === 1) {
      setSelectedDatabaseId((prev) => prev || namedRealDbs[0].id);
    } else if (realDbs.length === 1) {
      setSelectedDatabaseId((prev) => prev || realDbs[0].id);
    } else if (dbs.length === 1) {
      setSelectedDatabaseId((prev) => prev || dbs[0].id);
    }
  };

  const loadDatabases = async (forceRefresh = false) => {
    setErrorMessage('');
    if (!forceRefresh) {
      const cached = readCachedDatabases();
      if (cached) {
        setDatabases(cached);
        applyAutoSelection(cached);
        return;
      }
    }

    setIsLoadingDatabases(true);
    try {
      const dbs = await searchDatabases();
      setDatabases(dbs);
      writeCachedDatabases(dbs);
      applyAutoSelection(dbs);
    } catch (error) {
      console.error('加载数据库失败:', error);
    } finally {
      setIsLoadingDatabases(false);
    }
  };

  const handleConnectNotion = async () => {
    try {
      clearCachedDatabases();
      await linkWithNotion();
    } catch {
      setErrorMessage('连接 Notion 失败，请重试');
    }
  };

  const handleAutoSave = async () => {
    if (!selectedDatabaseId) {
      setErrorMessage('请选择一个数据库');
      return;
    }

    setIsProcessing(true);
    setErrorMessage('');

    try {
      await configureWithOAuth(selectedDatabaseId);
      const success = await testConnection();
      if (success) {
        onConfigured();
      } else {
        setErrorMessage('连接测试失败，请重试');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '配置失败');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClear = () => {
    if (confirm('确定要断开当前数据源并清除本地配置吗？')) {
      clearCachedDatabases();
      clearConfiguration();
      setSelectedDatabaseId('');
      window.location.reload();
    }
  };

  // 将数据库与普通页面分组并支持关键字过滤
  const { filteredDatabases, filteredPages } = useMemo(() => {
    const q = dbFilterQuery.trim().toLowerCase();
    const match = (item: DatabaseOption) =>
      !q || item.title.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);

    return {
      filteredDatabases: databases.filter((d) => d.type !== 'page' && match(d)),
      filteredPages: databases.filter((d) => d.type === 'page' && match(d)),
    };
  }, [databases, dbFilterQuery]);

  if (showGuide) {
    return <NotionGuide onClose={() => setShowGuide(false)} />;
  }

  return (
    <div className="h-full flex flex-col select-none">
      {/* 头部导航 - 桌面端右上角预留空间给关闭按钮 */}
      <div
        className={`h-[60px] flex-shrink-0 px-5 flex items-center justify-between border-b border-slate-900/[0.06] dark:border-white/[0.07] bg-white/20 dark:bg-white/[0.015] ${
          !isMobile ? 'pr-16' : ''
        }`}
      >
        <div className="flex items-center gap-3">
          {isConfigured && (
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-2.5 rounded-lg acrylic-btn flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>返回列表</span>
            </button>
          )}
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">数据源设置</h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="h-8 px-3 rounded-lg acrylic-btn text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <BookOpenIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>设置指南</span>
          </button>
          {isConfigured && (
            <button
              type="button"
              onClick={handleClear}
              className="h-8 px-3 rounded-lg acrylic-btn text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
            >
              断开连接
            </button>
          )}
        </div>
      </div>

      {/* 主体滚动内容 */}
      <div className="flex-1 min-h-0 overflow-y-auto ws-scroll p-5 sm:p-6">
        <div className="max-w-2xl mx-auto space-y-5">
          {errorMessage && (
            <div className="px-4 py-3 acrylic-subpanel bg-red-500/10 border-red-400/35 rounded-xl flex items-center gap-2.5">
              <AlertCircleIcon className="w-4 h-4 text-red-500 flex-shrink-0" />
              <span className="text-xs text-red-700 dark:text-red-300">{errorMessage}</span>
            </div>
          )}

          {!isNotionConnected ? (
            /* 未授权 Notion 引导 */
            <div className="acrylic-subpanel rounded-2xl p-6 sm:p-8 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-4">
                <WorkspaceLogoIcon className="w-7 h-7" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                连接 Notion 工作空间
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mb-6 max-w-md mx-auto leading-relaxed">
                完成以下两步授权后，您的 Notion 链接表将自动同步为本地高速导航工作台。
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 text-left">
                <div className="p-3.5 rounded-xl bg-white/50 dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.08]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-5 h-5 rounded-md bg-blue-500/12 text-blue-600 dark:text-blue-400 text-[11px] font-semibold flex items-center justify-center tabular-nums">
                      1
                    </span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      复制模板数据库
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 pl-7">
                    查看{' '}
                    <button
                      type="button"
                      onClick={() => setShowGuide(true)}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                    >
                      官方模板指南
                    </button>{' '}
                    复制至您的 Notion
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-white/50 dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.08]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-5 h-5 rounded-md bg-blue-500/12 text-blue-600 dark:text-blue-400 text-[11px] font-semibold flex items-center justify-center tabular-nums">
                      2
                    </span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      授权页面访问
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 pl-7">
                    登录 Notion 并勾选需要同步的数据库页面
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleConnectNotion}
                className="h-9 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity inline-flex items-center gap-2"
              >
                <span>前往 Notion 授权</span>
                <ExternalLinkIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            /* 已连接 Notion：选择数据源 */
            <div className="acrylic-subpanel rounded-2xl p-5 space-y-4">
              {/* 标题与状态 */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-900/[0.06] dark:border-white/[0.07]">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      选择 Notion 数据源
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      优先展示数据库（共 {filteredDatabases.length} 个），普通页面默认折叠
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadDatabases(true)}
                    disabled={isLoadingDatabases}
                    className="h-8 px-2.5 rounded-lg acrylic-btn text-xs text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshIcon className={`w-3.5 h-3.5 ${isLoadingDatabases ? 'animate-spin' : ''}`} />
                    <span>刷新列表</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConnectNotion}
                    className="h-8 px-2.5 rounded-lg acrylic-btn text-xs text-slate-700 dark:text-slate-200"
                  >
                    切换或重新授权
                  </button>
                </div>
              </div>

              {/* 搜索过滤框 */}
              {databases.length > 3 && (
                <div className="relative">
                  <SearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={dbFilterQuery}
                    onChange={(e) => setDbFilterQuery(e.target.value)}
                    placeholder="按名称或 ID 筛选数据库/页面..."
                    className="w-full h-8 pl-8 pr-3 rounded-lg text-xs acrylic-input focus:outline-none text-slate-900 dark:text-slate-100 placeholder-slate-400"
                  />
                </div>
              )}

              {isLoadingDatabases ? (
                <div className="py-10 text-center text-slate-500 dark:text-slate-400">
                  <RefreshIcon className="w-5 h-5 animate-spin mx-auto mb-2.5 text-blue-600 dark:text-blue-400" />
                  <p className="text-xs">正在读取已授权的 Notion 页面与数据库...</p>
                </div>
              ) : databases.length > 0 ? (
                <>
                  {/* 1. 推荐数据库区块 */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                      <span>可用数据库（推荐）</span>
                      <span className="tabular-nums">{filteredDatabases.length} 个</span>
                    </div>

                    {filteredDatabases.length > 0 ? (
                      <div className="space-y-1.5">
                        {filteredDatabases.map((db) => {
                          const selected = selectedDatabaseId === db.id;
                          return (
                            <label
                              key={db.id}
                              className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-blue-500/10 dark:bg-blue-400/15 border-blue-500/50 dark:border-blue-400/50'
                                  : 'bg-white/45 dark:bg-white/[0.03] border-slate-900/[0.06] dark:border-white/[0.08] hover:bg-white/75 dark:hover:bg-white/[0.07]'
                              }`}
                            >
                              <input
                                type="radio"
                                name="database"
                                className="hidden"
                                checked={selected}
                                onChange={() => setSelectedDatabaseId(db.id)}
                              />
                              <div
                                className={`w-9 h-9 rounded-lg flex-shrink-0 flex items-center justify-center ${
                                  selected
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                }`}
                              >
                                <DatabaseIcon className="w-4 h-4" />
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {db.title}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-500/12 text-blue-700 dark:text-blue-300 flex-shrink-0">
                                    Database
                                  </span>
                                  {selected && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400 flex-shrink-0">
                                      <CheckIcon className="w-3 h-3" />
                                      已选
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                  {db.id}
                                </div>
                              </div>

                              <a
                                href={db.url}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="w-7 h-7 rounded-lg acrylic-btn flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 flex-shrink-0"
                                title="在 Notion 中打开"
                              >
                                <ExternalLinkIcon className="w-3.5 h-3.5" />
                              </a>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] text-xs text-slate-500 dark:text-slate-400 text-center">
                        未匹配到包含「{dbFilterQuery}」的数据库
                      </div>
                    )}
                  </div>

                  {/* 2. 普通页面折叠区 */}
                  {filteredPages.length > 0 && (
                    <div className="pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => setShowOtherPages((prev) => !prev)}
                        className="w-full py-1.5 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        <span className="flex items-center gap-1.5">
                          {showOtherPages || dbFilterQuery.trim() ? (
                            <ChevronDownIcon className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRightIcon className="w-3.5 h-3.5" />
                          )}
                          <span>其他已授权普通页面</span>
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {filteredPages.length} 个（通常非数据源）
                        </span>
                      </button>

                      {(showOtherPages || dbFilterQuery.trim()) && (
                        <div className="mt-2 space-y-1 max-h-56 overflow-y-auto ws-scroll pr-1">
                          {filteredPages.map((db) => {
                            const selected = selectedDatabaseId === db.id;
                            return (
                              <label
                                key={db.id}
                                className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                                  selected
                                    ? 'bg-blue-500/10 border-blue-500/50'
                                    : 'bg-white/30 dark:bg-white/[0.02] border-slate-900/[0.05] dark:border-white/[0.06] hover:bg-white/60 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="database"
                                  className="hidden"
                                  checked={selected}
                                  onChange={() => setSelectedDatabaseId(db.id)}
                                />
                                <FileTextIcon className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <div className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                                    {db.title}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400 truncate">
                                    {db.id}
                                  </div>
                                </div>
                                <a
                                  href={db.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="p-1.5 text-slate-400 hover:text-blue-500 flex-shrink-0"
                                  title="在 Notion 中打开"
                                >
                                  <ExternalLinkIcon className="w-3.5 h-3.5" />
                                </a>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 底部确认连接动作 */}
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleAutoSave}
                      disabled={isProcessing || !selectedDatabaseId}
                      className="h-9 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2"
                    >
                      {isProcessing ? (
                        <>
                          <RefreshIcon className="w-3.5 h-3.5 animate-spin" />
                          <span>正在连接...</span>
                        </>
                      ) : (
                        <>
                          <CheckIcon className="w-3.5 h-3.5" />
                          <span>确认连接</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <div className="py-10 text-center rounded-xl border border-dashed border-slate-300/60 dark:border-white/15">
                  <DatabaseIcon className="w-7 h-7 text-slate-400 mx-auto mb-2.5" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    未检测到已授权的数据库页面
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4">
                    请确认您已经在 Notion 授权页面勾选了目标数据库
                  </p>
                  <button
                    type="button"
                    onClick={handleConnectNotion}
                    className="h-8 px-4 acrylic-btn rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    重新授权
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
