import type React from 'react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { toast } from 'sonner';
import { EASE_EXIT, EASE_FLUENT, useMotionPresets } from '@/lib/motionPresets';
import CardEditModal from '@/components/CardEditModal';
import PrivacySettings from '@/components/PrivacySettings';
import AccountSecurityModal from '@/components/AccountSecurityModal';
import ConfirmModal from '@/components/ConfirmModal';
import { userStatsManager } from '@/hooks/useUserStats';
import { useTransparency, WallpaperResolution } from '@/contexts/TransparencyContext';
import { customWallpaperManager } from '@/lib/customWallpaperManager';
import {
  getDefaultOrigin,
  setPendingWallpaperOrigin,
  type TransitionOrigin,
} from '@/lib/radialTransition';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useSyncStatus } from '@/contexts/SyncContext';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useDataManager } from '@/hooks/useDataManager';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { faviconCache } from '@/lib/faviconCache';
import versionInfo from '@/version.json';
import {
  getUserSettings,
  getUserWebsites,
  saveUserSettings,
  saveUserWebsites,
  UserSettings,
  WebsiteData,
} from '@/lib/supabaseSync';
import {
  ALL_SETTINGS_TABS,
  SETTINGS_NAV_GROUPS,
  SETTINGS_SEARCH_INDEX,
  SettingsSearchEntry,
  SettingsTabId,
} from '@/components/Settings/types';
import {
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  DatabaseIcon,
  ImageIcon,
  MoonIcon,
  PaletteIcon,
  SearchIcon,
  SlidersIcon,
  SparklesIcon,
  UploadIcon,
  UserIcon,
} from '@/components/Settings/SettingsIcons';
import AccountSyncPanel from '@/components/Settings/panels/AccountSyncPanel';
import AppearancePanel from '@/components/Settings/panels/AppearancePanel';
import ThemePanel from '@/components/Settings/panels/ThemePanel';
import WallpaperPanel, { WallpaperListItem } from '@/components/Settings/panels/WallpaperPanel';
import GeneralInteractionPanel from '@/components/Settings/panels/GeneralInteractionPanel';
import SearchEnginePanel from '@/components/Settings/panels/SearchEnginePanel';
import TimePanel from '@/components/Settings/panels/TimePanel';
import DataPrivacyPanel from '@/components/Settings/panels/DataPrivacyPanel';
import {
  UserStatsModal,
  WallpaperGalleryModal,
  WallpaperPreviewModal,
} from '@/components/Settings/WallpaperModals';

interface SettingsProps {
  onClose: () => void;
  websites: WebsiteData[];
  setWebsites: (websites: WebsiteData[]) => void;
  onSettingsClose?: () => void;
}

const TAB_ICON_MAP: Record<SettingsTabId, typeof UserIcon> = {
  account: UserIcon,
  appearance: PaletteIcon,
  theme: MoonIcon,
  wallpaper: ImageIcon,
  general: SparklesIcon,
  searchEngine: SearchIcon,
  time: ClockIcon,
  data: DatabaseIcon,
};

function SettingsComponent({
  onClose,
  websites,
  setWebsites,
  onSettingsClose,
}: SettingsProps) {
  const { isMobile } = useResponsiveLayout();
  const { modalTransition, modalExitTransition, backdropTransition, indicatorTransition } =
    useMotionPresets();
  const [activeTab, setActiveTab] = useState<SettingsTabId>('account');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [highlightedSettingId, setHighlightedSettingId] = useState<string | null>(null);

  const [showAddCardModal, setShowAddCardModal] = useState(false);
  const [showPrivacySettings, setShowPrivacySettings] = useState(false);
  const [showAccountSecurityModal, setShowAccountSecurityModal] = useState(false);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string>('');
  const [isFixingIcons, setIsFixingIcons] = useState(false);
  const [fixIconsMessage, setFixIconsMessage] = useState('');

  // 自定义壁纸相关状态
  const [customWallpaperInfo, setCustomWallpaperInfo] = useState<{
    exists: boolean;
    size?: number;
    sizeText?: string;
  }>({ exists: false });
  const [uploadingWallpaper, setUploadingWallpaper] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isGlobalDragOver, setIsGlobalDragOver] = useState(false);
  const [wallpapers, setWallpapers] = useState<WallpaperListItem[]>([]);
  const [showWallpaperGallery, setShowWallpaperGallery] = useState(false);
  const [previewWallpaper, setPreviewWallpaper] = useState<{
    metadata: WallpaperListItem['metadata'];
    fullImageUrl: string;
  } | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [showUserStatsModal, setShowUserStatsModal] = useState(false);
  const [lastBingResolution, setLastBingResolution] =
    useState<WallpaperResolution>('1080p');

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { exportAllData, importAllData, isExporting, isImporting } = useDataManager(
    websites,
    setWebsites
  );

  const {
    cardOpacity,
    searchBarOpacity,
    parallaxEnabled,
    wallpaperResolution,
    cardColor,
    searchBarColor,
    autoSyncEnabled,
    autoSyncInterval,
    searchInNewTab,
    autoSortEnabled,
    timeComponentEnabled,
    showFullDate,
    showSeconds,
    showWeekday,
    showYear,
    showMonth,
    showDay,
    searchBarBorderRadius,
    animationStyle,
    setCardOpacity,
    setSearchBarOpacity,
    setParallaxEnabled,
    setWallpaperResolution,
    setIsSettingsOpen,
    setCardColor,
    setSearchBarColor,
    setAutoSyncEnabled,
    setAutoSyncInterval,
    setSearchInNewTab,
    setAutoSortEnabled,
    setTimeComponentEnabled,
    setShowFullDate,
    setShowSeconds,
    setShowWeekday,
    setShowYear,
    setShowMonth,
    setShowDay,
    setSearchBarBorderRadius,
    setAnimationStyle,
    workCountdownEnabled,
    lunchTime,
    offWorkTime,
    setWorkCountdownEnabled,
    setLunchTime,
    setOffWorkTime,
    aiIconDisplayMode,
    setAiIconDisplayMode,
    aiIconOrder,
    setAiIconOrder,
    atmosphereMode,
    setAtmosphereMode,
    atmosphereParticleCount,
    setAtmosphereParticleCount,
    atmosphereWindEnabled,
    setAtmosphereWindEnabled,
    darkOverlayEnabled,
    setDarkOverlayEnabled,
    darkOverlayMode,
    setDarkOverlayMode,
    dateDisplayMode,
    setDateDisplayMode,
    darkModePreference,
    setDarkModePreference,
    darkModeScheduleStart,
    setDarkModeScheduleStart,
    darkModeScheduleEnd,
    setDarkModeScheduleEnd,
    monetColorEnabled,
    setMonetColorEnabled,
  } = useTransparency();

  const { currentUser } = useAuth();
  const { syncStatus, updateSyncStatus } = useSyncStatus();
  const { displayName, avatarUrl } = useUserProfile();

  // 记录非自定义模式下的分辨率选择
  useEffect(() => {
    if (wallpaperResolution !== 'custom') {
      setLastBingResolution(wallpaperResolution);
    }
  }, [wallpaperResolution]);

  // 记录设置页面打开次数，并开启背景视差冻结
  useEffect(() => {
    userStatsManager.recordSettingsOpen();
    setIsSettingsOpen(true);
    return () => setIsSettingsOpen(false);
  }, [setIsSettingsOpen]);

  const loadWallpapers = useCallback(async () => {
    try {
      const list = await customWallpaperManager.getAllWallpapers();
      setWallpapers(list);
    } catch (error) {
      console.error('加载壁纸列表失败:', error);
    }
  }, []);

  useEffect(() => {
    const loadCustomWallpaperInfo = async () => {
      const info = await customWallpaperManager.getWallpaperInfo();
      setCustomWallpaperInfo(info);
    };
    loadCustomWallpaperInfo();
    loadWallpapers();
  }, [loadWallpapers]);

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  // 处理文件上传的通用逻辑（无刷新实时切换壁纸并触发径向光波）
  const processWallpaperFile = useCallback(
    async (file: File) => {
      if (!file) return;
      setUploadingWallpaper(true);

      try {
        setPendingWallpaperOrigin(getDefaultOrigin());
        const result = await customWallpaperManager.uploadWallpaper(file);
        if (result.success && result.id) {
          if (wallpaperResolution !== 'custom') {
            setWallpaperResolution('custom');
          }
          const info = await customWallpaperManager.getWallpaperInfo();
          setCustomWallpaperInfo(info);
          await loadWallpapers();
          toast.success('壁纸上传并已应用');
          setSyncMessage('壁纸已上传并切换');
          setTimeout(() => setSyncMessage(''), 2600);
        } else {
          toast.error(result.error || '上传失败');
        }
      } catch {
        toast.error('上传失败，请重试');
      } finally {
        setUploadingWallpaper(false);
      }
    },
    [wallpaperResolution, setWallpaperResolution, loadWallpapers]
  );

  // 全局拖拽检测
  useEffect(() => {
    let dragCounter = 0;

    const handleGlobalDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounter++;
      const items = Array.from(e.dataTransfer?.items || []);
      const hasMediaFile = items.some(
        (item) => item.type.startsWith('image/') || item.type === 'video/mp4'
      );
      if (hasMediaFile && !uploadingWallpaper) {
        setIsGlobalDragOver(true);
      }
    };

    const handleGlobalDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        setIsGlobalDragOver(false);
      }
    };

    const handleGlobalDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsGlobalDragOver(false);
    };

    const handleGlobalDragOver = (e: DragEvent) => {
      e.preventDefault();
    };

    document.addEventListener('dragenter', handleGlobalDragEnter);
    document.addEventListener('dragleave', handleGlobalDragLeave);
    document.addEventListener('dragover', handleGlobalDragOver);
    document.addEventListener('drop', handleGlobalDrop);

    return () => {
      document.removeEventListener('dragenter', handleGlobalDragEnter);
      document.removeEventListener('dragleave', handleGlobalDragLeave);
      document.removeEventListener('dragover', handleGlobalDragOver);
      document.removeEventListener('drop', handleGlobalDrop);
    };
  }, [uploadingWallpaper]);

  const handleWallpaperUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await processWallpaperFile(file);
    if (event.target) {
      event.target.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploadingWallpaper) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      setIsDragOver(false);
    }
  };

  const handleWallpaperDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    setIsGlobalDragOver(false);

    if (uploadingWallpaper) return;

    const files = Array.from(e.dataTransfer.files);
    const mediaFile = files.find((file) => {
      const ext = file.name.split('.').pop()?.toLowerCase();
      return (
        file.type.startsWith('image/') ||
        file.type === 'video/mp4' ||
        ['jpg', 'jpeg', 'png', 'webp', 'mp4'].includes(ext || '')
      );
    });

    if (mediaFile) {
      await processWallpaperFile(mediaFile);
    } else {
      toast.error('请拖拽图片 (JPG、PNG、WebP) 或视频 (MP4) 文件');
    }
  };

  const handleDeleteWallpaper = async (id: string) => {
    const success = await customWallpaperManager.deleteWallpaper(id);
    if (success) {
      const info = await customWallpaperManager.getWallpaperInfo();
      setCustomWallpaperInfo(info);
      await loadWallpapers();
      if (!info.exists && wallpaperResolution === 'custom') {
        setWallpaperResolution('1080p');
      }
      setSyncMessage('壁纸已删除');
      setTimeout(() => setSyncMessage(''), 3000);
    } else {
      setSyncMessage('删除失败，请重试');
      setTimeout(() => setSyncMessage(''), 3000);
    }
  };

  const handleSelectWallpaper = async (id: string, origin?: TransitionOrigin) => {
    setPendingWallpaperOrigin(origin);
    const success = await customWallpaperManager.setCurrentWallpaper(id);
    if (success) {
      if (wallpaperResolution !== 'custom') {
        setWallpaperResolution('custom');
      }
      await loadWallpapers();
      setShowPreviewModal(false);
      setPreviewWallpaper(null);
      toast.success('壁纸已切换');
      setSyncMessage('壁纸已切换');
      setTimeout(() => setSyncMessage(''), 2400);
    } else {
      setSyncMessage('❌ 切换失败，请重试');
      setTimeout(() => setSyncMessage(''), 3000);
    }
  };

  const handlePreviewWallpaper = async (wallpaper: WallpaperListItem) => {
    setLoadingPreview(true);
    setShowPreviewModal(true);

    try {
      const fullImageUrl = await customWallpaperManager.getWallpaperFullImage(
        wallpaper.metadata.id
      );
      if (fullImageUrl) {
        setPreviewWallpaper({ metadata: wallpaper.metadata, fullImageUrl });
      } else {
        setSyncMessage('❌ 加载预览失败');
        setTimeout(() => setSyncMessage(''), 3000);
        setShowPreviewModal(false);
      }
    } catch {
      setSyncMessage('❌ 加载预览失败');
      setTimeout(() => setSyncMessage(''), 3000);
      setShowPreviewModal(false);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDownloadWallpaper = async (id: string) => {
    const success = await customWallpaperManager.downloadWallpaper(id);
    if (success) {
      setSyncMessage('壁纸已下载');
      setTimeout(() => setSyncMessage(''), 2000);
    } else {
      setSyncMessage('❌ 下载失败，请重试');
      setTimeout(() => setSyncMessage(''), 3000);
    }
  };

  const handleClose = useCallback(() => {
    setIsSettingsOpen(false);
    onSettingsClose?.();
    onClose();
  }, [setIsSettingsOpen, onSettingsClose, onClose]);

  const handleSelectTab = useCallback((tabId: SettingsTabId) => {
    setActiveTab(tabId);
    setSearchQuery('');
    setHighlightedSettingId(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, []);

  const handleJumpToSearchResult = useCallback((entry: SettingsSearchEntry) => {
    setActiveTab(entry.tabId);
    setSearchQuery('');
    setMobileSearchOpen(false);
    setHighlightedSettingId(entry.settingId);

    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightedSettingId(null);
    }, 1800);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const container = scrollContainerRef.current;
        const target = container?.querySelector<HTMLElement>(
          `[data-setting-id="${entry.settingId}"]`
        );
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (container) {
          container.scrollTop = 0;
        }
      });
    });
  }, []);

  // 键盘导航与快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const hasPortalSubmodal = Boolean(
        document.querySelector('[data-settings-submodal="true"]')
      );
      const hasModalOpen =
        showPrivacySettings ||
        showAccountSecurityModal ||
        showAddCardModal ||
        showImportConfirm ||
        showWallpaperGallery ||
        showPreviewModal ||
        showUserStatsModal ||
        hasPortalSubmodal;

      if (hasModalOpen) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      const isEditingInput =
        activeEl?.tagName === 'INPUT' ||
        activeEl?.tagName === 'TEXTAREA' ||
        activeEl?.tagName === 'SELECT' ||
        Boolean(activeEl?.isContentEditable);

      if (e.key === 'Escape') {
        if (searchQuery) {
          setSearchQuery('');
          return;
        }
        handleClose();
        return;
      }

      if (e.key === '/' && !isEditingInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (isMobile) {
          setMobileSearchOpen(true);
        }
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }

      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !isEditingInput && !searchQuery) {
        e.preventDefault();
        const currentIndex = ALL_SETTINGS_TABS.findIndex((t) => t.id === activeTab);
        if (e.key === 'ArrowDown') {
          const nextIndex = (currentIndex + 1) % ALL_SETTINGS_TABS.length;
          handleSelectTab(ALL_SETTINGS_TABS[nextIndex].id);
        } else {
          const prevIndex =
            currentIndex <= 0 ? ALL_SETTINGS_TABS.length - 1 : currentIndex - 1;
          handleSelectTab(ALL_SETTINGS_TABS[prevIndex].id);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    showPrivacySettings,
    showAccountSecurityModal,
    showAddCardModal,
    showImportConfirm,
    showWallpaperGallery,
    showPreviewModal,
    showUserStatsModal,
    activeTab,
    searchQuery,
    isMobile,
    handleClose,
    handleSelectTab,
  ]);

  const handleSaveNewCard = (data: {
    id: string;
    name: string;
    url: string;
    favicon: string;
    tags: string[];
    note?: string;
  }) => {
    const newCard = {
      ...data,
      visitCount: 0,
      lastVisit: new Date().toISOString().split('T')[0],
    };
    setWebsites([...websites, newCard]);
    setShowAddCardModal(false);
  };

  const exportData = async () => {
    await exportAllData();
  };

  const importData = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      alert('文件过大！请选择小于5MB的文件。');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (!file.type.includes('json') && !file.name.endsWith('.json')) {
      alert('请选择JSON格式的文件！');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setPendingImportFile(file);
    setShowImportConfirm(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const confirmImportData = async () => {
    if (!pendingImportFile || isImporting) return;

    const result = await importAllData(pendingImportFile);
    if (result.success) {
      const details = result.details;
      let message = '数据导入成功！';
      if (details?.websitesImported) {
        message += `导入了 ${details.websitesImported} 个网站。`;
      }
      if (details?.settingsApplied && details.settingsApplied.length > 0) {
        message += `应用了设置：${details.settingsApplied.join('、')}。`;
      }
      message += '页面将刷新以应用新设置。';
      alert(message);
      window.location.reload();
    } else {
      alert(result.message);
    }

    setPendingImportFile(null);
  };

  const handleFixIcons = async () => {
    if (isFixingIcons) return;
    setIsFixingIcons(true);
    setFixIconsMessage('正在清除图标缓存并重新下载...');

    try {
      await faviconCache.clearCache();
      setTimeout(() => {
        setFixIconsMessage('✅ 图标缓存已清空，页面将刷新');
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      }, 500);
    } catch (error) {
      console.error('修复图标失败:', error);
      setFixIconsMessage('❌ 修复失败，请重试');
      setTimeout(() => {
        setFixIconsMessage('');
        setIsFixingIcons(false);
      }, 3000);
    }
  };

  const handleUploadToCloud = async () => {
    if (!currentUser || !currentUser.email_confirmed_at || isManualSyncing) return;
    setIsManualSyncing(true);
    setSyncMessage('正在上传数据到云端...');

    try {
      const settings: UserSettings = {
        cardOpacity,
        searchBarOpacity,
        parallaxEnabled,
        wallpaperResolution,
        theme: localStorage.getItem('theme') || 'light',
        cardColor,
        searchBarColor,
        autoSyncEnabled,
        autoSyncInterval,
        searchInNewTab,
        autoSortEnabled,
        timeComponentEnabled,
        showFullDate,
        showSeconds,
        showWeekday,
        showYear,
        showMonth,
        showDay,
        searchBarBorderRadius,
        dateDisplayMode,
        animationStyle,
        workCountdownEnabled,
        lunchTime,
        offWorkTime,
        aiIconDisplayMode,
        aiIconOrder,
        atmosphereMode,
        atmosphereParticleCount,
        atmosphereWindEnabled,
        darkOverlayEnabled,
        darkOverlayMode,
        darkModePreference,
        darkModeScheduleStart,
        darkModeScheduleEnd,
        monetColorEnabled,
        lastSync: new Date().toISOString(),
      };

      await saveUserSettings(currentUser, settings);
      await saveUserWebsites(currentUser, websites);

      updateSyncStatus({
        syncInProgress: false,
        lastSyncTime: new Date(),
        syncError: null,
        pendingChanges: 0,
      });

      setSyncMessage('✅ 数据已成功上传到云端');
      setTimeout(() => setSyncMessage(''), 3000);
    } catch (error) {
      setSyncMessage('❌ 上传失败: ' + (error instanceof Error ? error.message : '未知错误'));
      setTimeout(() => setSyncMessage(''), 5000);
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleDownloadFromCloud = async () => {
    if (!currentUser || !currentUser.email_confirmed_at || isManualSyncing) return;
    setIsManualSyncing(true);
    setSyncMessage('正在从云端下载数据...');

    try {
      const cloudSettings = await getUserSettings(currentUser);
      const cloudWebsites = await getUserWebsites(currentUser);

      if (cloudSettings) {
        setCardOpacity(cloudSettings.cardOpacity);
        setSearchBarOpacity(cloudSettings.searchBarOpacity);
        setParallaxEnabled(cloudSettings.parallaxEnabled);
        setWallpaperResolution(cloudSettings.wallpaperResolution);
        setCardColor(cloudSettings.cardColor);
        setSearchBarColor(cloudSettings.searchBarColor);
        setAutoSyncEnabled(cloudSettings.autoSyncEnabled);
        setAutoSyncInterval(cloudSettings.autoSyncInterval);
        setSearchInNewTab(cloudSettings.searchInNewTab ?? true);
        setAutoSortEnabled(cloudSettings.autoSortEnabled ?? false);
        setTimeComponentEnabled(cloudSettings.timeComponentEnabled ?? true);
        setShowFullDate(cloudSettings.showFullDate ?? true);
        setShowSeconds(cloudSettings.showSeconds ?? true);
        setShowWeekday(cloudSettings.showWeekday ?? true);
        setShowYear(cloudSettings.showYear ?? true);
        setShowMonth(cloudSettings.showMonth ?? true);
        setShowDay(cloudSettings.showDay ?? true);
        setSearchBarBorderRadius(cloudSettings.searchBarBorderRadius ?? 12);
        setDateDisplayMode(cloudSettings.dateDisplayMode ?? 'yearMonthDay');
        setAnimationStyle(cloudSettings.animationStyle ?? 'simple');
        setWorkCountdownEnabled(cloudSettings.workCountdownEnabled ?? false);
        setLunchTime(cloudSettings.lunchTime ?? '12:00');
        setOffWorkTime(cloudSettings.offWorkTime ?? '18:00');
        setAiIconDisplayMode(cloudSettings.aiIconDisplayMode ?? 'circular');
        if (cloudSettings.aiIconOrder && Array.isArray(cloudSettings.aiIconOrder)) {
          setAiIconOrder(cloudSettings.aiIconOrder);
        }
        setAtmosphereMode(cloudSettings.atmosphereMode ?? 'auto');
        setAtmosphereParticleCount(cloudSettings.atmosphereParticleCount ?? 60);
        setAtmosphereWindEnabled(cloudSettings.atmosphereWindEnabled ?? true);
        setDarkOverlayEnabled(cloudSettings.darkOverlayEnabled ?? false);
        setDarkOverlayMode(cloudSettings.darkOverlayMode ?? 'smart');
        setDarkModePreference(cloudSettings.darkModePreference ?? 'system');
        setDarkModeScheduleStart(cloudSettings.darkModeScheduleStart ?? '22:00');
        setDarkModeScheduleEnd(cloudSettings.darkModeScheduleEnd ?? '06:00');
        setMonetColorEnabled(cloudSettings.monetColorEnabled ?? false);

        localStorage.setItem('theme', cloudSettings.theme || 'light');
      }

      if (cloudWebsites) {
        setWebsites(cloudWebsites);
      }

      updateSyncStatus({
        syncInProgress: false,
        lastSyncTime: new Date(),
        syncError: null,
        pendingChanges: 0,
      });

      setSyncMessage('✅ 数据已成功从云端下载');
      setTimeout(() => setSyncMessage(''), 3000);
    } catch (error) {
      setSyncMessage('❌ 下载失败: ' + (error instanceof Error ? error.message : '未知错误'));
      setTimeout(() => setSyncMessage(''), 5000);
    } finally {
      setIsManualSyncing(false);
    }
  };

  const activeTabInfo = useMemo(
    () => ALL_SETTINGS_TABS.find((t) => t.id === activeTab) || ALL_SETTINGS_TABS[0],
    [activeTab]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return SETTINGS_SEARCH_INDEX.filter((entry) => {
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.tabLabel.toLowerCase().includes(q) ||
        entry.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [searchQuery]);

  const userInitial = (displayName || currentUser?.email || 'T').trim().charAt(0).toUpperCase();

  const renderActivePanel = () => {
    switch (activeTab) {
      case 'account':
        return (
          <AccountSyncPanel
            onClose={handleClose}
            onOpenSecurityModal={() => setShowAccountSecurityModal(true)}
            isManualSyncing={isManualSyncing}
            syncMessage={syncMessage}
            onUploadToCloud={handleUploadToCloud}
            onDownloadFromCloud={handleDownloadFromCloud}
            highlightedSettingId={highlightedSettingId}
          />
        );
      case 'appearance':
        return <AppearancePanel highlightedSettingId={highlightedSettingId} />;
      case 'theme':
        return <ThemePanel highlightedSettingId={highlightedSettingId} />;
      case 'wallpaper':
        return (
          <WallpaperPanel
            lastBingResolution={lastBingResolution}
            customWallpaperInfo={customWallpaperInfo}
            uploadingWallpaper={uploadingWallpaper}
            isDragOver={isDragOver}
            isGlobalDragOver={isGlobalDragOver}
            wallpapers={wallpapers}
            syncMessage={syncMessage}
            onWallpaperUpload={handleWallpaperUpload}
            onWallpaperDrop={handleWallpaperDrop}
            onDragOver={handleDragOver}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onOpenGallery={() => setShowWallpaperGallery(true)}
            onPreviewWallpaper={handlePreviewWallpaper}
            onSelectWallpaper={handleSelectWallpaper}
            highlightedSettingId={highlightedSettingId}
          />
        );
      case 'general':
        return <GeneralInteractionPanel highlightedSettingId={highlightedSettingId} />;
      case 'searchEngine':
        return <SearchEnginePanel highlightedSettingId={highlightedSettingId} />;
      case 'time':
        return <TimePanel highlightedSettingId={highlightedSettingId} />;
      case 'data':
        return (
          <DataPrivacyPanel
            websitesCount={websites.length}
            isExporting={isExporting}
            isImporting={isImporting}
            isFixingIcons={isFixingIcons}
            fixIconsMessage={fixIconsMessage}
            fileInputRef={fileInputRef}
            onOpenAddCard={() => setShowAddCardModal(true)}
            onOpenUserStats={() => setShowUserStatsModal(true)}
            onOpenPrivacy={() => setShowPrivacySettings(true)}
            onExportData={exportData}
            onImportFileChange={importData}
            onFixIcons={handleFixIcons}
            highlightedSettingId={highlightedSettingId}
          />
        );
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[10000] flex items-center justify-center select-none ${
        isMobile ? 'p-0' : 'p-4 sm:p-6'
      }`}
    >
      {/* 背景遮罩 */}
      <motion.div
        className="absolute inset-0 z-0 acrylic-backdrop"
        onClick={handleClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: backdropTransition }}
        exit={{ opacity: 0, transition: modalExitTransition }}
      />

      {/* Win 11 Fluent 分栏设置主壳 */}
      <motion.div
        data-settings-modal
        data-acrylic-specular=""
        className={`acrylic-surface pointer-events-auto relative z-10 flex overflow-hidden select-none ${
          isMobile
            ? 'w-full h-full flex-col rounded-none'
            : 'w-full max-w-[1040px] h-[86vh] max-h-[820px] flex-row rounded-2xl'
        }`}
        initial={{ scale: 0.96, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0, transition: modalTransition }}
        exit={{ scale: 0.96, opacity: 0, y: 8, transition: modalExitTransition }}
      >
        {/* 全局拖拽文件上传壁纸遮罩 */}
        <AnimatePresence>
          {isGlobalDragOver && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.16, ease: EASE_FLUENT }}
              onDrop={handleWallpaperDrop}
              onDragOver={handleDragOver}
              className="absolute inset-0 z-40 acrylic-elevated flex flex-col items-center justify-center p-6 text-center border-2 border-dashed border-blue-500/80 rounded-[inherit]"
            >
              <div className="w-14 h-14 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-3">
                <UploadIcon className="w-7 h-7" />
              </div>
              <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                松开鼠标立即设为自定义壁纸
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                支持 JPG、PNG、WebP（≤ 10MB）或 MP4 视频（≤ 100MB）
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ======================== 桌面端：左侧分组导航轨 ======================== */}
        {!isMobile && (
          <aside className="w-[228px] flex-shrink-0 flex flex-col border-r border-slate-900/[0.07] dark:border-white/[0.08] bg-white/35 dark:bg-white/[0.02]">
            {/* 品牌标题区 */}
            <div className="h-[60px] px-4 flex items-center gap-3 border-b border-slate-900/[0.06] dark:border-white/[0.07] flex-shrink-0">
              <div className="w-8 h-8 rounded-lg bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 dark:border-blue-400/25 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
                <SlidersIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate">
                  系统设置
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
                  v{versionInfo.version} · {websites.length} 张卡片
                </p>
              </div>
            </div>

            {/* 分组导航 */}
            <LayoutGroup id="settings-sidebar-nav">
              <motion.nav
                layoutScroll
                className="flex-1 min-h-0 overflow-y-auto ws-scroll py-3 px-2.5 space-y-4"
              >
                {SETTINGS_NAV_GROUPS.map((group) => (
                  <div key={group.groupLabel} className="space-y-1">
                    <div className="px-2.5 pb-0.5 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                      {group.groupLabel}
                    </div>
                    {group.items.map((item) => {
                      const Icon = TAB_ICON_MAP[item.id];
                      const isActive = activeTab === item.id && !searchQuery.trim();
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-settings-tab={item.id}
                          onClick={() => handleSelectTab(item.id)}
                          className={`relative w-full h-9 pl-3.5 pr-3 rounded-lg flex items-center gap-2.5 text-[13px] transition-colors cursor-pointer ${
                            isActive
                              ? 'text-slate-900 dark:text-white font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white font-medium'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="settings-nav-pill"
                              transition={indicatorTransition}
                              className="absolute inset-0 rounded-lg bg-white/80 dark:bg-white/[0.11] shadow-sm border border-slate-900/[0.05] dark:border-white/[0.08] pointer-events-none"
                              aria-hidden="true"
                            />
                          )}
                          {isActive && (
                            <motion.span
                              layoutId="settings-nav-indicator"
                              transition={indicatorTransition}
                              className="ws-nav-indicator z-[1] pointer-events-none"
                              aria-hidden="true"
                            />
                          )}
                          <Icon
                            className={`relative z-[1] w-4 h-4 flex-shrink-0 ${
                              isActive
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          />
                          <span className="relative z-[1] truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </motion.nav>
            </LayoutGroup>

            {/* 底部账号概要卡 */}
            <div className="p-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.07] flex-shrink-0">
              <button
                type="button"
                onClick={() => handleSelectTab('account')}
                className="w-full p-2 rounded-xl flex items-center gap-2.5 text-left hover:bg-white/65 dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
              >
                {avatarUrl && currentUser ? (
                  <img
                    src={avatarUrl}
                    alt={displayName || '头像'}
                    className="w-7 h-7 rounded-lg object-cover border border-slate-900/10 dark:border-white/15 flex-shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 flex items-center justify-center text-xs font-semibold text-blue-600 dark:text-blue-400 flex-shrink-0">
                    {currentUser ? userInitial : <UserIcon className="w-3.5 h-3.5" />}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {currentUser ? displayName || '已登录用户' : '未登录'}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                    <span
                      className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                        !currentUser
                          ? 'bg-slate-400'
                          : syncStatus.syncInProgress
                            ? 'bg-blue-500'
                            : autoSyncEnabled
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                      }`}
                    />
                    <span>
                      {!currentUser
                        ? '本地保存'
                        : syncStatus.syncInProgress
                          ? '同步中'
                          : autoSyncEnabled
                            ? '自动云同步'
                            : '手动云同步'}
                    </span>
                  </div>
                </div>
              </button>
            </div>
          </aside>
        )}

        {/* ======================== 移动端：紧凑顶栏 + 横向分类 ======================== */}
        {isMobile && (
          <header className="flex-shrink-0 bg-white/35 dark:bg-white/[0.03] border-b border-slate-900/[0.07] dark:border-white/[0.08] pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="h-12 px-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
                  <SlidersIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate">
                    系统设置
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {activeTabInfo.label}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMobileSearchOpen((prev) => !prev);
                    if (!mobileSearchOpen) {
                      requestAnimationFrame(() => searchInputRef.current?.focus());
                    }
                  }}
                  className={`w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center ${
                    mobileSearchOpen
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                  aria-label="搜索设置"
                >
                  <SearchIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center text-slate-600 dark:text-slate-300"
                  aria-label="关闭设置"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {mobileSearchOpen && (
              <div className="px-3 pb-2.5">
                <div className="relative flex items-center">
                  <SearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索设置项..."
                    className="w-full h-8 pl-8 pr-8 rounded-lg acrylic-input text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                      aria-label="清除搜索"
                    >
                      <CloseIcon className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <LayoutGroup id="settings-mobile-nav">
              <motion.div
                layoutScroll
                className="border-t border-slate-900/[0.05] dark:border-white/[0.06] px-2.5 py-2 flex gap-1.5 overflow-x-auto scrollbar-hide"
              >
                {ALL_SETTINGS_TABS.map((tab) => {
                  const Icon = TAB_ICON_MAP[tab.id];
                  const isActive = activeTab === tab.id && !searchQuery.trim();
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-settings-tab={tab.id}
                      onClick={() => handleSelectTab(tab.id)}
                      className={`relative flex-shrink-0 h-7 px-2.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        isActive
                          ? 'text-white'
                          : 'acrylic-btn text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="settings-mobile-tab-pill"
                          transition={indicatorTransition}
                          className="absolute inset-0 rounded-full bg-blue-600 shadow-sm pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="relative z-[1] w-3.5 h-3.5" />
                      <span className="relative z-[1]">{tab.label}</span>
                    </button>
                  );
                })}
              </motion.div>
            </LayoutGroup>
          </header>
        )}

        {/* ======================== 右侧主视口 ======================== */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden relative">
          {/* 桌面端单行指令顶栏 */}
          {!isMobile && (
            <div className="h-[60px] px-6 flex items-center justify-between gap-4 border-b border-slate-900/[0.06] dark:border-white/[0.07] bg-white/20 dark:bg-white/[0.015] flex-shrink-0">
              <div className="min-w-0 flex-1">
                <h1 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {searchQuery.trim() ? `搜索设置` : activeTabInfo.label}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {searchQuery.trim()
                    ? `找到 ${searchResults.length} 个相关设置项`
                    : activeTabInfo.description}
                </p>
              </div>

              <div className="flex items-center gap-3 flex-shrink-0">
                <div className="relative w-[220px]">
                  <SearchIcon className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索设置... ( / )"
                    aria-label="搜索设置"
                    className="w-full h-8 pl-8 pr-7 rounded-lg acrylic-input text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      aria-label="清除搜索"
                    >
                      <CloseIcon className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="w-px h-5 bg-slate-900/10 dark:bg-white/10" />

                <button
                  type="button"
                  onClick={handleClose}
                  className="w-9 h-9 rounded-xl acrylic-btn flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="关闭 (Esc)"
                  aria-label="关闭设置"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* 主滚动容器（保留 id="settings-content-scroll-container" 用于性能测量） */}
          <div
            id="settings-content-scroll-container"
            ref={scrollContainerRef}
            className="flex-1 min-h-0 overflow-y-auto ws-scroll bg-transparent"
          >
            <div className="max-w-[700px] mx-auto px-4 sm:px-6 py-5 sm:py-6">
              {searchQuery.trim() ? (
                <div className="space-y-2.5">
                  {searchResults.length === 0 ? (
                    <div className="st-card rounded-xl py-12 px-6 text-center">
                      <SearchIcon className="w-8 h-8 text-slate-400 mx-auto mb-2.5 opacity-70" />
                      <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        未找到与“{searchQuery.trim()}”相关的设置
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        可以尝试搜索：透明度、壁纸、夜间模式、倒计时、同步、搜索引擎
                      </p>
                    </div>
                  ) : (
                    <div className="st-card rounded-xl divide-y divide-slate-900/[0.06] dark:divide-white/[0.07] overflow-hidden">
                      {searchResults.map((entry) => {
                        const Icon = TAB_ICON_MAP[entry.tabId];
                        return (
                          <button
                            key={entry.settingId}
                            type="button"
                            onClick={() => handleJumpToSearchResult(entry)}
                            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/60 dark:hover:bg-white/[0.05] transition-colors group cursor-pointer"
                          >
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <div className="w-7 h-7 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300 flex-shrink-0 mt-0.5">
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100">
                                    {entry.title}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-900/[0.055] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300">
                                    {entry.tabLabel}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                  {entry.description}
                                </p>
                              </div>
                            </div>
                            <ChevronRightIcon className="w-4 h-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 flex-shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.16, ease: EASE_FLUENT },
                    }}
                    exit={{
                      opacity: 0,
                      y: -4,
                      transition: { duration: 0.1, ease: EASE_EXIT },
                    }}
                  >
                    {renderActivePanel()}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </div>

          {/* 桌面端极简底部状态栏 */}
          {!isMobile && (
            <footer className="h-9 px-6 flex-shrink-0 flex items-center justify-between border-t border-slate-900/[0.06] dark:border-white/[0.07] bg-white/20 dark:bg-white/[0.015] text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-3.5 overflow-hidden">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <kbd className="ws-kbd">↑↓</kbd>切换分类
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <kbd className="ws-kbd">/</kbd>搜索
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <kbd className="ws-kbd">Esc</kbd>关闭
                </span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 tabular-nums">
                <span>配置实时生效</span>
                <span className="opacity-40">·</span>
                <span>更新于 {versionInfo.buildDate}</span>
              </div>
            </footer>
          )}
        </main>
      </motion.div>

      {/* 新增卡片模态框 */}
      <AnimatePresence>
        {showAddCardModal && (
          <CardEditModal
            key="settings-create-card"
            mode="create"
            id={`new-${Date.now()}`}
            name=""
            url=""
            favicon=""
            tags={[]}
            note=""
            onClose={() => setShowAddCardModal(false)}
            onSave={handleSaveNewCard}
          />
        )}
      </AnimatePresence>

      {/* 隐私设置面板 */}
      <PrivacySettings
        isOpen={showPrivacySettings}
        onClose={() => setShowPrivacySettings(false)}
      />

      {/* 账号与安全弹窗 */}
      <AccountSecurityModal
        isOpen={showAccountSecurityModal}
        onClose={() => setShowAccountSecurityModal(false)}
      />

      {/* 导入确认对话框 */}
      <ConfirmModal
        isOpen={showImportConfirm}
        onClose={() => {
          setShowImportConfirm(false);
          setPendingImportFile(null);
        }}
        onConfirm={confirmImportData}
        title="确认导入数据"
        message="⚠️ 导入数据前请注意：

• 导入会完全覆盖当前所有数据
• 包括所有网站卡片、透明度设置、主题等
• 建议先导出当前数据作为备份

确定要继续导入吗？"
        confirmText="确定导入"
        cancelText="取消"
        type="warning"
      />

      {/* 壁纸管理画廊 */}
      <AnimatePresence>
        {showWallpaperGallery && (
          <WallpaperGalleryModal
            key="settings-wallpaper-gallery"
            wallpapers={wallpapers}
            onClose={() => setShowWallpaperGallery(false)}
            onPreview={handlePreviewWallpaper}
            onSelect={handleSelectWallpaper}
            onDownload={handleDownloadWallpaper}
            onDelete={handleDeleteWallpaper}
          />
        )}
      </AnimatePresence>

      {/* 壁纸预览模态框 */}
      <AnimatePresence>
        {showPreviewModal && (
          <WallpaperPreviewModal
            key="settings-wallpaper-preview"
            loading={loadingPreview}
            previewWallpaper={previewWallpaper}
            onClose={() => {
              setShowPreviewModal(false);
              setPreviewWallpaper(null);
            }}
            onSelect={handleSelectWallpaper}
            onDownload={handleDownloadWallpaper}
          />
        )}
      </AnimatePresence>

      {/* 使用统计模态框 */}
      <AnimatePresence>
        {showUserStatsModal && (
          <UserStatsModal
            key="settings-user-stats"
            websites={websites}
            onClose={() => setShowUserStatsModal(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

const Settings = memo(SettingsComponent);
export default Settings;
