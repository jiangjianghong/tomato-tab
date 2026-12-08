import { useEffect, type ReactNode } from 'react';
import { getAvatarToneIndex, getUserInitials } from './adminFormatters';
import { CloseIcon } from './AdminIcons';

/* ==================== Page Header ==================== */

interface AdminPageHeaderProps {
  title: string;
  finding?: string;
  stamp?: string;
  actions?: ReactNode;
}

export function AdminPageHeader({ title, finding, stamp, actions }: AdminPageHeaderProps) {
  return (
    <header className="admin-page-head">
      <div className="admin-page-head-main">
        <h1 className="admin-h1">{title}</h1>
        {finding && <p className="admin-finding">{finding}</p>}
      </div>
      {(stamp || actions) && (
        <div className="admin-head-actions">
          {stamp && <span className="admin-stamp">{stamp}</span>}
          {actions}
        </div>
      )}
    </header>
  );
}

/* ==================== Divided KPI Strip ==================== */

export interface KpiItem {
  id: string;
  label: string;
  value: string;
  unit?: string;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'flat';
  caption?: string;
  interactive?: boolean;
}

interface AdminKpiStripProps {
  items: KpiItem[];
  activeId?: string;
  onSelect?: (id: string) => void;
}

export function AdminKpiStrip({ items, activeId, onSelect }: AdminKpiStripProps) {
  const isTablist = Boolean(onSelect);
  return (
    <div
      className="admin-kpis"
      role={isTablist ? 'tablist' : undefined}
      aria-label={isTablist ? '核心指标切换' : '核心指标'}
    >
      {items.map((item) => {
        const selectable = Boolean(onSelect && item.interactive !== false);
        const isSelected = selectable && activeId === item.id;
        const content = (
          <>
            <div className="admin-kpi-label">
              <span>{item.label}</span>
            </div>
            <div className="admin-kpi-value">
              {item.value}
              {item.unit && <span className="admin-kpi-unit">{item.unit}</span>}
            </div>
            {(item.delta || item.caption) && (
              <div className="admin-kpi-meta">
                {item.delta && (
                  <span
                    className={
                      item.deltaTone === 'positive'
                        ? 'admin-delta-pos'
                        : item.deltaTone === 'negative'
                          ? 'admin-delta-neg'
                          : 'admin-delta-flat'
                    }
                  >
                    {item.delta}
                  </span>
                )}
                {item.delta && item.caption ? ' · ' : ''}
                {item.caption && <span>{item.caption}</span>}
              </div>
            )}
          </>
        );

        if (selectable) {
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelect?.(item.id)}
              className="admin-kpi admin-kpi-interactive"
            >
              {content}
            </button>
          );
        }

        return (
          <div key={item.id} className="admin-kpi">
            {content}
          </div>
        );
      })}
    </div>
  );
}

/* ==================== Panel ==================== */

interface AdminPanelProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function AdminPanel({ title, subtitle, action, className = '', children }: AdminPanelProps) {
  return (
    <section className={`admin-panel ${className}`.trim()}>
      {(title || action) && (
        <div className="admin-panel-head">
          <div style={{ minWidth: 0 }}>
            {title && <h2 className="admin-panel-title">{title}</h2>}
            {subtitle && <p className="admin-panel-sub">{subtitle}</p>}
          </div>
          {action && <div style={{ flexShrink: 0 }}>{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/* ==================== Status Pill ==================== */

export type PillTone = 'positive' | 'negative' | 'warning' | 'neutral' | 'accent';

interface AdminPillProps {
  tone?: PillTone;
  dot?: boolean;
  children: ReactNode;
}

export function AdminPill({ tone = 'neutral', dot = false, children }: AdminPillProps) {
  return (
    <span className={`admin-pill ${tone}`}>
      {dot && <span className={`admin-dot ${tone}`} />}
      {children}
    </span>
  );
}

/* ==================== Underline Tabs ==================== */

export interface TabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface AdminTabsProps<T extends string> {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  bare?: boolean;
}

export function AdminTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = '视图筛选',
  bare = false,
}: AdminTabsProps<T>) {
  return (
    <div className={`admin-tabs ${bare ? 'is-bare' : ''}`.trim()} role="tablist" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={value === opt.id}
          onClick={() => onChange(opt.id)}
          className="admin-tab"
        >
          <span>{opt.label}</span>
          {opt.count !== undefined && <span className="admin-tab-count">{opt.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ==================== Segmented Control ==================== */

interface AdminSegmentedProps<T extends string | number> {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}

export function AdminSegmented<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel = '切换模式',
}: AdminSegmentedProps<T>) {
  return (
    <div className="admin-segmented" role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/* ==================== Avatar ==================== */

interface AdminAvatarProps {
  name?: string | null;
  email?: string | null;
  seed: string;
  size?: number;
}

export function AdminAvatar({ name, email, seed, size = 30 }: AdminAvatarProps) {
  const toneIndex = getAvatarToneIndex(seed);
  const initial = getUserInitials(name, email);
  return (
    <span
      aria-hidden="true"
      className={`admin-avatar admin-avatar-tone-${toneIndex}`}
      style={{
        width: size,
        height: size,
        fontSize: size >= 36 ? 14 : 13,
      }}
    >
      {initial}
    </span>
  );
}

/* ==================== Empty / Error / Skeleton ==================== */

export function AdminEmptyState({
  message,
  detail,
  action,
}: {
  message: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="admin-empty">
      <div style={{ color: 'var(--a-text)', fontWeight: 500 }}>{message}</div>
      {detail && <div style={{ color: 'var(--a-muted)', fontSize: 12 }}>{detail}</div>}
      {action && <div style={{ marginTop: 4 }}>{action}</div>}
    </div>
  );
}

export function AdminErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="admin-error-box" role="alert">
      <span>加载失败：{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="admin-btn admin-btn-sm">
          重试
        </button>
      )}
    </div>
  );
}

export function AdminSkeletonBlock({
  height = 20,
  width = '100%',
}: {
  height?: number;
  width?: number | string;
}) {
  return <span className="admin-skeleton" style={{ height, width }} aria-hidden="true" />;
}

/* ==================== Confirm Dialog ==================== */

interface AdminConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function AdminConfirmDialog({
  open,
  title,
  description,
  confirmLabel = '确认',
  cancelLabel = '取消',
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: AdminConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div
      className="admin-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="admin-modal" style={{ maxWidth: 440 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid var(--a-border)',
          }}
        >
          <h2 id="admin-confirm-title" className="admin-panel-title">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="关闭对话框"
            className="admin-btn admin-btn-ghost admin-btn-icon"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div style={{ padding: '16px 20px', color: 'var(--a-muted)', fontSize: 14, lineHeight: '22px' }}>
          {description}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            padding: '14px 20px',
            borderTop: '1px solid var(--a-border)',
            background: 'var(--a-well)',
          }}
        >
          <button type="button" onClick={onClose} disabled={busy} className="admin-btn">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`admin-btn ${danger ? 'admin-btn-danger-solid' : 'admin-btn-primary'}`}
          >
            {busy ? '处理中...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
