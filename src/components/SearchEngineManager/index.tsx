import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { useSearchEngine } from '@/contexts/SearchEngineContext';
import { SearchEngineIcon } from '@/components/SearchEngineIcon';
import { SearchEngine } from '@/types/searchEngine';
import { EngineEditModal } from './EngineEditModal';
import { FluentToggle, SettingsGroup } from '@/components/Settings/SettingsControls';
import { PencilIcon, PlusIcon, TrashIcon } from '@/components/Settings/SettingsIcons';

export function SearchEngineManager() {
  const { engines, toggleEngineEnabled, deleteCustomEngine } = useSearchEngine();
  const [editingEngine, setEditingEngine] = useState<SearchEngine | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const builtins = engines.filter((e) => e.isBuiltin);
  const customs = engines.filter((e) => !e.isBuiltin);

  const handleToggle = (id: string) => {
    const ok = toggleEngineEnabled(id);
    if (!ok) {
      toast.error('至少保留一个搜索引擎');
    }
  };

  const handleDelete = (engine: SearchEngine) => {
    if (window.confirm(`确认删除"${engine.name}"?`)) {
      deleteCustomEngine(engine.id);
      toast.success(`已删除 ${engine.name}`);
    }
  };

  return (
    <div className="space-y-5 select-none">
      <SettingsGroup title="内置搜索引擎" description="启用或停用搜索栏默认提供的搜索引擎">
        {builtins.map((engine) => (
          <EngineRow
            key={engine.id}
            engine={engine}
            onToggle={() => handleToggle(engine.id)}
          />
        ))}
      </SettingsGroup>

      <SettingsGroup
        title="自定义搜索引擎"
        description="使用 {query} 作为关键词占位符添加任意站内搜索"
        action={
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            className="h-7 px-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-xs font-medium inline-flex items-center gap-1 transition-opacity cursor-pointer"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>添加引擎</span>
          </button>
        }
      >
        {customs.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            还没有自定义引擎，点击右上角「添加引擎」创建
          </div>
        ) : (
          customs.map((engine) => (
            <EngineRow
              key={engine.id}
              engine={engine}
              onToggle={() => handleToggle(engine.id)}
              onEdit={() => setEditingEngine(engine)}
              onDelete={() => handleDelete(engine)}
            />
          ))
        )}
      </SettingsGroup>

      <AnimatePresence>
        {(isAdding || editingEngine) && (
          <EngineEditModal
            key={editingEngine ? `edit-${editingEngine.id}` : 'add-engine'}
            engine={editingEngine}
            onClose={() => {
              setIsAdding(false);
              setEditingEngine(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

interface EngineRowProps {
  engine: SearchEngine;
  onToggle: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function EngineRow({ engine, onToggle, onEdit, onDelete }: EngineRowProps) {
  return (
    <div className="px-4 py-3 flex items-center gap-3 hover:bg-white/45 dark:hover:bg-white/[0.035] transition-colors select-none">
      <div className="w-7 h-7 rounded-lg bg-white/80 dark:bg-white/[0.08] border border-slate-900/[0.06] dark:border-white/[0.1] flex items-center justify-center flex-shrink-0">
        <SearchEngineIcon engine={engine} size={18} />
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
          {engine.name}
        </div>
        {!engine.isBuiltin && (
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {engine.urlTemplate}
          </div>
        )}
      </div>

      {!engine.isBuiltin && onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="w-7 h-7 rounded-lg text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/10 inline-flex items-center justify-center transition-colors cursor-pointer"
          title="编辑"
          aria-label={`编辑 ${engine.name}`}
        >
          <PencilIcon className="w-3.5 h-3.5" />
        </button>
      )}
      {!engine.isBuiltin && onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="w-7 h-7 rounded-lg text-slate-500 hover:text-red-500 dark:text-slate-400 dark:hover:text-red-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/10 inline-flex items-center justify-center transition-colors cursor-pointer"
          title="删除"
          aria-label={`删除 ${engine.name}`}
        >
          <TrashIcon className="w-3.5 h-3.5" />
        </button>
      )}

      <FluentToggle
        checked={engine.enabled}
        onChange={() => onToggle()}
        ariaLabel={`切换 ${engine.name}`}
      />
    </div>
  );
}
