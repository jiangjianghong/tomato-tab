import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useTransparency } from '@/contexts/TransparencyContext';
import AccountSettingsSection from '@/components/AccountSettingsSection';
import AuthForm from '@/components/AuthForm';
import SyncStatusIndicator from '@/components/SyncStatusIndicator';
import {
  FluentToggle,
  SettingsGroup,
  SettingsRow,
  SliderControl,
  StatusBanner,
} from '../SettingsControls';
import {
  CloudDownloadIcon,
  CloudIcon,
  CloudUploadIcon,
  RefreshIcon,
  UserIcon,
} from '../SettingsIcons';

interface AccountSyncPanelProps {
  onClose: () => void;
  onOpenSecurityModal: () => void;
  isManualSyncing: boolean;
  syncMessage: string;
  onUploadToCloud: () => void;
  onDownloadFromCloud: () => void;
  highlightedSettingId?: string | null;
}

export default function AccountSyncPanel({
  onClose,
  onOpenSecurityModal,
  isManualSyncing,
  syncMessage,
  onUploadToCloud,
  onDownloadFromCloud,
  highlightedSettingId,
}: AccountSyncPanelProps) {
  const { currentUser } = useAuth();
  const {
    autoSyncEnabled,
    setAutoSyncEnabled,
    autoSyncInterval,
    setAutoSyncInterval,
    darkMode,
  } = useTransparency();

  return (
    <div className="space-y-6">
      {/* 账号与安全 */}
      <section className="space-y-2" data-setting-id="accountProfile">
        <div className="px-1">
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase select-none">
            账号资料
          </h3>
        </div>

        {currentUser ? (
          <AccountSettingsSection
            onClose={onClose}
            onOpenSecurityModal={onOpenSecurityModal}
          />
        ) : (
          <div
            className={`st-card rounded-xl p-5 space-y-5 ${
              highlightedSettingId === 'accountProfile' ? 'st-row-highlight' : ''
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 dark:border-blue-400/25 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
                <UserIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                  账号登录与注册
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  登录后可跨设备自动同步卡片收藏与个性化设置
                </p>
              </div>
            </div>

            <AuthForm onSuccess={onClose} />
          </div>
        )}
      </section>

      {/* 云端同步策略 */}
      <SettingsGroup title="云端同步">
        <div className="px-4 py-3.5">
          {currentUser ? (
            <SyncStatusIndicator />
          ) : (
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-500 dark:text-slate-400 flex-shrink-0">
                <CloudIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100">
                  登录后开启云端同步
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  当前配置仅保存在本地浏览器，登录并验证邮箱后即可同步到云端
                </p>
              </div>
            </div>
          )}
        </div>

        <SettingsRow
          settingId="autoSync"
          highlighted={highlightedSettingId === 'autoSync'}
          icon={<RefreshIcon className="w-4 h-4" />}
          title="自动云端同步"
          description={
            autoSyncEnabled
              ? '数据变更后自动同步到云端，保持多端最新状态'
              : '切换为手动控制，仅在点击上传或下载时执行同步'
          }
        >
          <FluentToggle
            checked={autoSyncEnabled}
            onChange={setAutoSyncEnabled}
            ariaLabel="自动云端同步"
          />
        </SettingsRow>

        {autoSyncEnabled && (
          <SliderControl
            settingId="autoSyncInterval"
            highlighted={highlightedSettingId === 'autoSyncInterval'}
            title="变更延迟同步"
            description="编辑后等待此时间再发起请求；保存卡片或关闭设置时会立即同步"
            valueText={`${autoSyncInterval} 秒`}
            min={3}
            max={60}
            step={1}
            value={autoSyncInterval}
            onChange={setAutoSyncInterval}
            darkMode={darkMode}
            leftLabel="3秒"
            midLabels={['快速', '平衡', '悠闲']}
            rightLabel="60秒"
            ariaLabel="自动同步间隔（秒）"
          />
        )}

        {!autoSyncEnabled && currentUser && currentUser.email_confirmed_at && (
          <div className="px-4 py-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onUploadToCloud}
                disabled={isManualSyncing}
                className="h-9 px-4 rounded-xl acrylic-btn inline-flex items-center justify-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isManualSyncing ? (
                  <RefreshIcon className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUploadIcon className="w-3.5 h-3.5" />
                )}
                <span>{isManualSyncing ? '上传中...' : '上传到云端'}</span>
              </button>

              <button
                type="button"
                onClick={onDownloadFromCloud}
                disabled={isManualSyncing}
                className="h-9 px-4 rounded-xl acrylic-btn inline-flex items-center justify-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isManualSyncing ? (
                  <RefreshIcon className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudDownloadIcon className="w-3.5 h-3.5" />
                )}
                <span>{isManualSyncing ? '下载中...' : '从云端下载'}</span>
              </button>
            </div>

            {syncMessage && (
              <StatusBanner message={syncMessage} loading={isManualSyncing} />
            )}
          </div>
        )}
      </SettingsGroup>
    </div>
  );
}
