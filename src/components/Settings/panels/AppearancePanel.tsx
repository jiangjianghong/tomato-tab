import type { CSSProperties } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTransparency } from '@/contexts/TransparencyContext';
import { EASE_EXIT, EASE_FLUENT } from '@/lib/motionPresets';
import { ColorPicker } from '@/components/ColorPicker';
import { FluentToggle, SegmentedControl, SettingsGroup, SettingsRow, SliderControl } from '../SettingsControls';
import { CpuIcon, LayersIcon, PaletteIcon, SearchIcon, SparklesIcon } from '../SettingsIcons';

interface AppearancePanelProps {
  highlightedSettingId?: string | null;
}

const PREVIEW_CARDS = [
  { name: 'GitHub', dot: '#0f172a' },
  { name: 'Notion', dot: '#3b82f6' },
  { name: 'Figma', dot: '#ec4899' },
];

export default function AppearancePanel({ highlightedSettingId }: AppearancePanelProps) {
  const {
    searchBarOpacity,
    setSearchBarOpacity,
    searchBarColor,
    setSearchBarColor,
    searchBarBorderRadius,
    setSearchBarBorderRadius,
    cardOpacity,
    setCardOpacity,
    cardColor,
    setCardColor,
    effectiveCardColor,
    effectiveSearchBarColor,
    monetColorEnabled,
    setMonetColorEnabled,
    monetPalette,
    glassQuality,
    setGlassQuality,
    glassBlur,
    setGlassBlur,
    darkMode,
  } = useTransparency();

  const useMonet = monetColorEnabled && Boolean(monetPalette);

  const handleManualSearchBarColor = (color: string) => {
    if (monetColorEnabled) {
      setMonetColorEnabled(false);
    }
    setSearchBarColor(color);
  };

  const handleManualCardColor = (color: string) => {
    if (monetColorEnabled) {
      setMonetColorEnabled(false);
    }
    setCardColor(color);
  };

  const effectiveRadius =
    searchBarBorderRadius >= 50 ? '9999px' : `${Math.min(searchBarBorderRadius, 24)}px`;

  const searchPreviewStyle = {
    '--acrylic-tint-rgb': effectiveSearchBarColor,
    '--acrylic-tint-alpha': searchBarOpacity,
    borderRadius: effectiveRadius,
  } as CSSProperties;

  const cardPreviewStyle = {
    '--acrylic-tint-rgb': effectiveCardColor,
    '--acrylic-tint-alpha': cardOpacity,
  } as CSSProperties;

  const stageBackground = useMonet && monetPalette
    ? darkMode
      ? `radial-gradient(circle at 18% 22%, rgba(${monetPalette.accentDarkRgb}, 0.36), transparent 52%), radial-gradient(circle at 82% 76%, rgba(${monetPalette.secondaryDarkRgb}, 0.32), transparent 54%), linear-gradient(135deg, #0f172a 0%, rgba(${monetPalette.tintDarkRgb}, 0.9) 55%, #0b1322 100%)`
      : `radial-gradient(circle at 18% 22%, rgba(${monetPalette.accentLightRgb}, 0.32), transparent 54%), radial-gradient(circle at 84% 78%, rgba(${monetPalette.secondaryLightRgb}, 0.28), transparent 54%), linear-gradient(135deg, #eef4fb 0%, rgba(${monetPalette.tintLightRgb}, 0.72) 55%, #f1f5fb 100%)`
    : darkMode
      ? 'radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.35), transparent 50%), radial-gradient(circle at 82% 76%, rgba(129, 140, 248, 0.32), transparent 52%), linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #0b1322 100%)'
      : 'radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.48), transparent 52%), radial-gradient(circle at 84% 78%, rgba(167, 139, 250, 0.42), transparent 52%), linear-gradient(135deg, #cbdcf5 0%, #dbe7f8 50%, #e9e4f8 100%)';

  return (
    <div className="space-y-6">
      {/* 实时柔光玻璃预览舞台 */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase select-none">
            实时玻璃预览
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums select-none">
            搜索框 {Math.round(searchBarOpacity * 100)}% · 卡片 {Math.round(cardOpacity * 100)}% · 模糊 {glassBlur}px · {glassQuality === 'quality' ? '质量模式' : '性能模式'}
          </span>
        </div>

        <div className="st-preview-stage h-[156px] p-4 flex flex-col items-center justify-center gap-3.5 select-none">
          {/* 模拟壁纸场景渐变底 */}
          <div
            className="absolute inset-0"
            style={{
              background: stageBackground,
            }}
          />

          {/* 柔和光斑与斜向彩带，便于直观对比液态玻璃边缘折射弯曲效果 */}
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden pointer-events-none"
          >
            <div
              className="absolute -left-6 top-3 w-36 h-36 rounded-full opacity-75 blur-[1px]"
              style={{
                background:
                  'radial-gradient(circle at 35% 35%, rgba(56, 189, 248, 0.85), rgba(59, 130, 246, 0.35) 62%, transparent 74%)',
              }}
            />
            <div
              className="absolute right-4 -bottom-5 w-40 h-40 rounded-full opacity-70 blur-[1px]"
              style={{
                background:
                  'radial-gradient(circle at 45% 45%, rgba(244, 114, 182, 0.78), rgba(168, 85, 247, 0.36) 62%, transparent 74%)',
              }}
            />
            <div
              className="absolute left-1/2 -top-10 -translate-x-1/2 w-[130%] h-12 rotate-[-14deg] opacity-60"
              style={{
                background: darkMode
                  ? 'linear-gradient(90deg, transparent 5%, rgba(96, 165, 250, 0.55) 35%, rgba(192, 132, 252, 0.50) 65%, transparent 95%)'
                  : 'linear-gradient(90deg, transparent 5%, rgba(255, 255, 255, 0.78) 38%, rgba(186, 230, 253, 0.68) 68%, transparent 95%)',
              }}
            />
            <div
              className="absolute left-1/2 top-[58%] -translate-x-1/2 w-[130%] h-6 rotate-[12deg] opacity-55"
              style={{
                background: darkMode
                  ? 'linear-gradient(90deg, transparent 10%, rgba(52, 211, 153, 0.48) 45%, rgba(56, 189, 248, 0.52) 72%, transparent 95%)'
                  : 'linear-gradient(90deg, transparent 10%, rgba(56, 189, 248, 0.46) 45%, rgba(244, 114, 182, 0.42) 72%, transparent 95%)',
              }}
            />
          </div>

          {/* 迷你实时搜索栏预览 */}
          <div
            data-testid="appearance-preview-searchbar"
            data-glass-surface="search"
            data-acrylic-specular
            className="relative z-10 w-full max-w-[300px] h-9 px-3.5 acrylic-tinted flex items-center gap-2 transition-[border-radius] duration-150"
            style={searchPreviewStyle}
          >
            <SearchIcon className="relative z-[3] w-3.5 h-3.5 text-slate-700/80 dark:text-white/80 flex-shrink-0" />
            <span className="relative z-[3] text-xs text-slate-700/75 dark:text-white/75 truncate">
              搜索网页或快捷指令...
            </span>
          </div>

          {/* 迷你实时卡片预览 */}
          <div className="relative z-10 grid grid-cols-3 gap-2.5 w-full max-w-[300px]">
            {PREVIEW_CARDS.map((card) => (
              <div
                key={card.name}
                data-testid="appearance-preview-card"
                data-acrylic-specular
                className="relative h-12 px-2.5 rounded-xl acrylic-tinted flex items-center gap-2"
                style={cardPreviewStyle}
              >
                <span
                  className="relative z-[3] w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-semibold text-white flex-shrink-0 shadow-sm"
                  style={{ backgroundColor: card.dot }}
                >
                  {card.name.charAt(0)}
                </span>
                <span className="relative z-[3] text-[11px] font-medium text-slate-800 dark:text-white/90 truncate">
                  {card.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 液态玻璃渲染精度 */}
      <SettingsGroup title="液态玻璃渲染">
        <SettingsRow
          settingId="glassQuality"
          highlighted={highlightedSettingId === 'glassQuality'}
          icon={
            glassQuality === 'quality' ? (
              <SparklesIcon className="w-4 h-4" />
            ) : (
              <CpuIcon className="w-4 h-4" />
            )
          }
          title="渲染精度模式"
          description={
            glassQuality === 'quality'
              ? '渐变光泽倒角描边 + 超细物理像素微光 + 多层立体光学阴影与液态追光'
              : '原生高清 blur + saturate(168%)，零离屏遮罩，兼顾通透质感与多卡片高帧率'
          }
        >
          <SegmentedControl
            value={glassQuality}
            onChange={setGlassQuality}
            options={[
              { value: 'performance', label: '性能', icon: <CpuIcon className="w-3.5 h-3.5" /> },
              { value: 'quality', label: '质量', icon: <SparklesIcon className="w-3.5 h-3.5" /> },
            ]}
          />
        </SettingsRow>

        <SliderControl
          settingId="glassBlur"
          highlighted={highlightedSettingId === 'glassBlur'}
          title="背景模糊度"
          description="统一调节搜索框与书签卡片的玻璃模糊程度，性能与质量模式均实时生效"
          valueText={glassBlur === 0 ? '0px · 水晶清透' : `${glassBlur}px`}
          min={0}
          max={30}
          step={1}
          value={glassBlur}
          onChange={setGlassBlur}
          darkMode={darkMode}
          leftLabel="0px 水晶"
          midLabels={['12px 液态']}
          rightLabel="30px 磨砂"
          ariaLabel="液态玻璃背景模糊度"
        />
      </SettingsGroup>

      {/* 莫奈动态取色 */}
      <SettingsGroup title="莫奈动态取色">
        <SettingsRow
          settingId="monetColorEnabled"
          highlighted={highlightedSettingId === 'monetColorEnabled'}
          icon={<PaletteIcon className="w-4 h-4" />}
          title="跟随壁纸莫奈取色"
          description={
            monetColorEnabled
              ? '自动提取当前壁纸主色，柔和渲染亚克力玻璃、控件与光晕'
              : '开启后界面主题色将随每日壁纸自动呼吸变化'
          }
        >
          <FluentToggle
            checked={monetColorEnabled}
            onChange={setMonetColorEnabled}
            ariaLabel="跟随壁纸莫奈取色"
          />
        </SettingsRow>

        <AnimatePresence initial={false}>
          {(monetColorEnabled || monetPalette) && (
            <motion.div
              key="monet-palette-row"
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
                title="当前壁纸调色板"
                description={
                  monetPalette
                    ? `提取主色 ${monetPalette.sourceHex.toUpperCase()}`
                    : '等待壁纸加载完成后自动取色'
                }
              >
                {monetPalette ? (
                  <div className="flex items-center gap-2">
                    {monetPalette.swatches.map((hex, i) => (
                      <motion.span
                        key={hex}
                        title={hex.toUpperCase()}
                        initial={{ scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.2, delay: i * 0.03, ease: EASE_FLUENT }}
                        className="w-6 h-6 rounded-full border border-black/10 dark:border-white/20 shadow-sm"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {monetPalette.sourceHex.toUpperCase()}
                    </span>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    暂未取到配色
                  </span>
                )}
              </SettingsRow>
            </motion.div>
          )}
        </AnimatePresence>
      </SettingsGroup>

      {/* 搜索框外观 */}
      <SettingsGroup title="搜索框外观">
        <SliderControl
          settingId="searchBarOpacity"
          highlighted={highlightedSettingId === 'searchBarOpacity'}
          icon={<SearchIcon className="w-4 h-4" />}
          title="不透明度"
          description="数值越低背景壁纸穿透感越强，建议 10% - 25%"
          valueText={`${Math.round(searchBarOpacity * 100)}%`}
          min={0.05}
          max={0.5}
          step={0.01}
          value={searchBarOpacity}
          onChange={setSearchBarOpacity}
          darkMode={darkMode}
          leftLabel="5% 通透"
          rightLabel="50% 凝实"
          ariaLabel="搜索栏不透明度"
        />

        <SettingsRow
          settingId="searchBarColor"
          highlighted={highlightedSettingId === 'searchBarColor'}
          title="染色色调"
          description={
            monetColorEnabled ? '当前由莫奈取色接管，点选色块将切换为手动配色' : undefined
          }
          vertical
        >
          <ColorPicker
            label="选择玻璃基色"
            selectedColor={searchBarColor}
            onChange={handleManualSearchBarColor}
          />
        </SettingsRow>

        <SliderControl
          settingId="searchBarBorderRadius"
          highlighted={highlightedSettingId === 'searchBarBorderRadius'}
          title="圆角半径"
          valueText={
            searchBarBorderRadius >= 50 ? '全圆角' : `${searchBarBorderRadius}px`
          }
          min={0}
          max={50}
          step={1}
          value={searchBarBorderRadius >= 50 ? 50 : searchBarBorderRadius}
          onChange={(v) => setSearchBarBorderRadius(v === 50 ? 9999 : v)}
          darkMode={darkMode}
          leftLabel="0px 直角"
          midLabels={['标准圆角']}
          rightLabel="全圆胶囊"
          ariaLabel="搜索栏圆角"
        />
      </SettingsGroup>

      {/* 书签卡片外观 */}
      <SettingsGroup title="书签卡片外观">
        <SliderControl
          settingId="cardOpacity"
          highlighted={highlightedSettingId === 'cardOpacity'}
          icon={<LayersIcon className="w-4 h-4" />}
          title="卡片不透明度"
          description="同步作用于主页所有网站书签卡片"
          valueText={`${Math.round(cardOpacity * 100)}%`}
          min={0.05}
          max={0.5}
          step={0.01}
          value={cardOpacity}
          onChange={setCardOpacity}
          darkMode={darkMode}
          leftLabel="5% 通透"
          rightLabel="50% 凝实"
          ariaLabel="卡片不透明度"
        />

        <SettingsRow
          settingId="cardColor"
          highlighted={highlightedSettingId === 'cardColor'}
          title="卡片染色色调"
          description={
            monetColorEnabled ? '当前由莫奈取色接管，点选色块将切换为手动配色' : undefined
          }
          vertical
        >
          <ColorPicker
            label="选择卡片基色"
            selectedColor={cardColor}
            onChange={handleManualCardColor}
          />
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
