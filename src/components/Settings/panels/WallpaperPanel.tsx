import type React from 'react';
import { useTransparency, WallpaperResolution } from '@/contexts/TransparencyContext';
import { getEventOrigin, setPendingWallpaperOrigin, type TransitionOrigin } from '@/lib/radialTransition';
import {
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  StatusBanner,
} from '../SettingsControls';
import {
  CheckIcon,
  EyeIcon,
  FilmIcon,
  ImageIcon,
  LaptopIcon,
  MonitorIcon,
  RefreshIcon,
  SmartphoneIcon,
  UploadIcon,
  WifiIcon,
} from '../SettingsIcons';

export interface WallpaperListItem {
  metadata: {
    id: string;
    name: string;
    type?: 'image' | 'video' | string;
    width: number;
    height: number;
    size: number;
  };
  thumbnailUrl: string;
  isActive: boolean;
}

interface WallpaperPanelProps {
  lastBingResolution: WallpaperResolution;
  customWallpaperInfo: { exists: boolean; size?: number; sizeText?: string };
  uploadingWallpaper: boolean;
  isDragOver: boolean;
  isGlobalDragOver: boolean;
  wallpapers: WallpaperListItem[];
  syncMessage: string;
  onWallpaperUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onWallpaperDrop: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragEnter: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onOpenGallery: () => void;
  onPreviewWallpaper: (wallpaper: WallpaperListItem) => void;
  onSelectWallpaper: (id: string, origin?: TransitionOrigin) => void;
  highlightedSettingId?: string | null;
}

const BING_OPTIONS: Array<{
  value: Exclude<WallpaperResolution, 'custom'>;
  label: string;
  desc: string;
  icon: typeof MonitorIcon;
}> = [
  { value: '4k', label: '4K 超高清', desc: '适合高分大屏显示', icon: MonitorIcon },
  { value: '1080p', label: '1080p 高清', desc: '画质与速度平衡（推荐）', icon: LaptopIcon },
  { value: '720p', label: '720p 标清', desc: '弱网环境快速加载', icon: WifiIcon },
  { value: 'mobile', label: '竖屏壁纸', desc: '适配窄屏与移动端', icon: SmartphoneIcon },
];

export default function WallpaperPanel({
  lastBingResolution,
  customWallpaperInfo,
  uploadingWallpaper,
  isDragOver,
  isGlobalDragOver,
  wallpapers,
  syncMessage,
  onWallpaperUpload,
  onWallpaperDrop,
  onDragOver,
  onDragEnter,
  onDragLeave,
  onOpenGallery,
  onPreviewWallpaper,
  onSelectWallpaper,
  highlightedSettingId,
}: WallpaperPanelProps) {
  const { wallpaperResolution, setWallpaperResolution } = useTransparency();
  const sourceMode = wallpaperResolution === 'custom' ? 'custom' : 'bing';

  return (
    <div className="space-y-6">
      <SettingsGroup title="壁纸来源">
        <SettingsRow
          settingId="wallpaperSource"
          highlighted={highlightedSettingId === 'wallpaperSource'}
          icon={<ImageIcon className="w-4 h-4" />}
          title="背景壁纸类型"
          description={
            sourceMode === 'bing'
              ? '每日自动拉取 Bing 精选摄影作为背景'
              : '使用您上传的本地图片或 MP4 视频壁纸'
          }
        >
          <SegmentedControl
            value={sourceMode}
            onChange={(mode, e) => {
              const targetRes = mode === 'bing' ? lastBingResolution : 'custom';
              if (targetRes !== wallpaperResolution) {
                setPendingWallpaperOrigin(getEventOrigin(e));
              }
              setWallpaperResolution(targetRes);
            }}
            options={[
              { value: 'bing', label: '每日必应' },
              { value: 'custom', label: '自定义壁纸' },
            ]}
          />
        </SettingsRow>
      </SettingsGroup>

      {sourceMode === 'bing' ? (
        <SettingsGroup
          title="每日必应分辨率"
          description="切换分辨率后将重新加载壁纸并更新本地缓存"
        >
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {BING_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = wallpaperResolution === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={(e) => {
                    if (!active) {
                      setPendingWallpaperOrigin(getEventOrigin(e));
                      setWallpaperResolution(option.value);
                    }
                  }}
                  className={`p-3.5 rounded-xl border text-left transition-all duration-150 cursor-pointer select-none ${
                    active
                      ? 'border-blue-500/75 bg-blue-500/12 dark:bg-blue-500/18 text-blue-700 dark:text-blue-300 shadow-sm'
                      : 'border-slate-900/[0.07] dark:border-white/[0.09] bg-white/45 dark:bg-white/[0.03] hover:bg-white/75 dark:hover:bg-white/[0.07] text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <Icon
                        className={`w-4 h-4 ${
                          active
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-400 dark:text-slate-400'
                        }`}
                      />
                      <span className="text-[13px] font-semibold">{option.label}</span>
                    </div>
                    {active && <CheckIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{option.desc}</p>
                </button>
              );
            })}
          </div>
        </SettingsGroup>
      ) : (
        <>
          <SettingsGroup
            title="上传自定义壁纸"
            description="图片（JPG、PNG、WebP）≤ 10MB，图片将自动优化；视频（MP4）≤ 100MB"
            action={
              customWallpaperInfo.exists && customWallpaperInfo.sizeText ? (
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  当前占用 {customWallpaperInfo.sizeText}
                </span>
              ) : null
            }
          >
            <div className="p-4">
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.mp4"
                onChange={onWallpaperUpload}
                className="hidden"
                id="wallpaper-upload"
                disabled={uploadingWallpaper}
              />
              <div
                className={uploadingWallpaper ? 'cursor-not-allowed' : 'cursor-pointer'}
                onDrop={onWallpaperDrop}
                onDragOver={onDragOver}
                onDragEnter={onDragEnter}
                onDragLeave={onDragLeave}
              >
                <label
                  htmlFor="wallpaper-upload"
                  className={`flex flex-col items-center justify-center px-4 py-8 rounded-xl border-2 border-dashed transition-all duration-150 cursor-pointer ${
                    uploadingWallpaper
                      ? 'border-slate-300/60 dark:border-white/15 bg-slate-500/10 text-slate-400 cursor-not-allowed'
                      : isDragOver
                        ? 'border-blue-500 bg-blue-500/12 dark:bg-blue-500/18 text-blue-700 dark:text-blue-300'
                        : isGlobalDragOver
                          ? 'border-blue-400 bg-blue-500/8 text-blue-600 dark:text-blue-400'
                          : 'border-slate-900/15 dark:border-white/18 bg-white/40 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 hover:border-blue-500/60 hover:bg-blue-500/5'
                  }`}
                >
                  {uploadingWallpaper ? (
                    <>
                      <RefreshIcon className="w-6 h-6 text-blue-500 animate-spin mb-2" />
                      <span className="text-sm font-medium">正在处理并上传壁纸...</span>
                    </>
                  ) : isDragOver ? (
                    <>
                      <UploadIcon className="w-6 h-6 text-blue-500 mb-2" />
                      <span className="text-sm font-medium">松开鼠标立即设为壁纸</span>
                    </>
                  ) : (
                    <>
                      <div className="w-10 h-10 rounded-xl bg-blue-500/10 dark:bg-blue-400/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2.5">
                        <UploadIcon className="w-5 h-5" />
                      </div>
                      <span className="text-sm font-medium">点击选择或拖拽媒体文件到此处</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        支持静态高清大图与 MP4 动态视频壁纸
                      </span>
                    </>
                  )}
                </label>
              </div>
            </div>
          </SettingsGroup>

          {wallpapers.length > 0 && (
            <SettingsGroup
              title={`本地壁纸库 (${wallpapers.length})`}
              description="悬停缩略图可快速预览或切换"
              action={
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="h-7 px-2.5 rounded-lg acrylic-btn text-xs font-medium text-blue-600 dark:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>管理全部</span>
                </button>
              }
            >
              <div
                data-setting-id="wallpaperLibrary"
                className={`p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 ${
                  highlightedSettingId === 'wallpaperLibrary' ? 'st-row-highlight' : ''
                }`}
              >
                {wallpapers.slice(0, 6).map((wp) => (
                  <div
                    key={wp.metadata.id}
                    className={`group relative aspect-video rounded-xl overflow-hidden border transition-all ${
                      wp.isActive
                        ? 'border-blue-500 ring-2 ring-blue-500/30'
                        : 'border-slate-900/10 dark:border-white/12'
                    }`}
                  >
                    <img
                      src={wp.thumbnailUrl}
                      alt={wp.metadata.name}
                      className="w-full h-full object-cover"
                    />

                    {wp.isActive && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-medium flex items-center gap-0.5 shadow-sm">
                        <CheckIcon className="w-2.5 h-2.5" />
                        <span>使用中</span>
                      </span>
                    )}

                    {wp.metadata.type === 'video' && (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[10px] flex items-center gap-1">
                        <FilmIcon className="w-2.5 h-2.5" />
                        <span>视频</span>
                      </span>
                    )}

                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPreviewWallpaper(wp)}
                        className="w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center shadow-sm cursor-pointer"
                        title="预览"
                      >
                        <EyeIcon className="w-3.5 h-3.5" />
                      </button>
                      {!wp.isActive && (
                        <button
                          type="button"
                          onClick={(e) => onSelectWallpaper(wp.metadata.id, getEventOrigin(e))}
                          className="w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-sm cursor-pointer"
                          title="使用此壁纸"
                        >
                          <CheckIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </SettingsGroup>
          )}
        </>
      )}

      {syncMessage && <StatusBanner message={syncMessage} />}
    </div>
  );
}
