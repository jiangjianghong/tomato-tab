import { motion } from 'framer-motion';
import { useState, useRef, useEffect, memo, useCallback, lazy, Suspense } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import Tilt from 'react-parallax-tilt';
import type { ContextMenuItem } from './ContextMenu';
import { useTransparency } from '@/contexts/TransparencyContext';
import { useLazyFavicon } from '@/hooks/useLazyFavicon';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { userStatsManager } from '@/hooks/useUserStats';

const CardEditModal = lazy(() => import('./CardEditModal'));
const ContextMenu = lazy(() =>
  import('./ContextMenu').then((m) => ({ default: m.ContextMenu }))
);

interface WebsiteCardData {
  id: string;
  name: string;
  url: string;
  favicon: string;
  tags: string[];
  note?: string;
  visitCount?: number;
  lastVisit?: string;
}

interface WebsiteCardProps {
  id: string;
  name: string;
  url: string;
  favicon: string;
  tags: string[];
  visitCount: number;
  note?: string;
  index: number;
  moveCard: (dragIndex: number, hoverIndex: number) => void;
  onSave: (data: WebsiteCardData) => void;
  onDelete?: (id: string) => void;
  onCardSave?: () => void; // 可选的保存回调，用于触发同步
  onAddCard?: () => void; // 新增卡片回调
}

export const WebsiteCard = memo(function WebsiteCardComponent({
  id,
  name,
  url,
  favicon,
  tags,
  visitCount,
  note,
  index,
  moveCard,
  onSave,
  onDelete,
  onCardSave,
  onAddCard,
}: WebsiteCardProps) {
  const [showEditModal, setShowEditModal] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [, setClickAnimation] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);
  const { cardOpacity, effectiveCardColor, autoSortEnabled, searchInNewTab } = useTransparency();
  const { faviconUrl, isLoading, error, handleImgError } = useLazyFavicon(url, favicon, cardRef);
  const { isMobile, getCardClasses } = useResponsiveLayout();

  const [{ isDragging }, drag] = useDrag({
    type: 'WEBSITE_CARD',
    item: { id, index },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
    canDrag: () => !isMobile && !autoSortEnabled, // 移动端或启用自动排序时禁用拖拽
  });

  const [, drop] = useDrop({
    accept: 'WEBSITE_CARD',
    hover(item: { id: string; index: number }, monitor) {
      if (!cardRef.current) return;

      const dragIndex = item.index;
      const hoverIndex = index;

      // 如果是同一个位置，不处理
      if (dragIndex === hoverIndex) return;

      // 获取卡片的边界矩形
      const hoverBoundingRect = cardRef.current.getBoundingClientRect();

      // 获取卡片中心点
      const hoverMiddleY = (hoverBoundingRect.bottom - hoverBoundingRect.top) / 2;
      const hoverMiddleX = (hoverBoundingRect.right - hoverBoundingRect.left) / 2;

      // 获取鼠标位置
      const clientOffset = monitor.getClientOffset();
      if (!clientOffset) return;

      // 计算鼠标在hover卡片中的位置
      const hoverClientY = clientOffset.y - hoverBoundingRect.top;
      const hoverClientX = clientOffset.x - hoverBoundingRect.left;

      // 判断是水平还是垂直移动（根据网格布局）
      // 获取每行的卡片数量（可以通过容器宽度和卡片宽度计算）
      const cardsPerRow = Math.floor(window.innerWidth / 150); // 假设每个卡片约150px宽

      const dragRow = Math.floor(dragIndex / cardsPerRow);
      const hoverRow = Math.floor(hoverIndex / cardsPerRow);
      const isSameRow = dragRow === hoverRow;

      if (isSameRow) {
        // 同一行，检查水平位置
        if (dragIndex < hoverIndex && hoverClientX < hoverMiddleX) {
          return; // 向右拖，但还没超过中点
        }
        if (dragIndex > hoverIndex && hoverClientX > hoverMiddleX) {
          return; // 向左拖，但还没超过中点
        }
      } else {
        // 不同行，检查垂直位置
        if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY * 0.3) {
          return; // 向下拖，但只进入了30%
        }
        if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY * 1.7) {
          return; // 向上拖，但只进入了30%
        }
      }

      // 执行交换
      moveCard(dragIndex, hoverIndex);

      // 更新item的index，这很重要！
      item.index = hoverIndex;
    },
  });

  drop(cardRef);
  drag(cardRef);

  // 清理定时器
  const cleanupTimers = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  // 组件卸载时清理定时器
  useEffect(() => {
    return () => {
      cleanupTimers();
    };
  }, []);

  // 处理卡片悬停效果（简化版）
  const handleMouseEnter = useCallback(() => {
    if (!isMobile && !isDragging) {
      setIsHovered(true);
    }
  }, [isMobile, isDragging]);

  const handleMouseLeave = useCallback(() => {
    if (!isMobile) {
      setIsHovered(false);
    }
  }, [isMobile]);

  // 处理卡片点击动画
  const handleCardClick = useCallback(() => {
    if (isMobile) {
      setClickAnimation(true);
      setTimeout(() => setClickAnimation(false), 200);
    }

    // 根据设置决定打开方式
    if (searchInNewTab) {
      // 在新标签页中打开
      window.open(url, '_blank');
    } else {
      // 在当前页面直接跳转
      window.location.href = url;
    }

    // 记录用户统计（总访问次数）
    userStatsManager.recordSiteVisit();

    // 更新卡片访问次数
    onSave({
      id,
      name,
      url,
      favicon,
      tags,
      note,
      visitCount: visitCount + 1,
      lastVisit: new Date().toISOString().split('T')[0],
    });
  }, [isMobile, searchInNewTab, url, id, name, favicon, tags, note, visitCount, onSave]);

  // 移动端长按菜单
  const handleLongPress = () => {
    if (isMobile) {
      setShowEditModal(true);
    }
  };

  const startLongPress = () => {
    if (isMobile) {
      longPressTimer.current = setTimeout(handleLongPress, 500);
    }
  };

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  // 右键菜单处理
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY });
  }, []);

  const handleCloseContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  // 右键菜单项
  const contextMenuItems: ContextMenuItem[] = [
    {
      icon: 'fa-solid fa-pen-to-square',
      label: '编辑卡片',
      onClick: () => {
        setShowEditModal(true);
      },
    },
    ...(onAddCard ? [{
      icon: 'fa-solid fa-plus',
      label: '新增卡片',
      onClick: () => {
        onAddCard();
      },
    }] : []),
  ];

  return (
    <>
      {/* 使用Tilt组件实现3D效果 */}
      <Tilt
        tiltEnable={!isMobile && !isDragging && !autoSortEnabled}
        tiltReverse={true} // 反转倾斜方向（按下效果）
        tiltMaxAngleX={25} // 增加X轴倾斜角度
        tiltMaxAngleY={25} // 增加Y轴倾斜角度
        perspective={1000}
        transitionSpeed={1000}
        scale={1.02}
        glareEnable={!isMobile && !autoSortEnabled}
        glareMaxOpacity={0.18}
        glareColor="lightblue"
        glarePosition="all"
      >
        {/* 简化的卡片容器 - 保留圆角 */}
        <motion.div
          data-website-card="true"
          data-acrylic-specular
          data-snow-surface="card"
          data-snow-id={id}
          data-snow-dragging={isDragging ? 'true' : undefined}
          data-snow-tilt-enabled={!isMobile && !isDragging && !autoSortEnabled ? 'true' : 'false'}
          className={`${getCardClasses()} relative rounded-xl acrylic-tinted acrylic-card-perf ${!isMobile && !isDragging ? 'hover:ring-1 hover:ring-white/40 hover:shadow-[0_12px_28px_-8px_rgba(0,0,0,0.22)] transition-shadow duration-200' : ''}`}
          style={{
            '--acrylic-tint-rgb': effectiveCardColor,
            '--acrylic-tint-alpha': cardOpacity,
            boxShadow: isDragging ? '0 20px 40px rgba(0,0,0,0.3)' : undefined, // 拖拽时添加阴影
          } as React.CSSProperties}
          animate={{
            opacity: isDragging ? 0.5 : 1,
            zIndex: isDragging ? 50 : 0,
            rotate: isDragging ? 5 : 0, // 拖拽时轻微旋转
            scale: isDragging ? 1.05 : 1, // 拖拽时轻微放大
          }}
          transition={{
            type: 'spring',
            stiffness: 200,
            damping: 15,
            duration: 0.2,
          }}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onTouchStart={startLongPress}
          onTouchEnd={clearLongPress}
          onTouchMove={clearLongPress}
          onTouchCancel={clearLongPress}
          onClick={handleCardClick}
          onContextMenu={handleContextMenu}
          whileTap={{
            scale: 0.95,
            filter: 'brightness(0.85)',
            transition: { duration: 0.1, ease: 'easeInOut' },
          }}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{
            opacity: 1,
            y: 0,
            transition: {
              duration: 0.4,
              ease: 'easeOut',
              delay: 0.05,
            },
          }}
          viewport={{ once: true }}
          ref={cardRef}
        >
          {/* 设置按钮 - 移动端隐藏，通过长按进入编辑 */}
          {!isMobile && (
            <div className={`absolute bottom-0.5 right-0.5 z-10`}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowEditModal(true);
                }}
                className={`p-1 text-white/50 hover:text-white select-none transition-all duration-500 ease-out ${isHovered ? 'opacity-100' : 'opacity-0'}`}
              >
                <i className="fa-solid fa-gear text-xs select-none"></i>
              </button>
            </div>
          )}

          <div className={`relative z-[3] h-full flex flex-col ${isMobile ? 'pt-1.5 pb-1' : 'pt-3'} select-none`}>
            {/* 网站图标和名称区域 */}
            <div className={`flex flex-col items-center ${isMobile ? 'px-0.5' : 'px-2'} select-none`}>
              <div
                className={`${isMobile ? 'w-7 h-7' : 'w-11 h-11 mb-1'} rounded-md overflow-hidden select-none relative`}
              >
                {faviconUrl ? (
                  <img
                    key={faviconUrl}
                    src={faviconUrl}
                    alt={`${name} favicon`}
                    className="w-full h-full object-contain select-none"
                    loading="lazy"
                    draggable="false"
                    onError={handleImgError}
                  />
                ) : (
                  <div className="w-full h-full rounded-md bg-white/10" aria-hidden="true" />
                )}
                {/* 状态指示器 */}
                {isLoading && (
                  <div
                    className={`absolute top-0 right-0 ${isMobile ? 'w-1.5 h-1.5' : 'w-2 h-2'} bg-yellow-400 rounded-full animate-pulse`}
                    title="加载中..."
                  ></div>
                )}
                {!isLoading && error && (
                  <div
                    className={`absolute top-0 right-0 ${isMobile ? 'w-1.5 h-1.5' : 'w-2 h-2'} bg-red-400 rounded-full`}
                    title="加载失败"
                  ></div>
                )}
              </div>
              <h3
                className={`${isMobile ? 'text-[10px] line-clamp-1 mt-0.5 px-0.5' : 'text-xs line-clamp-2 px-2 mt-1'} font-medium text-white text-center select-none`}
              >
                {name}
              </h3>
            </div>

            {/* 备注区域 - 移动端简化 */}
            {!isMobile && (
              <div className="px-2 mb-1 select-none">
                <p className="text-white/60 text-[0.65rem] text-center line-clamp-2 select-none">
                  {note || new URL(url).hostname}
                </p>
              </div>
            )}

            {/* 标签区域 - 移动端隐藏，严格单行截断不换行 */}
            {!isMobile && tags.length > 0 && (
              <div className="mt-0 px-2 pb-2 select-none">
                <div className="flex flex-nowrap items-center justify-center gap-1 overflow-hidden w-full select-none">
                  {tags.slice(0, 2).map((tag, tagIdx) => (
                    <span
                      key={`${tag}-${tagIdx}`}
                      title={tag}
                      className="px-1.5 py-0.5 bg-white/20 rounded-full text-[0.65rem] leading-tight text-white min-w-0 shrink truncate whitespace-nowrap select-none"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 访问次数显示 - 移动端隐藏 */}
            {visitCount > 0 && !isMobile && (
              <div className="px-2 pb-2 select-none">
                <div className="text-center">
                  <span
                    className="px-2 py-1 bg-blue-500/20 text-blue-200 rounded-full text-[0.65rem] border border-blue-300/30 select-none"
                  >
                    <i className="fa-solid fa-eye mr-1 select-none"></i>
                    <span className="select-none">{visitCount}次访问</span>
                  </span>
                </div>
              </div>
            )}

            {/* 占位空间，保持卡片高度一致 */}
            <div className="flex-1"></div>
          </div>

          {/* 拖拽时的占位提示 */}
          {isDragging && (
            <motion.div
              className="absolute inset-0 rounded-xl border-2 border-dashed border-white/50 bg-white/10 pointer-events-none flex items-center justify-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
                className="text-white/60 text-sm"
              >
                <i className="fa-solid fa-arrows-up-down-left-right"></i>
              </motion.div>
            </motion.div>
          )}
        </motion.div>
      </Tilt >

      {showEditModal && (
        <Suspense fallback={null}>
          <CardEditModal
            mode="edit"
            id={id}
            name={name}
            url={url}
            favicon={favicon}
            tags={tags}
            note={note}
            onClose={() => setShowEditModal(false)}
            onSave={(data) => {
              onSave(data);
              setShowEditModal(false);
              // 保存后触发同步
              onCardSave?.();
            }}
            onDelete={onDelete}
          />
        </Suspense>
      )}

      {/* 右键菜单 */}
      {contextMenu && (
        <Suspense fallback={null}>
          <ContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            items={contextMenuItems}
            onClose={handleCloseContextMenu}
          />
        </Suspense>
      )}
    </>
  );
});
