import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import versionInfo from '@/version.json';
import {
  copyToClipboard,
  formatBytes,
  formatClockTime,
  formatInt,
  formatIsoDateTime,
  getErrorMessage,
} from './adminFormatters';
import { CopyIcon, ExternalLinkIcon, RefreshIcon } from './AdminIcons';
import {
  AdminErrorPanel,
  AdminPageHeader,
  AdminPanel,
  AdminPill,
  AdminSkeletonBlock,
  type PillTone,
} from './AdminUI';

interface HealthCheck {
  id: string;
  name: string;
  status: 'checking' | 'healthy' | 'warning' | 'error';
  responseTime?: number;
  thresholdMs: number;
  message?: string;
}

interface StorageInfo {
  bucketName: string;
  label: string;
  fileCount: number;
  totalSize: number;
}

const STATUS_META: Record<HealthCheck['status'], { label: string; tone: PillTone }> = {
  checking: { label: '检测中', tone: 'neutral' },
  healthy: { label: '正常', tone: 'positive' },
  warning: { label: '较慢', tone: 'warning' },
  error: { label: '异常', tone: 'negative' },
};

export default function AdminSystem() {
  const [storageInfo, setStorageInfo] = useState<StorageInfo[]>([]);
  const [healthChecks, setHealthChecks] = useState<HealthCheck[]>([
    { id: 'db', name: '数据库连接', status: 'checking', thresholdMs: 1000 },
    { id: 'auth', name: '认证服务', status: 'checking', thresholdMs: 1000 },
    { id: 'storage', name: '对象存储', status: 'checking', thresholdMs: 2000 },
    { id: 'edge', name: 'Edge Functions', status: 'checking', thresholdMs: 3000 },
  ]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCheckTime, setLastCheckTime] = useState<Date | null>(null);

  const runHealthChecks = useCallback(async () => {
    setChecking(true);
    const checks: HealthCheck[] = [];

    // 1. Database Connection
    const dbStart = performance.now();
    try {
      const { error: dbErr } = await supabase
        .from('user_profiles')
        .select('id', { count: 'exact', head: true })
        .limit(1);
      const dbTime = Math.round(performance.now() - dbStart);
      if (dbErr) {
        checks.push({
          id: 'db',
          name: '数据库连接',
          status: 'error',
          responseTime: dbTime,
          thresholdMs: 1000,
          message: dbErr.message,
        });
      } else {
        checks.push({
          id: 'db',
          name: '数据库连接',
          status: dbTime > 1000 ? 'warning' : 'healthy',
          responseTime: dbTime,
          thresholdMs: 1000,
          message: dbTime > 1000 ? '响应延迟高于 1000ms 阈值' : 'PostgREST 查询连通正常',
        });
      }
    } catch (err: unknown) {
      checks.push({
        id: 'db',
        name: '数据库连接',
        status: 'error',
        thresholdMs: 1000,
        message: getErrorMessage(err),
      });
    }

    // 2. Auth Service
    const authStart = performance.now();
    try {
      const { data, error: authErr } = await supabase.auth.getSession();
      const authTime = Math.round(performance.now() - authStart);
      if (authErr) {
        checks.push({
          id: 'auth',
          name: '认证服务',
          status: 'error',
          responseTime: authTime,
          thresholdMs: 1000,
          message: authErr.message,
        });
      } else {
        checks.push({
          id: 'auth',
          name: '认证服务',
          status: authTime > 1000 ? 'warning' : 'healthy',
          responseTime: authTime,
          thresholdMs: 1000,
          message: data?.session ? '会话令牌有效' : '当前无活跃会话',
        });
      }
    } catch (err: unknown) {
      checks.push({
        id: 'auth',
        name: '认证服务',
        status: 'error',
        thresholdMs: 1000,
        message: getErrorMessage(err),
      });
    }

    // 3. Storage Service
    const storageStart = performance.now();
    try {
      const { data, error: stErr } = await supabase.storage
        .from('favicons')
        .list('', { limit: 1 });
      const storageTime = Math.round(performance.now() - storageStart);
      if (stErr) {
        checks.push({
          id: 'storage',
          name: '对象存储',
          status: 'error',
          responseTime: storageTime,
          thresholdMs: 2000,
          message: stErr.message,
        });
      } else {
        checks.push({
          id: 'storage',
          name: '对象存储',
          status: storageTime > 2000 ? 'warning' : 'healthy',
          responseTime: storageTime,
          thresholdMs: 2000,
          message: `favicons 存储桶可正常访问（探针返回 ${data?.length || 0} 项）`,
        });
      }
    } catch (err: unknown) {
      checks.push({
        id: 'storage',
        name: '对象存储',
        status: 'error',
        thresholdMs: 2000,
        message: getErrorMessage(err),
      });
    }

    // 4. Edge Functions
    const funcStart = performance.now();
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const response = await fetch(`${supabaseUrl}/functions/v1/bing-wallpaper`, {
        method: 'HEAD',
      });
      const funcTime = Math.round(performance.now() - funcStart);
      if (response.ok || response.status === 401) {
        checks.push({
          id: 'edge',
          name: 'Edge Functions',
          status: funcTime > 3000 ? 'warning' : 'healthy',
          responseTime: funcTime,
          thresholdMs: 3000,
          message: '边缘函数端点可达',
        });
      } else {
        checks.push({
          id: 'edge',
          name: 'Edge Functions',
          status: 'warning',
          responseTime: funcTime,
          thresholdMs: 3000,
          message: `返回状态码 HTTP ${response.status}`,
        });
      }
    } catch {
      checks.push({
        id: 'edge',
        name: 'Edge Functions',
        status: 'warning',
        thresholdMs: 3000,
        message: '端点暂不可达或尚未部署',
      });
    }

    setHealthChecks(checks);
    setLastCheckTime(new Date());
    setChecking(false);
  }, []);

  const loadStorageInfo = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const buckets: Array<{ name: string; label: string }> = [
        { name: 'favicons', label: '网站图标缓存 (favicons)' },
        { name: 'wallpapers', label: '用户壁纸存储 (wallpapers)' },
      ];

      const info = await Promise.all(
        buckets.map(async (bucket) => {
          try {
            const { data, error: listErr } = await supabase.storage
              .from(bucket.name)
              .list('', { limit: 1000 });
            if (!listErr && data) {
              const totalSize = data.reduce(
                (sum, file) => sum + ((file.metadata as { size?: number } | null)?.size || 0),
                0
              );
              return {
                bucketName: bucket.name,
                label: bucket.label,
                fileCount: data.length,
                totalSize,
              };
            }
          } catch {
            // 单个 bucket 失败降级为 0
          }
          return {
            bucketName: bucket.name,
            label: bucket.label,
            fileCount: 0,
            totalSize: 0,
          };
        })
      );

      setStorageInfo(info);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStorageInfo();
    runHealthChecks();
  }, [loadStorageInfo, runHealthChecks]);

  const handleRefreshAll = async () => {
    await Promise.all([runHealthChecks(), loadStorageInfo()]);
  };

  const summary = useMemo(() => {
    const healthyCount = healthChecks.filter((c) => c.status === 'healthy').length;
    const errorCount = healthChecks.filter((c) => c.status === 'error').length;
    const warnCount = healthChecks.filter((c) => c.status === 'warning').length;
    const timed = healthChecks.filter((c) => c.responseTime !== undefined);
    const avgLatency = timed.length
      ? Math.round(timed.reduce((s, c) => s + (c.responseTime || 0), 0) / timed.length)
      : null;
    const totalStorageBytes = storageInfo.reduce((s, b) => s + b.totalSize, 0);
    const totalFiles = storageInfo.reduce((s, b) => s + b.fileCount, 0);
    return { healthyCount, errorCount, warnCount, avgLatency, totalStorageBytes, totalFiles };
  }, [healthChecks, storageInfo]);

  const supabaseRef = useMemo(() => {
    const raw = import.meta.env.VITE_SUPABASE_URL || '';
    return raw.replace(/^https?:\/\//, '').split('.')[0] || '未配置';
  }, []);

  const siteUrl = import.meta.env.VITE_SITE_URL || window.location.origin;
  const supabaseDashboardBase =
    supabaseRef !== '未配置'
      ? `https://supabase.com/dashboard/project/${supabaseRef}`
      : 'https://supabase.com/dashboard';

  const findingText = useMemo(() => {
    if (checking && !lastCheckTime) return '正在探测数据库、认证、对象存储与边缘函数连通性...';
    if (summary.errorCount > 0) {
      return `检测到 ${summary.errorCount} 项核心服务异常、${summary.warnCount} 项响应偏慢，请优先排查`;
    }
    if (summary.warnCount > 0) {
      return `${summary.healthyCount} / ${healthChecks.length} 项服务正常，另有 ${summary.warnCount} 项存在延迟或未就绪`;
    }
    return `全部 ${healthChecks.length} 项核心服务运行正常${summary.avgLatency !== null ? `，平均探测延迟 ${summary.avgLatency} ms` : ''}`;
  }, [checking, lastCheckTime, summary, healthChecks.length]);

  const quickLinks = [
    {
      title: 'Supabase 控制台',
      description: '数据表、SQL 编辑器与 RLS 策略管理',
      href: supabaseDashboardBase,
    },
    {
      title: 'Edge Logs 日志流',
      description: '排查接口错误、Auth 与函数执行日志',
      href: `${supabaseDashboardBase}/logs/explorer`,
    },
    {
      title: 'Edge Functions 部署',
      description: '管理壁纸、图标与 Notion 代理函数',
      href: `${supabaseDashboardBase}/functions`,
    },
  ];

  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="系统监控"
        finding={findingText}
        stamp={lastCheckTime ? `检测于 ${formatClockTime(lastCheckTime)}` : undefined}
        actions={
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={checking}
            className="admin-btn admin-btn-primary"
          >
            <RefreshIcon size={14} />
            <span>{checking ? '检测中...' : '重新检测'}</span>
          </button>
        }
      />

      {error && <AdminErrorPanel message={error} onRetry={handleRefreshAll} />}

      {/* Service Health Matrix (2x2 clean hairline grid) */}
      <AdminPanel
        title="核心服务健康探测"
        subtitle="实时测试客户端到 Supabase 各项基础服务的往返延迟"
        action={
          <AdminPill
            tone={
              summary.errorCount > 0
                ? 'negative'
                : summary.warnCount > 0
                  ? 'warning'
                  : 'positive'
            }
            dot
          >
            {summary.healthyCount} / {healthChecks.length} 正常
          </AdminPill>
        }
      >
        <div className="admin-grid" style={{ gap: 14 }}>
          {healthChecks.map((check) => {
            const meta = STATUS_META[check.status];
            const barRatio =
              check.responseTime !== undefined
                ? Math.min(100, Math.max(4, (check.responseTime / check.thresholdMs) * 100))
                : 0;
            const barColor =
              check.status === 'error'
                ? 'var(--a-negative)'
                : check.status === 'warning'
                  ? 'var(--a-warning)'
                  : 'var(--a-chart-1)';

            return (
              <div
                key={check.id}
                className="admin-col-6"
                style={{
                  border: '1px solid var(--a-border)',
                  borderRadius: 'var(--a-r-card)',
                  padding: '14px 16px',
                  background: 'var(--a-well)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--a-text)' }}>
                    {check.name}
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {check.responseTime !== undefined && (
                      <span
                        className="admin-num"
                        style={{ fontSize: 13, fontWeight: 500, color: 'var(--a-text)' }}
                      >
                        {check.responseTime}
                        <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--a-faint)', marginLeft: 2 }}>
                          ms
                        </span>
                      </span>
                    )}
                    <AdminPill tone={meta.tone} dot>
                      {meta.label}
                    </AdminPill>
                  </div>
                </div>

                {/* Latency ratio bar */}
                <div
                  style={{
                    height: 4,
                    width: '100%',
                    borderRadius: 999,
                    background: 'var(--a-raised)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${barRatio}%`,
                      background: barColor,
                      borderRadius: 999,
                    }}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontSize: 13,
                    color: 'var(--a-muted)',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {check.message || '等待检测返回...'}
                  </span>
                  <span className="admin-num" style={{ color: 'var(--a-faint)', flexShrink: 0 }}>
                    阈值 {check.thresholdMs} ms
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </AdminPanel>

      {/* Balanced 6 + 6 row: Storage Buckets + Environment Diagnostics */}
      <div className="admin-grid">
        <AdminPanel
          className="admin-col-6"
          title="对象存储用量"
          subtitle="Supabase Storage 根目录统计（单桶上限扫描 1,000 对象）"
          action={
            <span className="admin-stamp">
              合计 {formatBytes(summary.totalStorageBytes)}
            </span>
          }
        >
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <AdminSkeletonBlock height={56} />
              <AdminSkeletonBlock height={56} />
            </div>
          ) : (
            <div className="admin-kv-list">
              {storageInfo.map((bucket) => {
                const share =
                  summary.totalStorageBytes > 0
                    ? (bucket.totalSize / summary.totalStorageBytes) * 100
                    : 0;
                return (
                  <div
                    key={bucket.bucketName}
                    className="admin-kv-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8, padding: '12px 0' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--a-text)' }}>
                          {bucket.label}
                        </div>
                        <div className="admin-num" style={{ fontSize: 13, color: 'var(--a-faint)', marginTop: 2 }}>
                          {formatInt(bucket.fileCount)} 个对象
                        </div>
                      </div>
                      <div className="admin-num" style={{ fontSize: 18, fontWeight: 500, color: 'var(--a-text)' }}>
                        {formatBytes(bucket.totalSize)}
                      </div>
                    </div>
                    <div
                      style={{
                        height: 4,
                        width: '100%',
                        borderRadius: 999,
                        background: 'var(--a-raised)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${share}%`,
                          background: 'var(--a-chart-1)',
                          borderRadius: 999,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AdminPanel>

        <AdminPanel
          className="admin-col-6"
          title="运行环境与构建信息"
          subtitle="当前部署实例配置与统计口径"
        >
          <div className="admin-kv-list">
            <div className="admin-kv-row">
              <span style={{ fontSize: 13, color: 'var(--a-muted)' }}>应用版本</span>
              <span className="admin-num" style={{ fontSize: 13, fontWeight: 500 }}>
                v{versionInfo.version} ({versionInfo.buildDate})
              </span>
            </div>
            <div className="admin-kv-row">
              <span style={{ fontSize: 13, color: 'var(--a-muted)' }}>Supabase Project Ref</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <code>{supabaseRef}</code>
                {supabaseRef !== '未配置' && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(supabaseRef, 'Project Ref')}
                    aria-label="复制 Supabase Project Ref"
                    className="admin-btn admin-btn-ghost admin-btn-icon"
                    style={{ width: 24, height: 24 }}
                  >
                    <CopyIcon size={12} />
                  </button>
                )}
              </div>
            </div>
            <div className="admin-kv-row">
              <span style={{ fontSize: 13, color: 'var(--a-muted)' }}>站点域名</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <code
                  style={{
                    maxWidth: '26ch',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={siteUrl}
                >
                  {siteUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyToClipboard(siteUrl, '站点地址')}
                  aria-label="复制站点地址"
                  className="admin-btn admin-btn-ghost admin-btn-icon"
                  style={{ width: 24, height: 24 }}
                >
                  <CopyIcon size={12} />
                </button>
              </div>
            </div>
            <div className="admin-kv-row">
              <span style={{ fontSize: 13, color: 'var(--a-muted)' }}>统计时区口径</span>
              <span style={{ fontSize: 13 }}>北京时间 (Asia/Shanghai)</span>
            </div>
            <div className="admin-kv-row">
              <span style={{ fontSize: 13, color: 'var(--a-muted)' }}>当前系统时间</span>
              <span className="admin-num" style={{ fontSize: 13, color: 'var(--a-muted)' }}>
                {formatIsoDateTime(new Date().toISOString())}
              </span>
            </div>
          </div>
        </AdminPanel>
      </div>

      {/* Quick External Console Links */}
      <AdminPanel
        title="基础设施快捷入口"
        subtitle="直达当前 Supabase 项目的运维与日志面板"
      >
        <div className="admin-grid" style={{ gap: 14 }}>
          {quickLinks.map((link) => (
            <a
              key={link.title}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="admin-col-4"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
                padding: '14px 16px',
                borderRadius: 'var(--a-r-card)',
                border: '1px solid var(--a-border)',
                background: 'var(--a-well)',
                color: 'var(--a-text)',
                textDecoration: 'none',
                transition: 'border-color 140ms ease, background-color 140ms ease',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{link.title}</div>
                <div style={{ fontSize: 13, color: 'var(--a-muted)', marginTop: 3 }}>
                  {link.description}
                </div>
              </div>
              <ExternalLinkIcon size={14} style={{ color: 'var(--a-faint)', flexShrink: 0, marginTop: 2 }} />
            </a>
          ))}
        </div>
      </AdminPanel>
    </div>
  );
}
