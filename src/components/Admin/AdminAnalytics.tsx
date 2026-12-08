import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  formatClockTime,
  formatInt,
  formatPercent,
  getErrorMessage,
} from './adminFormatters';
import { RefreshIcon } from './AdminIcons';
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
import { AdminBarChart, AdminBarList, AdminShareBar } from './AdminCharts';

interface HourlyData {
  hour: number;
  count: number;
}

interface SearchKeyword {
  keyword: string;
  count: number;
}

interface RoleItem {
  id: string;
  label: string;
  value: number;
  color: string;
}

const formatHourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

export default function AdminAnalytics() {
  const [hourlyData, setHourlyData] = useState<HourlyData[]>([]);
  const [popularSearches, setPopularSearches] = useState<SearchKeyword[]>([]);
  const [roleDistribution, setRoleDistribution] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dayRange, setDayRange] = useState<7 | 14 | 30>(7);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadHourlyActivity = useCallback(async (days: number): Promise<HourlyData[]> => {
    try {
      const { data, error: rpcError } = await supabase.rpc('get_hourly_activity', {
        p_days: days,
      });

      if (!rpcError && Array.isArray(data)) {
        const map = new Map<number, number>(
          data.map((d: { hour: number; count: number | string }) => [
            Number(d.hour),
            Number(d.count) || 0,
          ])
        );
        return Array.from({ length: 24 }, (_, hour) => ({
          hour,
          count: map.get(hour) ?? 0,
        }));
      }
    } catch {
      // 回退到 user_stats.last_active_at 统计
    }

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const { data: statsData } = await supabase
      .from('user_stats')
      .select('last_active_at')
      .gte('last_active_at', cutoff.toISOString());

    const counts: Record<number, number> = {};
    (statsData || []).forEach((row) => {
      if (row.last_active_at) {
        const h = new Date(row.last_active_at).getHours();
        counts[h] = (counts[h] || 0) + 1;
      }
    });

    return Array.from({ length: 24 }, (_, hour) => ({
      hour,
      count: counts[hour] || 0,
    }));
  }, []);

  const loadPopularSearches = useCallback(async (days: number): Promise<SearchKeyword[]> => {
    try {
      const { data, error: rpcError } = await supabase.rpc('get_popular_searches', {
        p_limit: 10,
        p_days: days,
      });
      if (!rpcError && Array.isArray(data)) {
        return data.map((row: { keyword: string; count: number | string }) => ({
          keyword: String(row.keyword),
          count: Number(row.count) || 0,
        }));
      }
    } catch {
      // search_logs 不可用时静默返回空数组
    }
    return [];
  }, []);

  const loadRoleDistribution = useCallback(async (): Promise<RoleItem[]> => {
    const { data, error: profilesError } = await supabase
      .from('user_profiles')
      .select('role');
    if (profilesError) throw profilesError;

    const counts = { user: 0, admin: 0, super_admin: 0 };
    (data || []).forEach((row) => {
      const r = row.role || 'user';
      if (r === 'super_admin') counts.super_admin += 1;
      else if (r === 'admin') counts.admin += 1;
      else counts.user += 1;
    });

    return [
      { id: 'user', label: '普通用户', value: counts.user, color: 'var(--a-chart-1)' },
      { id: 'admin', label: '管理员', value: counts.admin, color: 'var(--a-chart-2)' },
      { id: 'super_admin', label: '超级管理员', value: counts.super_admin, color: 'var(--a-chart-3)' },
    ];
  }, []);

  const loadAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [hourly, searches, roles] = await Promise.all([
        loadHourlyActivity(dayRange),
        loadPopularSearches(dayRange),
        loadRoleDistribution(),
      ]);
      setHourlyData(hourly);
      setPopularSearches(searches);
      setRoleDistribution(roles);
      setLastUpdated(new Date());
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [dayRange, loadHourlyActivity, loadPopularSearches, loadRoleDistribution]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const analysis = useMemo(() => {
    const totalEvents = hourlyData.reduce((s, d) => s + d.count, 0);
    let peakHour = 0;
    let peakCount = 0;
    hourlyData.forEach((d) => {
      if (d.count > peakCount) {
        peakCount = d.count;
        peakHour = d.hour;
      }
    });

    const peakIndices =
      peakCount > 0
        ? hourlyData.filter((d) => d.count === peakCount).map((d) => d.hour)
        : [];

    const sumHours = (from: number, to: number) =>
      hourlyData
        .filter((d) => d.hour >= from && d.hour <= to)
        .reduce((s, d) => s + d.count, 0);

    const periods = [
      { id: 'dawn', label: '凌晨 (00:00–05:59)', value: sumHours(0, 5), color: 'var(--a-chart-muted)' },
      { id: 'morning', label: '上午 (06:00–11:59)', value: sumHours(6, 11), color: 'var(--a-chart-2)' },
      { id: 'afternoon', label: '下午 (12:00–17:59)', value: sumHours(12, 17), color: 'var(--a-chart-1)' },
      { id: 'evening', label: '夜间 (18:00–23:59)', value: sumHours(18, 23), color: 'var(--a-chart-3)' },
    ];

    const daytimeRatio =
      totalEvents > 0 ? (sumHours(6, 17)) / totalEvents : 0;
    const totalRoleUsers = roleDistribution.reduce((s, r) => s + r.value, 0);
    const totalSearchHits = popularSearches.reduce((s, k) => s + k.count, 0);

    return {
      totalEvents,
      peakHour,
      peakCount,
      peakIndices,
      periods,
      daytimeRatio,
      totalRoleUsers,
      totalSearchHits,
    };
  }, [hourlyData, roleDistribution, popularSearches]);

  const kpiItems = useMemo<KpiItem[]>(
    () => [
      {
        id: 'events',
        label: `近 ${dayRange} 日活跃频次`,
        value: formatInt(analysis.totalEvents),
        unit: '次',
        caption: `日间 (06–17 时) 占 ${formatPercent(analysis.daytimeRatio, 1)}`,
      },
      {
        id: 'peak',
        label: '高峰活跃时段',
        value: analysis.peakCount > 0 ? formatHourLabel(analysis.peakHour) : '–',
        caption:
          analysis.peakCount > 0
            ? `峰值 ${formatInt(analysis.peakCount)} 次`
            : '当前周期暂无活跃',
      },
      {
        id: 'top-keyword',
        label: '最热搜索词',
        value: popularSearches[0]?.keyword || '–',
        caption:
          popularSearches[0]
            ? `共 ${formatInt(popularSearches[0].count)} 次检索`
            : '暂无搜索词记录',
      },
      {
        id: 'accounts',
        label: '账号总样本',
        value: formatInt(analysis.totalRoleUsers),
        unit: '人',
        caption: `含 ${formatInt(
          roleDistribution
            .filter((r) => r.id !== 'user')
            .reduce((s, r) => s + r.value, 0)
        )} 位管理员`,
      },
    ],
    [dayRange, analysis, popularSearches, roleDistribution]
  );

  const findingText = useMemo(() => {
    if (analysis.totalEvents === 0) {
      return `最近 ${dayRange} 天暂无用户活跃时段样本，系统将在用户同步使用统计后自动填充`;
    }
    const topWord = popularSearches[0]
      ? `；热门搜索首位为「${popularSearches[0].keyword}」（${formatInt(popularSearches[0].count)} 次）`
      : '';
    return `最近 ${dayRange} 天活跃峰值出现在 ${formatHourLabel(analysis.peakHour)}（${formatInt(analysis.peakCount)} 次），日间占比 ${formatPercent(analysis.daytimeRatio, 1)}${topWord}`;
  }, [dayRange, analysis, popularSearches]);

  const hourlyBarData = useMemo(
    () =>
      hourlyData.map((d) => ({
        label: formatHourLabel(d.hour),
        fullLabel: `${formatHourLabel(d.hour)} – ${formatHourLabel(d.hour).slice(0, 2)}:59`,
        value: d.count,
      })),
    [hourlyData]
  );

  const searchBarRows = useMemo(
    () =>
      popularSearches.map((item, idx) => ({
        id: `${item.keyword}-${idx}`,
        label: item.keyword,
        value: item.count,
        rank: idx + 1,
      })),
    [popularSearches]
  );

  if (loading) {
    return (
      <div className="admin-stack">
        <AdminPageHeader title="行为分析" finding="正在汇总 24 小时活跃分布与热门搜索词..." />
        <div className="admin-kpis">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="admin-kpi">
              <AdminSkeletonBlock height={15} width={88} />
              <div style={{ marginTop: 10 }}>
                <AdminSkeletonBlock height={28} width={108} />
              </div>
              <div style={{ marginTop: 8 }}>
                <AdminSkeletonBlock height={14} width={96} />
              </div>
            </div>
          ))}
        </div>
        <div className="admin-grid">
          <div className="admin-panel admin-col-7">
            <AdminSkeletonBlock height={230} />
          </div>
          <div className="admin-panel admin-col-5">
            <AdminSkeletonBlock height={230} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="行为分析"
        finding={findingText}
        stamp={lastUpdated ? `更新于 ${formatClockTime(lastUpdated)}` : undefined}
        actions={
          <>
            <AdminSegmented
              value={dayRange}
              onChange={setDayRange}
              ariaLabel="分析时间窗口"
              options={[
                { value: 7, label: '7 天' },
                { value: 14, label: '14 天' },
                { value: 30, label: '30 天' },
              ]}
            />
            <button type="button" onClick={loadAnalytics} className="admin-btn">
              <RefreshIcon size={14} />
              <span>刷新</span>
            </button>
          </>
        }
      />

      {error && <AdminErrorPanel message={error} onRetry={loadAnalytics} />}

      <AdminKpiStrip items={kpiItems} />

      {/* Main balanced 7 + 5 row: 24h Circadian Activity + Ranked Top Searches */}
      <div className="admin-grid">
        <AdminPanel
          className="admin-col-7"
          title="24 小时活跃节律"
          subtitle={`近 ${dayRange} 天用户全天活跃分布，峰值时段以主色标出`}
          action={<span className="admin-stamp">共 {formatInt(analysis.totalEvents)} 次</span>}
        >
          {hourlyBarData.length > 0 ? (
            <AdminBarChart
              data={hourlyBarData}
              seriesName="活跃频次"
              unit=" 次"
              height={236}
              highlightIndices={analysis.peakIndices}
              xIndicesOverride={[0, 4, 8, 12, 16, 20, 23]}
              ariaLabel={`近${dayRange}天24小时活跃节律柱状图`}
            />
          ) : (
            <AdminEmptyState message="暂无活跃时段数据" />
          )}
        </AdminPanel>

        <AdminPanel
          className="admin-col-5"
          title="热门搜索词排行"
          subtitle={`近 ${dayRange} 天站内搜索频次 Top 10`}
          action={
            popularSearches.length > 0 ? (
              <span className="admin-stamp">
                合计 {formatInt(analysis.totalSearchHits)} 次
              </span>
            ) : undefined
          }
        >
          {searchBarRows.length > 0 ? (
            <AdminBarList rows={searchBarRows} unit="次" />
          ) : (
            <AdminEmptyState
              message="暂无搜索词记录"
              detail="前端开启搜索日志写入 search_logs 表后，此处将自动展示词频排行"
            />
          )}
        </AdminPanel>
      </div>

      {/* Bottom balanced 6 + 6 row: Circadian 4-block Share + Role Composition */}
      <div className="admin-grid">
        <AdminPanel
          className="admin-col-6"
          title="全天时段构成"
          subtitle="将 24 小时按使用作息划分为四个区间"
        >
          <AdminShareBar
            segments={analysis.periods}
            unit=" 次"
            ariaLabel="全天四个时段活跃占比分布"
          />
        </AdminPanel>

        <AdminPanel
          className="admin-col-6"
          title="用户角色分布"
          subtitle="当前全部注册账号的权限层级构成"
          action={<span className="admin-stamp">共 {formatInt(analysis.totalRoleUsers)} 人</span>}
        >
          {analysis.totalRoleUsers > 0 ? (
            <AdminShareBar
              segments={roleDistribution}
              unit=" 人"
              ariaLabel="用户角色占比分布"
            />
          ) : (
            <AdminEmptyState message="暂无用户角色数据" />
          )}
        </AdminPanel>
      </div>
    </div>
  );
}
