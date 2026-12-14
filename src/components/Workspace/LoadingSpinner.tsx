import TomatoIcon from '@/components/TomatoIcon';

interface LoadingSpinnerProps {
  message?: string;
}

export default function LoadingSpinner({ message = '正在加载...' }: LoadingSpinnerProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <div className="w-12 h-12 rounded-2xl acrylic-subpanel flex items-center justify-center">
        <TomatoIcon size={34} variant="spin" />
      </div>
      <p className="text-slate-500 dark:text-slate-400 text-xs mt-3.5 font-medium">
        {message}
      </p>
    </div>
  );
}
