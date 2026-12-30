import React, { useEffect, useState } from 'react';
import { Clock } from '@phosphor-icons/react';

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
        className="font-mono-meta text-[12px] font-medium tracking-[0.04em] text-ink/75 tabular-nums select-none"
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
      className="inline-flex items-center gap-1.5 px-1 py-0.5 text-ink/75 hover:text-ink select-none transition-colors duration-200"
      style={{ textShadow: '0 1px 8px rgba(0, 0, 0, 0.85)' }}
    >
      <span
        className={`overflow-hidden whitespace-nowrap font-sans text-[11px] font-normal capitalize text-ink/60 transition-all duration-300 ${
          revealDate ? 'max-w-[140px] opacity-100 mr-0.5' : 'max-w-0 opacity-0 -mr-1.5'
        }`}
      >
        {dateStr}
      </span>
      <Clock size={14} weight="regular" className="text-ink/60 shrink-0" />
      <span className="font-mono-meta text-[13.5px] font-medium tracking-[0.04em] tabular-nums">
        {timeStr}
      </span>
    </div>
  );
};
