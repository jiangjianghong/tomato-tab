import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatRelativeTime } from '@/lib/adminUtils';
import { formatClockTime, formatInt, getErrorMessage } from './adminFormatters';
import { RefreshIcon } from './AdminIcons';
import {
  AdminAvatar,
  AdminEmptyState,
  AdminErrorPanel,
  AdminKpiStrip,
  AdminPageHeader,
  AdminPanel,
  AdminPill,
  AdminSkeletonBlock,
  type KpiItem,
} from './AdminUI';
import { AdminBarChart } from './AdminCharts';
import AdminUserDetail from './AdminUserDetail';

interface OnlineUser {
  id: string;
  email: string;
  display_name: string | null;
  last_active_at: string;
}

export default function AdminRealtime() {
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [recentlyActive, setRecentlyActive] = useState<OnlineUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [channelStatus, setChannelStatus] = useState<'connecting' | 'connected' | 'disconnected'>(
    'connecting'
  );
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const loadRealtimeData = useCallback(async () => {
    try {
      setError(null);
      const now = new Date();
      const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
      const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

      const { data: statsData, error: statsError } = await supabase
        .from('user_stats')
        .select('id, last_active_at')
        .gte('last_active_at', oneHourAgo.toISOString())
        .order('last_active_at', { ascending: false });

      if (statsError) throw statsError;

      if (!statsData || statsData.length === 0) {
        setOnlineUsers([]);
        setRecentlyActive([]);
        setLastUpdate(now);
        return;
      }

      const userIds = statsData.map((s) => s.id);
      const { data: profilesData, error: profilesError } = await supabase
        .from('user_profiles')
        .select('id, email, display_name')
        .in('id', userIds);

      if (profilesError) throw profilesError;

      const profileMap = new Map((profilesData || []).map((p) => [p.id, p]));

      const allUsers: OnlineUser[] = statsData.map((s) => ({
        id: s.id,
        email: profileMap.get(s.id)?.email || '未绑定邮箱',
        display_name: profileMap.get(s.id)?.display_name || null,
        last_active_at: s.last_active_at,
      }));

      setOnlineUsers(allUsers.filter((u) => new Date(u.last_active_at) >= fiveMinutesAgo));
      setRecentlyActive(allUsers.filter((u) => new Date(u.last_active_at) < fiveMinutesAgo));
      setLastUpdate(now);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRealtimeData();
  }, [loadRealtimeData]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = window.setInterval(() => {
      loadRealtimeData();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [autoRefresh, loadRealtimeData]);

  useEffect(() => {
    const channel = supabase
      .channel('user_stats_changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_stats',
        },
        () => {
          loadRealtimeData();
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setChannelStatus('connected');
        else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') setChannelStatus('disconnected');
        else setChannelStatus('connecting');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadRealtimeData]);

  // 计算 60 分钟内的 5 个新鲜度时间桶，总和严格等于 1 小时活跃人数
  const recencyBuckets = useMemo(() => {
    const refMs = (lastUpdate || new Date()).getTime();
    const all = [...onlineUsers, ...recentlyActive];
    const counts = [0, 0, 0, 0, 0];

    all.forEach((u) => {
      const diffMin = Math.max(0, (refMs - new Date(u.last_active_at).getTime()) / 60000);
      if (diffMin < 1) counts[0] += 1;
      else if (diffMin < 5) counts[1] += 1;
      else if (diffMin < 15) counts[2] += 1;
      else if (diffMin < 30) counts[3] += 1;
      else counts[4] += 1;
    });

    return [
      { label: '1 分钟内', value: counts[0] },
      { label: '1–5 分钟', value: counts[1] },
      { label: '5–15 分钟', value: counts[2] },
      { label: '15–30 分钟', value: counts[3] },
      { label: '30–60 分钟', value: counts[4] },
    ];
  }, [onlineUsers, recentlyActive, lastUpdate]);

  const total1h = onlineUsers.length + recentlyActive.length;

  const kpiItems = useMemo<KpiItem[]>(
    () => [
      {
        id: 'online',
        label: '当前在线',
        value: formatInt(onlineUsers.length),
        unit: '人',
        caption: '5 分钟内有心跳',
      },
      {
        id: 'recent',
        label: '近期活跃',
        value: formatInt(recentlyActive.length),
        unit: '人',
        caption: '5 至 60 分钟前活跃',
      },
      {
        id: 'total-1h',
        label: '1 小时活跃总计',
        value: formatInt(total1h),
        unit: '人',
        caption: autoRefresh ? '每 30 秒自动同步' : '已暂停自动轮询',
      },
    ],
    [onlineUsers.length, recentlyActive.length, total1h, autoRefresh]
  );

  const visibleRecent = showAllRecent ? recentlyActive : recentlyActive.slice(0, 12);

  if (loading) {
    return (
      <div className="admin-stack">
        <AdminPageHeader title="实时在线" finding="正在建立 Realtime 订阅并拉取近 1 小时活跃成员..." />
        <div className="admin-kpis">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="admin-kpi">
              <AdminSkeletonBlock height={15} width={88} />
              <div style={{ marginTop: 10 }}>
                <AdminSkeletonBlock height={28} width={72} />
              </div>
              <div style={{ marginTop: 8 }}>
                <AdminSkeletonBlock height={14} width={110} />
              </div>
            </div>
          ))}
        </div>
        <div className="admin-panel">
          <AdminSkeletonBlock height={180} />
        </div>
      </div>
    );
  }

  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="实时在线"
        finding={`当前 5 分钟内在线 ${formatInt(onlineUsers.length)} 人，近 1 小时共有 ${formatInt(total1h)} 位成员产生交互`}
        stamp={lastUpdate ? `同步于 ${formatClockTime(lastUpdate)}` : undefined}
        actions={
          <>
            <AdminPill
              tone={
                channelStatus === 'connected'
                  ? 'positive'
                  : channelStatus === 'connecting'
                    ? 'neutral'
                    : 'warning'
              }
              dot
            >
              {channelStatus === 'connected'
                ? 'Realtime 已连接'
                : channelStatus === 'connecting'
                  ? '订阅连接中'
                  : '轮询降级'}
            </AdminPill>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                color: 'var(--a-muted)',
                cursor: 'pointer',
                padding: '0 4px',
              }}
            >
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="admin-switch"
              />
              <span>自动刷新</span>
            </label>
            <button type="button" onClick={loadRealtimeData} className="admin-btn">
              <RefreshIcon size={14} />
              <span>刷新</span>
            </button>
          </>
        }
      />

      {error && <AdminErrorPanel message={error} onRetry={loadRealtimeData} />}

      <AdminKpiStrip items={kpiItems} />

      {/* 60-minute Presence Window Bar Chart */}
      <AdminPanel
        title="60 分钟活跃时间分布"
        subtitle="按最后活跃时间距今分组，前两档为当前在线窗口（5 分钟内）"
      >
        <AdminBarChart
          data={recencyBuckets}
          seriesName="活跃人数"
          unit=" 人"
          height={156}
          highlightIndices={[0, 1]}
          ariaLabel="近60分钟用户活跃新鲜度分布柱状图"
        />
      </AdminPanel>

      {/* Stacked Online (<5m) & Recently Active (5-60m) Panels — avoids ragged columns when list lengths diverge */}
      <AdminPanel
        title="当前在线成员"
        subtitle="最近 5 分钟内活跃，点击行可打开用户详情抽屉"
        action={<AdminPill tone={onlineUsers.length > 0 ? 'positive' : 'neutral'}>{onlineUsers.length} 人</AdminPill>}
      >
        {onlineUsers.length > 0 ? (
          <div className="admin-kv-list">
            {onlineUsers.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => setSelectedUserId(user.id)}
                className="admin-kv-row"
                style={{
                  width: '100%',
                  borderLeft: 0,
                  borderRight: 0,
                  borderBottom: 0,
                  background: 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <AdminAvatar
                    name={user.display_name}
                    email={user.email}
                    seed={user.id}
                    size={30}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 500,
                        color: 'var(--a-text)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {user.display_name || '未设置昵称'}
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'var(--a-muted)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {user.email}
                    </div>
                  </div>
                </div>
                <span
                  className="admin-num"
                  style={{ fontSize: 13, fontWeight: 500, color: 'var(--a-positive)', flexShrink: 0 }}
                >
                  {formatRelativeTime(user.last_active_at)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <AdminEmptyState
            message="当前没有 5 分钟内在线的用户"
            detail="有新活跃心跳到达时将通过 Realtime 自动刷新"
          />
        )}
      </AdminPanel>

      <AdminPanel
        title="近期活跃成员"
        subtitle="5 分钟至 1 小时前产生过访问或搜索"
        action={<AdminPill tone="neutral">{recentlyActive.length} 人</AdminPill>}
      >
        {visibleRecent.length > 0 ? (
          <>
            <div className="admin-kv-list">
              {visibleRecent.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => setSelectedUserId(user.id)}
                  className="admin-kv-row"
                  style={{
                    width: '100%',
                    borderLeft: 0,
                    borderRight: 0,
                    borderBottom: 0,
                    background: 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <AdminAvatar
                      name={user.display_name}
                      email={user.email}
                      seed={user.id}
                      size={30}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          color: 'var(--a-text)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {user.display_name || '未设置昵称'}
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          color: 'var(--a-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {user.email}
                      </div>
                    </div>
                  </div>
                  <span
                    className="admin-num"
                    style={{ fontSize: 13, color: 'var(--a-muted)', flexShrink: 0 }}
                  >
                    {formatRelativeTime(user.last_active_at)}
                  </span>
                </button>
              ))}
            </div>
            {recentlyActive.length > 12 && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--a-rule)' }}>
                <button
                  type="button"
                  onClick={() => setShowAllRecent((prev) => !prev)}
                  className="admin-btn admin-btn-sm"
                >
                  {showAllRecent
                    ? '收起列表'
                    : `展开其余 ${recentlyActive.length - 12} 位成员`}
                </button>
              </div>
            )}
          </>
        ) : (
          <AdminEmptyState
            message="近 1 小时内无其他活跃成员"
            detail="最近活跃的成员已全部计入上方在线列表或暂无记录"
          />
        )}
      </AdminPanel>

      {selectedUserId && (
        <AdminUserDetail userId={selectedUserId} onClose={() => setSelectedUserId(null)} />
      )}
    </div>
  );
}
