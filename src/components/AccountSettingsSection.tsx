import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useUserProfile } from '@/contexts/UserProfileContext';
import {
  CheckCircleIcon,
  ChevronRightIcon,
  LogOutIcon,
  MailIcon,
  ShieldIcon,
  UserIcon,
} from '@/components/Settings/SettingsIcons';

interface AccountSettingsSectionProps {
  onClose: () => void;
  onOpenSecurityModal: () => void;
}

export default function AccountSettingsSection({
  onClose,
  onOpenSecurityModal,
}: AccountSettingsSectionProps) {
  const { currentUser, logout, getPrimaryEmail } = useAuth();
  const { displayName, avatarUrl } = useUserProfile();

  if (!currentUser) return null;

  const primaryEmail = getPrimaryEmail();
  const initialChar = (displayName || primaryEmail || 'U').trim().charAt(0).toUpperCase();

  return (
    <div className="st-card rounded-xl divide-y divide-slate-900/[0.06] dark:divide-white/[0.07] overflow-hidden select-none">
      {/* 用户资料卡 */}
      <div className="p-4 sm:p-5 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="relative flex-shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName || '用户头像'}
                className="w-14 h-14 rounded-xl object-cover border border-slate-900/10 dark:border-white/15 shadow-sm"
              />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 dark:border-blue-400/25 flex items-center justify-center text-blue-600 dark:text-blue-400 font-semibold text-lg">
                {initialChar || <UserIcon className="w-6 h-6" />}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                {displayName || '用户'}
              </h3>
              {currentUser.email_confirmed_at && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                  <CheckCircleIcon className="w-3 h-3" />
                  <span>已验证</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
              <MailIcon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">{primaryEmail}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            try {
              await logout();
              onClose();
            } catch (error) {
              console.error('登出失败:', error);
            }
          }}
          className="h-8 px-3 rounded-lg acrylic-btn inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer flex-shrink-0"
        >
          <LogOutIcon className="w-3.5 h-3.5" />
          <span>退出登录</span>
        </button>
      </div>

      {/* 账号与安全入口 */}
      <button
        type="button"
        onClick={onOpenSecurityModal}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/55 dark:hover:bg-white/[0.045] transition-colors group cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300 flex-shrink-0">
            <ShieldIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100">
              账号与安全
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              修改个人资料、登录密码、第三方账号绑定与注销
            </div>
          </div>
        </div>
        <ChevronRightIcon className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors flex-shrink-0" />
      </button>
    </div>
  );
}
