import React from 'react';

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}

export const Card: React.FC<CardProps> = ({
  title,
  subtitle,
  action,
  children,
  className = '',
  noPadding = false,
}) => (
  <section
    className={`rounded-lg border border-[#d6dfe8] bg-white shadow-[0_1px_2px_rgba(16,32,51,0.04)] ${className}`}
  >
    {(title || action) && (
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ecf3] px-4 py-3">
        <div>
          {title && <h2 className="text-[14px] font-semibold text-[#102033]">{title}</h2>}
          {subtitle && <p className="mt-0.5 text-[12px] text-[#5d7087]">{subtitle}</p>}
        </div>
        {action && <div className="flex items-center gap-2">{action}</div>}
      </header>
    )}
    <div className={noPadding ? '' : 'p-4'}>{children}</div>
  </section>
);
