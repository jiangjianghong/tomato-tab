import { motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { useEffect, useRef } from 'react';
import { EASE_EXIT, useMotionPresets } from '@/lib/motionPresets';

export interface ContextMenuItem {
  icon: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const { popoverTransition } = useMotionPresets();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // 全局监听点击外部、滚动、缩放、失焦与 ESC，确保右键菜单在任意情况下都能可靠收起
  useEffect(() => {
    const handlePointerDownOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onCloseRef.current();
      }
    };

    const handleScroll = () => {
      onCloseRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };

    const handleBlur = () => {
      onCloseRef.current();
    };

    document.addEventListener('pointerdown', handlePointerDownOutside, true);
    document.addEventListener('scroll', handleScroll, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScroll);
    window.addEventListener('blur', handleBlur);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside, true);
      document.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScroll);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // 计算菜单位置，确保不超出屏幕
  const adjustPosition = () => {
    const menuWidth = 180;
    const menuHeight = items.length * 44 + 16;
    const padding = 8;

    let adjustedX = x;
    let adjustedY = y;

    if (x + menuWidth > window.innerWidth - padding) {
      adjustedX = window.innerWidth - menuWidth - padding;
    }

    if (y + menuHeight > window.innerHeight - padding) {
      adjustedY = window.innerHeight - menuHeight - padding;
    }

    adjustedX = Math.max(padding, adjustedX);
    adjustedY = Math.max(padding, adjustedY);

    return { x: adjustedX, y: adjustedY };
  };

  const position = adjustPosition();
  const originX = position.x < x ? 'right' : 'left';
  const originY = position.y < y ? 'bottom' : 'top';

  const content = (
    <div key="context-menu-layer">
      {/* 全屏透明捕获层：点击或右键其他任意位置立即关闭，且拦截穿透点击 */}
      <div
        className="fixed inset-0 z-[99998] bg-transparent"
        onPointerDown={(e) => {
          e.stopPropagation();
          onCloseRef.current();
        }}
        onMouseDown={(e) => {
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.stopPropagation();
          onCloseRef.current();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onCloseRef.current();
        }}
        aria-hidden="true"
      />

      <motion.div
        ref={menuRef}
        data-acrylic-specular
        className="fixed z-[99999] min-w-[180px] py-1.5 acrylic-elevated rounded-xl overflow-hidden"
        style={{
          left: position.x,
          top: position.y,
          transformOrigin: `${originY} ${originX}`,
        }}
        initial={{ opacity: 0, scale: 0.92, y: -6 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: popoverTransition }}
        exit={{
          opacity: 0,
          scale: 0.94,
          y: -4,
          transition: { duration: 0.12, ease: EASE_EXIT },
        }}
      >
        {items.map((item, index) => (
          <motion.button
            key={index}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              item.onClick();
              onCloseRef.current();
            }}
            className={`relative z-[3] w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors duration-150 cursor-pointer
              ${
                item.danger
                  ? 'text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15'
                  : 'text-slate-800 hover:bg-black/5 dark:text-slate-100 dark:hover:bg-white/10'
              }`}
            whileHover={{ x: 4 }}
            whileTap={{ scale: 0.98 }}
            transition={{ duration: 0.1 }}
          >
            <i className={`${item.icon} w-4 text-center opacity-70`}></i>
            <span className="text-sm font-medium">{item.label}</span>
          </motion.button>
        ))}
      </motion.div>
    </div>
  );

  if (typeof document === 'undefined') {
    return content;
  }

  return createPortal(content, document.body);
}

// 阻止默认右键菜单的 Hook
export function usePreventDefaultContextMenu(targetRef?: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const target = targetRef?.current || document;

    const handleContextMenu = (e: Event) => {
      e.preventDefault();
    };

    target.addEventListener('contextmenu', handleContextMenu);
    return () => {
      target.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [targetRef]);
}
