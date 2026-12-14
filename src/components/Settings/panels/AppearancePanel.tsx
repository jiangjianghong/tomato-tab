import type { CSSProperties } from 'react';
import { useTransparency } from '@/contexts/TransparencyContext';
import { ColorPicker } from '@/components/ColorPicker';
import { SettingsGroup, SettingsRow, SliderControl } from '../SettingsControls';
import { LayersIcon, SearchIcon } from '../SettingsIcons';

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
    darkMode,
  } = useTransparency();

  const effectiveRadius =
    searchBarBorderRadius >= 50 ? '9999px' : `${Math.min(searchBarBorderRadius, 24)}px`;

  const searchPreviewStyle = {
    '--acrylic-tint-rgb': searchBarColor,
    '--acrylic-tint-alpha': searchBarOpacity,
    borderRadius: effectiveRadius,
  } as CSSProperties;

  const cardPreviewStyle = {
    '--acrylic-tint-rgb': cardColor,
    '--acrylic-tint-alpha': cardOpacity,
  } as CSSProperties;

  return (
    <div className="space-y-6">
      {/* 实时柔光玻璃预览舞台 */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase select-none">
            实时玻璃预览
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums select-none">
            搜索框 {Math.round(searchBarOpacity * 100)}% · 卡片 {Math.round(cardOpacity * 100)}%
          </span>
        </div>

        <div className="st-preview-stage h-[156px] p-4 flex flex-col items-center justify-center gap-3.5 select-none">
          {/* 模拟壁纸场景渐变底 */}
          <div
            className="absolute inset-0"
            style={{
              background: darkMode
                ? 'radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.35), transparent 50%), radial-gradient(circle at 82% 76%, rgba(129, 140, 248, 0.32), transparent 52%), linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #0b1322 100%)'
                : 'radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.48), transparent 52%), radial-gradient(circle at 84% 78%, rgba(167, 139, 250, 0.42), transparent 52%), linear-gradient(135deg, #cbdcf5 0%, #dbe7f8 50%, #e9e4f8 100%)',
            }}
          />

          {/* 迷你实时搜索栏预览 */}
          <div
            data-testid="appearance-preview-searchbar"
            className="relative z-10 w-full max-w-[300px] h-9 px-3.5 acrylic-tinted flex items-center gap-2 transition-[border-radius] duration-150"
            style={searchPreviewStyle}
          >
            <SearchIcon className="w-3.5 h-3.5 text-slate-700/80 dark:text-white/80 flex-shrink-0" />
            <span className="text-xs text-slate-700/75 dark:text-white/75 truncate">
              搜索网页或快捷指令...
            </span>
          </div>

          {/* 迷你实时卡片预览 */}
          <div className="relative z-10 grid grid-cols-3 gap-2.5 w-full max-w-[300px]">
            {PREVIEW_CARDS.map((card) => (
              <div
                key={card.name}
                data-testid="appearance-preview-card"
                className="relative h-12 px-2.5 rounded-xl acrylic-tinted flex items-center gap-2"
                style={cardPreviewStyle}
              >
                <span
                  className="w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-semibold text-white flex-shrink-0 shadow-sm"
                  style={{ backgroundColor: card.dot }}
                >
                  {card.name.charAt(0)}
                </span>
                <span className="text-[11px] font-medium text-slate-800 dark:text-white/90 truncate">
                  {card.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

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
          vertical
        >
          <ColorPicker
            label="选择玻璃基色"
            selectedColor={searchBarColor}
            onChange={setSearchBarColor}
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
          vertical
        >
          <ColorPicker
            label="选择卡片基色"
            selectedColor={cardColor}
            onChange={setCardColor}
          />
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
