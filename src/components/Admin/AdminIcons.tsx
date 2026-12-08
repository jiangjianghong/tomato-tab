import type { SVGProps } from 'react';
import type { AdminTabId } from './adminTypes';

type IconProps = SVGProps<SVGSVGElement> & {
  size?: number;
};

function createIconProps(size: number, props: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 20 20',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    ...props,
  };
}

/** 定制扁平几何番茄标识：纯色果身 + 舒展叶蒂，无渐变，辨识度高 */
export function TomatoBrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <path
        d="M12 6.2C16.8 6.2 20.5 9.4 20.5 14.3C20.5 18.8 16.9 21.5 12 21.5C7.1 21.5 3.5 18.8 3.5 14.3C3.5 9.4 7.2 6.2 12 6.2Z"
        fill="#D63638"
      />
      <path
        d="M12 6.6C11.4 4.7 9.4 3.4 7.4 3.8C8.6 5.2 9.9 6.2 11.2 6.9M12 6.6C12.6 4.7 14.6 3.4 16.6 3.8C15.4 5.2 14.1 6.2 12.8 6.9M12 6.6V3"
        stroke="#1F7A54"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 11.8C8.4 10.6 9.3 9.8 10.4 9.5"
        stroke="#FFFFFF"
        strokeOpacity="0.45"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DashboardIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <rect x="2.75" y="2.75" width="6" height="6" rx="1.25" />
      <rect x="11.25" y="2.75" width="6" height="6" rx="1.25" />
      <rect x="2.75" y="11.25" width="6" height="6" rx="1.25" />
      <rect x="11.25" y="11.25" width="6" height="6" rx="1.25" />
    </svg>
  );
}

export function UsersIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <circle cx="8" cy="6.5" r="2.75" />
      <path d="M3 16.25c.6-2.45 2.55-3.75 5-3.75s4.4 1.3 5 3.75" />
      <circle cx="14.25" cy="7.5" r="2" />
      <path d="M14.75 12.75c1.55.35 2.7 1.35 3.1 3.25" />
    </svg>
  );
}

export function AnalyticsIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M3.25 16.25h13.5" />
      <path d="M5.5 13.25V9.5" />
      <path d="M10 13.25V5.25" />
      <path d="M14.5 13.25V7.75" />
    </svg>
  );
}

export function RealtimeIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M2.75 10.25h3.2l1.85-4.5 2.85 8.5 2.1-5.25 1.3 1.25h3.2" />
    </svg>
  );
}

export function AnnouncementsIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M4.25 8.25h3.5l7.25-3.5v10.5l-7.25-3.5h-3.5a1 1 0 0 1-1-1v-1.5a1 1 0 0 1 1-1Z" />
      <path d="M6.75 11.75 7.5 15.75" />
    </svg>
  );
}

export function LogsIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <rect x="4" y="3" width="12" height="14" rx="1.75" />
      <path d="M7 7.25h6" />
      <path d="M7 10.25h6" />
      <path d="M7 13.25h3.75" />
    </svg>
  );
}

export function SystemIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <rect x="3" y="3.75" width="14" height="4.75" rx="1.25" />
      <rect x="3" y="11.5" width="14" height="4.75" rx="1.25" />
      <circle cx="6.25" cy="6.125" r="0.6" fill="currentColor" stroke="none" />
      <circle cx="6.25" cy="13.875" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function NavTabIcon({ tab, size = 16, className }: { tab: AdminTabId; size?: number; className?: string }) {
  switch (tab) {
    case 'dashboard':
      return <DashboardIcon size={size} className={className} />;
    case 'users':
      return <UsersIcon size={size} className={className} />;
    case 'analytics':
      return <AnalyticsIcon size={size} className={className} />;
    case 'realtime':
      return <RealtimeIcon size={size} className={className} />;
    case 'content':
      return <AnnouncementsIcon size={size} className={className} />;
    case 'logs':
      return <LogsIcon size={size} className={className} />;
    case 'system':
      return <SystemIcon size={size} className={className} />;
  }
}

export function SearchIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.2 13.2 3.55 3.55" />
    </svg>
  );
}

export function RefreshIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M16.25 10a6.25 6.25 0 1 1-1.55-4.12" />
      <path d="M16.25 3.75v3h-3" />
    </svg>
  );
}

export function ArrowLeftIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M15.5 10H4.5" />
      <path d="M9.25 5.25 4.5 10l4.75 4.75" />
    </svg>
  );
}

export function ExternalLinkIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M11.5 3.75h4.75V8.5" />
      <path d="M9 11 16.25 3.75" />
      <path d="M15.25 11.75v3a1.5 1.5 0 0 1-1.5 1.5h-8.5a1.5 1.5 0 0 1-1.5-1.5v-8.5a1.5 1.5 0 0 1 1.5-1.5h3" />
    </svg>
  );
}

export function CopyIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <rect x="7" y="7" width="9.25" height="9.25" rx="1.5" />
      <path d="M4.75 13h-.5a1.25 1.25 0 0 1-1.25-1.25v-7A1.25 1.25 0 0 1 4.25 3.5h7A1.25 1.25 0 0 1 12.5 4.75v.5" />
    </svg>
  );
}

export function CheckIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="m4.5 10.25 3.75 3.75 7.25-7.75" />
    </svg>
  );
}

export function CloseIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="m5 5 10 10" />
      <path d="m15 5-10 10" />
    </svg>
  );
}

export function MenuIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M3.5 5.5h13" />
      <path d="M3.5 10h13" />
      <path d="M3.5 14.5h13" />
    </svg>
  );
}

export function PlusIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M10 4.25v11.5" />
      <path d="M4.25 10h11.5" />
    </svg>
  );
}

export function SunIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <circle cx="10" cy="10" r="3.25" />
      <path d="M10 2.75v1.5M10 15.75v1.5M2.75 10h1.5M15.75 10h1.5M4.87 4.87l1.06 1.06M14.07 14.07l1.06 1.06M15.13 4.87l-1.06 1.06M5.93 14.07l-1.06 1.06" />
    </svg>
  );
}

export function MoonIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M15.75 11.9a6 6 0 0 1-7.65-7.65 6.25 6.25 0 1 0 7.65 7.65Z" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="m7.75 5.25 4.75 4.75-4.75 4.75" />
    </svg>
  );
}

export function ShieldIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M10 2.75 16 5v4.75c0 3.7-2.55 6.35-6 7.5-3.45-1.15-6-3.8-6-7.5V5l6-2.25Z" />
    </svg>
  );
}

export function ChatIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...createIconProps(size, props)}>
      <path d="M4.25 4.25h11.5a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H8.5l-3.75 2.5v-2.5h-.5a1.5 1.5 0 0 1-1.5-1.5v-7a1.5 1.5 0 0 1 1.5-1.5Z" />
    </svg>
  );
}
