import { useState } from 'react';
import { toast } from 'sonner';
import { useSearchEngine } from '@/contexts/SearchEngineContext';
import { SearchEngineIcon } from '@/components/SearchEngineIcon';
import { SearchEngine } from '@/types/searchEngine';
import { EngineEditModal } from './EngineEditModal';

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
      {/* 内置引擎 */}
      <div>
        <h4 className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-2.5 select-none">内置引擎</h4>
        <div className="space-y-2">
          {builtins.map((engine) => (
            <EngineRow
              key={engine.id}
              engine={engine}
              onToggle={() => handleToggle(engine.id)}
            />
          ))}
        </div>
      </div>

      {/* 自定义引擎 */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h4 className="text-sm font-medium text-slate-800 dark:text-slate-200 select-none">自定义引擎</h4>
          <button
            onClick={() => setIsAdding(true)}
            className="px-3 py-1 text-xs bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 rounded-lg text-white shadow-sm transition-all select-none"
          >
            <i className="fa-solid fa-plus mr-1"></i>添加
          </button>
        </div>
        {customs.length === 0 ? (
          <div className="text-xs text-slate-600 dark:text-slate-300 italic py-4 text-center acrylic-subpanel rounded-xl select-none">
            还没有自定义引擎,点 + 添加
          </div>
        ) : (
          <div className="space-y-2">
            {customs.map((engine) => (
              <EngineRow
                key={engine.id}
                engine={engine}
                onToggle={() => handleToggle(engine.id)}
                onEdit={() => setEditingEngine(engine)}
                onDelete={() => handleDelete(engine)}
              />
            ))}
          </div>
        )}
      </div>

      {/* 添加/编辑模态 */}
      {(isAdding || editingEngine) && (
        <EngineEditModal
          engine={editingEngine}
          onClose={() => {
            setIsAdding(false);
            setEditingEngine(null);
          }}
        />
      )}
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
    <div className="flex items-center gap-3 p-2.5 acrylic-subpanel hover:bg-white/75 dark:hover:bg-white/[0.11] rounded-xl transition-colors select-none">
      <SearchEngineIcon engine={engine} size={20} />
      <span className="flex-1 text-sm text-slate-900 dark:text-slate-100 select-none">{engine.name}</span>
      {!engine.isBuiltin && onEdit && (
        <button
          onClick={onEdit}
          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 hover:bg-white/50 dark:hover:bg-white/10 transition-colors"
          title="编辑"
        >
          <i className="fa-solid fa-pencil text-xs"></i>
        </button>
      )}
      {!engine.isBuiltin && onDelete && (
        <button
          onClick={onDelete}
          className="p-1.5 rounded-lg text-slate-500 hover:text-red-500 dark:text-slate-400 dark:hover:text-red-400 hover:bg-white/50 dark:hover:bg-white/10 transition-colors"
          title="删除"
        >
          <i className="fa-solid fa-trash text-xs"></i>
        </button>
      )}
      <button
        onClick={onToggle}
        className={`relative inline-flex h-7 w-12 items-center rounded-full transition-all duration-300 hover:scale-105 ${
          engine.enabled
            ? 'bg-gradient-to-r from-blue-500 to-blue-600 shadow-md shadow-blue-500/30'
            : 'bg-gradient-to-r from-gray-400 to-gray-500 dark:from-gray-600 dark:to-gray-700 shadow-lg shadow-gray-300/50 dark:shadow-gray-900/50'
        }`}
        title={engine.enabled ? '已启用' : '已禁用'}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white dark:bg-gray-200 transition-all duration-300 shadow-md ${
            engine.enabled
              ? 'translate-x-6 shadow-blue-200'
              : 'translate-x-1 shadow-gray-200 dark:shadow-gray-600'
          }`}
        />
      </button>
    </div>
  );
}
