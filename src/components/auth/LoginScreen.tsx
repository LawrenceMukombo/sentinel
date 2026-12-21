import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useSentinel } from '../../context/SentinelContext';
import { computeCurrentTotpCode } from '../../services/securityMonitor';
import {
  OrgAccentRibbon,
  OrganizationEmblem,
} from '../branding/OrganizationEmblem';

interface LoginScreenProps {
  lockedMode?: boolean;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ lockedMode = false }) => {
  const {
    orgConfig,
    allUsers,
    currentUser,
    currentGps,
    refreshGps,
    getLockoutStatus,
    verifyPrimaryCredentials,
    completeMfaLogin,
    logout,
  } = useSentinel();

  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [serviceNumber, setServiceNumber] = useState<string>(
    lockedMode ? currentUser.serviceNumber : 'ZP-SIM-1042'
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showSandboxHelper, setShowSandboxHelper] = useState(false);

  // Tick every second for lockout countdown & TOTP window timer
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const lockout = getLockoutStatus(serviceNumber);
  const isLockedOut = Boolean(lockout.lockedUntilMs && nowMs < lockout.lockedUntilMs);
  const lockoutSecondsLeft = isLockedOut
    ? Math.max(0, Math.ceil((lockout.lockedUntilMs! - nowMs) / 1000))
    : 0;

  const totpSecondsLeft = 60 - (Math.floor(nowMs / 1000) % 60);
  const liveSandboxTotp = computeCurrentTotpCode(serviceNumber.trim().toUpperCase(), nowMs);

  const handlePrimarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut) return;
    setErrorMsg(null);
    setVerifying(true);
    const res = await verifyPrimaryCredentials(serviceNumber, password);
    setVerifying(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Authentication failed.');
      return;
    }

    setStep('mfa');
    setTotpCode('');
  };

  const handleMfaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut) return;
    setErrorMsg(null);
    const res = completeMfaLogin(serviceNumber, totpCode);
    if (!res.ok) {
      setErrorMsg(res.error || 'MFA verification failed.');
      if (res.lockedUntilMs) {
        setStep('credentials');
      }
      return;
    }
    setPassword('');
    setTotpCode('');
    setStep('credentials');
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center px-4 py-8"
      style={{ backgroundColor: orgConfig.theme.primaryBg }}
    >
      <div className="w-full max-w-[460px] overflow-hidden rounded-xl border border-[#c59300]/40 bg-white shadow-2xl">
        <OrgAccentRibbon colors={orgConfig.theme.ribbonColors} className="h-1.5 w-full" />
        {/* Single clean configurable agency header */}
        <div className="border-b border-[#e5ecf3] bg-[#f8fafc] px-6 py-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <OrganizationEmblem config={orgConfig} size="md" />
              <div>
                <h1 className="text-[15px] font-bold text-[#0b1f3a]">
                  {orgConfig.organizationName} · Sentinel
                </h1>
                <p className="text-[11px] text-[#5a6d84]">
                  {lockedMode
                    ? 'Workstation Locked — Re-authenticate'
                    : `${orgConfig.countryName} · Zero-Trust MFA Gate`}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded border border-[#9bd6b2] bg-[#e9f6ee] px-2 py-0.5 text-[10px] font-semibold text-[#147a3d]">
              <ShieldCheck className="h-3 w-3" /> MFA
            </span>
          </div>
        </div>

        <div className="p-6">
          {/* Lockout Banner */}
          {isLockedOut && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#f5b8b8] bg-[#fef2f2] p-3.5 text-[12px] text-[#991b1b]"
            >
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Account Temporarily Locked (Brute-Force Protection)</p>
                  <p className="mt-1">
                    Too many failed attempts for <span className="font-mono font-semibold">{serviceNumber.toUpperCase()}</span>.
                    Security Operations alert logged. Unlock remaining:{' '}
                    <span className="font-mono font-semibold">{formatCountdown(lockoutSecondsLeft)}</span>.
                  </p>
                </div>
              </div>
            </div>
          )}

          {errorMsg && !isLockedOut && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-md border border-[#f5b8b8] bg-[#fef2f2] p-3 text-[12px] text-[#991b1b]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* GPS Attribution Check */}
          <div className="mb-4 flex items-center justify-between gap-2 rounded-md border border-[#d6dfe8] bg-[#f8fafc] px-3 py-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-[#43556a]">
              <MapPin className="h-3.5 w-3.5 text-[#0b6e82]" />
              <span>
                Audit GPS: <strong className="text-[#102033]">{currentGps.label}</strong>
              </span>
            </span>
            <button
              type="button"
              onClick={() => void refreshGps()}
              className="rounded border border-[#b4c2d1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0b6e82] hover:bg-[#e6f4f7]"
            >
              Verify GPS
            </button>
          </div>

          {step === 'credentials' ? (
            <form onSubmit={handlePrimarySubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-svc" className="block text-[12px] font-medium text-[#102033]">
                  Officer Service Number
                </label>
                <input
                  id="auth-svc"
                  type="text"
                  required
                  disabled={lockedMode || isLockedOut}
                  autoComplete="username"
                  value={serviceNumber}
                  onChange={(e) => setServiceNumber(e.target.value)}
                  placeholder="e.g., ZP-SIM-1042"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-3 py-2 font-mono text-[13px] disabled:bg-[#eef2f6]"
                />
              </div>

              <div>
                <label htmlFor="auth-pass" className="block text-[12px] font-medium text-[#102033]">
                  Password (PBKDF2-SHA256 Verified)
                </label>
                <div className="relative mt-1">
                  <input
                    id="auth-pass"
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={isLockedOut}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded border border-[#b4c2d1] py-2 pl-3 pr-10 text-[13px] disabled:bg-[#eef2f6]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 text-[#5d7087] hover:text-[#102033]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLockedOut || verifying}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#147a3d] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#0f6130] disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                {verifying ? 'Verifying PBKDF2 Hash…' : 'Continue to MFA Challenge'}
              </button>

              {lockedMode && (
                <button
                  type="button"
                  onClick={logout}
                  className="w-full rounded-md border border-[#b4c2d1] bg-white px-4 py-2 text-[12px] font-medium text-[#43556a] hover:bg-[#eef2f6]"
                >
                  Sign Out & Switch Officer Account
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="rounded-md border border-[#9bd0dc] bg-[#e6f4f7] p-3 text-[12px] text-[#085869]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Smartphone className="h-4 w-4" /> Step 2: 6-Digit Authenticator Verification
                </p>
                <p className="mt-1">
                  Enter the rotating 6-digit MFA code for{' '}
                  <span className="font-mono font-semibold">{serviceNumber.toUpperCase()}</span>. Code refreshes in{' '}
                  <span className="font-mono font-semibold">{totpSecondsLeft}s</span>.
                </p>
              </div>

              <div>
                <label htmlFor="auth-totp" className="block text-[12px] font-medium text-[#102033]">
                  6-Digit MFA Code
                </label>
                <input
                  id="auth-totp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  autoFocus
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-3 py-2.5 text-center font-mono text-[20px] tracking-[0.4em]"
                />
              </div>

              {/* Sandbox MFA Simulator Box */}
              <div className="rounded border border-dashed border-[#b4c2d1] bg-[#f8fafc] p-2.5 text-[11px] text-[#43556a]">
                <div className="flex items-center justify-between">
                  <span>Sandbox Authenticator Token ({totpSecondsLeft}s):</span>
                  <span className="font-mono text-[13px] font-bold text-[#0b6e82]">{liveSandboxTotp}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('credentials');
                    setErrorMsg(null);
                  }}
                  className="rounded-md border border-[#b4c2d1] bg-white px-3 py-2 text-[12px] font-medium text-[#102033] hover:bg-[#eef2f6]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={totpCode.length !== 6}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#147a3d] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0f6130] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Verify & Open Session
                </button>
              </div>
            </form>
          )}

          {/* Sandbox Evaluation Accounts Helper */}
          {!lockedMode && (
            <div className="mt-5 border-t border-[#e5ecf3] pt-4">
              <button
                type="button"
                onClick={() => setShowSandboxHelper((v) => !v)}
                className="flex w-full items-center justify-between text-[11px] font-semibold text-[#0b6e82] hover:underline"
              >
                <span>Sandbox Test Accounts (For Role & Lockout Testing)</span>
                <span>{showSandboxHelper ? 'Hide' : 'Show'}</span>
              </button>
              {showSandboxHelper && (
                <div className="mt-2.5 space-y-2 rounded border border-[#e5ecf3] bg-[#f8fafc] p-3 text-[11px]">
                  <p className="text-[#43556a]">
                    Sandbox Passphrase: <code className="font-mono font-semibold text-[#102033]">Sentinel#2026!</code>{' '}
                    (3 wrong attempts triggers 15-min lockout + Critical Alert)
                  </p>
                  <ul className="divide-y divide-[#e5ecf3]">
                    {allUsers.map((u) => (
                      <li key={u.id} className="flex items-center justify-between py-1">
                        <div>
                          <span className="font-mono font-semibold text-[#102033]">{u.serviceNumber}</span>{' '}
                          <span className="text-[#5d7087]">— {u.roleLabel} ({u.clearance.toUpperCase()})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setServiceNumber(u.serviceNumber);
                            setStep('credentials');
                            setErrorMsg(null);
                          }}
                          className="text-[11px] font-medium text-[#0b6e82] hover:underline"
                        >
                          Select
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Security Notice Footer */}
        <div className="border-t border-[#e5ecf3] bg-[#f8fafc] px-6 py-3 text-[11px] text-[#5d7087]">
          <p className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#0b6e82]" />
            Every login attempt, GPS coordinate, search, and record view is cryptographically hash-chained and monitored for anomalies.
          </p>
        </div>
      </div>
    </div>
  );
};
