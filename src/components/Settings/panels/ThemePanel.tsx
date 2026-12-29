import { AnimatePresence, motion } from 'framer-motion';
import { useTransparency } from '@/contexts/TransparencyContext';
import { getEventOrigin } from '@/lib/radialTransition';
import { EASE_EXIT, EASE_FLUENT } from '@/lib/motionPresets';
import { SegmentedControl, SettingsGroup, SettingsRow } from '../SettingsControls';
import {
  ClockIcon,
  MonitorIcon,
  MoonIcon,
  SparklesIcon,
  SunIcon,
} from '../SettingsIcons';

interface ThemePanelProps {
  highlightedSettingId?: string | null;
}

const DARK_MODE_OPTIONS = [
  { value: 'system', label: '跟随系统', desc: '自动匹配操作系统', icon: MonitorIcon },
  { value: 'on', label: '始终深色', desc: '固定暗色柔光', icon: MoonIcon },
  { value: 'off', label: '始终浅色', desc: '固定明亮柔光', icon: SunIcon },
  { value: 'scheduled', label: '按时切换', desc: '指定夜间时段', icon: ClockIcon },
] as const;

export default function ThemePanel({ highlightedSettingId }: ThemePanelProps) {
  const {
    darkModePreference,
    setDarkModePreferenceWithTransition,
    darkModeScheduleStart,
    setDarkModeScheduleStart,
    darkModeScheduleEnd,
    setDarkModeScheduleEnd,
    animationStyle,
    setAnimationStyle,
    darkOverlayMode,
    setDarkOverlayMode,
  } = useTransparency();

  return (
    <div className="space-y-6">
      <SettingsGroup title="深浅外观">
        <SettingsRow
          settingId="darkModePreference"
          highlighted={highlightedSettingId === 'darkModePreference'}
          title="夜间模式策略"
          description={
            darkModePreference === 'system'
              ? '跟随系统浅色 / 深色主题自动切换'
              : darkModePreference === 'on'
                ? '始终使用深色磨砂玻璃质感'
                : darkModePreference === 'off'
                  ? '始终使用浅色柔光玻璃质感'
                  : `每日 ${darkModeScheduleStart} 至 ${darkModeScheduleEnd} 自动进入深色模式`
          }
          vertical
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DARK_MODE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = darkModePreference === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={(e) => setDarkModePreferenceWithTransition(option.value, getEventOrigin(e))}
                  className={`p-3 rounded-xl border text-left transition-all duration-150 cursor-pointer select-none ${
                    active
                      ? 'border-blue-500/75 bg-blue-500/12 dark:bg-blue-500/18 text-blue-700 dark:text-blue-300 shadow-sm'
                      : 'border-slate-900/[0.07] dark:border-white/[0.09] bg-white/45 dark:bg-white/[0.03] hover:bg-white/75 dark:hover:bg-white/[0.07] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Icon
                      className={`w-4 h-4 ${
                        active
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-slate-400'
                      }`}
                    />
                    <span className="text-xs font-semibold">{option.label}</span>
                  </div>
                  <div className="text-[11px] opacity-75 truncate">{option.desc}</div>
                </button>
              );
            })}
          </div>
        </SettingsRow>

        <AnimatePresence initial={false}>
          {darkModePreference === 'scheduled' && (
            <motion.div
              key="scheduled-time-row"
              initial={{ opacity: 0, height: 0 }}
              animate={{
                opacity: 1,
                height: 'auto',
                transition: { duration: 0.2, ease: EASE_FLUENT },
              }}
              exit={{
                opacity: 0,
                height: 0,
                transition: { duration: 0.15, ease: EASE_EXIT },
              }}
              className="overflow-hidden"
            >
              <SettingsRow
                title="定时深色时段"
                description="到达结束时间后自动恢复浅色模式"
                vertical
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">开始</span>
                    <input
                      type="time"
                      value={darkModeScheduleStart}
                      onChange={(e) => setDarkModeScheduleStart(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono rounded-lg acrylic-input text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </div>
                  <span className="text-slate-400 text-xs">至</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">结束</span>
                    <input
                      type="time"
                      value={darkModeScheduleEnd}
                      onChange={(e) => setDarkModeScheduleEnd(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono rounded-lg acrylic-input text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </div>
                </div>
              </SettingsRow>
            </motion.div>
          )}
        </AnimatePresence>
      </SettingsGroup>

      <SettingsGroup title="动效与遮罩">
        <SettingsRow
          settingId="animationStyle"
          highlighted={highlightedSettingId === 'animationStyle'}
          icon={<SparklesIcon className="w-4 h-4" />}
          title="界面动效风格"
          description={
            animationStyle === 'dynamic'
              ? '灵动弹簧曲线，提供更丰富的物理回弹反馈'
              : '简约平滑过渡，兼顾低功耗与稳定 60 帧'
          }
        >
          <SegmentedControl
            value={animationStyle}
            onChange={setAnimationStyle}
            options={[
              { value: 'simple', label: '简约平滑' },
              { value: 'dynamic', label: '灵动弹簧' },
            ]}
          />
        </SettingsRow>

        <SettingsRow
          settingId="darkOverlayMode"
          highlighted={highlightedSettingId === 'darkOverlayMode'}
          icon={<MoonIcon className="w-4 h-4" />}
          title="壁纸暗角遮罩"
          description={
            darkOverlayMode === 'off'
              ? '完全保留壁纸原始亮度，不施加暗角压暗'
              : darkOverlayMode === 'always'
                ? '始终叠加柔和暗角，提升浅色背景文字对比度'
                : '根据当前壁纸明暗度自动判断是否启用遮罩'
          }
        >
          <SegmentedControl
            value={darkOverlayMode}
            onChange={setDarkOverlayMode}
            options={[
              { value: 'off', label: '关闭' },
              { value: 'always', label: '始终' },
              { value: 'smart', label: '智能' },
            ]}
          />
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
