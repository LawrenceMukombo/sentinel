import React from 'react';

interface EmblemProps {
  className?: string;
}

/**
 * Stylized Republic of Zambia Coat of Arms emblem (vector illustration for Sandbox Demo).
 * Features the Victoria Falls black/white wavy shield, golden Fish Eagle crest,
 * emerald base, and "ONE ZAMBIA, ONE NATION" motto ribbon.
 */
export const ZambiaCoatOfArms: React.FC<EmblemProps> = ({ className = 'h-12 w-12' }) => (
  <svg
    viewBox="0 0 100 110"
    className={className}
    role="img"
    aria-label="Republic of Zambia Coat of Arms Emblem"
  >
    {/* Golden Fish Eagle Crest */}
    <path
      d="M50 8 C42 10, 32 15, 22 22 C31 23, 38 22, 44 20 L48 27 L52 27 L56 20 C62 22, 69 23, 78 22 C68 15, 58 10, 50 8 Z"
      fill="#d4a017"
      stroke="#8c6700"
      strokeWidth="1.2"
    />
    <circle cx="50" cy="14" r="3.2" fill="#f8fafc" stroke="#8c6700" strokeWidth="1" />

    {/* Crossed Pick & Hoe behind shield */}
    <line x1="25" y1="30" x2="75" y2="78" stroke="#c59300" strokeWidth="3" strokeLinecap="round" />
    <line x1="75" y1="30" x2="25" y2="78" stroke="#c59300" strokeWidth="3" strokeLinecap="round" />

    {/* Central Shield with Victoria Falls wavy vertical stripes */}
    <path
      d="M31 29 H69 V58 C69 74, 58 84, 50 88 C42 84, 31 74, 31 58 Z"
      fill="#0f1f33"
      stroke="#d4a017"
      strokeWidth="2.4"
    />
    <clipPath id="zm-shield-clip">
      <path d="M32.5 30.5 H67.5 V58 C67.5 72.5, 57.5 82.2, 50 86 C42.5 82.2, 32.5 72.5, 32.5 58 Z" />
    </clipPath>
    <g clipPath="url(#zm-shield-clip)">
      {[37, 45, 53, 61].map((x) => (
        <path
          key={x}
          d={`M${x} 28 Q${x + 2.5} 38, ${x} 48 T${x} 68 T${x} 88`}
          fill="none"
          stroke="#ffffff"
          strokeWidth="3.2"
        />
      ))}
    </g>

    {/* Emerald Base Mound */}
    <path d="M18 90 Q50 82, 82 90 L78 96 Q50 90, 22 96 Z" fill="#147a3d" stroke="#0d572a" strokeWidth="1" />

    {/* National Motto Ribbon */}
    <rect x="14" y="94" width="72" height="12" rx="3" fill="#fdf7e3" stroke="#c59300" strokeWidth="1.2" />
    <text
      x="50"
      y="102.5"
      textAnchor="middle"
      fontSize="6.2"
      fontWeight="700"
      fill="#0b1f3a"
      fontFamily="IBM Plex Sans, sans-serif"
    >
      ONE ZAMBIA · ONE NATION
    </text>
  </svg>
);

/**
 * Official Zambia Police Service Emblem (user-supplied asset in public/images/).
 */
export const ZambiaPoliceCrest: React.FC<EmblemProps> = ({ className = 'h-12 w-12' }) => (
  <img
    src="/images/zambia-police-emblem.png"
    alt="Zambia Police Service Official Emblem"
    className={`object-contain rounded bg-white/95 p-0.5 shadow-xs ${className}`}
  />
);

/**
 * Official Zambia Police Service Flag (user-supplied asset in public/images/).
 */
export const ZambiaPoliceFlag: React.FC<EmblemProps> = ({ className = 'h-8 w-12' }) => (
  <img
    src="/images/zambia-police-flag.png"
    alt="Zambia Police Service Flag"
    className={`object-cover rounded border border-white/25 shadow-xs ${className}`}
  />
);

/**
 * Subtle 4-color Zambian National Ribbon accent bar (Emerald, Crimson, Black, Copper).
 */
export const ZambiaNationalRibbon: React.FC<{ className?: string }> = ({ className = 'h-1 w-full' }) => (
  <div className={`flex overflow-hidden ${className}`} aria-hidden="true">
    <div className="flex-1 bg-[#147a3d]" />
    <div className="w-8 bg-[#c81e1e]" />
    <div className="w-8 bg-[#0f172a]" />
    <div className="w-8 bg-[#ef7d00]" />
  </div>
);
