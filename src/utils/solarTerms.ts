/**
 * 节气日期判断工具
 * 覆盖全年四季：
 * - 春季 (spring): 立春后 2月5日 ~ 立夏前 5月4日 → 樱花 (cherry)
 * - 夏季 (summer): 立夏 5月5日 ~ 立秋前 8月6日 → 萤火虫 (firefly)
 * - 秋季 (autumn): 立秋 8月7日 ~ 立冬前 11月6日 → 落叶 (leaf)
 * - 冬季 (winter): 立冬 11月7日 ~ 次年立春 2月4日 → 雪花 (snow)
 */

export type SolarSeason = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonAtmosphereKind = 'cherry' | 'firefly' | 'leaf' | 'snow';

export interface SeasonInfo {
  season: SolarSeason;
  seasonName: string;
  atmosphere: SeasonAtmosphereKind;
  atmosphereName: string;
}

const SEASON_META: Record<SolarSeason, SeasonInfo> = {
  spring: {
    season: 'spring',
    seasonName: '春季',
    atmosphere: 'cherry',
    atmosphereName: '樱花',
  },
  summer: {
    season: 'summer',
    seasonName: '夏季',
    atmosphere: 'firefly',
    atmosphereName: '萤火',
  },
  autumn: {
    season: 'autumn',
    seasonName: '秋季',
    atmosphere: 'leaf',
    atmosphereName: '落叶',
  },
  winter: {
    season: 'winter',
    seasonName: '冬季',
    atmosphere: 'snow',
    atmosphereName: '雪花',
  },
};

// 缓存结构
interface WinterSeasonCache {
  date: string; // 格式: YYYY-MM-DD
  isWinter: boolean;
}

interface AutumnSeasonCache {
  date: string;
  isAutumn: boolean;
}

interface SpringSeasonCache {
  date: string;
  isSpring: boolean;
}

interface SummerSeasonCache {
  date: string;
  isSummer: boolean;
}

interface CurrentSeasonCache {
  date: string;
  season: SolarSeason;
}

let winterSeasonCache: WinterSeasonCache | null = null;
let autumnSeasonCache: AutumnSeasonCache | null = null;
let springSeasonCache: SpringSeasonCache | null = null;
let summerSeasonCache: SummerSeasonCache | null = null;
let currentSeasonCache: CurrentSeasonCache | null = null;

/**
 * 获取日期字符串 (YYYY-MM-DD)
 */
const getDateString = (date: Date = new Date()): string => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const getMonthDay = (date: Date): { month: number; day: number } => ({
  month: date.getMonth() + 1, // 1-12
  day: date.getDate(),
});

const computeIsWinter = (date: Date): boolean => {
  const { month, day } = getMonthDay(date);
  // 11月7日及之后 或 12月全月 或 1月全月 或 2月4日及之前
  return (month === 11 && day >= 7) || month === 12 || month === 1 || (month === 2 && day <= 4);
};

const computeIsSpring = (date: Date): boolean => {
  const { month, day } = getMonthDay(date);
  // 2月5日 ~ 5月4日
  return (month === 2 && day >= 5) || month === 3 || month === 4 || (month === 5 && day <= 4);
};

const computeIsSummer = (date: Date): boolean => {
  const { month, day } = getMonthDay(date);
  // 5月5日 ~ 8月6日
  return (month === 5 && day >= 5) || month === 6 || month === 7 || (month === 8 && day <= 6);
};

const computeIsAutumn = (date: Date): boolean => {
  const { month, day } = getMonthDay(date);
  // 8月7日 ~ 11月6日
  return (month === 8 && day >= 7) || month === 9 || month === 10 || (month === 11 && day <= 6);
};

/**
 * 判断当前是否处于冬季（立冬至次年立春期间）
 */
export const isWinterSeason = (date?: Date): boolean => {
  if (date) return computeIsWinter(date);
  const todayString = getDateString();
  if (winterSeasonCache && winterSeasonCache.date === todayString) {
    return winterSeasonCache.isWinter;
  }
  const isWinter = computeIsWinter(new Date());
  winterSeasonCache = { date: todayString, isWinter };
  return isWinter;
};

/**
 * 判断当前是否处于秋季（立秋至立冬期间）
 */
export const isAutumnSeason = (date?: Date): boolean => {
  if (date) return computeIsAutumn(date);
  const todayString = getDateString();
  if (autumnSeasonCache && autumnSeasonCache.date === todayString) {
    return autumnSeasonCache.isAutumn;
  }
  const isAutumn = computeIsAutumn(new Date());
  autumnSeasonCache = { date: todayString, isAutumn };
  return isAutumn;
};

/**
 * 判断当前是否处于春季（2月5日至5月4日）
 */
export const isSpringSeason = (date?: Date): boolean => {
  if (date) return computeIsSpring(date);
  const todayString = getDateString();
  if (springSeasonCache && springSeasonCache.date === todayString) {
    return springSeasonCache.isSpring;
  }
  const isSpring = computeIsSpring(new Date());
  springSeasonCache = { date: todayString, isSpring };
  return isSpring;
};

/**
 * 判断当前是否处于夏季（5月5日至8月6日）
 */
export const isSummerSeason = (date?: Date): boolean => {
  if (date) return computeIsSummer(date);
  const todayString = getDateString();
  if (summerSeasonCache && summerSeasonCache.date === todayString) {
    return summerSeasonCache.isSummer;
  }
  const isSummer = computeIsSummer(new Date());
  summerSeasonCache = { date: todayString, isSummer };
  return isSummer;
};

/**
 * 获取当前所属节气季节（覆盖全年无缝衔接）
 */
export const getCurrentSeason = (date?: Date): SolarSeason => {
  const compute = (d: Date): SolarSeason => {
    if (computeIsWinter(d)) return 'winter';
    if (computeIsSpring(d)) return 'spring';
    if (computeIsSummer(d)) return 'summer';
    return 'autumn';
  };

  if (date) return compute(date);

  const todayString = getDateString();
  if (currentSeasonCache && currentSeasonCache.date === todayString) {
    return currentSeasonCache.season;
  }
  const season = compute(new Date());
  currentSeasonCache = { date: todayString, season };
  return season;
};

/**
 * 获取指定季节或当前季节对应的氛围效果类型
 */
export const getSeasonAtmosphere = (season?: SolarSeason): SeasonAtmosphereKind => {
  return SEASON_META[season ?? getCurrentSeason()].atmosphere;
};

/**
 * 获取当前季节的完整信息（含中文名称与对应氛围）
 */
export const getCurrentSeasonInfo = (date?: Date): SeasonInfo => {
  return SEASON_META[getCurrentSeason(date)];
};

/**
 * 清除冬季缓存（用于测试）
 */
export const clearWinterSeasonCache = (): void => {
  winterSeasonCache = null;
};

/**
 * 清除秋季缓存（用于测试）
 */
export const clearAutumnSeasonCache = (): void => {
  autumnSeasonCache = null;
};

/**
 * 清除全部季节缓存（用于测试）
 */
export const clearSeasonCache = (): void => {
  winterSeasonCache = null;
  autumnSeasonCache = null;
  springSeasonCache = null;
  summerSeasonCache = null;
  currentSeasonCache = null;
};
