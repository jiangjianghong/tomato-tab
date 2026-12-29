/**
 * 番茄专注舱本地统计辅助（按自然日自动归零今日数据，累计数据永久保留）
 */

export interface FocusStats {
  todayDate: string;
  todaySessions: number;
  todayMinutes: number;
  totalSessions: number;
  totalMinutes: number;
}

const FOCUS_STATS_KEY = 'tomato-focus-stats-v1';

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function createEmptyStats(): FocusStats {
  return {
    todayDate: getTodayDateString(),
    todaySessions: 0,
    todayMinutes: 0,
    totalSessions: 0,
    totalMinutes: 0,
  };
}

export function getFocusStats(): FocusStats {
  if (typeof window === 'undefined') {
    return createEmptyStats();
  }

  const today = getTodayDateString();
  try {
    const raw = window.localStorage.getItem(FOCUS_STATS_KEY);
    if (!raw) return createEmptyStats();
    const parsed = JSON.parse(raw) as Partial<FocusStats>;

    const totalSessions =
      typeof parsed.totalSessions === 'number' && Number.isFinite(parsed.totalSessions)
        ? Math.max(0, Math.floor(parsed.totalSessions))
        : 0;
    const totalMinutes =
      typeof parsed.totalMinutes === 'number' && Number.isFinite(parsed.totalMinutes)
        ? Math.max(0, Math.round(parsed.totalMinutes))
        : 0;

    if (parsed.todayDate !== today) {
      return {
        todayDate: today,
        todaySessions: 0,
        todayMinutes: 0,
        totalSessions,
        totalMinutes,
      };
    }

    return {
      todayDate: today,
      todaySessions:
        typeof parsed.todaySessions === 'number' && Number.isFinite(parsed.todaySessions)
          ? Math.max(0, Math.floor(parsed.todaySessions))
          : 0,
      todayMinutes:
        typeof parsed.todayMinutes === 'number' && Number.isFinite(parsed.todayMinutes)
          ? Math.max(0, Math.round(parsed.todayMinutes))
          : 0,
      totalSessions,
      totalMinutes,
    };
  } catch {
    return createEmptyStats();
  }
}

export function recordFocusSession(minutes: number): FocusStats {
  const safeMinutes = Math.max(1, Math.round(Number.isFinite(minutes) ? minutes : 0));
  const current = getFocusStats();
  const next: FocusStats = {
    todayDate: getTodayDateString(),
    todaySessions: current.todaySessions + 1,
    todayMinutes: current.todayMinutes + safeMinutes,
    totalSessions: current.totalSessions + 1,
    totalMinutes: current.totalMinutes + safeMinutes,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FOCUS_STATS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  return next;
}
