import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatRelativeTime } from '@/lib/adminUtils';
import {
  copyToClipboard,
  formatInt,
  formatIsoDate,
  formatIsoDateTime,
  getErrorMessage,
  truncateId,
} from './adminFormatters';
import { CloseIcon, CopyIcon } from './AdminIcons';
import {
  AdminAvatar,
  AdminEmptyState,
  AdminErrorPanel,
  AdminKpiStrip,
  AdminPill,
  AdminSkeletonBlock,
} from './AdminUI';
import { AdminBarList } from './AdminCharts';

interface UserDetailProps {
  userId: string;
  onClose: () => void;
}

interface UserProfile {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  created_at: string;
}

interface UserStats {
  total_searches: number;
  total_site_visits: number;
  app_opened: number;
  settings_opened: number;
  first_use_date: string;
  last_visit_date: string;
  last_active_at: string | null;
}

interface AdminLog {
  id: string;
  action_type: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  ban_user: '禁用用户',
  unban_user: '解禁用户',
  create_announcement: '发布公告',
  update_announcement: '更新公告',
  delete_announcement: '删除公告',
  toggle_announcement: '切换公告状态',
};

export default function AdminUserDetail({ userId, onClose }: UserDetailProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadUserData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: profileData, error: profileError } = await supabase
        .from('user_profiles')
        .select('id, email, display_name, role, created_at')
        .eq('id', userId)
        .single();

      if (profileError) throw profileError;
      setProfile(profileData);

      const { data: statsData, error: statsError } = await supabase
        .from('user_stats')
        .select(
          'total_searches, total_site_visits, app_opened, settings_opened, first_use_date, last_visit_date, last_active_at'
        )
        .eq('id', userId)
        .maybeSingle();

      if (!statsError && statsData) {
        setStats(statsData);
      } else {
        setStats(null);
      }

      try {
        const { data: logsData, error: logsError } = await supabase
          .from('admin_logs')
          .select('id, action_type, details, created_at')
          .eq('target_id', userId)
          .order('created_at', { ascending: false })
          .limit(20);

        if (!logsError && logsData) {
          setLogs(logsData as AdminLog[]);
        }
      } catch {
        setLogs([]);
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadUserData();
  }, [loadUserData]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const roleMeta =
    profile?.role === 'super_admin'
      ? { label: '超级管理员', tone: 'negative' as const }
      : profile?.role === 'admin'
        ? { label: '管理员', tone: 'warning' as const }
        : { label: '普通用户', tone: 'neutral' as const };

  const activityRows = stats
    ? [
        { id: 'visits', label: '访问书签站点', value: stats.total_site_visits || 0 },
        { id: 'searches', label: '站内搜索', value: stats.total_searches || 0 },
        { id: 'opened', label: '打开起始页', value: stats.app_opened || 0 },
        { id: 'settings', label: '进入设置', value: stats.settings_opened || 0 },
      ].sort((a, b) => b.value - a.value)
    : [];

  return (
    <div
      className="admin-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="用户详情抽屉"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="admin-drawer">
        {/* Drawer Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '16px 20px',
            borderBottom: '1px solid var(--a-border)',
          }}
        >
          <h2 className="admin-panel-title">用户详情</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭用户详情"
            className="admin-btn admin-btn-ghost admin-btn-icon"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {/* Drawer Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {error && <AdminErrorPanel message={error} onRetry={loadUserData} />}

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <AdminSkeletonBlock height={56} />
              <AdminSkeletonBlock height={88} />
              <AdminSkeletonBlock height={150} />
            </div>
          ) : profile ? (
            <>
              {/* Identity Block */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <AdminAvatar
                  name={profile.display_name}
                  email={profile.email}
                  seed={profile.id}
                  size={42}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--a-text)' }}>
                      {profile.display_name || '未设置昵称'}
                    </span>
                    <AdminPill tone={roleMeta.tone}>{roleMeta.label}</AdminPill>
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      color: 'var(--a-muted)',
                      marginTop: 2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {profile.email}
                  </div>
                </div>
              </div>

              {/* Account Metadata */}
              <div
                style={{
                  border: '1px solid var(--a-border)',
                  borderRadius: 'var(--a-r-card)',
                  padding: '12px 16px',
                  background: 'var(--a-well)',
                }}
              >
                <div className="admin-kv-list">
                  <div className="admin-kv-row" style={{ padding: '7px 0' }}>
                    <span style={{ fontSize: 12, color: 'var(--a-muted)' }}>用户 ID</span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <code style={{ color: 'var(--a-text)' }}>{truncateId(profile.id, 14)}</code>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(profile.id, '用户 ID')}
                        aria-label="复制用户 ID"
                        className="admin-btn admin-btn-ghost admin-btn-icon"
                        style={{ width: 24, height: 24 }}
                      >
                        <CopyIcon size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="admin-kv-row" style={{ padding: '7px 0' }}>
                    <span style={{ fontSize: 12, color: 'var(--a-muted)' }}>注册时间</span>
                    <span className="admin-num" style={{ fontSize: 13 }}>
                      {formatIsoDateTime(profile.created_at)}
                    </span>
                  </div>
                  <div className="admin-kv-row" style={{ padding: '7px 0' }}>
                    <span style={{ fontSize: 12, color: 'var(--a-muted)' }}>首次使用</span>
                    <span className="admin-num" style={{ fontSize: 13 }}>
                      {stats?.first_use_date ? formatIsoDate(stats.first_use_date) : '–'}
                    </span>
                  </div>
                  <div className="admin-kv-row" style={{ padding: '7px 0' }}>
                    <span style={{ fontSize: 12, color: 'var(--a-muted)' }}>最后活跃</span>
                    <span className="admin-num" style={{ fontSize: 13 }}>
                      {stats?.last_active_at
                        ? `${formatRelativeTime(stats.last_active_at)} (${formatIsoDate(stats.last_active_at)})`
                        : stats?.last_visit_date || '–'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Activity Strip + Ranked Breakdown */}
              {stats ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--a-text)' }}>
                    行为统计汇总
                  </h3>
                  <AdminKpiStrip
                    items={[
                      { id: 's', label: '搜索', value: formatInt(stats.total_searches) },
                      { id: 'v', label: '访问', value: formatInt(stats.total_site_visits) },
                      { id: 'o', label: '启动', value: formatInt(stats.app_opened) },
                      { id: 'c', label: '设置', value: formatInt(stats.settings_opened) },
                    ]}
                  />
                  <div
                    style={{
                      border: '1px solid var(--a-border)',
                      borderRadius: 'var(--a-r-card)',
                      padding: 14,
                    }}
                  >
                    <AdminBarList rows={activityRows} unit="次" />
                  </div>
                </div>
              ) : (
                <AdminEmptyState message="该用户尚未产生统计数据" />
              )}

              {/* User Audit History */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--a-text)' }}>
                  管理操作历史
                </h3>
                {logs.length > 0 ? (
                  <div
                    style={{
                      border: '1px solid var(--a-border)',
                      borderRadius: 'var(--a-r-card)',
                      padding: '8px 14px',
                    }}
                  >
                    <div className="admin-kv-list">
                      {logs.map((log) => (
                        <div key={log.id} className="admin-kv-row" style={{ padding: '9px 0' }}>
                          <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--a-text)' }}>
                            {ACTION_LABELS[log.action_type] || log.action_type}
                          </span>
                          <span className="admin-num" style={{ fontSize: 12, color: 'var(--a-muted)' }}>
                            {formatRelativeTime(log.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <AdminEmptyState message="暂无针对该用户的管理记录" />
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Drawer Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--a-border)',
            background: 'var(--a-well)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button type="button" onClick={onClose} className="admin-btn">
            关闭
          </button>
        </div>
      </aside>
    </div>
  );
}
