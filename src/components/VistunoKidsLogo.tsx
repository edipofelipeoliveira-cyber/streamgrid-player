import React, { useState } from 'react';

interface VistunoKidsLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Dedicated colorful VISTUNO KIDS emblem.
 * Automatically displays `public/vistuno-kids-logo.png` once generated in Nano Banana,
 * with a vibrant bubbly playful fallback logo until then.
 */
export const VistunoKidsLogo: React.FC<VistunoKidsLogoProps> = ({ size = 'md' }) => {
  const [customFailed, setCustomFailed] = useState(false);
  const envBase = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
  const customLogoUrl = `${envBase.replace(/\/+$/, '')}/vistuno-kids-logo.png`;
  const uid = React.useId();

  const imgHeight = size === 'sm' ? 'h-8 sm:h-9' : size === 'lg' ? 'h-16 sm:h-24' : 'h-10 sm:h-12';
  const iconDim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-16 h-16' : 'w-10 h-10';
  const titleSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-3xl sm:text-4xl' : 'text-xl';

  if (!customFailed) {
    return (
      <img
        src={customLogoUrl}
        alt="VISTUNO KIDS"
        onError={() => setCustomFailed(true)}
        className={`${imgHeight} w-auto object-contain select-none drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]`}
      />
    );
  }

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative">
        <svg viewBox="0 0 120 110" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${iconDim} shrink-0 drop-shadow-[0_6px_14px_rgba(255,107,181,0.35)]`}>
          <defs>
            <linearGradient id={`${uid}-kl`} x1="10" y1="10" x2="62" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF6BB5" />
              <stop offset="55%" stopColor="#FFB84D" />
              <stop offset="100%" stopColor="#FFE14D" />
            </linearGradient>
            <linearGradient id={`${uid}-kr`} x1="110" y1="12" x2="46" y2="100" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#25DCC3" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
          <path
            d="M12 16C12 14.9 12.9 14 14 14H35C39.5 14 43.6 16.5 45.8 20.4L64 54C57 62 46 65 37 59L12 16Z"
            fill={`url(#${uid}-kl)`}
          />
          <path
            d="M108 16C108 14.9 107.1 14 106 14H85C80.5 14 76.4 16.5 74.2 20.4L55.5 54C49.5 64 40 66.5 34 63.5L49.5 91.5C54 99.5 65.5 99.5 70 91.5L108 16Z"
            fill={`url(#${uid}-kr)`}
          />
          {/* Playful sunny sparkle star */}
          <path
            d="M60 6L62.8 14.2L71 17L62.8 19.8L60 28L57.2 19.8L49 17L57.2 14.2L60 6Z"
            fill="#FFE14D"
          />
        </svg>
      </div>

      <div className="flex items-center gap-2 leading-none">
        <span className={`font-display ${titleSize} font-extrabold tracking-[0.04em] text-white`}>
          VISTUNO
        </span>
        <span
          className={`px-2.5 py-1 rounded-full font-display font-black uppercase tracking-wider text-[#121633] shadow-lg ${
            size === 'lg' ? 'text-sm px-3.5 py-1.5' : 'text-[10px]'
          }`}
          style={{
            background: 'linear-gradient(135deg, #FFE14D 0%, #FF8A4C 52%, #FF5FA2 100%)',
          }}
        >
          KIDS
        </span>
      </div>
    </div>
  );
};
