import React, { useRef } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';

interface ScrollRailProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  hideControls?: boolean;
  children: React.ReactNode;
}

export const ScrollRail: React.FC<ScrollRailProps> = ({
  title,
  subtitle,
  badge,
  actionLabel,
  onAction,
  hideControls = false,
  children,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const amount = Math.max(320, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir * amount, behavior: 'smooth' });
  };

  return (
    <section className="relative group/rail">
      <div className="flex items-end justify-between gap-4 mb-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="font-display text-[19px] sm:text-[22px] font-bold leading-[1.18] tracking-[-0.02em] text-ink truncate">
              {title}
            </h2>
            {badge && <div className="shrink-0 flex items-center">{badge}</div>}
          </div>
          {subtitle && <p className="text-[13px] text-muted mt-0.5 truncate">{subtitle}</p>}
        </div>

        {!hideControls && (
          <div className="flex items-center gap-3 shrink-0">
            {actionLabel && onAction && (
              <button
                type="button"
                data-tv-skip="true"
                onClick={onAction}
                className="group/act inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
              >
                <span>{actionLabel}</span>
                <CaretRight
                  size={14}
                  weight="bold"
                  className="transition-transform duration-200 group-hover/act:translate-x-0.5 text-accent"
                />
              </button>
            )}

            <div className="hidden md:flex items-center gap-1.5 opacity-0 group-hover/rail:opacity-100 transition-opacity duration-200">
              <button
                type="button"
                data-tv-skip="true"
                onClick={() => scrollByDir(-1)}
                aria-label={`Rolar ${title} para esquerda`}
                className="w-8 h-8 rounded-[10px] bg-surface/90 hover:bg-elevated border border-white/[0.08] text-ink flex items-center justify-center transition cursor-pointer"
              >
                <CaretLeft size={15} weight="bold" />
              </button>
              <button
                type="button"
                data-tv-skip="true"
                onClick={() => scrollByDir(1)}
                aria-label={`Rolar ${title} para direita`}
                className="w-8 h-8 rounded-[10px] bg-surface/90 hover:bg-elevated border border-white/[0.08] text-ink flex items-center justify-center transition cursor-pointer"
              >
                <CaretRight size={15} weight="bold" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Generous padding + data-tv-rail guarantees deterministic left/right D-Pad traversal all the way to the end without jumping rows */}
      <div
        ref={scrollerRef}
        data-tv-rail="horizontal"
        className="flex items-start gap-5 overflow-x-auto no-scrollbar py-4 -my-3 px-5 -mx-5"
      >
        {children}
      </div>
    </section>
  );
};
