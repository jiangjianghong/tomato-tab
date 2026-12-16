import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useTransparency } from '@/contexts/TransparencyContext';

const POEM_CACHE_KEY = 'poem_display_cache_v1';
const POEM_CACHE_TTL_MS = 30 * 60 * 1000; // 30 分钟本地缓存，减少频繁请求一言接口
const OFFLINE_POEMS = [
  '山高水长，人间值得。',
  '海内存知己，天涯若比邻。',
  '采菊东篱下，悠然见南山。',
  '长风破浪会有时，直挂云帆济沧海。',
  '行到水穷处，坐看云起时。',
  '落霞与孤鹜齐飞，秋水共长天一色。',
  '春风得意马蹄疾，一日看尽长安花。',
  '静水流深，沧笙踏歌。',
];

interface PoemCache {
  text: string;
  fetchedAt: number;
}

function readCachedPoem(): PoemCache | null {
  try {
    const raw = localStorage.getItem(POEM_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PoemCache;
    if (parsed && typeof parsed.text === 'string' && parsed.text.trim()) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function getFallbackPoem(): string {
  return OFFLINE_POEMS[Math.floor(Math.random() * OFFLINE_POEMS.length)];
}

export function PoemDisplay() {
  const cachedInitial = useRef<PoemCache | null>(readCachedPoem());
  const [poem, setPoem] = useState<string>(
    () => cachedInitial.current?.text || getFallbackPoem()
  );
  const [loading, setLoading] = useState(false);
  const { isSearchFocused } = useTransparency();
  const isFetchingRef = useRef(false);

  // 仅在搜索框聚焦（诗句实际可见）且缓存过期并在线时才轻量刷新，平时直接走本地缓存
  useEffect(() => {
    if (!isSearchFocused) return;
    if (isFetchingRef.current) return;

    const cached = readCachedPoem();
    if (cached && Date.now() - cached.fetchedAt < POEM_CACHE_TTL_MS) {
      setPoem(cached.text);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!cached) {
        setPoem((prev) => prev || getFallbackPoem());
      }
      return;
    }

    let cancelled = false;
    isFetchingRef.current = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 3500);
    if (!cached) {
      setLoading(true);
    }

    fetch('https://v1.hitokoto.cn/?c=i&encode=text', { signal: controller.signal })
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        if (cancelled) return;
        const clean = text.trim();
        if (clean) {
          setPoem(clean);
          try {
            localStorage.setItem(
              POEM_CACHE_KEY,
              JSON.stringify({ text: clean, fetchedAt: Date.now() })
            );
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {
        // 静默使用本地缓存或内置兜底诗句
      })
      .finally(() => {
        clearTimeout(timeoutId);
        isFetchingRef.current = false;
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      controller.abort();
      isFetchingRef.current = false;
    };
  }, [isSearchFocused]);

  return (
    <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 pointer-events-none">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{
          opacity: isSearchFocused ? 1 : 0,
          y: isSearchFocused ? 0 : 20,
        }}
        transition={{ duration: 0.6, delay: isSearchFocused ? 0.6 : 0 }}
        className="relative"
      >
        <div
          data-acrylic-specular
          className="relative acrylic-tinted rounded-2xl px-6 py-3 max-w-2xl mx-auto"
        >
          {loading ? (
            <div className="relative z-[3] flex items-center justify-center space-x-2">
              <div className="w-1.5 h-1.5 bg-white/60 rounded-full animate-pulse"></div>
              <div
                className="w-1.5 h-1.5 bg-white/60 rounded-full animate-pulse"
                style={{ animationDelay: '0.2s' }}
              ></div>
              <div
                className="w-1.5 h-1.5 bg-white/60 rounded-full animate-pulse"
                style={{ animationDelay: '0.4s' }}
              ></div>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8 }}
              className="relative z-[3] text-center"
            >
              {/* 左引号 */}
              <span className="absolute left-0 top-0 text-white/35 text-2xl font-serif">"</span>

              {/* 诗句内容 */}
              <p className="text-white/95 text-sm font-medium tracking-wide leading-relaxed px-6 py-1 font-serif">
                {poem}
              </p>

              {/* 右引号 */}
              <span className="absolute right-0 bottom-0 text-white/35 text-2xl font-serif">"</span>

              {/* 装饰性分割线 */}
              <div className="absolute left-1/2 transform -translate-x-1/2 -bottom-1 w-16 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"></div>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
