import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useMotionPresets } from '@/lib/motionPresets';
import { uploadFaviconToStorage } from '@/lib/supabaseFaviconUpload';
import {
  getAutoFaviconCandidates,
  getPrimaryAutoFaviconUrl,
  isAutoFaviconUrl,
  processFaviconUrl,
} from '@/lib/faviconUtils';
import { faviconCache } from '@/lib/faviconCache';

export interface CardEditModalProps {
  id: string;
  name: string;
  url: string;
  favicon: string;
  tags: string[];
  note?: string;
  mode?: 'create' | 'edit';
  onClose: () => void;
  onSave: (data: {
    id: string;
    name: string;
    url: string;
    favicon: string;
    tags: string[];
    note?: string;
  }) => void;
  onDelete?: (id: string) => void;
}

const KNOWN_SITE_NAMES: Record<string, string> = {
  github: 'GitHub',
  bilibili: 'Bilibili',
  youtube: 'YouTube',
  chatgpt: 'ChatGPT',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  notion: 'Notion',
  figma: 'Figma',
  zhihu: '知乎',
  baidu: '百度',
  google: 'Google',
  douban: '豆瓣',
  weibo: '微博',
  taobao: '淘宝',
  jd: '京东',
  qq: 'QQ',
  feishu: '飞书',
  yuque: '语雀',
  juejin: '稀土掘金',
  csdn: 'CSDN',
  v2ex: 'V2EX',
  vercel: 'Vercel',
  supabase: 'Supabase',
  claude: 'Claude',
  gemini: 'Gemini',
  kimi: 'Kimi',
  x: 'X',
  twitter: 'Twitter',
  reddit: 'Reddit',
  stackoverflow: 'Stack Overflow',
  xiaohongshu: '小红书',
};

function normalizeCardUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname;
    if (!host || (!host.includes('.') && host !== 'localhost')) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function getCleanDomain(normalizedUrl: string): string {
  try {
    return new URL(normalizedUrl).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function deriveDefaultName(normalizedUrl: string): string {
  const cleanHost = getCleanDomain(normalizedUrl);
  if (!cleanHost) return '网站';
  const parts = cleanHost.split('.');
  const mainPart = parts[0] === 'm' && parts.length > 2 ? parts[1] : parts[0];
  const lower = mainPart.toLowerCase();
  if (KNOWN_SITE_NAMES[lower]) {
    return KNOWN_SITE_NAMES[lower];
  }
  return mainPart.charAt(0).toUpperCase() + mainPart.slice(1);
}

/* =========================== 统一线性图标（1.6px 描边） =========================== */
const LinkIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

const SparklesIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9L12 3z" />
    <path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z" />
  </svg>
);

const PencilIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
  </svg>
);

const XIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
);

const UploadIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const RefreshIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
);

const PlusIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const TrashIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </svg>
);

const GlobeIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

export default function CardEditModal({
  id,
  name,
  url,
  favicon,
  tags,
  note,
  mode,
  onClose,
  onSave,
  onDelete,
}: CardEditModalProps) {
  const effectiveMode: 'create' | 'edit' = mode ?? (!url && !name && !onDelete ? 'create' : 'edit');
  const isCreate = effectiveMode === 'create';

  const initialIsCustomIcon = useMemo(
    () => !isCreate && Boolean(favicon) && !isAutoFaviconUrl(favicon),
    [isCreate, favicon]
  );

  const [urlInput, setUrlInput] = useState(url);
  const [debouncedUrl, setDebouncedUrl] = useState(url);
  const [nameInput, setNameInput] = useState(name);
  const [customFavicon, setCustomFavicon] = useState(initialIsCustomIcon ? favicon : '');
  const [isCustomIcon, setIsCustomIcon] = useState(initialIsCustomIcon);
  const [formTags, setFormTags] = useState<string[]>(tags || []);
  const [newTag, setNewTag] = useState('');
  const [noteInput, setNoteInput] = useState(note || '');

  const [isEditingIcon, setIsEditingIcon] = useState(false);
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // 多源自动图标预览状态
  const [autoCandidateIndex, setAutoCandidateIndex] = useState(0);
  const [resolvedAutoUrl, setResolvedAutoUrl] = useState('');
  const [iconLoading, setIconLoading] = useState(false);
  const [customImgFailed, setCustomImgFailed] = useState(false);

  const createUrlInputRef = useRef<HTMLInputElement>(null);
  const editUrlInputRef = useRef<HTMLInputElement>(null);
  const mouseDownOnBackdropRef = useRef(false);
  const { modalTransition, modalExitTransition, backdropTransition } = useMotionPresets();

  // 对 URL 输入做 350ms 防抖，避免打字中间态触发无效图标请求
  useEffect(() => {
    if (!urlInput.trim()) {
      setDebouncedUrl('');
      return;
    }
    if (urlInput === debouncedUrl) return;
    const timer = setTimeout(() => {
      setDebouncedUrl(urlInput);
    }, 350);
    return () => clearTimeout(timer);
  }, [urlInput, debouncedUrl]);

  const normalizedPreviewUrl = useMemo(() => normalizeCardUrl(urlInput), [urlInput]);
  const debouncedNormalizedUrl = useMemo(() => normalizeCardUrl(debouncedUrl), [debouncedUrl]);

  const previewDomain = useMemo(
    () => (normalizedPreviewUrl ? getCleanDomain(normalizedPreviewUrl) : ''),
    [normalizedPreviewUrl]
  );
  const derivedName = useMemo(
    () => (normalizedPreviewUrl ? deriveDefaultName(normalizedPreviewUrl) : ''),
    [normalizedPreviewUrl]
  );

  const autoCandidates = useMemo(() => {
    if (!debouncedNormalizedUrl) return ['/icon/favicon.png'];
    const cachedBlob = faviconCache.getCachedFavicon(debouncedNormalizedUrl);
    return getAutoFaviconCandidates(debouncedNormalizedUrl, cachedBlob);
  }, [debouncedNormalizedUrl]);

  // URL 或图标模式变动时，重置候选索引与加载态
  useEffect(() => {
    setAutoCandidateIndex(0);
    setResolvedAutoUrl('');
    setCustomImgFailed(false);

    if (isCustomIcon && customFavicon.trim()) {
      setIconLoading(!customFavicon.trim().startsWith('data:image'));
    } else if (debouncedNormalizedUrl) {
      setIconLoading(true);
    } else {
      setIconLoading(false);
    }
  }, [debouncedNormalizedUrl, isCustomIcon, customFavicon]);

  const previewFaviconSrc = useMemo(() => {
    if (isCustomIcon && customFavicon.trim()) {
      if (customImgFailed) return '/icon/favicon.png';
      const trimmed = customFavicon.trim();
      if (trimmed.startsWith('data:image')) return trimmed;
      return processFaviconUrl(trimmed, debouncedNormalizedUrl || urlInput, trimmed);
    }
    return autoCandidates[autoCandidateIndex] || '/icon/favicon.png';
  }, [
    isCustomIcon,
    customFavicon,
    customImgFailed,
    debouncedNormalizedUrl,
    urlInput,
    autoCandidates,
    autoCandidateIndex,
  ]);

  const handlePreviewLoad = () => {
    setIconLoading(false);
    if (
      !isCustomIcon &&
      previewFaviconSrc &&
      previewFaviconSrc !== '/icon/favicon.png' &&
      !previewFaviconSrc.startsWith('blob:')
    ) {
      setResolvedAutoUrl(previewFaviconSrc);
    }
  };

  const handlePreviewError = () => {
    if (!isCustomIcon) {
      if (autoCandidateIndex < autoCandidates.length - 1) {
        setAutoCandidateIndex((prev) => prev + 1);
        return;
      }
      setIconLoading(false);
      return;
    }
    setIconLoading(false);
    setCustomImgFailed(true);
  };

  // 自动聚焦输入框
  useEffect(() => {
    const timer = setTimeout(() => {
      if (isCreate) {
        createUrlInputRef.current?.focus();
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [isCreate]);

  useEffect(() => {
    if (isEditingUrl) {
      const timer = setTimeout(() => {
        editUrlInputRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [isEditingUrl]);

  const handleAddTag = useCallback(() => {
    const trimmed = newTag.trim();
    if (trimmed && formTags.length < 2 && !formTags.includes(trimmed)) {
      setFormTags((prev) => [...prev, trimmed]);
      setNewTag('');
    }
  }, [newTag, formTags]);

  const handleRemoveTag = useCallback((index: number) => {
    setFormTags((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      handleAddTag();
    }
  };

  const handleIconFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (typeof result === 'string') {
        setCustomFavicon(result);
        setIsCustomIcon(true);
        setCustomImgFailed(false);
        setIconLoading(false);
        setErrors((prev) => {
          const next = { ...prev };
          delete next.favicon;
          return next;
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleResetAutoIcon = () => {
    setDebouncedUrl(urlInput);
    setIsCustomIcon(false);
    setCustomFavicon('');
    setCustomImgFailed(false);
    setAutoCandidateIndex(0);
    setResolvedAutoUrl('');
    setIconLoading(Boolean(normalizeCardUrl(urlInput)));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.favicon;
      return next;
    });
  };

  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (saving) return;

      const normalized = normalizeCardUrl(urlInput);
      if (!normalized) {
        if (!isCreate) setIsEditingUrl(true);
        setErrors({ url: '请输入有效的网站地址（例如 https://github.com）' });
        return;
      }

      if (isCreate) {
        const autoUrl = resolvedAutoUrl || getPrimaryAutoFaviconUrl(normalized);
        onSave({
          id,
          name: deriveDefaultName(normalized),
          url: normalized,
          favicon: autoUrl,
          tags: [],
          note: '',
        });
        onClose();
        return;
      }

      const trimmedCustomFavicon = customFavicon.trim();
      if (isCustomIcon && trimmedCustomFavicon && !trimmedCustomFavicon.startsWith('data:image')) {
        const isValidCustomIcon =
          trimmedCustomFavicon.startsWith('/') || /^https?:\/\//i.test(trimmedCustomFavicon);
        if (!isValidCustomIcon) {
          setIsEditingIcon(true);
          setErrors({ favicon: '请输入有效的图标图片链接或上传本地图片' });
          return;
        }
      }

      try {
        setSaving(true);
        const finalName = nameInput.trim() || deriveDefaultName(normalized);
        const autoUrl = resolvedAutoUrl || getPrimaryAutoFaviconUrl(normalized);
        let finalFavicon =
          isCustomIcon && trimmedCustomFavicon ? trimmedCustomFavicon : autoUrl;

        const shouldUploadCustom =
          isCustomIcon && Boolean(trimmedCustomFavicon) && trimmedCustomFavicon !== favicon;

        if (shouldUploadCustom) {
          try {
            finalFavicon = await uploadFaviconToStorage(
              trimmedCustomFavicon,
              id || `card-${Date.now()}`
            );
          } catch {
            // 上传失败不阻断保存，保留用户选择的自定义图标
          }
        }

        const oldDomain = url ? getCleanDomain(normalizeCardUrl(url) || url) : '';
        const newDomain = getCleanDomain(normalized);
        const switchedBackToAuto = initialIsCustomIcon && !isCustomIcon;

        if (finalFavicon !== favicon || oldDomain !== newDomain || switchedBackToAuto) {
          if (oldDomain && oldDomain !== newDomain) {
            await faviconCache.clearDomainCache(oldDomain);
          }
          await faviconCache.clearDomainCache(normalized);
        }

        onSave({
          id,
          name: finalName,
          url: normalized,
          favicon: finalFavicon,
          tags: formTags,
          note: noteInput.trim(),
        });
        onClose();
      } catch {
        setErrors({ submit: '保存失败，请重试' });
      } finally {
        setSaving(false);
      }
    },
    [
      saving,
      urlInput,
      isCreate,
      resolvedAutoUrl,
      id,
      onSave,
      onClose,
      customFavicon,
      isCustomIcon,
      nameInput,
      favicon,
      url,
      initialIsCustomIcon,
      formTags,
      noteInput,
    ]
  );

  // ESC 关闭 / 编辑模式下 Ctrl+Enter 快速保存
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (!isCreate && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isCreate, handleSubmit]);

  const modalContent = (
    <motion.div
      className="fixed inset-0 z-[10020] flex items-center justify-center p-4 select-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: backdropTransition }}
      exit={{ opacity: 0, transition: modalExitTransition }}
    >
      {/* 柔光遮罩：仅在 mousedown 与 click 均落在遮罩自身时关闭，防止拖选误关闭 */}
      <div
        className="absolute inset-0 z-0 acrylic-backdrop"
        onMouseDown={(e) => {
          mouseDownOnBackdropRef.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (mouseDownOnBackdropRef.current && e.target === e.currentTarget) {
            onClose();
          }
          mouseDownOnBackdropRef.current = false;
        }}
        aria-hidden="true"
      />

      {/* Win 11 柔光玻璃弹窗主壳 */}
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={isCreate ? '添加卡片' : '编辑卡片'}
        data-acrylic-specular=""
        onClick={(e) => e.stopPropagation()}
        className={`acrylic-surface pointer-events-auto relative z-10 w-full rounded-2xl overflow-hidden flex flex-col text-slate-900 dark:text-slate-100 ${
          isCreate ? 'max-w-[440px]' : 'max-w-[480px]'
        }`}
        initial={{ scale: 0.96, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0, transition: modalTransition }}
        exit={{ scale: 0.96, opacity: 0, y: 8, transition: modalExitTransition }}
      >
        {/* ======================== 顶栏 ======================== */}
        <header className="h-[58px] px-5 flex items-center justify-between gap-3 border-b border-slate-900/[0.06] dark:border-white/[0.07] bg-white/30 dark:bg-white/[0.02] flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 dark:border-blue-400/25 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
              {isCreate ? <LinkIcon className="w-4 h-4" /> : <PencilIcon className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold leading-tight truncate">
                {isCreate ? '添加卡片' : '编辑卡片'}
              </h2>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {isCreate
                  ? '只需输入链接地址，名称与图标自动获取'
                  : '调整名称、标签与备注，或按需修改图标与链接'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer flex-shrink-0"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </header>

        {/* ======================== 表单主体 ======================== */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
          {isCreate ? (
            /* -------------------- 新增模式（只需填写链接） -------------------- */
            <div className="p-5">
              <div className="st-card rounded-xl p-4 space-y-3">
                <div className="space-y-1.5">
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                    <span>链接地址</span>
                    <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
                      支持自动补全 https://
                    </span>
                  </label>
                  <div className="relative flex items-center">
                    <LinkIcon className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 pointer-events-none" />
                    <input
                      ref={createUrlInputRef}
                      type="text"
                      value={urlInput}
                      onChange={(e) => {
                        setUrlInput(e.target.value);
                        if (errors.url) {
                          setErrors((prev) => {
                            const next = { ...prev };
                            delete next.url;
                            return next;
                          });
                        }
                      }}
                      placeholder="输入或粘贴网址，例如 github.com"
                      className="w-full h-10 pl-9 pr-8 rounded-xl acrylic-input font-mono text-[13px] text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                    />
                    {urlInput && (
                      <button
                        type="button"
                        onClick={() => setUrlInput('')}
                        aria-label="清空链接"
                        className="absolute right-2.5 w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                      >
                        <XIcon className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {errors.url && (
                    <p className="text-xs text-red-500 dark:text-red-400 pt-0.5">{errors.url}</p>
                  )}
                </div>

                {/* 实时多源自动识别预览条 */}
                <AnimatePresence initial={false}>
                  {normalizedPreviewUrl && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="overflow-hidden"
                    >
                      <div className="pt-1">
                        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/55 dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.08]">
                          <div className="relative w-9 h-9 rounded-lg bg-white/85 dark:bg-slate-800/80 border border-slate-900/[0.06] dark:border-white/[0.1] flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm">
                            {debouncedNormalizedUrl ? (
                              <img
                                key={previewFaviconSrc}
                                src={previewFaviconSrc}
                                alt={derivedName}
                                onLoad={handlePreviewLoad}
                                onError={handlePreviewError}
                                className={`w-6 h-6 object-contain transition-opacity duration-150 ${
                                  iconLoading ? 'opacity-0' : 'opacity-100'
                                }`}
                              />
                            ) : null}
                            {(iconLoading || !debouncedNormalizedUrl) && (
                              <span
                                className="absolute inset-0 flex items-center justify-center"
                                aria-hidden="true"
                              >
                                <span className="w-4 h-4 rounded-full border-2 border-blue-500/25 border-t-blue-500 animate-spin" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                              {derivedName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {previewDomain}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-blue-500/12 text-blue-600 dark:text-blue-300 border border-blue-500/15 flex-shrink-0">
                            <SparklesIcon className="w-3 h-3" />
                            {iconLoading ? '识别中' : '自动识别'}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          ) : (
            /* -------------------- 编辑模式（双层分区：图标链接层 + 基本信息层） -------------------- */
            <div className="p-5 space-y-4 max-h-[calc(85vh-124px)] overflow-y-auto ws-scroll">
              {/* 第一层：网站与图标 */}
              <section className="space-y-1.5">
                <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase px-1">
                  网站与图标
                </h3>
                <div className="st-card rounded-xl divide-y divide-slate-900/[0.06] dark:divide-white/[0.07] overflow-hidden">
                  {/* 行 1：卡片图标 */}
                  <div className="px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="relative w-10 h-10 rounded-xl bg-white/80 dark:bg-slate-800/75 border border-slate-900/[0.07] dark:border-white/[0.1] flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm">
                          <img
                            key={previewFaviconSrc}
                            src={previewFaviconSrc}
                            alt={nameInput || derivedName || '图标'}
                            onLoad={handlePreviewLoad}
                            onError={handlePreviewError}
                            className={`w-6 h-6 object-contain transition-opacity duration-150 ${
                              iconLoading ? 'opacity-0' : 'opacity-100'
                            }`}
                          />
                          {iconLoading && (
                            <span
                              className="absolute inset-0 flex items-center justify-center"
                              aria-hidden="true"
                            >
                              <span className="w-4 h-4 rounded-full border-2 border-blue-500/25 border-t-blue-500 animate-spin" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-medium leading-snug">卡片图标</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {isCustomIcon && customFavicon.trim()
                              ? customFavicon.trim().startsWith('data:image')
                                ? '已使用自定义上传图标'
                                : customImgFailed
                                  ? '自定义链接加载失败'
                                  : '已使用自定义图标链接'
                              : iconLoading
                                ? '正在自动获取图标...'
                                : '未自定义，默认自动获取'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsEditingIcon((v) => !v)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 acrylic-btn cursor-pointer flex-shrink-0"
                      >
                        {isEditingIcon ? '收起' : '修改'}
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {isEditingIcon && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.16, ease: 'easeOut' }}
                          className="overflow-hidden"
                        >
                          <div className="pt-3 mt-3 border-t border-slate-900/[0.06] dark:border-white/[0.07] space-y-2.5">
                            <div className="flex items-center gap-2">
                              <input
                                type="url"
                                value={
                                  customFavicon.startsWith('data:image') ? '' : customFavicon
                                }
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCustomFavicon(val);
                                  setIsCustomIcon(Boolean(val.trim()));
                                  setCustomImgFailed(false);
                                  if (errors.favicon) {
                                    setErrors((prev) => {
                                      const next = { ...prev };
                                      delete next.favicon;
                                      return next;
                                    });
                                  }
                                }}
                                placeholder={
                                  customFavicon.startsWith('data:image')
                                    ? '已上传本地图片，也可粘贴图标链接替换'
                                    : '粘贴自定义图标链接（留空自动获取）...'
                                }
                                className="flex-1 h-9 px-3 rounded-lg acrylic-input text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                              />
                              <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 acrylic-btn cursor-pointer flex-shrink-0">
                                <UploadIcon className="w-3.5 h-3.5" />
                                <span>上传图片</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={handleIconFileChange}
                                />
                              </label>
                            </div>

                            {isCustomIcon && customImgFailed && (
                              <p className="text-xs text-amber-600 dark:text-amber-400">
                                图标链接无法加载，请检查链接或恢复自动获取
                              </p>
                            )}

                            {isCustomIcon && customFavicon.trim() && (
                              <div className="flex items-center justify-between text-[11.5px]">
                                <span className="text-slate-500 dark:text-slate-400">
                                  不想手动维护？可一键恢复系统识别
                                </span>
                                <button
                                  type="button"
                                  onClick={handleResetAutoIcon}
                                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                                >
                                  <RefreshIcon className="w-3 h-3" />
                                  恢复自动获取
                                </button>
                              </div>
                            )}

                            {errors.favicon && (
                              <p className="text-xs text-red-500 dark:text-red-400">
                                {errors.favicon}
                              </p>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* 行 2：链接地址 */}
                  <div className="px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-xl bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300 flex-shrink-0">
                          <GlobeIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-medium leading-snug">链接地址</div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {urlInput.trim() || '未设置链接'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsEditingUrl((v) => !v)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 acrylic-btn cursor-pointer flex-shrink-0"
                      >
                        {isEditingUrl ? '完成' : '修改'}
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {isEditingUrl && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.16, ease: 'easeOut' }}
                          className="overflow-hidden"
                        >
                          <div className="pt-3 mt-3 border-t border-slate-900/[0.06] dark:border-white/[0.07] space-y-1.5">
                            <input
                              ref={editUrlInputRef}
                              type="text"
                              value={urlInput}
                              onChange={(e) => {
                                setUrlInput(e.target.value);
                                if (errors.url) {
                                  setErrors((prev) => {
                                    const next = { ...prev };
                                    delete next.url;
                                    return next;
                                  });
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setIsEditingUrl(false);
                                }
                              }}
                              placeholder="https://example.com"
                              className="w-full h-9 px-3 rounded-lg acrylic-input text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none"
                            />
                            {errors.url && (
                              <p className="text-xs text-red-500 dark:text-red-400">{errors.url}</p>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </section>

              {/* 第二层：基本信息（名称 / 标签 / 备注） */}
              <section className="space-y-1.5">
                <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase px-1">
                  基本信息
                </h3>
                <div className="st-card rounded-xl divide-y divide-slate-900/[0.06] dark:divide-white/[0.07] overflow-hidden">
                  {/* 卡片名称 */}
                  <div className="px-4 py-3 space-y-1.5">
                    <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                      <span>卡片名称</span>
                      <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
                        留空默认使用域名
                      </span>
                    </label>
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder={derivedName || '输入卡片名称'}
                      className="w-full h-9 px-3 rounded-lg acrylic-input text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* 标签（严格单行截断） */}
                  <div className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                      <span>标签</span>
                      <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500 tabular-nums">
                        {formTags.length} / 2
                      </span>
                    </div>

                    {formTags.length > 0 && (
                      <div className="flex flex-nowrap items-center gap-1.5 overflow-hidden">
                        {formTags.map((tag, index) => (
                          <span
                            key={`${tag}-${index}`}
                            title={tag}
                            className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium bg-blue-500/12 dark:bg-blue-400/18 text-blue-700 dark:text-blue-300 border border-blue-500/20 min-w-0 max-w-full"
                          >
                            <span className="truncate whitespace-nowrap">{tag}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveTag(index)}
                              aria-label={`移除标签 ${tag}`}
                              className="w-4 h-4 rounded-full flex items-center justify-center hover:bg-blue-500/20 transition-colors cursor-pointer flex-shrink-0"
                            >
                              <XIcon className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {formTags.length < 2 && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newTag}
                          onChange={(e) => setNewTag(e.target.value)}
                          onKeyDown={handleTagKeyDown}
                          maxLength={10}
                          placeholder="输入标签后按 Enter 添加..."
                          className="flex-1 h-8 px-3 rounded-lg acrylic-input text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddTag}
                          disabled={!newTag.trim() || formTags.includes(newTag.trim())}
                          aria-label="添加标签"
                          className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 acrylic-btn disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex-shrink-0"
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                          <span>添加</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 备注 */}
                  <div className="px-4 py-3 space-y-1.5">
                    <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                      <span>备注</span>
                      <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
                        选填
                      </span>
                    </label>
                    <textarea
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      rows={2}
                      placeholder="记录网站用途或账号提示..."
                      className="w-full px-3 py-2 rounded-lg acrylic-input text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none resize-none leading-relaxed"
                    />
                  </div>
                </div>
              </section>

              {errors.submit && (
                <p className="text-xs text-red-500 dark:text-red-400 text-center">
                  {errors.submit}
                </p>
              )}
            </div>
          )}

          {/* ======================== 底栏操作区 ======================== */}
          <footer className="px-5 py-3.5 border-t border-slate-900/[0.06] dark:border-white/[0.07] bg-white/30 dark:bg-white/[0.02] flex items-center justify-between gap-3 flex-shrink-0">
            {isCreate ? (
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Enter 快速添加
              </span>
            ) : onDelete ? (
              confirmingDelete ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-red-600 dark:text-red-400 font-medium mr-0.5">
                    确认删除？
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(id);
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer"
                  >
                    删除
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <TrashIcon className="w-3.5 h-3.5" />
                  <span>删除卡片</span>
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg text-[13px] font-medium text-slate-700 dark:text-slate-200 acrylic-btn cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-lg text-[13px] font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                {saving && (
                  <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                )}
                <span>{isCreate ? '添加卡片' : saving ? '保存中...' : '保存'}</span>
              </button>
            </div>
          </footer>
        </form>
      </motion.div>
    </motion.div>
  );

  if (typeof document === 'undefined') {
    return modalContent;
  }

  return createPortal(modalContent, document.body);
}
