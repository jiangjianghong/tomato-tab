import { useEffect } from 'react';
import { motion } from 'framer-motion';
import UserStatsDisplay from '@/components/UserStatsDisplay';
import { useMotionPresets } from '@/lib/motionPresets';
import { getEventOrigin, type TransitionOrigin } from '@/lib/radialTransition';
import type { WebsiteData } from '@/lib/supabaseSync';
import type { WallpaperListItem } from './panels/WallpaperPanel';
import {
  BarChartIcon,
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  EyeIcon,
  FilmIcon,
  ImageIcon,
  RefreshIcon,
  TrashIcon,
} from './SettingsIcons';

interface WallpaperGalleryModalProps {
  wallpapers: WallpaperListItem[];
  onClose: () => void;
  onPreview: (wallpaper: WallpaperListItem) => void;
  onSelect: (id: string, origin?: TransitionOrigin) => void;
  onDownload: (id: string) => void;
  onDelete: (id: string) => void;
}

export function WallpaperGalleryModal({
  wallpapers,
  onClose,
  onPreview,
  onSelect,
  onDownload,
  onDelete,
}: WallpaperGalleryModalProps) {
  const { modalTransition, modalExitTransition, backdropTransition } = useMotionPresets();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      data-settings-submodal="true"
      className="fixed inset-0 z-[10020] flex items-center justify-center p-4"
    >
      <motion.div
        className="absolute inset-0 acrylic-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: backdropTransition }}
        exit={{ opacity: 0, transition: modalExitTransition }}
        onClick={onClose}
      />
      <motion.div
        data-acrylic-specular=""
        className="relative acrylic-surface rounded-2xl max-w-4xl w-full max-h-[82vh] flex flex-col overflow-hidden"
        initial={{ scale: 0.96, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0, transition: modalTransition }}
        exit={{ scale: 0.96, opacity: 0, y: 8, transition: modalExitTransition }}
      >
        <div className="h-[60px] px-5 flex items-center justify-between border-b border-slate-900/[0.06] dark:border-white/[0.08] bg-white/25 dark:bg-white/[0.02] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                壁纸库管理
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                共 {wallpapers.length} 个本地壁纸
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
            aria-label="关闭壁纸库"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ws-scroll p-5 bg-transparent">
          {wallpapers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500 dark:text-slate-400">
              <ImageIcon className="w-10 h-10 mb-3 opacity-60" />
              <p className="text-sm">暂无已上传的壁纸</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {wallpapers.map((wallpaper) => (
                <div
                  key={wallpaper.metadata.id}
                  className={`group rounded-xl overflow-hidden st-card transition-all ${
                    wallpaper.isActive ? 'ring-2 ring-blue-500' : ''
                  }`}
                >
                  <div className="aspect-video bg-slate-900/10 dark:bg-black/30 relative">
                    <img
                      src={wallpaper.thumbnailUrl}
                      alt={wallpaper.metadata.name}
                      className="w-full h-full object-cover"
                    />

                    {wallpaper.isActive && (
                      <div className="absolute top-2 right-2 bg-blue-600 text-white text-[11px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                        <CheckIcon className="w-3 h-3" />
                        <span>使用中</span>
                      </div>
                    )}

                    {wallpaper.metadata.type === 'video' && (
                      <div className="absolute top-2 left-2 bg-black/60 text-white text-[11px] px-2 py-0.5 rounded-full flex items-center gap-1">
                        <FilmIcon className="w-3 h-3" />
                        <span>视频</span>
                      </div>
                    )}

                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/45 transition-all duration-150 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => onPreview(wallpaper)}
                        className="w-9 h-9 bg-white/95 hover:bg-white rounded-full flex items-center justify-center text-slate-800 shadow-md cursor-pointer"
                        title="预览"
                      >
                        <EyeIcon className="w-4 h-4" />
                      </button>

                      {!wallpaper.isActive && (
                        <button
                          type="button"
                          onClick={(e) => onSelect(wallpaper.metadata.id, getEventOrigin(e))}
                          className="w-9 h-9 bg-blue-600 hover:bg-blue-700 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer"
                          title="使用此壁纸"
                        >
                          <CheckIcon className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDownload(wallpaper.metadata.id)}
                        className="w-9 h-9 bg-white/95 hover:bg-white rounded-full flex items-center justify-center text-slate-800 shadow-md cursor-pointer"
                        title="下载"
                      >
                        <DownloadIcon className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(wallpaper.metadata.id)}
                        className="w-9 h-9 bg-red-600 hover:bg-red-700 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer"
                        title="删除"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="p-3">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {wallpaper.metadata.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums flex items-center justify-between">
                      <span>
                        {wallpaper.metadata.width} × {wallpaper.metadata.height}
                      </span>
                      <span>{(wallpaper.metadata.size / 1024 / 1024).toFixed(2)} MB</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

interface WallpaperPreviewModalProps {
  loading: boolean;
  previewWallpaper: {
    metadata: WallpaperListItem['metadata'];
    fullImageUrl: string;
  } | null;
  onClose: () => void;
  onSelect: (id: string, origin?: TransitionOrigin) => void;
  onDownload: (id: string) => void;
}

export function WallpaperPreviewModal({
  loading,
  previewWallpaper,
  onClose,
  onSelect,
  onDownload,
}: WallpaperPreviewModalProps) {
  const { modalTransition, modalExitTransition, backdropTransition } = useMotionPresets();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      data-settings-submodal="true"
      className="fixed inset-0 z-[10030] flex items-center justify-center p-4"
    >
      <motion.div
        className="absolute inset-0 acrylic-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: backdropTransition }}
        exit={{ opacity: 0, transition: modalExitTransition }}
        onClick={onClose}
      />
      <motion.div
        className="relative max-w-5xl max-h-[90vh] w-full flex flex-col items-center"
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1, transition: modalTransition }}
        exit={{ scale: 0.95, opacity: 0, transition: modalExitTransition }}
      >
        <button
          type="button"
          onClick={onClose}
          className="self-end mb-2.5 w-9 h-9 rounded-full acrylic-btn text-slate-700 dark:text-slate-100 flex items-center justify-center cursor-pointer"
          aria-label="关闭预览"
        >
          <CloseIcon className="w-4 h-4" />
        </button>

        {loading ? (
          <div className="relative flex flex-col items-center justify-center w-80 h-52 acrylic-surface rounded-2xl text-slate-800 dark:text-slate-100">
            <RefreshIcon className="w-7 h-7 text-blue-500 animate-spin mb-3" />
            <p className="text-sm font-medium">正在加载高清原图...</p>
          </div>
        ) : previewWallpaper ? (
          <div className="w-full flex flex-col items-center">
            {previewWallpaper.metadata.type === 'video' ? (
              <video
                src={previewWallpaper.fullImageUrl}
                className="max-w-full max-h-[72vh] rounded-xl shadow-2xl"
                autoPlay
                loop
                muted
                playsInline
                controls
              />
            ) : (
              <img
                src={previewWallpaper.fullImageUrl}
                alt={previewWallpaper.metadata.name}
                className="max-w-full max-h-[72vh] rounded-xl shadow-2xl object-contain"
              />
            )}

            <div className="mt-3.5 w-full max-w-2xl relative acrylic-surface rounded-xl px-4 py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {previewWallpaper.metadata.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {previewWallpaper.metadata.width} × {previewWallpaper.metadata.height} ·{' '}
                  {(previewWallpaper.metadata.size / 1024 / 1024).toFixed(2)} MB
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={(e) => onSelect(previewWallpaper.metadata.id, getEventOrigin(e))}
                  className="h-8 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckIcon className="w-3.5 h-3.5" />
                  <span>使用此壁纸</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(previewWallpaper.metadata.id)}
                  className="h-8 px-3 rounded-lg acrylic-btn text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <DownloadIcon className="w-3.5 h-3.5" />
                  <span>下载</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </motion.div>
    </div>
  );
}

interface UserStatsModalProps {
  websites: WebsiteData[];
  onClose: () => void;
}

export function UserStatsModal({ websites, onClose }: UserStatsModalProps) {
  const { modalTransition, modalExitTransition, backdropTransition } = useMotionPresets();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      data-settings-submodal="true"
      className="fixed inset-0 z-[10020] flex items-center justify-center p-4"
    >
      <motion.div
        className="absolute inset-0 acrylic-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: backdropTransition }}
        exit={{ opacity: 0, transition: modalExitTransition }}
        onClick={onClose}
      />
      <motion.div
        data-acrylic-specular=""
        className="relative acrylic-surface rounded-2xl w-full max-w-2xl overflow-hidden"
        initial={{ scale: 0.96, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0, transition: modalTransition }}
        exit={{ scale: 0.96, opacity: 0, y: 8, transition: modalExitTransition }}
      >
        <div className="h-[56px] px-5 flex items-center justify-between border-b border-slate-900/[0.06] dark:border-white/[0.08] bg-white/25 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <BarChartIcon className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">使用统计</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
            aria-label="关闭统计"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 max-h-[80vh] overflow-y-auto ws-scroll bg-transparent">
          <UserStatsDisplay websites={websites} />
        </div>
      </motion.div>
    </div>
  );
}
