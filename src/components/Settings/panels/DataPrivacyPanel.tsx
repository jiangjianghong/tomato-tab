import type React from 'react';
import versionInfo from '@/version.json';
import { SettingsGroup, SettingsRow, StatusBanner } from '../SettingsControls';
import {
  BarChartIcon,
  BookOpenIcon,
  DatabaseIcon,
  DownloadIcon,
  ExternalLinkIcon,
  InfoIcon,
  LayersIcon,
  PlusIcon,
  RefreshIcon,
  ShieldIcon,
  UploadIcon,
  WrenchIcon,
} from '../SettingsIcons';

interface DataPrivacyPanelProps {
  websitesCount: number;
  isExporting: boolean;
  isImporting: boolean;
  isFixingIcons: boolean;
  fixIconsMessage: string;
  fileInputRef: React.RefObject<HTMLInputElement>;
  onOpenAddCard: () => void;
  onOpenUserStats: () => void;
  onOpenPrivacy: () => void;
  onExportData: () => void;
  onImportFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onFixIcons: () => void;
  highlightedSettingId?: string | null;
}

export default function DataPrivacyPanel({
  websitesCount,
  isExporting,
  isImporting,
  isFixingIcons,
  fixIconsMessage,
  fileInputRef,
  onOpenAddCard,
  onOpenUserStats,
  onOpenPrivacy,
  onExportData,
  onImportFileChange,
  onFixIcons,
  highlightedSettingId,
}: DataPrivacyPanelProps) {
  return (
    <div className="space-y-6">
      {/* 概览 Bento 卡片组 */}
      <section
        data-setting-id="cardsQuickAction"
        className={`space-y-2 ${
          highlightedSettingId === 'cardsQuickAction' ? 'rounded-xl st-row-highlight p-1' : ''
        }`}
      >
        <div className="px-1">
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase select-none">
            快捷概览
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* 卡片收藏 */}
          <div className="st-card rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  网站卡片
                </div>
                <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {websitesCount}
                </div>
              </div>
              <div className="w-8 h-8 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300">
                <LayersIcon className="w-4 h-4" />
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAddCard}
              className="w-full h-8 px-3 rounded-lg acrylic-btn text-xs font-medium text-blue-600 dark:text-blue-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>添加新卡片</span>
            </button>
          </div>

          {/* 使用统计 */}
          <div className="st-card rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  使用统计
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  访问与搜索洞察
                </div>
              </div>
              <div className="w-8 h-8 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300">
                <BarChartIcon className="w-4 h-4" />
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenUserStats}
              className="w-full h-8 px-3 rounded-lg acrylic-btn text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>查看统计报告</span>
            </button>
          </div>

          {/* 隐私控制 */}
          <div className="st-card rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  隐私保护
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  存储与记录清理
                </div>
              </div>
              <div className="w-8 h-8 rounded-lg bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/[0.05] dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300">
                <ShieldIcon className="w-4 h-4" />
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="w-full h-8 px-3 rounded-lg acrylic-btn text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>隐私设置</span>
            </button>
          </div>
        </div>
      </section>

      {/* 数据备份与恢复 */}
      <SettingsGroup title="数据备份与恢复">
        <SettingsRow
          settingId="dataBackup"
          highlighted={highlightedSettingId === 'dataBackup'}
          icon={<DatabaseIcon className="w-4 h-4" />}
          title="JSON 导入与导出"
          description="导入备份文件将覆盖当前全部卡片、透明度与主题配置，操作前建议先导出备份"
          vertical
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onExportData}
              disabled={isExporting}
              className="h-9 px-4 rounded-xl acrylic-btn inline-flex items-center justify-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isExporting ? (
                <>
                  <RefreshIcon className="w-3.5 h-3.5 animate-spin" />
                  <span>正在导出...</span>
                </>
              ) : (
                <>
                  <DownloadIcon className="w-3.5 h-3.5" />
                  <span>导出完整备份</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="h-9 px-4 rounded-xl acrylic-btn inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isImporting ? (
                <>
                  <RefreshIcon className="w-3.5 h-3.5 animate-spin" />
                  <span>正在导入...</span>
                </>
              ) : (
                <>
                  <UploadIcon className="w-3.5 h-3.5" />
                  <span>从备份恢复</span>
                </>
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={onImportFileChange}
              className="hidden"
            />
          </div>
        </SettingsRow>
      </SettingsGroup>

      {/* 帮助与维护 */}
      <SettingsGroup title="帮助与维护">
        <SettingsRow
          settingId="privacyHelp"
          highlighted={highlightedSettingId === 'privacyHelp'}
          icon={<BookOpenIcon className="w-4 h-4" />}
          title="使用教程"
          description="查看快捷键说明、工作空间接入与个性化技巧"
        >
          <a
            href="/help/"
            target="_blank"
            rel="noopener noreferrer"
            className="h-8 px-3 rounded-lg acrylic-btn text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 no-underline"
          >
            <span>打开指南</span>
            <ExternalLinkIcon className="w-3.5 h-3.5 opacity-75" />
          </a>
        </SettingsRow>

        <SettingsRow
          icon={<WrenchIcon className="w-4 h-4" />}
          title="修复图标缓存"
          description="若卡片图标缺失或显示异常，可清空本地图标缓存并刷新重新拉取"
        >
          <button
            type="button"
            onClick={onFixIcons}
            disabled={isFixingIcons}
            className="h-8 px-3 rounded-lg acrylic-btn text-xs font-medium text-blue-600 dark:text-blue-400 inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <RefreshIcon className={`w-3.5 h-3.5 ${isFixingIcons ? 'animate-spin' : ''}`} />
            <span>{isFixingIcons ? '修复中...' : '一键修复'}</span>
          </button>
        </SettingsRow>

        {fixIconsMessage && (
          <div className="px-4 py-3">
            <StatusBanner
              message={fixIconsMessage}
              loading={
                isFixingIcons &&
                !fixIconsMessage.includes('✅') &&
                !fixIconsMessage.includes('❌')
              }
            />
          </div>
        )}

        <SettingsRow
          icon={<InfoIcon className="w-4 h-4" />}
          title="版本信息"
          description="Tomato Tab · Win 11 Soft Frosted Glass"
        >
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            v{versionInfo.version} · {versionInfo.buildDate}
          </span>
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
