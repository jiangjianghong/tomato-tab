import { useState, useEffect } from 'react';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import NotionGuide from './NotionGuide';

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

export default function WorkspaceSettings({ onClose, onConfigured }: WorkspaceSettingsProps) {
  const {
    configureWithOAuth,
    testConnection,
    clearConfiguration,
    isConfigured,
    getConfiguration,
    hasNotionOAuth,
    searchDatabases
  } = useWorkspace();

  const { linkWithNotion } = useAuth();

  // 状态
  const [databases, setDatabases] = useState<DatabaseOption[]>([]);
  const [selectedDatabaseId, setSelectedDatabaseId] = useState('');
  const [isLoadingDatabases, setIsLoadingDatabases] = useState(false);
  const [isNotionConnected, setIsNotionConnected] = useState(false);

  // 通用状态
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showGuide, setShowGuide] = useState(false);

  // 初始化检查
  useEffect(() => {
    checkNotionConnection();

    // 加载已有配置
    const config = getConfiguration();
    if (config && config.mode !== 'api_key') {
      setSelectedDatabaseId(config.databaseId || '');
    }
  }, []);

  // 检查 OAuth 连接并加载数据库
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

  // 加载数据库列表
  const loadDatabases = async () => {
    setIsLoadingDatabases(true);
    setErrorMessage('');
    try {
      const dbs = await searchDatabases();
      setDatabases(dbs);

      // 如果只有一个数据库且未选中，自动选中
      if (dbs.length === 1 && !selectedDatabaseId) {
        setSelectedDatabaseId(dbs[0].id);
      }
    } catch (error) {
      console.error('加载数据库失败:', error);
    } finally {
      setIsLoadingDatabases(false);
    }
  };

  // 处理 OAuth 身份链接（不是登录，而是将 Notion 链接到当前用户）
  const handleConnectNotion = async () => {
    try {
      await linkWithNotion();
    } catch (error) {
      setErrorMessage('连接 Notion 失败，请重试');
    }
  };

  // 处理自动保存 (OAuth)
  const handleAutoSave = async () => {
    if (!selectedDatabaseId) {
      setErrorMessage('请选择一个数据库');
      return;
    }

    setIsProcessing(true);
    setErrorMessage('');

    try {
      await configureWithOAuth(selectedDatabaseId);

      // 测试连接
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

  // 清除配置
  const handleClear = () => {
    if (confirm('确定要清除所有配置吗？')) {
      clearConfiguration();
      setSelectedDatabaseId('');
      window.location.reload();
    }
  };

  if (showGuide) {
    return <NotionGuide onClose={() => setShowGuide(false)} />;
  }

  return (
    <div className="h-full flex flex-col select-none">
      {/* 头部导航 - 透明背景 */}
      <div className="flex-shrink-0 px-6 pt-2 pb-4">
        <div className="flex items-center justify-between">
          <button
            onClick={onClose}
            className="group flex items-center space-x-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <div className="w-8 h-8 rounded-full acrylic-btn flex items-center justify-center">
              <i className="fa-solid fa-arrow-left text-sm"></i>
            </div>
            <span className="font-medium">返回列表</span>
          </button>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => setShowGuide(true)}
              className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 px-3 py-1.5 rounded-lg acrylic-btn"
            >
              <i className="fa-solid fa-book-open mr-1.5"></i>
              设置指南
            </button>
            {isConfigured && (
              <button
                onClick={handleClear}
                className="text-sm font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 px-3 py-1.5 rounded-lg acrylic-btn"
              >
                断开连接
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 内容区域 - 滚动 */}
      <div className="flex-1 overflow-y-auto px-6 pb-6">
        <div className="max-w-2xl mx-auto space-y-6">

          {/* 错误提示 */}
          {errorMessage && (
            <div className="p-4 acrylic-subpanel bg-red-500/10 border-red-400/40 rounded-xl flex items-start space-x-3 animate-fadeIn">
              <i className="fa-solid fa-circle-exclamation text-red-500 mt-0.5"></i>
              <span className="text-sm text-red-700 dark:text-red-300">{errorMessage}</span>
            </div>
          )}

          {/* 1. 引导卡片 / 连接状态 */}
          {!isNotionConnected ? (
            <div className="relative acrylic-subpanel rounded-2xl p-8 text-center overflow-hidden group transition-all duration-300">
              {/* 背景装饰光效 */}
              <div className="absolute -top-20 -right-20 w-40 h-40 bg-gradient-to-br from-blue-400/20 to-indigo-400/20 dark:from-blue-500/10 dark:to-indigo-500/10 rounded-full blur-3xl opacity-60 group-hover:opacity-80 transition-opacity"></div>

              <div className="relative z-10">
                <div className="w-20 h-20 mx-auto bg-blue-500/15 dark:bg-blue-400/20 rounded-2xl flex items-center justify-center mb-6 shadow-lg shadow-blue-500/20 ring-1 ring-blue-400/30">
                  <span className="text-4xl font-black text-blue-600 dark:text-blue-400 font-serif">N</span>
                </div>
                <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-3">连接 Notion 工作空间</h3>
                <p className="text-slate-600 dark:text-slate-300 mb-8 max-w-sm mx-auto leading-relaxed">
                  简单两步，将您的 Notion 数据库转变为强大的个人导航站。
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8 text-left max-w-lg mx-auto">
                  <div className="p-4 rounded-xl acrylic-subpanel hover:shadow-md transition-all duration-200 hover:-translate-y-0.5">
                    <div className="flex items-center mb-2">
                      <span className="w-7 h-7 rounded-lg bg-blue-500/15 dark:bg-blue-400/20 flex items-center justify-center text-xs font-bold mr-2.5 text-blue-600 dark:text-blue-400 shadow-sm">1</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">准备模板</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 ml-9">
                      复制 <button onClick={() => setShowGuide(true)} className="text-blue-600 dark:text-blue-400 hover:underline font-medium">官方模板</button> 到您的 Notion
                    </p>
                  </div>
                  <div className="p-4 rounded-xl acrylic-subpanel hover:shadow-md transition-all duration-200 hover:-translate-y-0.5">
                    <div className="flex items-center mb-2">
                      <span className="w-7 h-7 rounded-lg bg-blue-500/15 dark:bg-blue-400/20 flex items-center justify-center text-xs font-bold mr-2.5 text-blue-600 dark:text-blue-400 shadow-sm">2</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">授权连接</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 ml-9">
                      登录并选择刚才复制的页面
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleConnectNotion}
                  className="px-8 py-3.5 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-xl font-medium transition-all duration-300 shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 transform hover:-translate-y-1 active:translate-y-0 active:scale-[0.98]"
                >
                  <i className="fa-solid fa-arrow-right mr-2"></i>
                  前往 Notion 授权
                </button>
              </div>
            </div>
          ) : (
            /* 2. 数据库选择 - 只在已连接时显示 */
            <div className="relative acrylic-subpanel rounded-2xl p-6 overflow-hidden animate-fadeIn">
              {/* 顶部装饰渐变条 */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-green-500 via-emerald-500 to-teal-500 rounded-t-2xl"></div>

              <div className="flex items-center justify-between mb-6">
                <h4 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center text-lg">
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-green-400 to-emerald-500 text-white flex items-center justify-center mr-3 shadow-lg shadow-green-500/30">
                    <i className="fa-solid fa-check"></i>
                  </span>
                  选择作为数据源的页面
                </h4>
                <button
                  onClick={handleConnectNotion}
                  className="text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 flex items-center px-3 py-1.5 rounded-lg acrylic-btn"
                >
                  <i className="fa-solid fa-sync mr-1.5"></i>
                  切换账号或重试
                </button>
              </div>

              {isLoadingDatabases ? (
                <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                  <div className="w-12 h-12 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mx-auto mb-4"></div>
                  <p className="text-sm">正在搜索授权的页面...</p>
                </div>
              ) : databases.length > 0 ? (
                <div className="space-y-6">
                  <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar p-1">
                    {databases.map(db => (
                      <label
                        key={db.id}
                        className={`group flex items-center p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${selectedDatabaseId === db.id
                          ? 'bg-blue-500/15 dark:bg-blue-500/20 border-blue-400/60 dark:border-blue-400/50 shadow-md shadow-blue-500/10 ring-1 ring-blue-400/20'
                          : 'acrylic-subpanel border-transparent hover:border-white/60 dark:hover:border-white/20'
                          }`}
                      >
                        <input
                          type="radio"
                          name="database"
                          className="hidden"
                          checked={selectedDatabaseId === db.id}
                          onChange={() => setSelectedDatabaseId(db.id)}
                        />
                        <div className={`w-11 h-11 rounded-xl flex-shrink-0 mr-4 flex items-center justify-center transition-all duration-200 ${selectedDatabaseId === db.id
                          ? 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/30'
                          : 'bg-white/60 dark:bg-white/10 text-slate-600 dark:text-slate-300 group-hover:bg-gradient-to-br group-hover:from-blue-400 group-hover:to-indigo-500 group-hover:text-white group-hover:shadow-md'
                          }`}>
                          <i className={`fa-solid ${db.type === 'page' ? 'fa-file-lines' : 'fa-database'} text-lg`}></i>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <div className={`font-semibold truncate transition-colors ${selectedDatabaseId === db.id ? 'text-blue-700 dark:text-blue-300' : 'text-slate-800 dark:text-slate-100'
                              }`}>{db.title}</div>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${db.type === 'page'
                              ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                              : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                              }`}>
                              {db.type === 'page' ? 'Page' : 'Database'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono mt-1 opacity-75 group-hover:opacity-100 transition-opacity">
                            ID: {db.id}
                            {db.type === 'page' && <span className="ml-2 text-orange-500"><i className="fa-solid fa-triangle-exclamation mr-1"></i>注意：这是页面，可能不包含数据</span>}
                          </div>
                        </div>
                        <a
                          href={db.url}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-3 p-2.5 text-slate-400 hover:text-blue-500 dark:text-slate-500 dark:hover:text-blue-400 transition-all rounded-lg acrylic-btn"
                          onClick={e => e.stopPropagation()}
                          title="在 Notion 中打开"
                        >
                          <i className="fa-solid fa-external-link-alt"></i>
                        </a>
                      </label>
                    ))}
                  </div>

                  <button
                    onClick={handleAutoSave}
                    disabled={isProcessing || !selectedDatabaseId}
                    className="w-full py-4 bg-gradient-to-r from-blue-500 via-blue-600 to-indigo-600 hover:from-blue-600 hover:via-blue-700 hover:to-indigo-700 text-white rounded-xl font-semibold transition-all duration-300 shadow-lg shadow-blue-500/30 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none transform hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99]"
                  >
                    {isProcessing ? (
                      <>
                        <i className="fa-solid fa-circle-notch fa-spin mr-2"></i>
                        <span>配置中...</span>
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-check mr-2"></i>
                        <span>确认连接</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="text-center py-10 acrylic-subpanel rounded-xl border-2 border-dashed border-slate-300/60 dark:border-white/20">
                  <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-white/50 dark:bg-white/10 flex items-center justify-center">
                    <i className="fa-solid fa-database text-2xl text-slate-500 dark:text-slate-400"></i>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 font-medium mb-2">未找到可用的数据库页面</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 px-4">请确认您已经在 Notion 中允许访问该页面</p>
                  <button
                    onClick={handleConnectNotion}
                    className="px-5 py-2.5 acrylic-btn text-slate-800 dark:text-slate-100 rounded-xl text-sm font-medium"
                  >
                    <i className="fa-solid fa-sync mr-2"></i>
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
