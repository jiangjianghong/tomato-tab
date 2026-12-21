import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { EASE_FLUENT, useMotionPresets } from '@/lib/motionPresets';

const ANNOUNCEMENTS_CACHE_KEY = 'announcements_cache_v1';
const ANNOUNCEMENTS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 分钟短 TTL，兼顾实时性与减少重复请求

interface AnnouncementCachePayload {
    announcements: Announcement[];
    replyCounts: Record<string, number>;
    fetchedAt: number;
    countsFetchedAt?: number;
}

function readAnnouncementCache(): AnnouncementCachePayload | null {
    try {
        const raw = localStorage.getItem(ANNOUNCEMENTS_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as AnnouncementCachePayload;
        if (!parsed || !Array.isArray(parsed.announcements)) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeAnnouncementCache(payload: AnnouncementCachePayload): void {
    try {
        localStorage.setItem(ANNOUNCEMENTS_CACHE_KEY, JSON.stringify(payload));
    } catch {
        // 忽略存储配额异常
    }
}

interface Announcement {
    id: string;
    title: string;
    content: string;
    type: 'info' | 'warning' | 'update' | 'maintenance';
    created_at: string;
}

interface AnnouncementReply {
    id: string;
    announcement_id: string;
    user_id: string;
    content: string;
    created_at: string;
    user_name?: string;
}

const TYPE_CONFIG = {
    info: {
        icon: '📢',
        label: '通知',
        bg: 'bg-blue-50 dark:bg-blue-900/30',
        border: 'border-blue-200 dark:border-blue-800',
        text: 'text-blue-600 dark:text-blue-400',
    },
    update: {
        icon: '🆕',
        label: '更新',
        bg: 'bg-emerald-50 dark:bg-emerald-900/30',
        border: 'border-emerald-200 dark:border-emerald-800',
        text: 'text-emerald-600 dark:text-emerald-400',
    },
    warning: {
        icon: '⚠️',
        label: '警告',
        bg: 'bg-yellow-50 dark:bg-yellow-900/30',
        border: 'border-yellow-200 dark:border-yellow-800',
        text: 'text-yellow-600 dark:text-yellow-400',
    },
    maintenance: {
        icon: '🔧',
        label: '维护',
        bg: 'bg-red-50 dark:bg-red-900/30',
        border: 'border-red-200 dark:border-red-800',
        text: 'text-red-600 dark:text-red-400',
    },
};

interface AnnouncementCenterProps {
    isVisible?: boolean;
    onOpenChange?: (isOpen: boolean) => void;
}

export default function AnnouncementCenter({ isVisible = true, onOpenChange }: AnnouncementCenterProps) {
    const { currentUser } = useAuth();
    const { isMobile } = useResponsiveLayout();
    const { modalTransition, modalExitTransition, backdropTransition } = useMotionPresets();
    const initialCacheRef = useRef<AnnouncementCachePayload | null>(readAnnouncementCache());
    const [announcements, setAnnouncements] = useState<Announcement[]>(
        () => initialCacheRef.current?.announcements || []
    );
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(() => !initialCacheRef.current);
    const [hasUnread, setHasUnread] = useState(() => {
        const cachedList = initialCacheRef.current?.announcements;
        if (!cachedList || cachedList.length === 0) return false;
        const lastReadTime = localStorage.getItem('last_read_announcements');
        if (!lastReadTime) return true;
        return cachedList.some((a) => new Date(a.created_at) > new Date(lastReadTime));
    });

    // 回复相关状态
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [replies, setReplies] = useState<Record<string, AnnouncementReply[]>>({});
    const [replyCounts, setReplyCounts] = useState<Record<string, number>>(
        () => initialCacheRef.current?.replyCounts || {}
    );
    const [replyContent, setReplyContent] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [loadingReplies, setLoadingReplies] = useState<string | null>(null);
    const countsLoadedRef = useRef<boolean>(false);

    const updateUnreadFlag = useCallback((list: Announcement[]) => {
        const lastReadTime = localStorage.getItem('last_read_announcements');
        if (list.length > 0) {
            if (!lastReadTime) {
                setHasUnread(true);
            } else {
                setHasUnread(list.some((a) => new Date(a.created_at) > new Date(lastReadTime)));
            }
        } else {
            setHasUnread(false);
        }
    }, []);

    // 仅在打开公告面板时并发拉取回复数量（消除首页 N+1 串行请求）
    const loadReplyCounts = useCallback(async (list: Announcement[], force = false) => {
        if (list.length === 0) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        const cache = readAnnouncementCache();
        if (
            !force &&
            countsLoadedRef.current &&
            cache?.countsFetchedAt &&
            Date.now() - cache.countsFetchedAt < ANNOUNCEMENTS_CACHE_TTL_MS
        ) {
            return;
        }

        try {
            const entries = await Promise.all(
                list.map(async (announcement) => {
                    const { count } = await supabase
                        .from('announcement_replies')
                        .select('*', { count: 'exact', head: true })
                        .eq('announcement_id', announcement.id);
                    return [announcement.id, count || 0] as const;
                })
            );
            const counts = Object.fromEntries(entries);
            countsLoadedRef.current = true;
            setReplyCounts(counts);

            const latestCache = readAnnouncementCache();
            writeAnnouncementCache({
                announcements: latestCache?.announcements || list,
                replyCounts: counts,
                fetchedAt: latestCache?.fetchedAt || Date.now(),
                countsFetchedAt: Date.now(),
            });
        } catch (err) {
            console.error('Failed to load reply counts:', err);
        }
    }, []);

    const loadAnnouncements = useCallback(async () => {
        const cached = readAnnouncementCache();
        const now = Date.now();
        if (cached && now - cached.fetchedAt < ANNOUNCEMENTS_CACHE_TTL_MS) {
            setAnnouncements(cached.announcements);
            setReplyCounts(cached.replyCounts || {});
            updateUnreadFlag(cached.announcements);
            setLoading(false);
            return;
        }

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setLoading(false);
            return;
        }

        try {
            // 获取有效公告（仅 1 次轻量请求，不在首页串行请求每条回复数）
            const { data, error } = await supabase
                .from('announcements')
                .select('id, title, content, type, created_at')
                .eq('is_active', true)
                .or('expires_at.is.null,expires_at.gt.now()')
                .order('created_at', { ascending: false })
                .limit(10);

            if (error) throw error;

            const list = data || [];
            setAnnouncements(list);
            updateUnreadFlag(list);

            const prevCounts = cached?.replyCounts || {};
            writeAnnouncementCache({
                announcements: list,
                replyCounts: prevCounts,
                fetchedAt: Date.now(),
                countsFetchedAt: cached?.countsFetchedAt,
            });
        } catch (err) {
            console.error('Failed to load announcements:', err);
        } finally {
            setLoading(false);
        }
    }, [updateUnreadFlag]);

    useEffect(() => {
        const cached = initialCacheRef.current;
        if (cached && Date.now() - cached.fetchedAt < ANNOUNCEMENTS_CACHE_TTL_MS) {
            return;
        }

        // 异步空闲时刷新，避免抢占首屏关键资源
        if ('requestIdleCallback' in window) {
            const id = (window as any).requestIdleCallback(() => {
                loadAnnouncements();
            }, { timeout: 2500 });
            return () => (window as any).cancelIdleCallback?.(id);
        }
        const timer = setTimeout(() => {
            loadAnnouncements();
        }, 800);
        return () => clearTimeout(timer);
    }, [loadAnnouncements]);

    const loadReplies = async (announcementId: string) => {
        if (replies[announcementId]) return; // 已加载过

        setLoadingReplies(announcementId);
        try {
            // 先查询回复
            const { data, error } = await supabase
                .from('announcement_replies')
                .select('id, announcement_id, user_id, content, created_at')
                .eq('announcement_id', announcementId)
                .order('created_at', { ascending: true });

            if (error) throw error;

            // 获取所有唯一的 user_id
            const userIds = [...new Set((data || []).map(r => r.user_id))];

            // 使用 RPC 获取公开资料（不暴露 email 等敏感信息）
            let userNames: Record<string, string> = {};
            if (userIds.length > 0) {
                const { data: profiles, error: profileError } = await supabase
                    .rpc('get_public_profiles', { p_user_ids: userIds });

                if (!profileError && profiles) {
                    profiles.forEach((p: { id: string; display_name: string }) => {
                        userNames[p.id] = p.display_name || '';
                    });
                }
            }

            const formattedReplies = (data || []).map(reply => ({
                ...reply,
                user_name: userNames[reply.user_id] || `用户${reply.user_id.substring(0, 6)}`
            }));

            setReplies(prev => ({
                ...prev,
                [announcementId]: formattedReplies
            }));
        } catch (err) {
            console.error('Failed to load replies:', err);
        } finally {
            setLoadingReplies(null);
        }
    };

    const submitReply = async (announcementId: string) => {
        if (!currentUser || !replyContent.trim()) return;

        setSubmitting(true);
        try {
            const { error } = await supabase
                .from('announcement_replies')
                .insert({
                    announcement_id: announcementId,
                    user_id: currentUser.id,
                    content: replyContent.trim()
                });

            if (error) throw error;

            // 清空输入框并重新加载回复
            setReplyContent('');

            // 重新加载该公告的回复（改为两步查询，不直接读取 user_profiles）
            const { data } = await supabase
                .from('announcement_replies')
                .select('id, announcement_id, user_id, content, created_at')
                .eq('announcement_id', announcementId)
                .order('created_at', { ascending: true });

            // 通过 RPC 获取用户名
            const replyUserIds = [...new Set((data || []).map(r => r.user_id))];
            const { data: replyProfiles } = await supabase
                .rpc('get_public_profiles', { p_user_ids: replyUserIds });

            const replyNameMap = new Map<string, string>(
                (replyProfiles || []).map((p: { id: string; display_name: string }) => [p.id, p.display_name])
            );

            const formattedReplies = (data || []).map(reply => ({
                ...reply,
                user_name: replyNameMap.get(reply.user_id) || `用户${reply.user_id.substring(0, 6)}`
            }));

            setReplies(prev => ({
                ...prev,
                [announcementId]: formattedReplies
            }));

            // 更新回复数量
            setReplyCounts(prev => ({
                ...prev,
                [announcementId]: (prev[announcementId] || 0) + 1
            }));
        } catch (err) {
            console.error('Failed to submit reply:', err);
        } finally {
            setSubmitting(false);
        }
    };

    const deleteReply = async (replyId: string, announcementId: string) => {
        try {
            const { error } = await supabase
                .from('announcement_replies')
                .delete()
                .eq('id', replyId);

            if (error) throw error;

            // 从本地状态移除
            setReplies(prev => ({
                ...prev,
                [announcementId]: prev[announcementId]?.filter(r => r.id !== replyId) || []
            }));

            // 更新回复数量
            setReplyCounts(prev => ({
                ...prev,
                [announcementId]: Math.max((prev[announcementId] || 1) - 1, 0)
            }));
        } catch (err) {
            console.error('Failed to delete reply:', err);
        }
    };

    const handleOpen = () => {
        setIsOpen(true);
        onOpenChange?.(true);
        setHasUnread(false);
        // 记录阅读时间
        localStorage.setItem('last_read_announcements', new Date().toISOString());
        // 打开公告弹窗时再并发拉取各公告最新回复数
        loadReplyCounts(announcements);
    };

    const handleClose = () => {
        setIsOpen(false);
        onOpenChange?.(false);
    };

    const toggleExpand = async (announcementId: string) => {
        if (expandedId === announcementId) {
            setExpandedId(null);
        } else {
            setExpandedId(announcementId);
            await loadReplies(announcementId);
        }
    };

    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr);
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const minutes = Math.floor(diff / (1000 * 60));
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (minutes < 1) return '刚刚';
        if (minutes < 60) return `${minutes}分钟前`;
        if (hours < 24) return `${hours}小时前`;
        if (days === 0) return '今天';
        if (days === 1) return '昨天';
        if (days < 7) return `${days}天前`;
        return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
    };

    const formatUserName = (name: string) => {
        if (!name || name === '匿名用户') return '匿名用户';
        if (name.length <= 6) return name;
        return name.substring(0, 6) + '...';
    };

    if (loading) return null;

    return (
        <>
            {/* 公告入口按钮 - 左下角 */}
            <motion.div
                className={isMobile ? "fixed bottom-4 left-2 z-40" : "fixed bottom-4 left-4 z-40"}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{
                    opacity: isVisible ? 1 : 0,
                    scale: isVisible ? 1 : 0.85,
                }}
                transition={{ duration: 0.24, delay: isVisible ? 0.16 : 0, ease: EASE_FLUENT }}
                style={{ pointerEvents: isVisible ? 'auto' : 'none' }}
            >
                <div className="relative group">
                    <motion.button
                        onClick={handleOpen}
                        className="relative p-2.5 cursor-pointer"
                        title="查看公告"
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.94 }}
                        transition={{ duration: 0.16, ease: EASE_FLUENT }}
                    >
                        <i className="fa-solid fa-bullhorn text-xl text-white/75 group-hover:text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-colors"></i>

                        {/* 未读红点 */}
                        {hasUnread && (
                            <motion.span
                                className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white dark:border-slate-900"
                                animate={{ scale: [1, 1.2, 1] }}
                                transition={{ duration: 1.5, repeat: Infinity }}
                            />
                        )}
                    </motion.button>

                    {/* 自定义悬停提示 */}
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 px-2.5 py-1 acrylic-tooltip text-[0.7rem] rounded-lg whitespace-nowrap opacity-0 translate-y-1 scale-95 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 transition-[opacity,transform] duration-150 ease-out pointer-events-none z-50">
                        系统公告
                    </div>
                </div>
            </motion.div>

            {/* 公告列表弹窗 */}
            <AnimatePresence>
                {isOpen && (
                    <>
                        {/* 背景遮罩 */}
                        <motion.div
                            className="fixed inset-0 acrylic-backdrop z-50"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1, transition: backdropTransition }}
                            exit={{ opacity: 0, transition: modalExitTransition }}
                            onClick={handleClose}
                        />

                        {/* 公告面板 - 居中显示 */}
                        <div
                            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
                            onClick={(e) => e.target === e.currentTarget && handleClose()}
                            style={{ pointerEvents: 'auto' }}
                        >
                            <motion.div
                                data-acrylic-specular=""
                                className="relative acrylic-surface rounded-2xl max-h-[80vh] w-full max-w-lg overflow-hidden flex flex-col pointer-events-auto"
                                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                                animate={{ opacity: 1, scale: 1, y: 0, transition: modalTransition }}
                                exit={{ opacity: 0, scale: 0.96, y: 8, transition: modalExitTransition }}
                            >
                                {/* 头部 */}
                                <div className="p-5 border-b border-white/40 dark:border-white/10 flex items-center justify-between bg-white/25 dark:bg-white/[0.03]">
                                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5 select-none">
                                        <i className="fa-solid fa-bullhorn text-blue-500 text-lg"></i>
                                        系统公告
                                    </h2>
                                    <motion.button
                                        onClick={handleClose}
                                        className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white p-2 rounded-full acrylic-btn"
                                        whileHover={{ scale: 1.1, rotate: 90 }}
                                        whileTap={{ scale: 0.9 }}
                                    >
                                        <i className="fa-solid fa-xmark"></i>
                                    </motion.button>
                                </div>

                                {/* 公告列表 */}
                                <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-transparent">
                                    {announcements.length === 0 ? (
                                        <div className="text-center py-12 text-slate-500 dark:text-slate-400">
                                            <i className="fa-solid fa-inbox text-5xl mb-4 opacity-50"></i>
                                            <p className="text-sm">暂无公告</p>
                                        </div>
                                    ) : (
                                        announcements.map((announcement, index) => {
                                            const config = TYPE_CONFIG[announcement.type] || TYPE_CONFIG.info;
                                            const isExpanded = expandedId === announcement.id;
                                            const announcementReplies = replies[announcement.id] || [];
                                            const replyCount = replyCounts[announcement.id] || 0;

                                            return (
                                                <motion.div
                                                    key={announcement.id}
                                                    className={`acrylic-subpanel ${config.border} border rounded-xl p-4 transition-all duration-300`}
                                                    initial={{ opacity: 0, y: 20 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    transition={{ delay: index * 0.05 }}
                                                    whileHover={{ y: -2 }}
                                                >
                                                    <div className="flex items-start gap-3">
                                                        <span className="text-2xl mt-1">{config.icon}</span>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-2 mb-2">
                                                                <h3 className={`font-semibold text-base ${config.text}`}>
                                                                    {announcement.title}
                                                                </h3>
                                                                <span className="px-2 py-0.5 text-xs rounded-full bg-black/5 dark:bg-white/10 text-slate-600 dark:text-slate-300 select-none">
                                                                    {formatDate(announcement.created_at)}
                                                                </span>
                                                            </div>
                                                            <p className="text-slate-700 dark:text-slate-200 text-sm leading-relaxed whitespace-pre-wrap select-text">{announcement.content}</p>

                                                            {/* 回复区域 */}
                                                            <div className="mt-4 pt-3 border-t border-white/40 dark:border-white/10">
                                                                <motion.button
                                                                    onClick={() => toggleExpand(announcement.id)}
                                                                    className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors font-medium select-none"
                                                                    whileHover={{ x: 2 }}
                                                                    whileTap={{ scale: 0.98 }}
                                                                >
                                                                    <i className="fa-solid fa-comment text-base"></i>
                                                                    <span>{replyCount} 条回复</span>
                                                                    <motion.i
                                                                        className={`fa-solid fa-chevron-${isExpanded ? 'up' : 'down'} text-xs`}
                                                                        animate={{ rotate: isExpanded ? 180 : 0 }}
                                                                        transition={{ duration: 0.2 }}
                                                                    />
                                                                </motion.button>

                                                                <AnimatePresence>
                                                                    {isExpanded && (
                                                                        <motion.div
                                                                            initial={{ height: 0, opacity: 0 }}
                                                                            animate={{ height: 'auto', opacity: 1 }}
                                                                            exit={{ height: 0, opacity: 0 }}
                                                                            transition={{ duration: 0.2 }}
                                                                            className="overflow-hidden"
                                                                        >
                                                                            <div className="mt-3 space-y-2">
                                                                                {/* 加载中状态 */}
                                                                                {loadingReplies === announcement.id && (
                                                                                    <div className="text-center py-2 text-slate-500 text-sm">
                                                                                        <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                                                                                        加载中...
                                                                                    </div>
                                                                                )}

                                                                                {/* 回复列表 */}
                                                                                {announcementReplies.map((reply) => (
                                                                                    <motion.div
                                                                                        key={reply.id}
                                                                                        className="acrylic-subpanel rounded-lg p-3 text-sm hover:shadow-sm transition-shadow"
                                                                                        initial={{ opacity: 0, x: -10 }}
                                                                                        animate={{ opacity: 1, x: 0 }}
                                                                                        exit={{ opacity: 0, x: -10 }}
                                                                                    >
                                                                                        <div className="flex items-center justify-between mb-1">
                                                                                            <div className="flex items-center gap-2">
                                                                                                <span className="text-slate-700 dark:text-slate-200 font-medium">
                                                                                                    {formatUserName(reply.user_name || '')}
                                                                                                </span>
                                                                                                <span className="text-slate-500 dark:text-slate-400 text-xs">
                                                                                                    {formatDate(reply.created_at)}
                                                                                                </span>
                                                                                            </div>
                                                                                            {currentUser?.id === reply.user_id && (
                                                                                                <motion.button
                                                                                                    onClick={() => deleteReply(reply.id, announcement.id)}
                                                                                                    className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
                                                                                                    title="删除回复"
                                                                                                    whileHover={{ scale: 1.1 }}
                                                                                                    whileTap={{ scale: 0.9 }}
                                                                                                >
                                                                                                    <i className="fa-solid fa-trash-can text-xs"></i>
                                                                                                </motion.button>
                                                                                            )}
                                                                                        </div>
                                                                                        <p className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                                                                                            {reply.content}
                                                                                        </p>
                                                                                    </motion.div>
                                                                                ))}

                                                                                {/* 无回复提示 */}
                                                                                {!loadingReplies && announcementReplies.length === 0 && (
                                                                                    <div className="text-center py-2 text-slate-500 dark:text-slate-400 text-sm">
                                                                                        暂无回复，来说点什么吧~
                                                                                    </div>
                                                                                )}

                                                                                {/* 回复输入框 */}
                                                                                {currentUser ? (
                                                                                    <div className="flex gap-2 mt-3">
                                                                                        <input
                                                                                            type="text"
                                                                                            value={replyContent}
                                                                                            onChange={(e) => setReplyContent(e.target.value)}
                                                                                            placeholder="写下你的回复..."
                                                                                            className="flex-1 acrylic-input rounded-lg px-3 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                                                                                            onKeyDown={(e) => {
                                                                                                if (e.key === 'Enter' && !e.shiftKey) {
                                                                                                    e.preventDefault();
                                                                                                    submitReply(announcement.id);
                                                                                                }
                                                                                            }}
                                                                                        />
                                                                                        <motion.button
                                                                                            onClick={() => submitReply(announcement.id)}
                                                                                            disabled={submitting || !replyContent.trim()}
                                                                                            className="px-4 py-2.5 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 text-white rounded-lg text-sm font-medium transition-colors disabled:cursor-not-allowed shadow-sm hover:shadow-md"
                                                                                            whileHover={{ scale: submitting || !replyContent.trim() ? 1 : 1.02 }}
                                                                                            whileTap={{ scale: submitting || !replyContent.trim() ? 1 : 0.98 }}
                                                                                        >
                                                                                            {submitting ? (
                                                                                                <i className="fa-solid fa-spinner fa-spin"></i>
                                                                                            ) : (
                                                                                                '发送'
                                                                                            )}
                                                                                        </motion.button>
                                                                                    </div>
                                                                                ) : (
                                                                                    <div className="text-center py-3 text-slate-500 dark:text-slate-400 text-sm acrylic-subpanel rounded-lg mt-3">
                                                                                        <i className="fa-solid fa-lock mr-1"></i>
                                                                                        登录后可发表回复
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        </motion.div>
                                                                    )}
                                                                </AnimatePresence>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </motion.div>
                                            );
                                        })
                                    )}
                                </div>
                            </motion.div>
                        </div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
}
