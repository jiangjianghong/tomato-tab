import { colorOptions, ColorOption } from '@/contexts/TransparencyContext';
import { CheckIcon } from '@/components/Settings/SettingsIcons';

interface ColorPickerProps {
  label: string;
  selectedColor: string; // RGB字符串
  onChange: (color: string) => void;
}

export function ColorPicker({ label, selectedColor, onChange }: ColorPickerProps) {
  const activeOption = colorOptions.find((c) => c.rgb === selectedColor);

  return (
    <div className="space-y-2.5 select-none">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>
        {activeOption && (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {activeOption.name}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {colorOptions.map((color: ColorOption) => {
          const isSelected = selectedColor === color.rgb;
          const isLightSwatch = color.name === '白色' || color.name === '黄色';

          return (
            <button
              key={color.name}
              type="button"
              onClick={() => onChange(color.rgb)}
              title={color.name}
              aria-label={`${label}: ${color.name}`}
              aria-pressed={isSelected}
              className={`w-7 h-7 rounded-lg transition-all duration-150 flex items-center justify-center cursor-pointer ${
                isSelected
                  ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-white/80 dark:ring-offset-slate-900 scale-105'
                  : 'hover:scale-105 opacity-90 hover:opacity-100'
              } ${
                color.name === '白色'
                  ? 'border border-slate-900/20 dark:border-white/30'
                  : 'border border-black/10 dark:border-white/15'
              }`}
              style={{ backgroundColor: color.preview }}
            >
              {isSelected && (
                <CheckIcon
                  className={`w-3.5 h-3.5 ${isLightSwatch ? 'text-slate-800' : 'text-white'}`}
                  strokeWidth={2.3}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
