import { SearchEngineManager } from '@/components/SearchEngineManager';

interface SearchEnginePanelProps {
  highlightedSettingId?: string | null;
}

export default function SearchEnginePanel({ highlightedSettingId }: SearchEnginePanelProps) {
  return (
    <div
      data-setting-id="searchEngineManager"
      className={highlightedSettingId === 'searchEngineManager' ? 'rounded-xl st-row-highlight p-1' : ''}
    >
      <SearchEngineManager />
    </div>
  );
}
