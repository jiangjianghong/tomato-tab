import { useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { AnimatePresence, motion } from 'framer-motion';
import { useTransparency } from '@/contexts/TransparencyContext';
import { EASE_EXIT, EASE_FLUENT } from '@/lib/motionPresets';
import { getCurrentSeasonInfo } from '@/utils/solarTerms';
import {
  FluentToggle,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  SliderControl,
} from '../SettingsControls';
import {
  ArrowUpRightIcon,
  CpuIcon,
  FlameIcon,
  FlowerIcon,
  GripIcon,
  LayersIcon,
  LeafIcon,
  MonitorIcon,
  SnowflakeIcon,
  SparklesIcon,
  WindIcon,
} from '../SettingsIcons';

interface GeneralInteractionPanelProps {
  highlightedSettingId?: string | null;
}

const AI_ICON_SORT_TYPE = 'AI_ICON_SORT';

const AI_ICON_META: Record<string, { name: string; src: string }> = {
  chatGPT: { name: 'ChatGPT', src: 'icon/chatgpt.svg' },
  Gemini: { name: 'Gemini', src: 'icon/gemini.svg' },
  Deepseek: { name: 'Deepseek', src: 'icon/deepseek.svg' },
  Kimi: { name: 'Kimi', src: 'icon/kimi.svg' },
  Grok: { name: 'Grok', src: 'icon/grok.svg' },
  Claude: { name: 'Claude', src: 'icon/claude.svg' },
  Mimo: { name: 'Mimo', src: 'icon/mimo.svg' },
  Zhipu: { name: 'Zhipu', src: 'icon/zhipu.svg' },
  Qwen: { name: 'Qwen', src: 'icon/qwen.svg' },
};

interface AiIconSortItemProps {
  id: string;
  index: number;
  name: string;
  src: string;
  moveItem: (dragIdx: number, hoverIdx: number) => void;
}

function AiIconSortItem({ id, index, name, src, moveItem }: AiIconSortItemProps) {
  const ref = useRef<HTMLDivElement>(null);

  const [{ isDragging }, drag] = useDrag({
    type: AI_ICON_SORT_TYPE,
    item: () => ({ id, index }),
    collect: (monitor) => ({ isDragging: monitor.isDragging() }),
  });

  const [, drop] = useDrop({
    accept: AI_ICON_SORT_TYPE,
    hover(item: { id: string; index: number }) {
      if (!ref.current) return;
      const dragIndex = item.index;
      const hoverIndex = index;
      if (dragIndex === hoverIndex) return;
      moveItem(dragIndex, hoverIndex);
      item.index = hoverIndex;
    },
  });

  drag(drop(ref));

  return (
    <div
      ref={ref}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-grab active:cursor-grabbing select-none transition-all duration-150 ${
        isDragging
          ? 'opacity-45 scale-95 border-blue-500 bg-blue-500/12 dark:bg-blue-500/20'
          : 'border-slate-900/[0.08] dark:border-white/[0.1] bg-white/65 dark:bg-white/[0.05] hover:border-blue-400/60 dark:hover:border-blue-400/50 hover:bg-white/90 dark:hover:bg-white/[0.09]'
      }`}
    >
      <img
        src={import.meta.env.BASE_URL + src}
        alt={name}
        className="w-4 h-4 object-contain"
        draggable={false}
      />
      <span className="text-xs font-medium text-slate-800 dark:text-slate-100">{name}</span>
      <GripIcon className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
    </div>
  );
}

const ATMOSPHERE_OPTIONS = [
  { value: 'auto', label: '季节自动', icon: SparklesIcon },
  { value: 'snow', label: '雪花', icon: SnowflakeIcon },
  { value: 'leaf', label: '落叶', icon: LeafIcon },
  { value: 'cherry', label: '樱花', icon: FlowerIcon },
  { value: 'firefly', label: '萤火', icon: FlameIcon },
  { value: 'off', label: '关闭', icon: null },
] as const;

export default function GeneralInteractionPanel({
  highlightedSettingId,
}: GeneralInteractionPanelProps) {
  const {
    parallaxEnabled,
    setParallaxEnabled,
    searchInNewTab,
    setSearchInNewTab,
    autoSortEnabled,
    setAutoSortEnabled,
    atmosphereMode,
    setAtmosphereMode,
    atmosphereParticleCount,
    setAtmosphereParticleCount,
    atmosphereWindEnabled,
    setAtmosphereWindEnabled,
    snowParallaxEnabled,
    setSnowParallaxEnabled,
    aiIconDisplayMode,
    setAiIconDisplayMode,
    aiIconOrder,
    setAiIconOrder,
    darkMode,
  } = useTransparency();

  const seasonInfo = getCurrentSeasonInfo();

  return (
    <div className="space-y-6">
      {/* 常规行为 */}
      <SettingsGroup title="常规行为">
        <SettingsRow
          settingId="parallaxEnabled"
          highlighted={highlightedSettingId === 'parallaxEnabled'}
          icon={<MonitorIcon className="w-4 h-4" />}
          title="视差背景效果"
          description={
            parallaxEnabled ? '背景壁纸随鼠标轻微移动，产生景深感' : '背景画面保持静止'
          }
        >
          <FluentToggle
            checked={parallaxEnabled}
            onChange={setParallaxEnabled}
            ariaLabel="视差背景效果"
          />
        </SettingsRow>

        <SettingsRow
          settingId="searchInNewTab"
          highlighted={highlightedSettingId === 'searchInNewTab'}
          icon={<ArrowUpRightIcon className="w-4 h-4" />}
          title="新标签页打开链接"
          description={
            searchInNewTab ? '搜索结果与网站卡片将在新标签页打开' : '直接在当前标签页跳转'
          }
        >
          <FluentToggle
            checked={searchInNewTab}
            onChange={setSearchInNewTab}
            ariaLabel="新标签页打开链接"
          />
        </SettingsRow>

        <SettingsRow
          settingId="autoSortEnabled"
          highlighted={highlightedSettingId === 'autoSortEnabled'}
          icon={<LayersIcon className="w-4 h-4" />}
          title="卡片自动排序"
          description={
            autoSortEnabled ? '依据网站卡片点击频次自动靠前排列' : '保持手动拖拽的固定顺序'
          }
        >
          <FluentToggle
            checked={autoSortEnabled}
            onChange={setAutoSortEnabled}
            ariaLabel="卡片自动排序"
          />
        </SettingsRow>
      </SettingsGroup>

      {/* 氛围粒子动效 */}
      <SettingsGroup title="氛围效果">
        <SettingsRow
          settingId="atmosphereMode"
          highlighted={highlightedSettingId === 'atmosphereMode'}
          icon={<SparklesIcon className="w-4 h-4" />}
          title="粒子氛围模式"
          description={
            atmosphereMode === 'auto'
              ? `当前为${seasonInfo.seasonName}，已自动匹配「${seasonInfo.atmosphereName}」效果（春樱 · 夏萤 · 秋叶 · 冬雪）`
              : atmosphereMode === 'off'
                ? '已关闭背景氛围粒子，节省 GPU 资源'
                : '在空白背景区域渲染柔和的动态粒子氛围'
          }
          vertical
        >
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {ATMOSPHERE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = atmosphereMode === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setAtmosphereMode(option.value)}
                  className={`h-9 px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none ${
                    active
                      ? 'border-blue-500/75 bg-blue-500/12 dark:bg-blue-500/18 text-blue-700 dark:text-blue-300 shadow-sm'
                      : 'border-slate-900/[0.07] dark:border-white/[0.09] bg-white/45 dark:bg-white/[0.03] hover:bg-white/75 dark:hover:bg-white/[0.07] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {Icon && (
                    <Icon
                      className={`w-3.5 h-3.5 flex-shrink-0 ${
                        active
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-slate-400'
                      }`}
                    />
                  )}
                  <span className="truncate">{option.label}</span>
                </button>
              );
            })}
          </div>
        </SettingsRow>

        <AnimatePresence initial={false}>
          {atmosphereMode !== 'off' && (
            <motion.div
              key="atmosphere-options"
              initial={{ opacity: 0, height: 0 }}
              animate={{
                opacity: 1,
                height: 'auto',
                transition: { duration: 0.22, ease: EASE_FLUENT },
              }}
              exit={{
                opacity: 0,
                height: 0,
                transition: { duration: 0.16, ease: EASE_EXIT },
              }}
              className="overflow-hidden divide-y divide-slate-900/[0.06] dark:divide-white/[0.07]"
            >
              <SliderControl
                title="粒子数量"
                description="较高的密度会带来更多 GPU 绘制开销"
                valueText={`${Math.round(atmosphereParticleCount / 2)}`}
                min={1}
                max={100}
                step={1}
                value={Math.round(atmosphereParticleCount / 2)}
                onChange={(v) => setAtmosphereParticleCount(v * 2)}
                darkMode={darkMode}
                leftLabel="1 稀疏"
                rightLabel="100 繁密"
                ariaLabel="氛围粒子数量"
              />

              <SettingsRow
                icon={<WindIcon className="w-4 h-4" />}
                title="自然风力摆动"
                description={
                  atmosphereWindEnabled ? '粒子随随机风向轻柔摆动飘落' : '粒子沿重力方向匀速下落'
                }
              >
                <FluentToggle
                  checked={atmosphereWindEnabled}
                  onChange={setAtmosphereWindEnabled}
                  ariaLabel="风力效果"
                />
              </SettingsRow>

              <SettingsRow
                settingId="snowParallaxEnabled"
                highlighted={highlightedSettingId === 'snowParallaxEnabled'}
                icon={<SparklesIcon className="w-4 h-4" />}
                title="粒子鼠标随动"
                description={
                  snowParallaxEnabled
                    ? '氛围粒子随鼠标移动实时产生立体视差偏移'
                    : '关闭时仅在按住鼠标左键拖动时随动，避免日常晕眩'
                }
              >
                <FluentToggle
                  checked={snowParallaxEnabled}
                  onChange={setSnowParallaxEnabled}
                  ariaLabel="粒子鼠标随动"
                />
              </SettingsRow>
            </motion.div>
          )}
        </AnimatePresence>
      </SettingsGroup>

      {/* AI 快捷入口 */}
      <SettingsGroup title="AI 快捷入口">
        <SettingsRow
          settingId="aiIconDisplayMode"
          highlighted={highlightedSettingId === 'aiIconDisplayMode'}
          icon={<CpuIcon className="w-4 h-4" />}
          title="触发展示样式"
          description={
            aiIconDisplayMode === 'dropdown'
              ? '点击或悬停展开网格下拉面板'
              : '围绕按钮展开圆形放射列表'
          }
        >
          <SegmentedControl
            value={aiIconDisplayMode}
            onChange={setAiIconDisplayMode}
            options={[
              { value: 'circular', label: '圆形环绕' },
              { value: 'dropdown', label: '网格面板' },
            ]}
          />
        </SettingsRow>

        <SettingsRow
          settingId="aiIconOrder"
          highlighted={highlightedSettingId === 'aiIconOrder'}
          title="AI 助手排序"
          description="按住标签拖拽即可调整展示先后顺序"
          vertical
        >
          <div className="flex flex-wrap gap-2">
            {aiIconOrder.map((id, index) => {
              const info = AI_ICON_META[id];
              if (!info) return null;
              return (
                <AiIconSortItem
                  key={id}
                  id={id}
                  index={index}
                  name={info.name}
                  src={info.src}
                  moveItem={(dragIdx: number, hoverIdx: number) => {
                    const newOrder = [...aiIconOrder];
                    const [removed] = newOrder.splice(dragIdx, 1);
                    newOrder.splice(hoverIdx, 0, removed);
                    setAiIconOrder(newOrder);
                  }}
                />
              );
            })}
          </div>
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
