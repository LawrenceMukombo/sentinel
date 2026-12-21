import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { maskSensitiveValue } from '../../services/policyEngine';
import { useSentinel } from '../../context/SentinelContext';

interface MaskedFieldProps {
  label: string;
  value?: string;
  kind: 'nrc' | 'passport' | 'phone' | 'account';
  recordRef: string;
  canReveal: boolean;
}

export const MaskedField: React.FC<MaskedFieldProps> = ({
  label,
  value,
  kind,
  recordRef,
  canReveal,
}) => {
  const { logAuditEvent } = useSentinel();
  const [revealed, setRevealed] = useState(false);

  if (!value) {
    return (
      <div className="text-[12px]">
        <span className="text-[#5d7087]">{label}:</span> <span className="text-[#94a6b8]">Not recorded</span>
      </div>
    );
  }

  const handleToggle = () => {
    if (!canReveal) return;
    if (!revealed) {
      logAuditEvent({
        action: 'SENSITIVE_FIELD_REVEALED',
        recordType: 'Subject',
        recordRef,
        purpose: `Operational verification of masked ${label}`,
        outcome: 'Allowed',
        details: `User unmasked ${label} field for ${recordRef}.`,
      });
    }
    setRevealed((r) => !r);
  };

  return (
    <div className="flex items-center justify-between gap-2 rounded border border-[#e5ecf3] bg-[#f8fafc] px-2.5 py-1.5 text-[12px]">
      <div>
        <span className="block text-[11px] text-[#5d7087]">{label}</span>
        <span className="font-mono font-medium text-[#102033]">
          {revealed ? value : maskSensitiveValue(value, kind)}
        </span>
      </div>
      {canReveal ? (
        <button
          type="button"
          onClick={handleToggle}
          className="inline-flex items-center gap-1 rounded border border-[#d6dfe8] bg-white px-2 py-1 text-[11px] font-medium text-[#0b6e82] hover:bg-[#e6f4f7]"
          title="Field access is recorded in the immutable audit log"
        >
          {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {revealed ? 'Mask' : 'Reveal (Audited)'}
        </button>
      ) : (
        <span className="inline-flex items-center gap-1 text-[11px] text-[#5d7087]">
          <Lock className="h-3.5 w-3.5" /> Redacted
        </span>
      )}
    </div>
  );
};
