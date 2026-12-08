import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import {
  formatClockTime,
  formatInt,
  formatPercent,
  formatShortDate,
  getBeijingDateString,
  getErrorMessage,
} from './adminFormatters';
import type { AdminTabId } from './adminTypes';
import { ChevronRightIcon, RefreshIcon, ShieldIcon } from './AdminIcons';
import {
  AdminEmptyState,
  AdminErrorPanel,
  AdminKpiStrip,
  AdminPageHeader,
  AdminPanel,
  AdminSegmented,
  AdminSkeletonBlock,
  type KpiItem,
} from './AdminUI';
import { AdminBarChart, AdminLineChart, AdminProgressRing } from './AdminCharts';

interface Stats {
  totalUsers: number;
  newUsersToday: number;
  activeUsersToday: number;
  totalSearches: number;
  totalSiteVisits: number;
}

interface DailyData {
  date: string;
  total_users: number;
  new_users: number;
  active_users: number;
}

type TrendMetric = 'active_users' | 'total_users' | 'new_users';

interface AdminDashboardProps {
  onNavigateTab?: (tab: AdminTabId) => void;
}

const METRIC_META: Record<TrendMetric, { label: string; unit: string }> = {
  active_users: { label: '日活跃用户', unit: ' 人' },
  total_users: { label: '累计注册用户', unit: ' 人' },
  new_users: { label: '每日新增用户', unit: ' 人' },
};

export default function AdminDashboard({ onNavigateTab }: AdminDashboardProps) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [dailyData, setDailyData] = useState<DailyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [aggregating, setAggregating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<TrendMetric>('active_users');
  const [chartMode, setChartMode] = useState<'line' | 'bar'>('line');

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const today = getBeijingDateString();

      const [totalRes, newRes, statsRes, dailyRes] = await Promise.all([
        supabase.from('user_profiles').select('*', { count: 'exact', head: true }),
        supabase
          .from('user_profiles')
          .select('*', { count: 'exact', head: true })
          .gte('created_at', `${today}T00:00:00+08:00`),
        supabase
          .from('user_stats')
          .select('total_searches, total_site_visits, last_visit_date, last_active_at'),
        supabase
          .from('analytics_daily')
          .select('date, total_users, new_users, active_users')
          .order('date', { ascending: false })
          .limit(30),
      ]);

      if (totalRes.error) throw totalRes.error;
      if (newRes.error) throw newRes.error;
      if (statsRes.error) throw statsRes.error;

      const statsRows = statsRes.data || [];
      const activeUsersToday = statsRows.filter((s) => {
        if (s.last_active_at) {
          return getBeijingDateString(new Date(s.last_active_at)) === today;
        }
        return s.last_visit_date === today;
      }).length;

      const totalSearches = statsRows.reduce((sum, s) => sum + (s.total_searches || 0), 0);
      const totalSiteVisits = statsRows.reduce((sum, s) => sum + (s.total_site_visits || 0), 0);

      setStats({
        totalUsers: totalRes.count || 0,
        newUsersToday: newRes.count || 0,
        activeUsersToday,
        totalSearches,
        totalSiteVisits,
      });

      if (!dailyRes.error && dailyRes.data) {
        // 查询取最新 30 条（降序），反转为正序供趋势图渲染
        setDailyData([...dailyRes.data].reverse());
      }
      setLastUpdated(new Date());
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAggregateStats = async () => {
    try {
      setAggregating(true);
      const { error: rpcError } = await supabase.rpc('aggregate_daily_stats');
      if (rpcError) throw rpcError;
      await loadAll();
      toast.success('今日统计快照已聚合更新');
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error(`聚合失败：${msg}`);
    } finally {
      setAggregating(false);
    }
  };

  // 从真实数据集派生对照指标（严格自洽，无虚构增长率）
  const derived = useMemo(() => {
    const todayStr = getBeijingDateString();
    const historyWithoutToday = dailyData.filter((d) => d.date !== todayStr);
    const yesterday = historyWithoutToday.length
      ? historyWithoutToday[historyWithoutToday.length - 1]
      : null;

    const recent7 = dailyData.slice(-7);
    const avgActive7d = recent7.length
      ? Math.round(recent7.reduce((s, r) => s + r.active_users, 0) / recent7.length)
      : 0;
    const sumNew30d = dailyData.reduce((s, r) => s + r.new_users, 0);

    const activeDiff =
      stats && yesterday ? stats.activeUsersToday - yesterday.active_users : null;
    const activeRate =
      stats && stats.totalUsers > 0 ? stats.activeUsersToday / stats.totalUsers : 0;
    const avgSearchesPerUser =
      stats && stats.totalUsers > 0 ? stats.totalSearches / stats.totalUsers : 0;
    const avgVisitsPerUser =
      stats && stats.totalUsers > 0 ? stats.totalSiteVisits / stats.totalUsers : 0;

    return {
      yesterday,
      avgActive7d,
      sumNew30d,
      activeDiff,
      activeRate,
      avgSearchesPerUser,
      avgVisitsPerUser,
    };
  }, [stats, dailyData]);

  const kpiItems = useMemo<KpiItem[]>(() => {
    if (!stats) return [];

    const activeDelta =
      derived.activeDiff === null
        ? undefined
        : derived.activeDiff > 0
          ? `+${formatInt(derived.activeDiff)}`
          : derived.activeDiff < 0
            ? `−${formatInt(Math.abs(derived.activeDiff))}`
            : '持平';

    const activeDeltaTone: KpiItem['deltaTone'] =
      derived.activeDiff === null || derived.activeDiff === 0
        ? 'flat'
        : derived.activeDiff > 0
          ? 'positive'
          : 'negative';

    return [
      {
        id: 'active_users',
        label: '今日活跃',
        value: formatInt(stats.activeUsersToday),
        unit: '人',
        delta: activeDelta,
        deltaTone: activeDeltaTone,
        caption: derived.yesterday ? `较 ${formatShortDate(derived.yesterday.date)}` : '北京时间今日',
        interactive: true,
      },
      {
        id: 'total_users',
        label: '累计用户',
        value: formatInt(stats.totalUsers),
        unit: '人',
        caption: dailyData.length ? `近 ${dailyData.length} 日新增 ${formatInt(derived.sumNew30d)}` : '全部注册账号',
        interactive: true,
      },
      {
        id: 'new_users',
        label: '今日新增',
        value: formatInt(stats.newUsersToday),
        unit: '人',
        delta: stats.newUsersToday > 0 ? `+${formatInt(stats.newUsersToday)}` : undefined,
        deltaTone: stats.newUsersToday > 0 ? 'positive' : 'flat',
        caption: '00:00 起注册',
        interactive: true,
      },
      {
        id: 'total_searches',
        label: '累计搜索',
        value: formatInt(stats.totalSearches),
        unit: '次',
        caption: `人均 ${derived.avgSearchesPerUser.toFixed(1)} 次`,
        interactive: false,
      },
      {
        id: 'total_visits',
        label: '站点访问',
        value: formatInt(stats.totalSiteVisits),
        unit: '次',
        caption: `人均 ${derived.avgVisitsPerUser.toFixed(1)} 次`,
        interactive: false,
      },
    ];
  }, [stats, dailyData.length, derived]);

  const seriesPoints = useMemo(
    () =>
      dailyData.map((row) => ({
        label: formatShortDate(row.date),
        fullLabel: row.date,
        value: row[selectedMetric],
      })),
    [dailyData, selectedMetric]
  );

  const findingText = useMemo(() => {
    if (!stats) return '正在读取北京时间口径的实时运营指标';
    const rateStr = formatPercent(derived.activeRate, 1);
    if (dailyData.length === 0) {
      return `当前共 ${formatInt(stats.totalUsers)} 位注册用户，今日活跃 ${formatInt(stats.activeUsersToday)} 人（${rateStr}）；尚未生成历史趋势快照`;
    }
    const diffClause =
      derived.activeDiff === null
        ? ''
        : derived.activeDiff > 0
          ? `，较昨日 +${formatInt(derived.activeDiff)} 人`
          : derived.activeDiff < 0
            ? `，较昨日 −${formatInt(Math.abs(derived.activeDiff))} 人`
            : '，与昨日持平';
    return `今日活跃 ${formatInt(stats.activeUsersToday)} 人（占总用户 ${rateStr}${diffClause}），近 ${dailyData.length} 日累计新增 ${formatInt(derived.sumNew30d)} 人`;
  }, [stats, dailyData.length, derived]);

  if (loading) {
    return (
      <div className="admin-stack">
        <AdminPageHeader title="运营概览" finding="正在汇总用户活跃与近 30 日快照..." />
        <div className="admin-kpis">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="admin-kpi">
              <AdminSkeletonBlock height={16} width={72} />
              <div style={{ marginTop: 10 }}>
                <AdminSkeletonBlock height={28} width={96} />
              </div>
              <div style={{ marginTop: 8 }}>
                <AdminSkeletonBlock height={14} width={84} />
              </div>
            </div>
          ))}
        </div>
        <div className="admin-grid">
          <div className="admin-panel admin-col-8">
            <AdminSkeletonBlock height={20} width={160} />
            <div style={{ marginTop: 16 }}>
              <AdminSkeletonBlock height={224} />
            </div>
          </div>
          <div className="admin-panel admin-col-4">
            <AdminSkeletonBlock height={20} width={120} />
            <div style={{ marginTop: 16 }}>
              <AdminSkeletonBlock height={224} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="运营概览"
        finding={findingText}
        stamp={lastUpdated ? `更新于 ${formatClockTime(lastUpdated)}` : undefined}
        actions={
          <>
            <button type="button" onClick={loadAll} className="admin-btn">
              <RefreshIcon size={14} />
              <span>刷新</span>
            </button>
            <button
              type="button"
              onClick={handleAggregateStats}
              disabled={aggregating}
              className="admin-btn admin-btn-primary"
            >
              {aggregating ? '聚合中...' : '聚合今日数据'}
            </button>
          </>
        }
      />

      {error && <AdminErrorPanel message={error} onRetry={loadAll} />}

      {/* Divided 5-cell KPI strip — first 3 switch the primary chart metric */}
      <AdminKpiStrip
        items={kpiItems}
        activeId={selectedMetric}
        onSelect={(id) => {
          if (id === 'active_users' || id === 'total_users' || id === 'new_users') {
            setSelectedMetric(id);
          }
        }}
      />

      {/* Balanced 8 + 4 main visual row */}
      <div className="admin-grid">
        <AdminPanel
          className="admin-col-8"
          title={`${METRIC_META[selectedMetric].label}趋势`}
          subtitle={
            dailyData.length > 0
              ? `近 ${dailyData.length} 日快照（${dailyData[0].date} 至 ${dailyData[dailyData.length - 1].date}），点击上方前三项指标可切换序列`
              : '最近 30 日历史趋势'
          }
          action={
            <AdminSegmented
              value={chartMode}
              onChange={setChartMode}
              ariaLabel="图表类型"
              options={[
                { value: 'line', label: '折线' },
                { value: 'bar', label: '柱状' },
              ]}
            />
          }
        >
          {seriesPoints.length > 0 ? (
            chartMode === 'line' ? (
              <AdminLineChart
                data={seriesPoints}
                seriesName={METRIC_META[selectedMetric].label}
                unit={METRIC_META[selectedMetric].unit}
                height={232}
                showArea
                annotatePeak
                ariaLabel={`${METRIC_META[selectedMetric].label}近${dailyData.length}日折线图`}
              />
            ) : (
              <AdminBarChart
                data={seriesPoints}
                seriesName={METRIC_META[selectedMetric].label}
                unit={METRIC_META[selectedMetric].unit}
                height={232}
                ariaLabel={`${METRIC_META[selectedMetric].label}近${dailyData.length}日柱状图`}
              />
            )
          ) : (
            <AdminEmptyState
              message="暂无历史趋势快照"
              detail="点击右上角「聚合今日数据」将当前统计写入 analytics_daily 表"
              action={
                <button
                  type="button"
                  onClick={handleAggregateStats}
                  disabled={aggregating}
                  className="admin-btn admin-btn-sm"
                >
                  立即生成今日快照
                </button>
              }
            />
          )}
        </AdminPanel>

        {/* Right 4-column Activity Pulse & Engagement card — shares bottom edge with chart */}
        <AdminPanel
          className="admin-col-4"
          title="活跃健康度"
          subtitle="基于北京时间今日与近 7 日基线"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, paddingBottom: 16 }}>
            <AdminProgressRing
              ratio={derived.activeRate}
              label={formatPercent(derived.activeRate, 1)}
              sub="日活占比"
              size={98}
              stroke={6}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, color: 'var(--a-muted)' }}>今日活跃 / 总注册</div>
              <div
                className="admin-num"
                style={{ fontSize: 18, fontWeight: 600, color: 'var(--a-text)', marginTop: 4 }}
              >
                {formatInt(stats?.activeUsersToday)}
                <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--a-faint)' }}>
                  {' '}
                  / {formatInt(stats?.totalUsers)}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--a-faint)', marginTop: 4 }}>
                近 7 日日均活跃 {formatInt(derived.avgActive7d)} 人
              </div>
            </div>
          </div>

          <div className="admin-kv-list" style={{ borderTop: '1px solid var(--a-rule)', paddingTop: 10 }}>
            <div className="admin-kv-row" style={{ padding: '7px 0' }}>
              <span style={{ fontSize: 13, color: 'var(--a-muted)' }}>搜索 / 访问比</span>
              <span className="admin-num" style={{ fontSize: 13, fontWeight: 500 }}>
                {stats && stats.totalSiteVisits > 0
                  ? (stats.totalSearches / stats.totalSiteVisits).toFixed(2)
                  : '–'}
              </span>
            </div>
            <div className="admin-kv-row" style={{ padding: '7px 0' }}>
              <span style={{ fontSize: 13, color: 'var(--a-muted)' }}>累计交互总量</span>
              <span className="admin-num" style={{ fontSize: 13, fontWeight: 500 }}>
                {formatInt((stats?.totalSearches || 0) + (stats?.totalSiteVisits || 0))} 次
              </span>
            </div>
          </div>

          {onNavigateTab && (
            <div
              style={{
                marginTop: 'auto',
                paddingTop: 14,
                borderTop: '1px solid var(--a-rule)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <button
                type="button"
                onClick={() => onNavigateTab('realtime')}
                className="admin-card-link"
              >
                <span>查看实时在线</span>
                <ChevronRightIcon size={13} />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('users')}
                className="admin-card-link"
              >
                <span>用户目录</span>
                <ChevronRightIcon size={13} />
              </button>
            </div>
          )}
        </AdminPanel>
      </div>

      {/* Recent 10 days ledger table */}
      <AdminPanel
        title="近 10 日趋势台账"
        subtitle="按北京时间 (Asia/Shanghai) 归档的每日用户快照"
        action={
          <span className="admin-stamp">
            共 {dailyData.length} 天记录
          </span>
        }
      >
        {dailyData.length > 0 ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>日期</th>
                  <th className="is-num">累计用户</th>
                  <th className="is-num">当日新增</th>
                  <th className="is-num">当日活跃</th>
                  <th className="is-num">日活率</th>
                </tr>
              </thead>
              <tbody>
                {[...dailyData]
                  .reverse()
                  .slice(0, 10)
                  .map((row) => {
                    const rate = row.total_users > 0 ? row.active_users / row.total_users : 0;
                    return (
                      <tr key={row.date}>
                        <td className="admin-num" style={{ fontWeight: 500 }}>
                          {row.date}
                        </td>
                        <td className="is-num">{formatInt(row.total_users)}</td>
                        <td className="is-num">
                          {row.new_users > 0 ? (
                            <span className="admin-delta-pos">+{formatInt(row.new_users)}</span>
                          ) : (
                            <span style={{ color: 'var(--a-faint)' }}>0</span>
                          )}
                        </td>
                        <td className="is-num">{formatInt(row.active_users)}</td>
                        <td className="is-num" style={{ color: 'var(--a-muted)' }}>
                          {formatPercent(rate, 1)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        ) : (
          <AdminEmptyState
            message="暂无历史台账记录"
            detail="执行一次「聚合今日数据」后即可在此处查看逐日变化"
          />
        )}
      </AdminPanel>

      {/* Quiet privacy scope notice */}
      <div className="admin-notice-line">
        <ShieldIcon size={14} style={{ flexShrink: 0, color: 'var(--a-faint)' }} />
        <span>
          数据隐私边界：控制台仅读取匿名聚合指标与基础账号资料，无法访问任何用户的私人书签列表或收藏夹内容。
        </span>
      </div>
    </div>
  );
}
