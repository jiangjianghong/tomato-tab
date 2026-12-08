export type AdminTabId =
  | 'dashboard'
  | 'users'
  | 'analytics'
  | 'realtime'
  | 'content'
  | 'logs'
  | 'system';

export type AdminTheme = 'light' | 'dark';

export interface AdminNavItem {
  id: AdminTabId;
  label: string;
  group: 'overview' | 'operations' | 'infrastructure';
  description: string;
  shortcut?: string;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    id: 'dashboard',
    label: '运营概览',
    group: 'overview',
    description: '用户总量、今日活跃与近 30 日增长趋势',
    shortcut: 'G D',
  },
  {
    id: 'analytics',
    label: '行为分析',
    group: 'overview',
    description: '24 小时活跃节律、热门搜索词与角色分布',
    shortcut: 'G A',
  },
  {
    id: 'realtime',
    label: '实时在线',
    group: 'overview',
    description: '当前 5 分钟在线与近 1 小时活跃成员',
    shortcut: 'G R',
  },
  {
    id: 'users',
    label: '用户管理',
    group: 'operations',
    description: '检索注册用户、查看使用详情与状态管控',
    shortcut: 'G U',
  },
  {
    id: 'content',
    label: '公告管理',
    group: 'operations',
    description: '发布系统公告、预览横幅与管理用户回复',
    shortcut: 'G C',
  },
  {
    id: 'logs',
    label: '审计日志',
    group: 'infrastructure',
    description: '追溯所有管理员敏感变更记录',
    shortcut: 'G L',
  },
  {
    id: 'system',
    label: '系统监控',
    group: 'infrastructure',
    description: 'Supabase 服务健康延迟、存储桶与环境信息',
    shortcut: 'G S',
  },
];

export const ADMIN_NAV_GROUPS: Array<{ id: AdminNavItem['group']; label: string }> = [
  { id: 'overview', label: '数据洞察' },
  { id: 'operations', label: '运营管理' },
  { id: 'infrastructure', label: '系统与审计' },
];
