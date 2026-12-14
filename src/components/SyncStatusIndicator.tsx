import { useSyncStatus } from '@/contexts/SyncContext';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useTransparency } from '@/contexts/TransparencyContext';
import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  InfoIcon,
  RefreshIcon,
  WifiOffIcon,
} from '@/components/Settings/SettingsIcons';

export default function SyncStatusIndicator() {
  const { syncStatus } = useSyncStatus();
  const { currentUser } = useAuth();
  const { autoSyncEnabled } = useTransparency();
  const [, setRefreshTrigger] = useState(0);

  // 动态刷新时间显示
  useEffect(() => {
    const getRefreshInterval = () => {
      if (!syncStatus.lastSyncTime) return 60000;

      const now = new Date();
      const diff = Math.floor((now.getTime() - syncStatus.lastSyncTime.getTime()) / 1000);

      if (diff < 60) return 1000;
      if (diff < 3600) return 60000;
      return 300000;
    };

    let timeoutId: NodeJS.Timeout;

    const scheduleRefresh = () => {
      const interval = getRefreshInterval();
      timeoutId = setTimeout(() => {
        setRefreshTrigger((prev) => prev + 1);
        scheduleRefresh();
      }, interval);
    };

    scheduleRefresh();

    return () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [syncStatus.lastSyncTime]);

  if (!currentUser) return null;

  const formatLastSyncTime = (time: Date | null) => {
    if (!time) return '从未同步';

    const now = new Date();
    const diff = Math.floor((now.getTime() - time.getTime()) / 1000);

    if (diff < 60) return `${diff}秒前`;
    if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`;
    return `${Math.floor(diff / 86400)}天前`;
  };

  const getStatusIcon = () => {
    if (syncStatus.syncInProgress) {
      return <RefreshIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-spin" />;
    }
    if (syncStatus.syncError) {
      return <AlertTriangleIcon className="w-4 h-4 text-red-500 dark:text-red-400" />;
    }
    if (!syncStatus.isOnline) {
      return <WifiOffIcon className="w-4 h-4 text-slate-400 dark:text-slate-500" />;
    }
    if (syncStatus.pendingChanges > 0) {
      return <ClockIcon className="w-4 h-4 text-amber-500 dark:text-amber-400" />;
    }
    return <CheckCircleIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
  };

  const getStatusText = () => {
    if (syncStatus.syncInProgress) return '正在同步云端数据...';
    if (syncStatus.syncError) return '同步遇到错误';
    if (!syncStatus.isOnline) return '当前处于离线状态';
    if (!autoSyncEnabled) return '手动同步模式';
    if (syncStatus.pendingChanges > 0) return `${syncStatus.pendingChanges} 项变更待同步`;
    return '云端已保持同步';
  };

  const getStatusDetail = () => {
    if (syncStatus.syncError) return syncStatus.syncError;
    return `上次同步：${formatLastSyncTime(syncStatus.lastSyncTime)}`;
  };

  return (
    <div className="space-y-2.5 select-none">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center flex-shrink-0">
            {getStatusIcon()}
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
              {getStatusText()}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate mt-0.5">
              {getStatusDetail()}
            </div>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border flex-shrink-0 ${
            syncStatus.isOnline
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
              : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              syncStatus.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
            }`}
          />
          <span>{syncStatus.isOnline ? '在线' : '离线'}</span>
        </span>
      </div>

      {/* 错误详情展示 */}
      <AnimatePresence>
        {syncStatus.syncError && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-red-500/10 dark:bg-red-500/15 border border-red-500/25 rounded-xl px-3 py-2 flex items-start gap-2"
          >
            <InfoIcon className="w-3.5 h-3.5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-red-700 dark:text-red-300">{syncStatus.syncError}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 同步进度条 */}
      <AnimatePresence>
        {syncStatus.syncInProgress && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="w-full bg-slate-900/10 dark:bg-white/10 rounded-full h-1 overflow-hidden"
          >
            <motion.div
              className="bg-blue-500 h-1 rounded-full"
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 2, ease: 'easeInOut' }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
