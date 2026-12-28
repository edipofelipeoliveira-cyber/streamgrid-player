import React from 'react';

interface VistunoLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  kidsMode?: boolean;
}

export const VistunoLogo: React.FC<VistunoLogoProps> = ({
  size = 'md',
  showWordmark = true,
  subtitle,
  kidsMode = false,
}) => {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';
  const gradId = React.useId();

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 120 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
      >
        <defs>
          <linearGradient id={`${gradId}-l`} x1="12" y1="12" x2="58" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={kidsMode ? '#FF7AC6' : 'var(--accent-primary)'} />
            <stop offset="100%" stopColor={kidsMode ? '#FFB84D' : 'var(--accent-secondary)'} />
          </linearGradient>
          <linearGradient id={`${gradId}-r`} x1="108" y1="12" x2="48" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={kidsMode ? '#25DCC3' : 'var(--accent-primary)'} />
            <stop offset="52%" stopColor={kidsMode ? '#38BDF8' : 'var(--accent-primary)'} />
            <stop offset="100%" stopColor={kidsMode ? '#7C3AED' : 'var(--accent-secondary)'} />
          </linearGradient>
        </defs>
        {/* Left ribbon wing */}
        <path
          d="M12 14H35C39.5 14 43.6 16.5 45.8 20.4L64 54C57 62 46 65 37 59L12 14Z"
          fill={`url(#${gradId}-l)`}
        />
        {/* Right converging ribbon */}
        <path
          d="M108 14H85C80.5 14 76.4 16.5 74.2 20.4L55.5 54C49.5 64 40 66.5 34 63.5L49.5 91.5C54 99.5 65.5 99.5 70 91.5L108 14Z"
          fill={`url(#${gradId}-r)`}
        />
      </svg>

      {showWordmark && (
        <div className="min-w-0 leading-none">
          <div className="flex items-center gap-1.5">
            <span className={`font-display ${textSize} font-extrabold tracking-[0.06em] text-ink`}>
              VISTUNO
            </span>
            {kidsMode && (
              <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-accent to-accent-alt text-accent-fg text-[10px] font-extrabold tracking-wider uppercase">
                KIDS
              </span>
            )}
          </div>
          {subtitle && (
            <span className="block text-[10px] text-muted font-medium mt-0.5 truncate max-w-[150px]">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
