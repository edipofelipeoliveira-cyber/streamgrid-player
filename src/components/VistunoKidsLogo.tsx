import React, { useState } from 'react';

interface VistunoKidsLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Official VISTUNO KIDS emblem using the brand's new vibrant colorful V mark
 * (`public/vistuno-kids-mark.png`) paired with clean playful typography.
 */
export const VistunoKidsLogo: React.FC<VistunoKidsLogoProps> = ({ size = 'md' }) => {
  const [customLogoFailed, setCustomLogoFailed] = useState(false);
  const [markFailed, setMarkFailed] = useState(false);
  const envBase = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
  const base = envBase.replace(/\/+$/, '');
  const customKidsLogoUrl = `${base}/kids/logo-kids-custom.png?v=2`;
  const kidsMarkUrl = `${base}/vistuno-kids-mark.png`;
  const uid = React.useId();

  const customImgHeight = size === 'sm' ? 'h-9' : size === 'lg' ? 'h-24 sm:h-28' : 'h-11 sm:h-12';
  const imgHeight = size === 'sm' ? 'h-7' : size === 'lg' ? 'h-16 sm:h-20' : 'h-9 sm:h-10';
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-16 h-16' : 'w-9 h-9';
  const titleSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-3xl sm:text-4xl' : 'text-xl';

  if (!customLogoFailed) {
    return (
      <div className="inline-flex items-center select-none">
        <img
          src={customKidsLogoUrl}
          alt="VISTUNO KIDS"
          onError={() => setCustomLogoFailed(true)}
          className={`${customImgHeight} w-auto object-contain shrink-0 drop-shadow-[0_6px_16px_rgba(0,0,0,0.45)]`}
        />
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2.5 sm:gap-3 select-none">
      {!markFailed ? (
        <img
          src={kidsMarkUrl}
          alt="VISTUNO KIDS"
          onError={() => setMarkFailed(true)}
          className={`${imgHeight} w-auto object-contain shrink-0 drop-shadow-[0_6px_16px_rgba(0,0,0,0.42)]`}
        />
      ) : (
        <svg
          viewBox="0 0 120 110"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`${iconDim} shrink-0 drop-shadow-[0_6px_14px_rgba(255,107,181,0.35)]`}
        >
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
        </svg>
      )}

      <div className="flex items-center gap-2 leading-none">
        <span className={`font-display ${titleSize} font-extrabold tracking-[0.06em] text-white`}>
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
