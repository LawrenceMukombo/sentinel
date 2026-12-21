import React from 'react';
import type { BuiltInLogoId, OrganizationConfig } from '../../types/orgConfig';
import { ZambiaCoatOfArms } from './ZambiaEmblems';

interface OrganizationEmblemProps {
  config: OrganizationConfig;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-14 w-14',
};

const SovereignShieldSvg: React.FC<{ accent: string; highlight: string; label: string }> = ({
  accent,
  highlight,
  label,
}) => (
  <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={label}>
    <defs>
      <linearGradient id="shield-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={accent} />
        <stop offset="100%" stopColor="#091526" />
      </linearGradient>
    </defs>
    <path
      d="M50 8 L84 22 V52 C84 72 68 86 50 94 C32 86 16 72 16 52 V22 Z"
      fill="url(#shield-bg)"
      stroke={highlight}
      strokeWidth="4"
    />
    <path
      d="M50 22 L57 38 L74 39 L61 50 L65 67 L50 58 L35 67 L39 50 L26 39 L43 38 Z"
      fill={highlight}
    />
  </svg>
);

const IntelCompassSvg: React.FC<{ accent: string; highlight: string; label: string }> = ({
  accent,
  highlight,
  label,
}) => (
  <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={label}>
    <circle cx="50" cy="50" r="44" fill="#0b1526" stroke={highlight} strokeWidth="3.5" />
    <circle cx="50" cy="50" r="32" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="5 3" />
    <polygon points="50,12 58,42 88,50 58,58 50,88 42,58 12,50 42,42" fill={highlight} />
    <circle cx="50" cy="50" r="7" fill={accent} stroke="#ffffff" strokeWidth="2" />
  </svg>
);

const GlobalInterpolSvg: React.FC<{ accent: string; highlight: string; label: string }> = ({
  accent,
  highlight,
  label,
}) => (
  <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={label}>
    <circle cx="50" cy="50" r="44" fill={accent} stroke={highlight} strokeWidth="3.5" />
    <ellipse cx="50" cy="50" rx="22" ry="42" fill="none" stroke={highlight} strokeWidth="2.2" />
    <line x1="8" y1="50" x2="92" y2="50" stroke={highlight} strokeWidth="2.2" />
    <path d="M14 32 Q50 40 86 32" fill="none" stroke={highlight} strokeWidth="2" />
    <path d="M14 68 Q50 60 86 68" fill="none" stroke={highlight} strokeWidth="2" />
    <line x1="50" y1="8" x2="50" y2="92" stroke="#ffffff" strokeWidth="2.8" />
    <circle cx="50" cy="50" r="6" fill="#ffffff" />
  </svg>
);

export const LogoPreviewGraphic: React.FC<{
  logoId: BuiltInLogoId;
  customLogoDataUrl?: string;
  accentColor: string;
  highlightColor: string;
  alt: string;
}> = ({ logoId, customLogoDataUrl, accentColor, highlightColor, alt }) => {
  if (logoId === 'custom' && customLogoDataUrl) {
    return (
      <img
        src={customLogoDataUrl}
        alt={alt}
        className="h-full w-full object-contain rounded-full"
      />
    );
  }

  switch (logoId) {
    case 'zps-badge':
      return (
        <img
          src="/images/zambia-police-badge.jpg"
          alt={alt}
          className="h-full w-full object-cover rounded-full scale-105"
        />
      );
    case 'zps-emblem':
      return (
        <div className="flex h-full w-full items-center justify-center rounded-full bg-white/95 p-1">
          <img
            src="/images/zambia-police-emblem.png"
            alt={alt}
            className="h-full w-full object-contain"
          />
        </div>
      );
    case 'zambia-coat-of-arms':
      return <ZambiaCoatOfArms className="h-full w-full" />;
    case 'intel-compass':
      return <IntelCompassSvg accent={accentColor} highlight={highlightColor} label={alt} />;
    case 'global-interpol':
      return <GlobalInterpolSvg accent={accentColor} highlight={highlightColor} label={alt} />;
    case 'sovereign-shield':
    default:
      return <SovereignShieldSvg accent={accentColor} highlight={highlightColor} label={alt} />;
  }
};

/**
 * Single clean, authoritative organization emblem used across the Welcome Banner,
 * Sidebar Header, and Login Gate. Dynamically reflects the active agency/country configuration.
 */
export const OrganizationEmblem: React.FC<OrganizationEmblemProps> = ({
  config,
  size = 'md',
  className = '',
}) => {
  const sizeClass = SIZE_CLASSES[size];
  const alt = `${config.organizationName} Official Emblem`;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full border-2 shadow-md ${sizeClass} ${className}`}
      style={{
        borderColor: config.theme.highlightColor,
        backgroundColor: config.theme.primaryBg,
      }}
      title={alt}
    >
      <LogoPreviewGraphic
        logoId={config.logoId}
        customLogoDataUrl={config.customLogoDataUrl}
        accentColor={config.theme.accentColor}
        highlightColor={config.theme.highlightColor}
        alt={alt}
      />
    </div>
  );
};

/**
 * Configurable 4-band National / Agency Accent Ribbon.
 */
export const OrgAccentRibbon: React.FC<{
  colors: [string, string, string, string];
  className?: string;
}> = ({ colors, className = 'h-1 w-full' }) => (
  <div className={`flex overflow-hidden ${className}`} aria-hidden="true">
    <div className="flex-1" style={{ backgroundColor: colors[0] }} />
    <div className="w-8" style={{ backgroundColor: colors[1] }} />
    <div className="w-8" style={{ backgroundColor: colors[2] }} />
    <div className="w-8" style={{ backgroundColor: colors[3] }} />
  </div>
);
