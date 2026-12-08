import { toast } from 'sonner';

/**
 * 获取北京时间 (Asia/Shanghai) 日期字符串 YYYY-MM-DD，
 * 与服务端 aggregate_daily_stats 口径保持严格一致。
 */
export function getBeijingDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(date);
}

/** 格式化整数（带千分位） */
export function formatInt(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('zh-CN');
}

/** 格式化百分比（固定小数位） */
export function formatPercent(ratio: number, digits = 1): string {
  if (!Number.isFinite(ratio)) return '0.0%';
  return `${(ratio * 100).toFixed(digits)}%`;
}

/** 格式化短日期 MM/DD（用于趋势图横轴） */
export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${Number(parts[1])}/${Number(parts[2])}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 格式化标准 ISO 日期 YYYY-MM-DD */
export function formatIsoDate(isoString: string | null | undefined): string {
  if (!isoString) return '–';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(d);
}

/** 格式化标准日期时间 YYYY-MM-DD HH:mm:ss */
export function formatIsoDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '–';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const datePart = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(d);
  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(d);
  return `${datePart} ${timePart}`;
}

/** 格式化时间戳 HH:mm:ss */
export function formatClockTime(date: Date | null): string {
  if (!date) return '–';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

/** 格式化字节大小 */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const scaled = bytes / Math.pow(1024, idx);
  return `${idx === 0 ? Math.round(scaled) : scaled.toFixed(2)} ${units[idx]}`;
}

/** 提取用户头像首字符 */
export function getUserInitials(displayName: string | null | undefined, email: string | null | undefined): string {
  const cleanName = (displayName || '').trim();
  if (cleanName.length > 0) {
    return cleanName.slice(0, 1).toUpperCase();
  }
  const cleanEmail = (email || '').trim();
  if (cleanEmail.length > 0) {
    return cleanEmail.slice(0, 1).toUpperCase();
  }
  return '?';
}

/**
 * 确定性的个人身份色索引（0..5，对应 admin.css 中的明/暗双主题色板），
 * 彼此色相间隔 >= 60 度，不含禁用紫/陶土色，保证 >= 5:1 文字对比度。
 */
export function getAvatarToneIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 6;
}

/** 截断 UUID 用于展示 */
export function truncateId(id: string | null | undefined, len = 8): string {
  if (!id) return '–';
  if (id.length <= len) return id;
  return `${id.slice(0, len)}…`;
}

/** 复制到剪贴板并给出轻量反馈 */
export async function copyToClipboard(text: string, label = '内容'): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`已复制${label}`);
    return true;
  } catch {
    toast.error('复制失败，请手动选中复制');
    return false;
  }
}

/** 安全提取错误文案，避免使用 any */
export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return '请求失败，请稍后重试';
}
