import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  copyToClipboard,
  formatClockTime,
  formatInt,
  formatIsoDateTime,
  getErrorMessage,
  truncateId,
} from './adminFormatters';
import { CopyIcon, RefreshIcon, ShieldIcon } from './AdminIcons';
import {
  AdminEmptyState,
  AdminErrorPanel,
  AdminKpiStrip,
  AdminPageHeader,
  AdminPanel,
  AdminPill,
  AdminSkeletonBlock,
  AdminTabs,
  type KpiItem,
  type PillTone,
  type TabOption,
} from './AdminUI';

interface AdminLog {
  id: string;
  admin_id: string;
  action_type: string;
  target_id: string | null;
  target_type: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
  admin_email?: string;
}

type ActionFilter =
  | 'all'
  | 'ban_user'
  | 'unban_user'
  | 'create_announcement'
  | 'update_announcement'
  | 'delete_announcement'
  | 'toggle_announcement';

const ACTION_TABS: TabOption<ActionFilter>[] = [
  { id: 'all', label: '全部操作' },
  { id: 'ban_user', label: '禁用用户' },
  { id: 'unban_user', label: '解禁用户' },
  { id: 'create_announcement', label: '发布公告' },
  { id: 'update_announcement', label: '更新公告' },
  { id: 'delete_announcement', label: '删除公告' },
  { id: 'toggle_announcement', label: '切换公告' },
];

const ACTION_META: Record<string, { label: string; tone: PillTone }> = {
  ban_user: { label: '禁用用户', tone: 'negative' },
  unban_user: { label: '解禁用户', tone: 'positive' },
  create_announcement: { label: '发布公告', tone: 'accent' },
  update_announcement: { label: '更新公告', tone: 'warning' },
  delete_announcement: { label: '删除公告', tone: 'negative' },
  toggle_announcement: { label: '切换状态', tone: 'neutral' },
  delete_reply: { label: '删除回复', tone: 'negative' },
};

const TARGET_TYPE_LABELS: Record<string, string> = {
  user: '用户',
  announcement: '公告',
  announcement_reply: '回复',
};

const PAGE_SIZE = 20;

export default function AdminLogs() {
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<ActionFilter>('all');
  const [page, setPage] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      let query = supabase
        .from('admin_logs')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (filterType !== 'all') {
        query = query.eq('action_type', filterType);
      }

      const { data, count, error: logsError } = await query;

      if (logsError) {
        if (logsError.code === '42P01' || logsError.message.includes('does not exist')) {
          setError('日志表 admin_logs 尚未创建，请先执行数据库迁移脚本 supabase_deploy.sql');
        } else {
          throw logsError;
        }
        return;
      }

      setTotalCount(count ?? null);

      if (data && data.length > 0) {
        const adminIds = [...new Set(data.map((log) => log.admin_id).filter(Boolean))];
        let emailMap = new Map<string, string>();
        if (adminIds.length > 0) {
          const { data: profiles } = await supabase
            .from('user_profiles')
            .select('id, email')
            .in('id', adminIds);
          emailMap = new Map((profiles || []).map((p) => [p.id, p.email]));
        }

        setLogs(
          data.map((row) => ({
            ...(row as AdminLog),
            admin_email: emailMap.get(row.admin_id) || '未知管理员',
          }))
        );
      } else {
        setLogs([]);
      }
      setLastUpdated(new Date());
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filterType, page]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const formatDetails = (details: Record<string, unknown> | null) => {
    if (!details || Object.keys(details).length === 0) {
      return <span style={{ color: 'var(--a-faint)' }}>–</span>;
    }
    const entries = Object.entries(details).slice(0, 3);
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {entries.map(([key, val]) => {
          const text = String(val);
          return (
            <span
              key={key}
              style={{
                fontSize: 13,
                padding: '2px 8px',
                borderRadius: 4,
                background: 'var(--a-well)',
                border: '1px solid var(--a-border)',
                color: 'var(--a-muted)',
                maxWidth: '28ch',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={`${key}: ${text}`}
            >
              {key}: {text}
            </span>
          );
        })}
      </div>
    );
  };

  const rangeStart = logs.length > 0 ? page * PAGE_SIZE + 1 : 0;
  const rangeEnd = page * PAGE_SIZE + logs.length;

  const logSummaryItems = useMemo<KpiItem[]>(() => {
    const userActions = logs.filter(
      (l) => l.action_type === 'ban_user' || l.action_type === 'unban_user'
    ).length;
    const announcementActions = logs.filter((l) =>
      l.action_type.includes('announcement') || l.action_type === 'delete_reply'
    ).length;
    const operators = new Set(logs.map((l) => l.admin_id).filter(Boolean)).size;
    return [
      {
        id: 'total',
        label: '当前筛选记录',
        value: formatInt(totalCount ?? logs.length),
        unit: '条',
        caption: `本页展示 ${formatInt(logs.length)} 条`,
      },
      {
        id: 'user-ops',
        label: '本页账号管控',
        value: formatInt(userActions),
        unit: '次',
        caption: '禁用与解禁操作',
      },
      {
        id: 'ann-ops',
        label: '本页内容变更',
        value: formatInt(announcementActions),
        unit: '次',
        caption: `涉及 ${formatInt(operators)} 位操作管理员`,
      },
    ];
  }, [logs, totalCount]);

  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="审计日志"
        finding={
          totalCount !== null
            ? `当前筛选条件下共有 ${formatInt(totalCount)} 条管理员操作轨迹，按时间倒序归档`
            : '追溯所有管理员敏感变更，包括账号管控与公告发布'
        }
        stamp={lastUpdated ? `更新于 ${formatClockTime(lastUpdated)}` : undefined}
        actions={
          <button type="button" onClick={loadLogs} className="admin-btn">
            <RefreshIcon size={14} />
            <span>刷新</span>
          </button>
        }
      />

      {error && <AdminErrorPanel message={error} onRetry={loadLogs} />}

      <AdminKpiStrip items={logSummaryItems} />

      <div>
        <AdminTabs
          options={ACTION_TABS}
          value={filterType}
          onChange={(val) => {
            setFilterType(val);
            setPage(0);
          }}
          ariaLabel="操作类型筛选"
        />

        {loading && logs.length === 0 ? (
          <AdminPanel>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ padding: '12px 0', borderBottom: '1px solid var(--a-rule)' }}>
                <AdminSkeletonBlock height={18} width={i % 2 === 0 ? '78%' : '62%'} />
              </div>
            ))}
          </AdminPanel>
        ) : logs.length > 0 ? (
          <>
            {/* Desktop Table */}
            <AdminPanel className="admin-desktop-table">
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>时间</th>
                      <th>操作者</th>
                      <th>动作</th>
                      <th>目标对象</th>
                      <th>变更详情</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => {
                      const actionMeta = ACTION_META[log.action_type] || {
                        label: log.action_type,
                        tone: 'neutral' as const,
                      };
                      return (
                        <tr key={log.id}>
                          <td className="admin-num" style={{ color: 'var(--a-muted)', whiteSpace: 'nowrap' }}>
                            {formatIsoDateTime(log.created_at)}
                          </td>
                          <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                            {log.admin_email || '–'}
                          </td>
                          <td>
                            <AdminPill tone={actionMeta.tone}>{actionMeta.label}</AdminPill>
                          </td>
                          <td>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontSize: 13, color: 'var(--a-muted)' }}>
                                {log.target_type ? TARGET_TYPE_LABELS[log.target_type] || log.target_type : '–'}
                              </span>
                              {log.target_id && (
                                <>
                                  <code style={{ color: 'var(--a-text)' }}>
                                    {truncateId(log.target_id, 8)}
                                  </code>
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(log.target_id || '', '目标 ID')}
                                    aria-label="复制目标 ID"
                                    className="admin-btn admin-btn-ghost admin-btn-icon"
                                    style={{ width: 22, height: 22 }}
                                  >
                                    <CopyIcon size={12} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                          <td>{formatDetails(log.details)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </AdminPanel>

            {/* Mobile two-line cards */}
            <AdminPanel className="admin-mobile-only">
              <div className="admin-kv-list">
                {logs.map((log) => {
                  const actionMeta = ACTION_META[log.action_type] || {
                    label: log.action_type,
                    tone: 'neutral' as const,
                  };
                  return (
                    <div
                      key={log.id}
                      className="admin-kv-row"
                      style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6, padding: '12px 0' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <AdminPill tone={actionMeta.tone}>{actionMeta.label}</AdminPill>
                        <span className="admin-num" style={{ fontSize: 12, color: 'var(--a-faint)' }}>
                          {formatIsoDateTime(log.created_at)}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{log.admin_email || '–'}</div>
                      <div>{formatDetails(log.details)}</div>
                    </div>
                  );
                })}
              </div>
            </AdminPanel>

            {/* Pagination */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginTop: 14,
              }}
            >
              <span className="admin-stamp">
                第 {rangeStart}–{rangeEnd} 条
                {totalCount !== null ? `，共 ${formatInt(totalCount)} 条` : ''}
              </span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="admin-btn admin-btn-sm"
                >
                  上一页
                </button>
                <span className="admin-stamp">第 {page + 1} 页</span>
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={
                    logs.length < PAGE_SIZE ||
                    (totalCount !== null && (page + 1) * PAGE_SIZE >= totalCount)
                  }
                  className="admin-btn admin-btn-sm"
                >
                  下一页
                </button>
              </div>
            </div>
          </>
        ) : (
          <AdminPanel>
            <AdminEmptyState
              message={error ? '暂时无法加载审计日志' : '暂无操作日志'}
              detail="禁用/解禁用户或发布、编辑、删除公告后，操作记录将自动归档于此"
            />
          </AdminPanel>
        )}
      </div>

      <div className="admin-notice-line">
        <ShieldIcon size={14} style={{ flexShrink: 0, color: 'var(--a-faint)' }} />
        <span>
          审计日志由服务端写库留存，记录操作人、目标对象与时间，用于权限安全追溯。
        </span>
      </div>
    </div>
  );
}
