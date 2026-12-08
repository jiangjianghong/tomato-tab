import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { formatRelativeTime, logAdminAction } from '@/lib/adminUtils';
import {
  formatClockTime,
  formatInt,
  formatIsoDate,
  getErrorMessage,
} from './adminFormatters';
import { RefreshIcon, SearchIcon, ShieldIcon } from './AdminIcons';
import {
  AdminAvatar,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminErrorPanel,
  AdminPageHeader,
  AdminPanel,
  AdminPill,
  AdminSkeletonBlock,
  AdminTabs,
  type TabOption,
} from './AdminUI';
import AdminUserDetail from './AdminUserDetail';

interface UserProfile {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  created_at: string;
}

interface UserWithStats extends UserProfile {
  last_visit_date: string | null;
  last_active_at: string | null;
  total_searches: number;
  total_site_visits: number;
  is_banned: boolean;
}

type StatusFilter = 'all' | 'active' | 'admin' | 'banned';
type SortKey = 'newest' | 'recent_active' | 'most_searches' | 'most_visits';

function getRoleMeta(role: string): { label: string; tone: 'negative' | 'warning' | 'neutral' } {
  if (role === 'super_admin') return { label: '超管', tone: 'negative' };
  if (role === 'admin') return { label: '管理员', tone: 'warning' };
  return { label: '用户', tone: 'neutral' };
}

export default function AdminUserList() {
  const [users, setUsers] = useState<UserWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [statusTab, setStatusTab] = useState<StatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [banTarget, setBanTarget] = useState<UserWithStats | null>(null);
  const [banBusy, setBanBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [profilesRes, statsRes, bansRes] = await Promise.all([
        supabase
          .from('user_profiles')
          .select('id, email, display_name, role, created_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('user_stats')
          .select('id, last_visit_date, last_active_at, total_searches, total_site_visits'),
        supabase.from('user_bans').select('user_id'),
      ]);

      if (profilesRes.error) throw profilesRes.error;
      if (statsRes.error) throw statsRes.error;

      const statsMap = new Map((statsRes.data || []).map((s) => [s.id, s]));
      const bannedIds = new Set((bansRes.data || []).map((b) => b.user_id));

      const merged: UserWithStats[] = (profilesRes.data || []).map((profile) => {
        const s = statsMap.get(profile.id);
        return {
          ...profile,
          last_visit_date: s?.last_visit_date || null,
          last_active_at: s?.last_active_at || null,
          total_searches: s?.total_searches || 0,
          total_site_visits: s?.total_site_visits || 0,
          is_banned: bannedIds.has(profile.id),
        };
      });

      setUsers(merged);
      setLastUpdated(new Date());
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const counts = useMemo(() => {
    const banned = users.filter((u) => u.is_banned).length;
    const admins = users.filter((u) => u.role === 'admin' || u.role === 'super_admin').length;
    return {
      all: users.length,
      active: users.length - banned,
      admin: admins,
      banned,
    };
  }, [users]);

  const tabOptions = useMemo<TabOption<StatusFilter>[]>(
    () => [
      { id: 'all', label: '全部用户', count: counts.all },
      { id: 'active', label: '正常', count: counts.active },
      { id: 'admin', label: '管理员', count: counts.admin },
      { id: 'banned', label: '已禁用', count: counts.banned },
    ],
    [counts]
  );

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = users.filter((u) => {
      if (statusTab === 'active' && u.is_banned) return false;
      if (statusTab === 'banned' && !u.is_banned) return false;
      if (statusTab === 'admin' && u.role !== 'admin' && u.role !== 'super_admin') return false;
      if (!q) return true;
      return (
        (u.email || '').toLowerCase().includes(q) ||
        (u.display_name || '').toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'most_searches') return b.total_searches - a.total_searches;
      if (sortBy === 'most_visits') return b.total_site_visits - a.total_site_visits;
      if (sortBy === 'recent_active') {
        const ta = a.last_active_at ? new Date(a.last_active_at).getTime() : 0;
        const tb = b.last_active_at ? new Date(b.last_active_at).getTime() : 0;
        return tb - ta;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return sorted;
  }, [users, statusTab, searchTerm, sortBy]);

  const handleConfirmBanToggle = async () => {
    if (!banTarget) return;
    try {
      setBanBusy(true);
      if (banTarget.is_banned) {
        const { error: delError } = await supabase
          .from('user_bans')
          .delete()
          .eq('user_id', banTarget.id);
        if (delError) throw delError;
        await logAdminAction('unban_user', banTarget.id, 'user', { email: banTarget.email });
        toast.success(`已解禁用户 ${banTarget.email}`);
      } else {
        const { error: insError } = await supabase.from('user_bans').insert({
          user_id: banTarget.id,
          reason: '管理员手动禁用',
        });
        if (insError) throw insError;
        await logAdminAction('ban_user', banTarget.id, 'user', {
          email: banTarget.email,
          reason: '管理员手动禁用',
        });
        toast.success(`已禁用用户 ${banTarget.email}`);
      }
      setBanTarget(null);
      await loadUsers();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error(`操作失败：${msg}`);
    } finally {
      setBanBusy(false);
    }
  };

  if (loading && users.length === 0) {
    return (
      <div className="admin-stack">
        <AdminPageHeader title="用户管理" finding="正在读取注册用户目录与活跃统计..." />
        <div className="admin-panel">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} style={{ padding: '12px 0', borderBottom: '1px solid var(--a-rule)' }}>
              <AdminSkeletonBlock height={20} width={i % 2 === 0 ? '72%' : '58%'} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="用户管理"
        finding={`共 ${formatInt(counts.all)} 位注册用户，其中正常 ${formatInt(counts.active)} 位、管理员 ${formatInt(counts.admin)} 位、已禁用 ${formatInt(counts.banned)} 位`}
        stamp={lastUpdated ? `更新于 ${formatClockTime(lastUpdated)}` : undefined}
        actions={
          <button type="button" onClick={loadUsers} className="admin-btn">
            <RefreshIcon size={14} />
            <span>刷新列表</span>
          </button>
        }
      />

      {error && <AdminErrorPanel message={error} onRetry={loadUsers} />}

      <div>
        <AdminTabs
          options={tabOptions}
          value={statusTab}
          onChange={setStatusTab}
          ariaLabel="用户状态筛选"
        />

        {/* Toolbar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 16,
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 340 }}>
            <SearchIcon
              size={14}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--a-faint)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="搜索邮箱、昵称或用户 ID..."
              aria-label="搜索用户"
              className="admin-input"
              style={{ width: '100%', paddingLeft: 32 }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="admin-stamp">
              显示 {formatInt(filteredUsers.length)} / {formatInt(users.length)} 位
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="排序方式"
              className="admin-select"
            >
              <option value="newest">最新注册</option>
              <option value="recent_active">最近活跃</option>
              <option value="most_searches">搜索次数最多</option>
              <option value="most_visits">访问次数最多</option>
            </select>
          </div>
        </div>

        {/* Desktop Table */}
        <AdminPanel className="admin-desktop-table">
          {filteredUsers.length > 0 ? (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th style={{ width: '34%' }}>用户</th>
                    <th>角色</th>
                    <th className="is-num">搜索</th>
                    <th className="is-num">访问</th>
                    <th>最后活跃</th>
                    <th className="is-num">注册日期</th>
                    <th>状态</th>
                    <th className="is-num">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => {
                    const roleMeta = getRoleMeta(user.role);
                    const lastActiveLabel =
                      formatRelativeTime(user.last_active_at) !== '-'
                        ? formatRelativeTime(user.last_active_at)
                        : user.last_visit_date || '–';
                    return (
                      <tr key={user.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <AdminAvatar
                              name={user.display_name}
                              email={user.email}
                              seed={user.id}
                              size={30}
                            />
                            <div style={{ minWidth: 0 }}>
                              <button
                                type="button"
                                onClick={() => setSelectedUserId(user.id)}
                                style={{
                                  padding: 0,
                                  border: 0,
                                  background: 'transparent',
                                  color: 'var(--a-text)',
                                  fontWeight: 500,
                                  fontSize: 14,
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  display: 'block',
                                  maxWidth: '28ch',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {user.display_name || '未设置昵称'}
                              </button>
                              <span
                                className="admin-table-sub"
                                style={{
                                  maxWidth: '30ch',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                                title={user.email}
                              >
                                {user.email}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <AdminPill tone={roleMeta.tone}>{roleMeta.label}</AdminPill>
                        </td>
                        <td className="is-num">{formatInt(user.total_searches)}</td>
                        <td className="is-num">{formatInt(user.total_site_visits)}</td>
                        <td
                          style={{ color: 'var(--a-muted)', whiteSpace: 'nowrap' }}
                          title={user.last_active_at || user.last_visit_date || ''}
                        >
                          {lastActiveLabel}
                        </td>
                        <td className="is-num" style={{ color: 'var(--a-muted)', whiteSpace: 'nowrap' }}>
                          {formatIsoDate(user.created_at)}
                        </td>
                        <td>
                          <AdminPill tone={user.is_banned ? 'negative' : 'positive'} dot>
                            {user.is_banned ? '已禁用' : '正常'}
                          </AdminPill>
                        </td>
                        <td className="is-num">
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => setSelectedUserId(user.id)}
                              className="admin-btn admin-btn-sm"
                            >
                              详情
                            </button>
                            <button
                              type="button"
                              onClick={() => setBanTarget(user)}
                              className={`admin-btn admin-btn-sm ${
                                user.is_banned ? '' : 'admin-btn-danger'
                              }`}
                            >
                              {user.is_banned ? '解禁' : '禁用'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <AdminEmptyState
              message={searchTerm ? '没有匹配的用户记录' : '当前筛选下暂无用户'}
              detail={searchTerm ? '尝试更换邮箱、昵称关键词或切换上方状态标签' : undefined}
              action={
                searchTerm ? (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="admin-btn admin-btn-sm"
                  >
                    清空搜索词
                  </button>
                ) : undefined
              }
            />
          )}
        </AdminPanel>

        {/* Mobile two-line list rows (<= 640px) */}
        <AdminPanel className="admin-mobile-only">
          {filteredUsers.length > 0 ? (
            <div className="admin-kv-list">
              {filteredUsers.map((user) => {
                const roleMeta = getRoleMeta(user.role);
                const lastActiveLabel =
                  formatRelativeTime(user.last_active_at) !== '-'
                    ? formatRelativeTime(user.last_active_at)
                    : user.last_visit_date || '–';
                return (
                  <div
                    key={user.id}
                    className="admin-kv-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8, padding: '12px 0' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <AdminAvatar
                          name={user.display_name}
                          email={user.email}
                          seed={user.id}
                          size={32}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {user.display_name || '未设置昵称'}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--a-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {user.email}
                          </div>
                        </div>
                      </div>
                      <AdminPill tone={user.is_banned ? 'negative' : 'positive'} dot>
                        {user.is_banned ? '已禁用' : '正常'}
                      </AdminPill>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12,
                        color: 'var(--a-muted)',
                      }}
                    >
                      <span className="admin-num">
                        {roleMeta.label} · 搜索 {formatInt(user.total_searches)} · 访问{' '}
                        {formatInt(user.total_site_visits)} · {lastActiveLabel}
                      </span>
                      <div style={{ display: 'inline-flex', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => setSelectedUserId(user.id)}
                          className="admin-btn admin-btn-sm"
                        >
                          详情
                        </button>
                        <button
                          type="button"
                          onClick={() => setBanTarget(user)}
                          className={`admin-btn admin-btn-sm ${
                            user.is_banned ? '' : 'admin-btn-danger'
                          }`}
                        >
                          {user.is_banned ? '解禁' : '禁用'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <AdminEmptyState message={searchTerm ? '没有匹配的用户记录' : '暂无用户'} />
          )}
        </AdminPanel>
      </div>

      <div className="admin-notice-line">
        <ShieldIcon size={14} style={{ flexShrink: 0, color: 'var(--a-faint)' }} />
        <span>
          隐私保护：用户目录仅展示基础账号信息与汇总使用次数，不含书签、收藏夹或搜索原文。
        </span>
      </div>

      {selectedUserId && (
        <AdminUserDetail userId={selectedUserId} onClose={() => setSelectedUserId(null)} />
      )}

      <AdminConfirmDialog
        open={Boolean(banTarget)}
        title={banTarget?.is_banned ? '解禁用户账号' : '禁用用户账号'}
        description={
          banTarget
            ? banTarget.is_banned
              ? `确认解除对 ${banTarget.email} 的禁用限制？解禁后该用户可立即恢复正常登录与云同步。`
              : `确认禁用用户 ${banTarget.email}？禁用后该用户将被强制登出且无法再次登录，操作将写入审计日志。`
            : ''
        }
        confirmLabel={banTarget?.is_banned ? '确认解禁' : '确认禁用'}
        danger={!banTarget?.is_banned}
        busy={banBusy}
        onConfirm={handleConfirmBanToggle}
        onClose={() => setBanTarget(null)}
      />
    </div>
  );
}
