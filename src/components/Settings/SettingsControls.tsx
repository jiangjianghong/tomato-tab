import { useId, type MouseEvent, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import SmoothSlider from '@/components/SmoothSlider';
import { useMotionPresets } from '@/lib/motionPresets';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  InfoIcon,
  RefreshIcon,
} from './SettingsIcons';

interface SettingsGroupProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SettingsGroup({
  title,
  description,
  action,
  children,
  className = '',
}: SettingsGroupProps) {
  return (
    <section className={`space-y-2 ${className}`}>
      {(title || action) && (
        <div className="flex items-end justify-between gap-3 px-1">
          <div className="min-w-0">
            {title && (
              <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase select-none">
                {title}
              </h3>
            )}
            {description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 select-none">
                {description}
              </p>
            )}
          </div>
          {action && <div className="flex-shrink-0">{action}</div>}
        </div>
      )}
      <div className="st-card rounded-xl divide-y divide-slate-900/[0.06] dark:divide-white/[0.07] overflow-hidden">
        {children}
      </div>
    </section>
  );
}

interface SettingsRowProps {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  badge?: ReactNode;
  children?: ReactNode;
  settingId?: string;
  highlighted?: boolean;
  vertical?: boolean;
  className?: string;
}

export function SettingsRow({
  icon,
  title,
  description,
  badge,
  children,
  settingId,
  highlighted = false,
  vertical = false,
  className = '',
}: SettingsRowProps) {
  return (
    <div
      data-setting-id={settingId}
      className={`st-row px-4 py-3.5 ${
        highlighted ? 'st-row-highlight' : ''
      } ${
        vertical
          ? 'flex flex-col gap-3'
          : 'flex items-center justify-between gap-4'
      } ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        {icon && (
          <div className="w-7 h-7 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300 flex-shrink-0 mt-0.5">
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 leading-snug select-none">
              {title}
            </span>
            {badge}
          </div>
          {description && (
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed select-none">
              {description}
            </div>
          )}
        </div>
      </div>

      {children && (
        <div className={vertical ? 'w-full' : 'flex-shrink-0 flex items-center'}>
          {children}
        </div>
      )}
    </div>
  );
}

interface FluentToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function FluentToggle({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}: FluentToggleProps) {
  const { indicatorTransition } = useMotionPresets();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex w-10 h-[22px] items-center rounded-full p-[3px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex-shrink-0 ${
        checked
          ? 'bg-[var(--monet-accent,#2563eb)] dark:bg-[var(--monet-accent,#3b82f6)]'
          : 'bg-slate-900/[0.18] dark:bg-white/20 hover:bg-slate-900/25 dark:hover:bg-white/28'
      }`}
    >
      <motion.span
        animate={{ x: checked ? 18 : 0 }}
        transition={indicatorTransition}
        className="inline-block w-4 h-4 rounded-full bg-white shadow-sm"
      />
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T, event: MouseEvent<HTMLButtonElement>) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const pillId = useId();
  const { indicatorTransition } = useMotionPresets();

  return (
    <div
      className={`inline-flex items-center p-1 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.07] gap-0.5 ${
        fullWidth ? 'w-full' : ''
      }`}
      role="tablist"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={(e) => onChange(opt.value, e)}
            className={`relative ${fullWidth ? 'flex-1' : ''} inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-150 select-none cursor-pointer whitespace-nowrap ${
              size === 'md' ? 'h-8 px-3 text-xs' : 'h-7 px-2.5 text-xs'
            } ${
              active
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`seg-pill-${pillId}`}
                transition={indicatorTransition}
                className="absolute inset-0 rounded-lg bg-white dark:bg-white/[0.14] shadow-sm pointer-events-none"
                aria-hidden="true"
              />
            )}
            {opt.icon && <span className="relative z-[1] flex-shrink-0">{opt.icon}</span>}
            <span className="relative z-[1]">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface SliderControlProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  darkMode: boolean;
  leftLabel?: string;
  rightLabel?: string;
  midLabels?: string[];
  ariaLabel?: string;
  settingId?: string;
  highlighted?: boolean;
}

export function SliderControl({
  icon,
  title,
  description,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
  darkMode,
  leftLabel,
  rightLabel,
  midLabels = [],
  ariaLabel,
  settingId,
  highlighted = false,
}: SliderControlProps) {
  return (
    <div
      data-setting-id={settingId}
      className={`st-row px-4 py-3.5 space-y-2.5 ${highlighted ? 'st-row-highlight' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {icon && (
            <div className="w-7 h-7 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300 flex-shrink-0 mt-0.5">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 select-none">
              {title}
            </div>
            {description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 select-none">
                {description}
              </p>
            )}
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-md text-xs font-mono font-medium tabular-nums bg-slate-900/[0.06] dark:bg-white/[0.1] text-slate-800 dark:text-slate-100 border border-slate-900/[0.06] dark:border-white/[0.08] flex-shrink-0">
          {valueText}
        </span>
      </div>

      <div className={icon ? 'pl-10' : ''}>
        <SmoothSlider
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={onChange}
          darkMode={darkMode}
          fillColor={darkMode ? 'var(--monet-accent, #60a5fa)' : 'var(--monet-accent, #2563eb)'}
          trackColor="rgba(15, 23, 42, 0.12)"
          darkTrackColor="rgba(255, 255, 255, 0.14)"
          className="w-full st-slider"
          ariaLabel={ariaLabel || title}
        />

        {(leftLabel || rightLabel || midLabels.length > 0) && (
          <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 mt-1 select-none">
            <span>{leftLabel}</span>
            {midLabels.map((lbl) => (
              <span key={lbl} className="text-slate-500 dark:text-slate-400">
                {lbl}
              </span>
            ))}
            <span>{rightLabel}</span>
          </div>
        )}
      </div>
    </div>
  );
}

interface StatusBannerProps {
  message: string;
  variant?: 'auto' | 'success' | 'error' | 'info';
  loading?: boolean;
  className?: string;
}

export function StatusBanner({
  message,
  variant = 'auto',
  loading = false,
  className = '',
}: StatusBannerProps) {
  if (!message) return null;

  const cleanMessage = message.replace(/[✅❌⚠️💡]/g, '').trim();
  const resolvedVariant =
    variant !== 'auto'
      ? variant
      : message.includes('✅') || message.includes('成功') || message.includes('已切换') || message.includes('已下载') || message.includes('已删除') || message.includes('已清空')
        ? 'success'
        : message.includes('❌') || message.includes('失败')
          ? 'error'
          : 'info';

  const toneClass =
    resolvedVariant === 'success'
      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
      : resolvedVariant === 'error'
        ? 'text-red-700 dark:text-red-300 bg-red-500/10 border-red-500/25'
        : 'text-blue-700 dark:text-blue-300 bg-blue-500/10 border-blue-500/25';

  return (
    <div
      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium ${toneClass} ${className}`}
    >
      {loading ? (
        <RefreshIcon className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
      ) : resolvedVariant === 'success' ? (
        <CheckCircleIcon className="w-3.5 h-3.5 flex-shrink-0" />
      ) : resolvedVariant === 'error' ? (
        <AlertTriangleIcon className="w-3.5 h-3.5 flex-shrink-0" />
      ) : (
        <InfoIcon className="w-3.5 h-3.5 flex-shrink-0" />
      )}
      <span className="min-w-0 truncate">{cleanMessage}</span>
    </div>
  );
}
