import React from 'react';

interface RailLoaderProps {
  label?: string;
  compact?: boolean;
}

export const RailLoader: React.FC<RailLoaderProps> = ({
  label = 'Loading railway schedules...',
  compact = false,
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center ${compact ? 'py-8' : 'py-16'} text-center`}
      role="status"
      aria-live="polite"
    >
      <div className="relative w-56 h-8 overflow-hidden">
        {/* Moving miniature express silhouette */}
        <div className="rr-loader-bar absolute top-0.5 left-0 flex items-center gap-1">
          <div className="w-7 h-3 bg-[#1D4ED8] dark:bg-blue-400 rounded-xs" />
          <div className="w-8 h-3 bg-[#0B1F3A] dark:bg-slate-200 rounded-xs" />
          <div className="w-9 h-3 bg-[#EA580C] rounded-r-full rounded-l-xs" />
        </div>
        {/* Track rail line */}
        <div className="absolute bottom-2 left-0 right-0 h-[2px] bg-slate-300 dark:bg-slate-700" />
        <div
          className="absolute bottom-1 left-0 right-0 h-1 opacity-60"
          style={{
            backgroundImage: 'repeating-linear-gradient(90deg, #64748B 0 4px, transparent 4px 12px)',
          }}
        />
      </div>
      {label && <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">{label}</p>}
    </div>
  );
};
