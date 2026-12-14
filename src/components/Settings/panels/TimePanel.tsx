import { useEffect, useState } from 'react';
import { useTransparency } from '@/contexts/TransparencyContext';
import { FluentToggle, SettingsGroup, SettingsRow } from '../SettingsControls';
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  HourglassIcon,
} from '../SettingsIcons';

interface TimePanelProps {
  highlightedSettingId?: string | null;
}

const WEEKDAYS_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

function computeNextMilestoneText(
  now: Date,
  lunchTime: string,
  offWorkTime: string
): string {
  const parseMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  };

  const nowTotalSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const lunchMin = parseMinutes(lunchTime);
  const offMin = parseMinutes(offWorkTime);

  const targets: Array<{ label: string; sec: number }> = [];
  if (lunchMin !== null && lunchMin * 60 > nowTotalSec) {
    targets.push({ label: '距午休', sec: lunchMin * 60 - nowTotalSec });
  }
  if (offMin !== null && offMin * 60 > nowTotalSec) {
    targets.push({ label: '距下班', sec: offMin * 60 - nowTotalSec });
  }

  if (targets.length === 0) {
    return '今日工作时段已结束';
  }

  const next = targets[0];
  const hrs = Math.floor(next.sec / 3600);
  const mins = Math.floor((next.sec % 3600) / 60);
  const secs = next.sec % 60;
  return `${next.label} ${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function TimePanel({ highlightedSettingId }: TimePanelProps) {
  const {
    timeComponentEnabled,
    setTimeComponentEnabled,
    showYear,
    setShowYear,
    showMonth,
    setShowMonth,
    showDay,
    setShowDay,
    showWeekday,
    setShowWeekday,
    showSeconds,
    setShowSeconds,
    workCountdownEnabled,
    setWorkCountdownEnabled,
    lunchTime,
    setLunchTime,
    offWorkTime,
    setOffWorkTime,
    darkMode,
  } = useTransparency();

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const colonVisible = showSeconds || now.getSeconds() % 2 === 0;

  const dateParts: string[] = [];
  if (showYear) dateParts.push(`${now.getFullYear()}年`);
  if (showMonth) dateParts.push(`${now.getMonth() + 1}月`);
  if (showDay) dateParts.push(`${now.getDate()}日`);
  const dateString = dateParts.join('');
  const weekdayString = showWeekday ? WEEKDAYS_ZH[now.getDay()] : '';
  const combinedDate = [dateString, weekdayString].filter(Boolean).join(' · ');

  return (
    <div className="space-y-6">
      {/* 实时时钟预览舞台 */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase select-none">
            实时时钟预览
          </h3>
          {timeComponentEnabled && workCountdownEnabled && (
            <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400 select-none">
              {computeNextMilestoneText(now, lunchTime, offWorkTime)}
            </span>
          )}
        </div>

        <div className="st-preview-stage h-[124px] px-4 flex flex-col items-center justify-center text-center select-none">
          <div
            className="absolute inset-0"
            style={{
              background: darkMode
                ? 'radial-gradient(circle at 24% 25%, rgba(59, 130, 246, 0.25), transparent 55%), linear-gradient(135deg, #0f172a 0%, #1e293b 100%)'
                : 'radial-gradient(circle at 24% 25%, rgba(96, 165, 250, 0.35), transparent 55%), linear-gradient(135deg, #dbeafe 0%, #eef2ff 100%)',
            }}
          />

          {timeComponentEnabled ? (
            <div className="relative z-10 space-y-1">
              <div
                data-testid="time-preview-clock"
                className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums font-mono"
              >
                <span>{hours}</span>
                <span className={colonVisible ? 'opacity-100' : 'opacity-25'}>:</span>
                <span>{minutes}</span>
                {showSeconds && (
                  <>
                    <span>:</span>
                    <span>{seconds}</span>
                  </>
                )}
              </div>
              {combinedDate ? (
                <div className="text-xs font-medium text-slate-700/85 dark:text-slate-200/85">
                  {combinedDate}
                </div>
              ) : (
                <div className="text-xs text-slate-500 dark:text-slate-400">未选择日期项</div>
              )}
            </div>
          ) : (
            <div className="relative z-10 text-xs font-medium text-slate-500 dark:text-slate-400">
              顶部时间组件已隐藏
            </div>
          )}
        </div>
      </section>

      {/* 基础时钟控制 */}
      <SettingsGroup title="时钟显示">
        <SettingsRow
          settingId="timeComponentEnabled"
          highlighted={highlightedSettingId === 'timeComponentEnabled'}
          icon={<ClockIcon className="w-4 h-4" />}
          title="显示时间组件"
          description={
            timeComponentEnabled ? '在主页搜索框上方展示当前时间与日期' : '隐藏主页时间和日期区域'
          }
        >
          <FluentToggle
            checked={timeComponentEnabled}
            onChange={setTimeComponentEnabled}
            ariaLabel="显示时间组件"
          />
        </SettingsRow>

        {timeComponentEnabled && (
          <>
            <SettingsRow
              icon={<CalendarIcon className="w-4 h-4" />}
              title="日期显示字段"
              description="选择需要组合显示的年、月、日信息"
              vertical
            >
              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    label: '年份',
                    sample: `${now.getFullYear()}年`,
                    active: showYear,
                    toggle: () => setShowYear(!showYear),
                  },
                  {
                    label: '月份',
                    sample: `${now.getMonth() + 1}月`,
                    active: showMonth,
                    toggle: () => setShowMonth(!showMonth),
                  },
                  {
                    label: '日期',
                    sample: `${now.getDate()}日`,
                    active: showDay,
                    toggle: () => setShowDay(!showDay),
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.toggle}
                    aria-pressed={chip.active}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer select-none ${
                      chip.active
                        ? 'border-blue-500/75 bg-blue-500/12 dark:bg-blue-500/18 text-blue-700 dark:text-blue-300 shadow-sm'
                        : 'border-slate-900/[0.07] dark:border-white/[0.09] bg-white/45 dark:bg-white/[0.03] hover:bg-white/75 dark:hover:bg-white/[0.07] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold">{chip.label}</span>
                      {chip.active && (
                        <CheckIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      )}
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5 tabular-nums">{chip.sample}</div>
                  </button>
                ))}
              </div>
            </SettingsRow>

            <SettingsRow
              title="显示星期"
              description={showWeekday ? `同步显示 ${WEEKDAYS_ZH[now.getDay()]}` : '不显示星期几'}
            >
              <FluentToggle
                checked={showWeekday}
                onChange={setShowWeekday}
                ariaLabel="显示星期"
              />
            </SettingsRow>

            <SettingsRow
              title="精确到秒"
              description={
                showSeconds ? '实时显示秒数跳动' : '仅展示时与分，冒号保持每秒呼吸闪烁'
              }
            >
              <FluentToggle
                checked={showSeconds}
                onChange={setShowSeconds}
                ariaLabel="精确到秒"
              />
            </SettingsRow>
          </>
        )}
      </SettingsGroup>

      {/* 午休与下班倒计时 */}
      {timeComponentEnabled && (
        <SettingsGroup title="作息提醒">
          <SettingsRow
            settingId="workCountdownEnabled"
            highlighted={highlightedSettingId === 'workCountdownEnabled'}
            icon={<HourglassIcon className="w-4 h-4" />}
            title="下班倒计时"
            description={
              workCountdownEnabled
                ? '鼠标悬停在主页时钟上时，提示距离午休或下班剩余时间'
                : '关闭作息倒计时提示'
            }
          >
            <FluentToggle
              checked={workCountdownEnabled}
              onChange={setWorkCountdownEnabled}
              ariaLabel="下班倒计时"
            />
          </SettingsRow>

          {workCountdownEnabled && (
            <SettingsRow
              title="午休与下班节点"
              description="按 24 小时制设定每日关键时间点"
              vertical
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    午休时间
                  </span>
                  <input
                    type="time"
                    value={lunchTime}
                    onChange={(e) => setLunchTime(e.target.value)}
                    className="w-full px-3 py-2 acrylic-input rounded-lg text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    下班时间
                  </span>
                  <input
                    type="time"
                    value={offWorkTime}
                    onChange={(e) => setOffWorkTime(e.target.value)}
                    className="w-full px-3 py-2 acrylic-input rounded-lg text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </label>
              </div>
            </SettingsRow>
          )}
        </SettingsGroup>
      )}
    </div>
  );
}
