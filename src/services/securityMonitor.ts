import type { AuditEvent, DeviceGpsSnapshot, SuspiciousAlert } from '../types/sentinel';

/**
 * Sentinel Security & Anomaly Engine
 * - Captures explicit-consent browser GPS coordinates for audit attribution
 * - Evaluates real-time suspicious activity rules (brute force, rapid field harvesting,
 *   repeated policy denials, evidence hash tampering, off-hours sealed access)
 * - Provides PBKDF2-SHA256 credential hashing and constant-time comparison
 * - Provides TOTP-style 6-digit MFA code generation/verification for sandbox login
 */

export const LOCKOUT_MAX_ATTEMPTS = 3;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const IDLE_LOCK_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes inactivity lock

export function getDevicePostureSummary(): string {
  if (typeof navigator === 'undefined') return 'Server / Unknown';
  const ua = navigator.userAgent;
  const browser = ua.includes('Edg')
    ? 'Edge'
    : ua.includes('Chrome')
    ? 'Chrome'
    : ua.includes('Firefox')
    ? 'Firefox'
    : ua.includes('Safari')
    ? 'Safari'
    : 'Browser';
  const platform = navigator.platform || 'Unknown OS';
  const net = navigator.onLine ? 'Online' : 'Offline';
  return `${browser} on ${platform} (${net})`;
}

export function requestBrowserGps(): Promise<DeviceGpsSnapshot> {
  return new Promise((resolve) => {
    const now = new Date().toISOString();
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      resolve({
        status: 'Unavailable',
        capturedAt: now,
        label: 'Geolocation API unavailable',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const accuracyMeters = Math.round(pos.coords.accuracy);
        resolve({
          lat,
          lng,
          accuracyMeters,
          status: 'Verified GPS',
          capturedAt: new Date().toISOString(),
          label: `${lat}, ${lng} (±${accuracyMeters}m)`,
        });
      },
      (err) => {
        resolve({
          status: err.code === 1 ? 'Permission Denied' : 'Unavailable',
          capturedAt: new Date().toISOString(),
          label: err.code === 1 ? 'GPS Permission Denied by User' : 'GPS Signal Unavailable',
        });
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
    );
  });
}

/**
 * PBKDF2-SHA256 password derivation using Web Crypto API.
 */
export async function derivePasswordHash(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`sentinel-v1:${salt}`),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(bits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Constant-time string comparison to avoid timing side channels.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Deterministic 6-digit MFA code for a 60-second time step (sandbox TOTP simulation).
 * In production, replace with server-side RFC 6238 TOTP / WebAuthn FIDO2 verification.
 */
export function computeCurrentTotpCode(serviceNumber: string, nowMs = Date.now()): string {
  const step = Math.floor(nowMs / 60_000);
  const seed = `${serviceNumber}:${step}:SENTINEL-MFA`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const num = Math.abs(h) % 1_000_000;
  return String(num).padStart(6, '0');
}

export function verifyTotpCode(serviceNumber: string, inputCode: string): boolean {
  const cleaned = inputCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return false;
  const now = Date.now();
  // Allow current and previous 60s window for clock skew
  const current = computeCurrentTotpCode(serviceNumber, now);
  const previous = computeCurrentTotpCode(serviceNumber, now - 60_000);
  return constantTimeEqual(cleaned, current) || constantTimeEqual(cleaned, previous);
}

/**
 * Real-time Suspicious Activity Evaluation Engine.
 * Inspects the new audit event against recent history and flags anomalies.
 */
export function evaluateSuspiciousActivity(
  newEvent: AuditEvent,
  recentHistory: AuditEvent[]
): {
  riskLevel: AuditEvent['riskLevel'];
  reasons: string[];
  alert?: SuspiciousAlert;
} {
  const reasons: string[] = [];
  let riskLevel: AuditEvent['riskLevel'] = 'Normal';

  const nowMs = new Date(newEvent.timestamp).getTime();
  const lastTwoMin = recentHistory.filter(
    (e) => nowMs - new Date(e.timestamp).getTime() <= 120_000
  );
  const lastOneMin = recentHistory.filter(
    (e) => nowMs - new Date(e.timestamp).getTime() <= 60_000
  );

  // Rule 1: Account Lockout (Critical)
  if (newEvent.action === 'LOGIN_LOCKED_OUT') {
    riskLevel = 'Critical';
    reasons.push('Account locked out after repeated failed authentication attempts (brute-force protection).');
  }

  // Rule 2: Failed Login / MFA attempts
  if (newEvent.action === 'LOGIN_FAILED' || newEvent.action === 'MFA_FAILED') {
    const recentFails = lastTwoMin.filter(
      (e) => e.action === 'LOGIN_FAILED' || e.action === 'MFA_FAILED'
    ).length;
    if (recentFails >= 1) {
      riskLevel = 'Suspicious';
      reasons.push(`Multiple consecutive authentication failures detected (${recentFails + 1} in 2 min).`);
    } else {
      riskLevel = 'Elevated';
      reasons.push('Failed authentication attempt recorded.');
    }
  }

  // Rule 3: Evidence SHA-256 Tamper Mismatch (Critical)
  if (newEvent.action === 'EVIDENCE_HASH_VERIFIED' && newEvent.outcome === 'Denied') {
    riskLevel = 'Critical';
    reasons.push('Cryptographic SHA-256 hash mismatch detected on digital exhibit (possible tampering).');
  }

  // Rule 4: Rapid Sensitive Field Harvesting
  if (newEvent.action === 'SENSITIVE_FIELD_REVEALED') {
    const recentReveals = lastOneMin.filter(
      (e) => e.action === 'SENSITIVE_FIELD_REVEALED' && e.actorId === newEvent.actorId
    ).length;
    if (recentReveals >= 2) {
      riskLevel = 'Suspicious';
      reasons.push(`Rapid sensitive PII unmasking detected (${recentReveals + 1} reveals in 60s by ${newEvent.actorName}).`);
    } else {
      riskLevel = 'Elevated';
      reasons.push('Sensitive PII identifier unmasked.');
    }
  }

  // Rule 5: Repeated Policy Denials / Unauthorized Probing
  if (newEvent.outcome === 'Denied' && newEvent.action !== 'LOGIN_FAILED' && newEvent.action !== 'MFA_FAILED') {
    const recentDenials = lastTwoMin.filter(
      (e) => e.outcome === 'Denied' && e.actorId === newEvent.actorId
    ).length;
    if (recentDenials >= 1) {
      riskLevel = riskLevel === 'Critical' ? 'Critical' : 'Suspicious';
      reasons.push(`Repeated policy-denied actions (${recentDenials + 1} in 2 min) — possible privilege probing.`);
    }
  }

  // Rule 6: Audit Export or High-Sensitivity Action without GPS Attribution
  if (
    (newEvent.action === 'AUDIT_EXPORTED' || newEvent.action === 'LEGAL_HOLD_UPDATED') &&
    newEvent.gps?.status === 'Permission Denied'
  ) {
    if (riskLevel === 'Normal') riskLevel = 'Suspicious';
    reasons.push(`High-sensitivity action (${newEvent.action}) executed with GPS location permission denied.`);
  }

  // Rule 7: Executable / Disallowed Upload Attempt
  if (newEvent.action === 'UPLOAD_BLOCKED') {
    riskLevel = 'Suspicious';
    reasons.push('Blocked attempt to upload disallowed or oversized file type.');
  }

  // Rule 8: Break-Glass Emergency Elevation (Always Critical — Mandatory Post-Incident Review)
  if (newEvent.action === 'BREAK_GLASS_INVOKED') {
    riskLevel = 'Critical';
    reasons.push('Break-Glass emergency access invoked on restricted/sealed case; mandatory Compliance post-review required.');
  }

  const shouldCreateAlert = riskLevel === 'Suspicious' || riskLevel === 'Critical';
  const alert: SuspiciousAlert | undefined = shouldCreateAlert
    ? {
        id: `alrt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        alertRef: `SEC-ALT-${String(Date.now()).slice(-6)}`,
        timestamp: newEvent.timestamp,
        severity: riskLevel === 'Critical' ? 'Critical' : 'Suspicious',
        actorName: newEvent.actorName,
        actorRole: newEvent.actorRole,
        action: newEvent.action,
        recordRef: newEvent.recordRef,
        summary: reasons.join(' '),
        gpsLabel: newEvent.gps?.label ?? 'Unavailable',
        deviceSummary: newEvent.deviceSummary ?? 'Unknown',
        status: 'Open',
      }
    : undefined;

  return { riskLevel, reasons, alert };
}

/**
 * Allowed file upload MIME types & max size (10 MB) per Global Rule §13.
 */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_UPLOAD_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/csv',
  'text/plain',
]);
const BLOCKED_EXTENSIONS = /\.(exe|bat|cmd|ps1|sh|js|mjs|vbs|msi|dll|scr|hta|jar|php|py)$/i;

export function validateUploadFile(file: File): { valid: boolean; reason?: string } {
  if (BLOCKED_EXTENSIONS.test(file.name)) {
    return { valid: false, reason: `Executable or script file "${file.name}" is strictly prohibited.` };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, reason: `File exceeds the 10 MB security limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).` };
  }
  if (file.type && !ALLOWED_UPLOAD_MIMES.has(file.type)) {
    return { valid: false, reason: `MIME type "${file.type}" is not in the approved upload allow-list.` };
  }
  return { valid: true };
}
