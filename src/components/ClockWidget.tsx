import React, { useEffect, useState } from 'react';

interface ClockWidgetProps {
  showDate?: boolean;
  locale?: string;
  compact?: boolean;
}

export const ClockWidget: React.FC<ClockWidgetProps> = ({
  showDate = false,
  locale = 'pt-BR',
  compact = false,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 10_000);
    return () => window.clearInterval(id);
  }, []);

  const timeStr = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);

  const dateStr = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  })
    .format(now)
    .replace(/\.$/, '');

  const revealDate = showDate || hovered;

  if (compact) {
    return (
      <span
        title={`${dateStr} · ${timeStr}`}
        className="font-mono-meta text-[12px] font-medium tracking-tight text-ink/85 tabular-nums select-none"
      >
        {timeStr}
      </span>
    );
  }

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={`${dateStr} · ${timeStr}`}
      aria-label={`Agora são ${timeStr}, ${dateStr}`}
      className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-surface/75 backdrop-blur-xl px-3.5 h-9 text-ink select-none transition-all duration-300 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
    >
      <span
        className={`overflow-hidden whitespace-nowrap font-sans text-[11px] font-medium capitalize text-muted transition-all duration-300 ${
          revealDate ? 'max-w-[140px] opacity-100' : 'max-w-0 opacity-0 -mr-2.5'
        }`}
      >
        {dateStr}
      </span>
      {revealDate && <span className="h-3 w-px bg-white/15 shrink-0" />}
      <span className="font-mono-meta text-[13px] font-semibold tracking-[0.02em] text-ink tabular-nums">
        {timeStr}
      </span>
    </div>
  );
};
