import React from 'react';

interface Top10RankProps {
  rank: number; // 1..10
}

/**
 * Cinema-grade vector Top 10 rank numeral (1..10).
 * Uses a 2-layer SVG technique (thick rounded stroke behind + 100% opaque gradient fill on top),
 * which completely eliminates variable-font internal contour artifacts (such as the classic CSS
 * -webkit-text-stroke seam inside digits 5, 6, 8, 9) while staying razor-sharp at 4K/Retina.
 */
export const Top10Rank: React.FC<Top10RankProps> = ({ rank }) => {
  const uid = React.useId();
  const isTwoDigits = rank >= 10;
  const viewBoxWidth = isTwoDigits ? 124 : 78;
  const isFirst = rank === 1;

  return (
    <svg
      viewBox={`0 0 ${viewBoxWidth} 116`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${
        isTwoDigits ? 'w-[86px] sm:w-[106px]' : 'w-[58px] sm:w-[70px]'
      } h-[90px] sm:h-[112px] shrink-0 select-none overflow-visible`}
    >
      <defs>
        {/* 100% opaque Midnight Navy fill so zero internal glyph seams ever show through */}
        <linearGradient id={`${uid}-fill`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#162238" />
          <stop offset="55%" stopColor="#0E1728" />
          <stop offset="100%" stopColor="#080D16" />
        </linearGradient>

        {/* Crisp metallic rim stroke (subtle Electric Turquoise accent on #1, clean silver-slate on #2-#10) */}
        <linearGradient id={`${uid}-stroke`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isFirst ? '#25DCC3' : '#DCE4F0'} stopOpacity={isFirst ? '0.95' : '0.78'} />
          <stop offset="55%" stopColor={isFirst ? '#477CF5' : '#8996A8'} stopOpacity={isFirst ? '0.8' : '0.52'} />
          <stop offset="100%" stopColor={isFirst ? '#25DCC3' : '#52627A'} stopOpacity="0.38" />
        </linearGradient>

        <filter id={`${uid}-shadow`} x="-20%" y="-15%" width="145%" height="145%">
          <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#000000" floodOpacity="0.78" />
        </filter>
      </defs>

      <g filter={`url(#${uid}-shadow)`}>
        {/* Layer 1 (Back): Outer silhouette stroke only */}
        <text
          x={viewBoxWidth / 2}
          y="98"
          textAnchor="middle"
          fontFamily="'Plus Jakarta Sans', 'Manrope', system-ui, sans-serif"
          fontWeight="800"
          fontSize={isTwoDigits ? '92' : '106'}
          letterSpacing={isTwoDigits ? '-6' : '-2'}
          fill="none"
          stroke={`url(#${uid}-stroke)`}
          strokeWidth="6"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {rank}
        </text>

        {/* Layer 2 (Front): 100% opaque fill cleanly masks all internal font path overlaps */}
        <text
          x={viewBoxWidth / 2}
          y="98"
          textAnchor="middle"
          fontFamily="'Plus Jakarta Sans', 'Manrope', system-ui, sans-serif"
          fontWeight="800"
          fontSize={isTwoDigits ? '92' : '106'}
          letterSpacing={isTwoDigits ? '-6' : '-2'}
          fill={`url(#${uid}-fill)`}
        >
          {rank}
        </text>
      </g>
    </svg>
  );
};
