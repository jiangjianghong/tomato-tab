import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { SearchEngine, validateUrlTemplate } from '@/types/searchEngine';
import { useSearchEngine } from '@/contexts/SearchEngineContext';
import { SearchEngineIcon } from '@/components/SearchEngineIcon';
import { useMotionPresets } from '@/lib/motionPresets';

interface Props {
  engine: SearchEngine | null;
  onClose: () => void;
}

export function EngineEditModal({ engine, onClose }: Props) {
  const { addCustomEngine, updateCustomEngine } = useSearchEngine();
  const [name, setName] = useState(engine?.name || '');
  const [urlTemplate, setUrlTemplate] = useState(engine?.urlTemplate || '');
  const [touched, setTouched] = useState(false);
  const { modalTransition, modalExitTransition, backdropTransition } = useMotionPresets();

  const nameError = useMemo(() => {
    if (!touched && !engine) return '';
    const trimmed = name.trim();
    if (trimmed.length === 0) return '名称不能为空';
    if (trimmed.length > 20) return '名称不能超过 20 字符';
    return '';
  }, [name, touched, engine]);

  const urlError = useMemo(() => {
    if (!touched && !engine) return '';
    if (!urlTemplate.trim()) return 'URL 不能为空';
    const v = validateUrlTemplate(urlTemplate.trim());
    return v.ok ? '' : v.reason;
  }, [urlTemplate, touched, engine]);

  const previewEngine: SearchEngine = useMemo(() => {
    const trimmedUrl = urlTemplate.trim();
    let host: string | undefined;
    if (!urlError && trimmedUrl) {
      try {
        host = new URL(trimmedUrl.replace('{query}', 'test')).hostname;
      } catch {
        host = undefined;
      }
    }
    return {
      id: engine?.id || 'preview',
      name: name.trim() || '预览',
      urlTemplate: trimmedUrl || 'https://example.com/?q={query}',
      iconType: urlError || !trimmedUrl ? 'fallback' : 'favicon',
      iconValue: host,
      isBuiltin: false,
      enabled: true,
    };
  }, [name, urlTemplate, urlError, engine]);

  const handleSubmit = () => {
    setTouched(true);
    if (nameError || urlError) return;
    const trimmedName = name.trim();
    const trimmedUrl = urlTemplate.trim();
    if (engine) {
      updateCustomEngine(engine.id, { name: trimmedName, urlTemplate: trimmedUrl });
      toast.success(`已更新 ${trimmedName}`);
    } else {
      addCustomEngine({ name: trimmedName, urlTemplate: trimmedUrl });
      toast.success(`已添加 ${trimmedName}`);
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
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
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: modalTransition }}
        exit={{ opacity: 0, scale: 0.96, y: 8, transition: modalExitTransition }}
        data-acrylic-specular=""
        className="relative z-10 acrylic-surface rounded-2xl p-6 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">
          {engine ? '编辑搜索引擎' : '添加搜索引擎'}
        </h3>

        {/* 预览 */}
        <div className="flex items-center gap-3 p-3 acrylic-subpanel rounded-xl mb-4">
          <SearchEngineIcon engine={previewEngine} size={24} />
          <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{previewEngine.name}</span>
        </div>

        {/* 名称 */}
        <div className="mb-3">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">名称</label>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setTouched(true);
            }}
            placeholder="例如:GitHub"
            className="w-full px-3 py-2 acrylic-input rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 text-sm outline-none"
            maxLength={20}
            autoFocus
          />
          {nameError && <p className="text-xs text-red-500 dark:text-red-400 mt-1">{nameError}</p>}
        </div>

        {/* URL */}
        <div className="mb-4">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            搜索 URL(用 {'{query}'} 占位)
          </label>
          <input
            type="text"
            value={urlTemplate}
            onChange={(e) => {
              setUrlTemplate(e.target.value);
              setTouched(true);
            }}
            placeholder="https://example.com/search?q={query}"
            className="w-full px-3 py-2 acrylic-input rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 text-sm font-mono outline-none"
          />
          {urlError && <p className="text-xs text-red-500 dark:text-red-400 mt-1">{urlError}</p>}
        </div>

        {/* 按钮 */}
        <div className="flex gap-2 justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg acrylic-btn text-slate-700 dark:text-slate-200"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={!!nameError || !!urlError || !name.trim() || !urlTemplate.trim()}
            className="px-4 py-2 text-sm bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white shadow-sm transition-all"
          >
            {engine ? '保存' : '添加'}
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
