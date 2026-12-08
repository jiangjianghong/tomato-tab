import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { formatRelativeTime, logAdminAction } from '@/lib/adminUtils';
import {
  formatClockTime,
  formatInt,
  formatIsoDate,
  formatIsoDateTime,
  getErrorMessage,
} from './adminFormatters';
import { ChatIcon, CloseIcon, PlusIcon, RefreshIcon } from './AdminIcons';
import {
  AdminAvatar,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminErrorPanel,
  AdminPageHeader,
  AdminPanel,
  AdminPill,
  AdminSkeletonBlock,
  AdminTabs,
  type PillTone,
  type TabOption,
} from './AdminUI';

interface Announcement {
  id: string;
  title: string;
  content: string;
  type: 'info' | 'warning' | 'update' | 'maintenance';
  is_active: boolean;
  created_at: string;
  expires_at: string | null;
}

interface AnnouncementReply {
  id: string;
  announcement_id: string;
  user_id: string;
  content: string;
  created_at: string;
  user_email: string;
}

type StatusTab = 'all' | 'active' | 'hidden';

const TYPE_META: Record<Announcement['type'], { label: string; tone: PillTone }> = {
  info: { label: '系统通知', tone: 'accent' },
  update: { label: '版本更新', tone: 'positive' },
  warning: { label: '重要提醒', tone: 'warning' },
  maintenance: { label: '服务维护', tone: 'negative' },
};

const TYPE_OPTIONS: Array<{ value: Announcement['type']; label: string }> = [
  { value: 'info', label: '系统通知' },
  { value: 'update', label: '版本更新' },
  { value: 'warning', label: '重要提醒' },
  { value: 'maintenance', label: '服务维护' },
];

export default function AdminAnnouncements() {
  const { currentUser } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [typeFilter, setTypeFilter] = useState<Announcement['type'] | 'all'>('all');

  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    type: 'info' as Announcement['type'],
    expires_at: '',
  });

  // 回复状态
  const [expandedReplyId, setExpandedReplyId] = useState<string | null>(null);
  const [replies, setReplies] = useState<Record<string, AnnouncementReply[]>>({});
  const [replyCounts, setReplyCounts] = useState<Record<string, number>>({});
  const [loadingReplies, setLoadingReplies] = useState<string | null>(null);

  // 删除确认弹窗（替代浏览器原生 confirm）
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadAnnouncements = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      const list = (data || []) as Announcement[];
      setAnnouncements(list);

      if (list.length > 0) {
        const countEntries = await Promise.all(
          list.map(async (item) => {
            const { count } = await supabase
              .from('announcement_replies')
              .select('*', { count: 'exact', head: true })
              .eq('announcement_id', item.id);
            return [item.id, count || 0] as const;
          })
        );
        setReplyCounts(Object.fromEntries(countEntries));
      } else {
        setReplyCounts({});
      }
      setLastUpdated(new Date());
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  useEffect(() => {
    if (!showEditor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setShowEditor(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showEditor, saving]);

  const loadReplies = async (announcementId: string) => {
    if (replies[announcementId]) return;
    setLoadingReplies(announcementId);
    try {
      const { data, error: replyError } = await supabase
        .from('announcement_replies')
        .select(
          `
          id,
          announcement_id,
          user_id,
          content,
          created_at,
          user_profiles:user_id (email)
        `
        )
        .eq('announcement_id', announcementId)
        .order('created_at', { ascending: true });

      if (replyError) throw replyError;

      const formatted: AnnouncementReply[] = (data || []).map((row) => {
        const profileJoin = row.user_profiles as { email?: string } | Array<{ email?: string }> | null;
        const email = Array.isArray(profileJoin)
          ? profileJoin[0]?.email
          : profileJoin?.email;
        return {
          id: row.id,
          announcement_id: row.announcement_id,
          user_id: row.user_id,
          content: row.content,
          created_at: row.created_at,
          user_email: email || '未知用户',
        };
      });

      setReplies((prev) => ({ ...prev, [announcementId]: formatted }));
    } catch (err: unknown) {
      toast.error(`加载回复失败：${getErrorMessage(err)}`);
    } finally {
      setLoadingReplies(null);
    }
  };

  const toggleReplies = async (announcementId: string) => {
    if (expandedReplyId === announcementId) {
      setExpandedReplyId(null);
    } else {
      setExpandedReplyId(announcementId);
      await loadReplies(announcementId);
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setFormData({ title: '', content: '', type: 'info', expires_at: '' });
    setShowEditor(true);
  };

  const openEditModal = (announcement: Announcement) => {
    setEditingId(announcement.id);
    setFormData({
      title: announcement.title,
      content: announcement.content,
      type: announcement.type,
      expires_at: announcement.expires_at?.split('T')[0] || '',
    });
    setShowEditor(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        title: formData.title.trim(),
        content: formData.content.trim(),
        type: formData.type,
        expires_at: formData.expires_at || null,
        created_by: currentUser?.id,
        is_active: true,
      };

      if (editingId) {
        const { error: updError } = await supabase
          .from('announcements')
          .update(payload)
          .eq('id', editingId);
        if (updError) throw updError;
        await logAdminAction('update_announcement', editingId, 'announcement', {
          title: payload.title,
        });
        toast.success('公告已更新');
      } else {
        const { data, error: insError } = await supabase
          .from('announcements')
          .insert(payload)
          .select('id')
          .single();
        if (insError) throw insError;
        if (data) {
          await logAdminAction('create_announcement', data.id, 'announcement', {
            title: payload.title,
          });
        }
        toast.success('公告已发布');
      }

      setShowEditor(false);
      setEditingId(null);
      setFormData({ title: '', content: '', type: 'info', expires_at: '' });
      await loadAnnouncements();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error(`保存失败：${msg}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: Announcement) => {
    try {
      const nextActive = !item.is_active;
      const { error: updError } = await supabase
        .from('announcements')
        .update({ is_active: nextActive })
        .eq('id', item.id);
      if (updError) throw updError;
      await logAdminAction('toggle_announcement', item.id, 'announcement', {
        is_active: nextActive,
      });
      toast.success(nextActive ? '公告已恢复展示' : '公告已隐藏');
      await loadAnnouncements();
    } catch (err: unknown) {
      toast.error(`切换状态失败：${getErrorMessage(err)}`);
    }
  };

  const requestDeleteAnnouncement = (item: Announcement) => {
    setConfirmState({
      title: '删除公告',
      description: `确认永久删除公告「${item.title}」？删除后用户端将不再显示，且关联回复记录不可恢复。`,
      confirmLabel: '确认删除',
      action: async () => {
        const { error: delError } = await supabase
          .from('announcements')
          .delete()
          .eq('id', item.id);
        if (delError) throw delError;
        await logAdminAction('delete_announcement', item.id, 'announcement', {
          title: item.title,
        });
        toast.success('公告已删除');
        await loadAnnouncements();
      },
    });
  };

  const requestDeleteReply = (reply: AnnouncementReply) => {
    setConfirmState({
      title: '删除用户回复',
      description: `确认删除来自 ${reply.user_email} 的这条回复？该操作会写入审计日志。`,
      confirmLabel: '确认删除',
      action: async () => {
        const { error: delError } = await supabase
          .from('announcement_replies')
          .delete()
          .eq('id', reply.id);
        if (delError) throw delError;

        await logAdminAction('delete_reply', reply.id, 'announcement_reply', {
          announcement_id: reply.announcement_id,
        });

        setReplies((prev) => ({
          ...prev,
          [reply.announcement_id]: (prev[reply.announcement_id] || []).filter(
            (r) => r.id !== reply.id
          ),
        }));
        setReplyCounts((prev) => ({
          ...prev,
          [reply.announcement_id]: Math.max((prev[reply.announcement_id] || 1) - 1, 0),
        }));
        toast.success('回复已删除');
      },
    });
  };

  const handleRunConfirm = async () => {
    if (!confirmState) return;
    try {
      setConfirmBusy(true);
      await confirmState.action();
      setConfirmState(null);
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error(`操作失败：${msg}`);
    } finally {
      setConfirmBusy(false);
    }
  };

  const counts = useMemo(() => {
    const active = announcements.filter((a) => a.is_active).length;
    const totalReplies = Object.values(replyCounts).reduce((s, c) => s + c, 0);
    return {
      all: announcements.length,
      active,
      hidden: announcements.length - active,
      totalReplies,
    };
  }, [announcements, replyCounts]);

  const tabOptions = useMemo<TabOption<StatusTab>[]>(
    () => [
      { id: 'all', label: '全部公告', count: counts.all },
      { id: 'active', label: '生效中', count: counts.active },
      { id: 'hidden', label: '已隐藏', count: counts.hidden },
    ],
    [counts]
  );

  const filtered = useMemo(
    () =>
      announcements.filter((a) => {
        if (statusTab === 'active' && !a.is_active) return false;
        if (statusTab === 'hidden' && a.is_active) return false;
        if (typeFilter !== 'all' && a.type !== typeFilter) return false;
        return true;
      }),
    [announcements, statusTab, typeFilter]
  );

  if (loading && announcements.length === 0) {
    return (
      <div className="admin-stack">
        <AdminPageHeader title="公告管理" finding="正在读取系统公告与用户反馈..." />
        <div className="admin-panel">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} style={{ padding: '16px 0', borderBottom: '1px solid var(--a-rule)' }}>
              <AdminSkeletonBlock height={18} width={200} />
              <div style={{ marginTop: 8 }}>
                <AdminSkeletonBlock height={14} width="65%" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const previewMeta = TYPE_META[formData.type];

  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="公告管理"
        finding={`共 ${formatInt(counts.all)} 条公告，当前生效 ${formatInt(counts.active)} 条，累计收到 ${formatInt(counts.totalReplies)} 条用户回复`}
        stamp={lastUpdated ? `更新于 ${formatClockTime(lastUpdated)}` : undefined}
        actions={
          <>
            <button type="button" onClick={loadAnnouncements} className="admin-btn">
              <RefreshIcon size={14} />
              <span>刷新</span>
            </button>
            <button type="button" onClick={openCreateModal} className="admin-btn admin-btn-primary">
              <PlusIcon size={14} />
              <span>发布公告</span>
            </button>
          </>
        }
      />

      {error && <AdminErrorPanel message={error} onRetry={loadAnnouncements} />}

      <div>
        <div className="admin-tabs-bar">
          <AdminTabs
            options={tabOptions}
            value={statusTab}
            onChange={setStatusTab}
            ariaLabel="公告状态筛选"
            bare
          />
          <div style={{ paddingBottom: 6 }}>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as Announcement['type'] | 'all')}
              aria-label="按类型筛选"
              className="admin-select"
            >
              <option value="all">全部类型</option>
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Announcements List */}
        {filtered.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {filtered.map((item) => {
              const typeMeta = TYPE_META[item.type] || { label: item.type, tone: 'neutral' as const };
              const isExpanded = expandedReplyId === item.id;
              const itemReplies = replies[item.id] || [];
              const replyCount = replyCounts[item.id] || 0;

              return (
                <AdminPanel key={item.id}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 16,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: '1 1 380px', minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                        <AdminPill tone={typeMeta.tone}>{typeMeta.label}</AdminPill>
                        <AdminPill tone={item.is_active ? 'positive' : 'neutral'} dot>
                          {item.is_active ? '展示中' : '已隐藏'}
                        </AdminPill>
                      </div>
                      <h3
                        style={{
                          margin: 0,
                          fontSize: 16,
                          lineHeight: '22px',
                          fontWeight: 600,
                          color: item.is_active ? 'var(--a-text)' : 'var(--a-muted)',
                        }}
                      >
                        {item.title}
                      </h3>
                      <p
                        style={{
                          margin: '6px 0 10px',
                          fontSize: 14,
                          lineHeight: '21px',
                          color: 'var(--a-muted)',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {item.content}
                      </p>
                      <div
                        className="admin-num"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 14,
                          flexWrap: 'wrap',
                          fontSize: 13,
                          color: 'var(--a-faint)',
                        }}
                      >
                        <span>创建于 {formatIsoDateTime(item.created_at)}</span>
                        {item.expires_at && <span>有效期至 {formatIsoDate(item.expires_at)}</span>}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => toggleReplies(item.id)}
                        className="admin-btn admin-btn-sm"
                      >
                        <ChatIcon size={13} />
                        <span className="admin-num">回复 ({replyCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(item)}
                        className="admin-btn admin-btn-sm"
                      >
                        {item.is_active ? '隐藏' : '显示'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="admin-btn admin-btn-sm"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteAnnouncement(item)}
                        className="admin-btn admin-btn-sm admin-btn-danger"
                      >
                        删除
                      </button>
                    </div>
                  </div>

                  {/* Expandable Replies Panel */}
                  {isExpanded && (
                    <div
                      style={{
                        marginTop: 16,
                        paddingTop: 14,
                        borderTop: '1px solid var(--a-border)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 10,
                        }}
                      >
                        <h4 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--a-text)' }}>
                          用户回复（{replyCount}）
                        </h4>
                        <button
                          type="button"
                          onClick={() => setExpandedReplyId(null)}
                          className="admin-btn admin-btn-ghost admin-btn-sm"
                        >
                          收起
                        </button>
                      </div>

                      {loadingReplies === item.id ? (
                        <AdminSkeletonBlock height={44} />
                      ) : itemReplies.length === 0 ? (
                        <AdminEmptyState message="这条公告暂无用户回复" />
                      ) : (
                        <div className="admin-kv-list">
                          {itemReplies.map((reply) => (
                            <div
                              key={reply.id}
                              className="admin-kv-row"
                              style={{ alignItems: 'flex-start', padding: '10px 0' }}
                            >
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: 1 }}>
                                <AdminAvatar email={reply.user_email} seed={reply.user_id} size={26} />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--a-text)' }}>
                                      {reply.user_email}
                                    </span>
                                    <span className="admin-num" style={{ fontSize: 12, color: 'var(--a-faint)' }}>
                                      {formatRelativeTime(reply.created_at)}
                                    </span>
                                  </div>
                                  <p
                                    style={{
                                      margin: '4px 0 0',
                                      fontSize: 13,
                                      lineHeight: '20px',
                                      color: 'var(--a-muted)',
                                      whiteSpace: 'pre-wrap',
                                    }}
                                  >
                                    {reply.content}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => requestDeleteReply(reply)}
                                className="admin-btn admin-btn-sm admin-btn-danger"
                              >
                                删除
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </AdminPanel>
              );
            })}
          </div>
        ) : (
          <AdminPanel>
            <AdminEmptyState
              message="当前筛选下暂无公告"
              detail="点击右上角「发布公告」向所有用户推送版本更新或维护提醒"
              action={
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="admin-btn admin-btn-sm admin-btn-primary"
                >
                  发布第一条公告
                </button>
              }
            />
          </AdminPanel>
        )}
      </div>

      {/* Announcement Composer Modal with Live Preview */}
      {showEditor && (
        <div
          className="admin-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-announce-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setShowEditor(false);
          }}
        >
          <div className="admin-modal">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: '1px solid var(--a-border)',
              }}
            >
              <h2 id="admin-announce-modal-title" className="admin-panel-title">
                {editingId ? '编辑公告' : '发布新公告'}
              </h2>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                disabled={saving}
                aria-label="关闭弹窗"
                className="admin-btn admin-btn-ghost admin-btn-icon"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              style={{
                overflowY: 'auto',
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              {/* Live user banner preview — shows what the setting produces */}
              <div
                style={{
                  border: '1px solid var(--a-border)',
                  borderRadius: 'var(--a-r-card)',
                  padding: '12px 14px',
                  background: 'var(--a-well)',
                }}
              >
                <div style={{ fontSize: 12, color: 'var(--a-faint)', marginBottom: 8 }}>
                  用户端横幅实时预览
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <AdminPill tone={previewMeta.tone}>{previewMeta.label}</AdminPill>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--a-text)' }}>
                      {formData.title.trim() || '请输入公告标题'}
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'var(--a-muted)',
                        marginTop: 2,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {formData.content.trim() || '公告正文将实时渲染在此处，方便确认措辞与换行。'}
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <label htmlFor="announce-title" style={{ fontSize: 13, fontWeight: 500 }}>
                  标题
                </label>
                <input
                  id="announce-title"
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="例如：v0.4.0 云同步与书签搜索升级"
                  className="admin-input admin-input-lg"
                />
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <label htmlFor="announce-content" style={{ fontSize: 13, fontWeight: 500 }}>
                  正文内容
                </label>
                <textarea
                  id="announce-content"
                  required
                  rows={4}
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  placeholder="简明说明本次更新内容、维护时间窗口或用户需要注意的事项..."
                  className="admin-textarea"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                <div style={{ display: 'grid', gap: 6 }}>
                  <label htmlFor="announce-type" style={{ fontSize: 13, fontWeight: 500 }}>
                    公告类型
                  </label>
                  <select
                    id="announce-type"
                    value={formData.type}
                    onChange={(e) =>
                      setFormData({ ...formData, type: e.target.value as Announcement['type'] })
                    }
                    className="admin-select admin-select-lg"
                  >
                    {TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gap: 6 }}>
                  <label htmlFor="announce-expires" style={{ fontSize: 13, fontWeight: 500 }}>
                    自动过期日期（可选）
                  </label>
                  <input
                    id="announce-expires"
                    type="date"
                    value={formData.expires_at}
                    onChange={(e) => setFormData({ ...formData, expires_at: e.target.value })}
                    className="admin-input admin-input-lg"
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 8,
                  paddingTop: 12,
                  borderTop: '1px solid var(--a-border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  disabled={saving}
                  className="admin-btn"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="admin-btn admin-btn-primary"
                >
                  {saving ? '提交中...' : editingId ? '保存修改' : '立即发布'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AdminConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || '确认删除'}
        danger
        busy={confirmBusy}
        onConfirm={handleRunConfirm}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
}
