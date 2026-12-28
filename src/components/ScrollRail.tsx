import React, { useRef } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';

interface ScrollRailProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
}

export const ScrollRail: React.FC<ScrollRailProps> = ({
  title,
  subtitle,
  icon,
  actionLabel,
  onAction,
  children,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const amount = Math.max(280, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir * amount, behavior: 'smooth' });
  };

  return (
    <section className="relative group/rail">
      <div className="flex items-end justify-between gap-3 mb-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {icon}
            <h2 className="font-display text-sm sm:text-[15px] font-extrabold uppercase tracking-[0.06em] text-[#F4F7FB] truncate">
              {title}
            </h2>
          </div>
          {subtitle && <p className="text-[11px] text-[#8996A8] mt-0.5 truncate">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center gap-1 text-xs font-bold accent-text hover:underline cursor-pointer"
            >
              <span>{actionLabel}</span>
              <CaretRight size={14} weight="bold" />
            </button>
          )}

          {/* Prime Video style subtle desktop carousel arrows */}
          <div className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollByDir(-1)}
              aria-label={`Rolar ${title} para esquerda`}
              className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.15] border border-white/10 text-slate-200 flex items-center justify-center transition cursor-pointer"
            >
              <CaretLeft size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => scrollByDir(1)}
              aria-label={`Rolar ${title} para direita`}
              className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.15] border border-white/10 text-slate-200 flex items-center justify-center transition cursor-pointer"
            >
              <CaretRight size={14} weight="bold" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar pb-2 snap-x scroll-smooth"
      >
        {children}
      </div>
    </section>
  );
};
