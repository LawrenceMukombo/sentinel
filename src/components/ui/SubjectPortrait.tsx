import React from 'react';
import { User } from 'lucide-react';

interface SubjectPortraitProps {
  src?: string;
  name: string;
  authority?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-9 w-9 rounded-full',
  md: 'h-16 w-14 rounded-md',
  lg: 'h-28 w-24 rounded-md',
};

export const SubjectPortrait: React.FC<SubjectPortraitProps> = ({
  src,
  name,
  authority,
  size = 'md',
}) => {
  if (src) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border border-[#b4c2d1] bg-[#e2e8f0] ${SIZE_CLASSES[size]}`}
        title={authority ? `Portrait Authority: ${authority}` : `Portrait for ${name} (Biometric matching disabled)`}
      >
        <img
          src={src}
          alt={`Portrait of ${name}`}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 flex-col items-center justify-center border border-dashed border-[#b4c2d1] bg-[#eef2f6] text-[#5d7087] ${SIZE_CLASSES[size]}`}
      title="No portrait on file"
    >
      <User className={size === 'sm' ? 'h-4 w-4' : 'h-6 w-6'} />
      {size === 'lg' && <span className="mt-1 text-[9px] font-medium">No Portrait</span>}
    </div>
  );
};
