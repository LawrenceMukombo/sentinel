import React from 'react';

export type ChipTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'sealed';

const TONE_CLASSES: Record<ChipTone, string> = {
  neutral: 'bg-[#eef2f6] text-[#33465b] border-[#d6dfe8]',
  accent: 'bg-[#e6f4f7] text-[#085869] border-[#9bd0dc]',
  success: 'bg-[#ecfdf3] text-[#166534] border-[#abefc6]',
  warning: 'bg-[#fef9eb] text-[#92400e] border-[#f5d08a]',
  danger: 'bg-[#fef2f2] text-[#991b1b] border-[#f5b8b8]',
  info: 'bg-[#eff6ff] text-[#1e40af] border-[#bfdbfe]',
  sealed: 'bg-[#102033] text-[#f8fafc] border-[#102033]',
};

interface StatusChipProps {
  label: string;
  tone?: ChipTone;
  className?: string;
}

export const StatusChip: React.FC<StatusChipProps> = ({ label, tone = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
  >
    {label}
  </span>
);

export function sensitivityTone(label: string): ChipTone {
  switch (label) {
    case 'SEALED':
      return 'sealed';
    case 'CONFIDENTIAL':
      return 'danger';
    case 'RESTRICTED':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function gsbStatusTone(status: string): ChipTone {
  switch (status) {
    case 'Connected':
      return 'success';
    case 'Sandbox':
      return 'accent';
    case 'Onboarding':
      return 'info';
    case 'Degraded':
      return 'warning';
    case 'Offline':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function priorityTone(priority: string): ChipTone {
  switch (priority) {
    case 'Critical':
      return 'danger';
    case 'High':
      return 'warning';
    case 'Medium':
      return 'info';
    default:
      return 'neutral';
  }
}

export function verificationTone(status: string): ChipTone {
  switch (status) {
    case 'Verified':
      return 'success';
    case 'Partially Verified':
      return 'info';
    case 'Contested':
      return 'danger';
    default:
      return 'warning';
  }
}
