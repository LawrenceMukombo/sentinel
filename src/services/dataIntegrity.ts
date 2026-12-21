import type { OrganizationConfig } from '../types/orgConfig';
import type { SubjectEntity } from '../types/sentinel';

export interface DobCalculationResult {
  valid: boolean;
  ageYears?: number;
  displayLabel?: string;
  isMinor?: boolean;
  error?: string;
  warning?: string;
}

/**
 * Computes exact chronological age from an ISO date string (YYYY-MM-DD)
 * with strict data integrity checks (no future dates, max realistic age 120, minor alert < 18).
 */
export function calculateAgeFromDob(dobStr: string, referenceDate: Date = new Date()): DobCalculationResult {
  const trimmed = dobStr.trim();
  if (!trimmed) {
    return { valid: true };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return { valid: false, error: 'Date of Birth must use a valid calendar date (YYYY-MM-DD).' };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dob = new Date(year, month - 1, day);

  if (
    Number.isNaN(dob.getTime()) ||
    dob.getFullYear() !== year ||
    dob.getMonth() !== month - 1 ||
    dob.getDate() !== day
  ) {
    return { valid: false, error: 'Calendar date does not exist.' };
  }

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  if (dob > today) {
    return { valid: false, error: 'Date of Birth cannot be in the future.' };
  }

  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }

  if (age > 120) {
    return { valid: false, error: `Calculated age (${age} years) exceeds maximum plausible age (120). Check birth year.` };
  }

  if (age === 0) {
    const months = Math.max(
      0,
      (today.getFullYear() - dob.getFullYear()) * 12 + (today.getMonth() - dob.getMonth())
    );
    return {
      valid: true,
      ageYears: 0,
      displayLabel: months <= 1 ? 'Under 1 month' : `${months} months`,
      isMinor: true,
      warning: 'Juvenile / Infant (<18): Safeguarding & restricted identity protections apply.',
    };
  }

  const isMinor = age < 18;
  return {
    valid: true,
    ageYears: age,
    displayLabel: `${age} ${age === 1 ? 'year' : 'years'}`,
    isMinor,
    warning: isMinor
      ? `Minor / Juvenile (${age} yrs): Child safeguarding & restricted disclosure rules apply.`
      : undefined,
  };
}

export interface HeightValidationResult {
  valid: boolean;
  cm?: number;
  imperial?: string;
  error?: string;
  warning?: string;
}

export function validateHeightCm(raw: string): HeightValidationResult {
  const cleaned = raw.replace(/cm/gi, '').trim();
  if (!cleaned) return { valid: true };
  if (!/^\d{2,3}(\.\d)?$/.test(cleaned)) {
    return { valid: false, error: 'Enter numeric height in centimetres (e.g., 176).' };
  }
  const cm = Number(cleaned);
  if (cm < 40 || cm > 250) {
    return { valid: false, error: 'Height must be between 40 cm and 250 cm.' };
  }
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return {
    valid: true,
    cm,
    imperial: `${feet}'${inches}"`,
    warning: cm < 100 || cm > 220 ? 'Unusual height — confirm measurement accuracy.' : undefined,
  };
}

/**
 * Luhn checksum validation for 15-digit IMEI numbers.
 */
function passesLuhn(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export interface FieldCheckResult {
  status: 'empty' | 'valid' | 'warning' | 'error';
  message?: string;
}

export function validateNationalId(value: string, orgConfig: OrganizationConfig): FieldCheckResult {
  const trimmed = value.trim();
  if (!trimmed) return { status: 'empty' };
  try {
    const regex = new RegExp(orgConfig.identifiers.nationalIdPattern);
    if (!regex.test(trimmed)) {
      return {
        status: 'warning',
        message: `Expected format: ${orgConfig.identifiers.nationalIdFormatHint}`,
      };
    }
    return { status: 'valid', message: `Matches ${orgConfig.identifiers.nationalIdLabel} format` };
  } catch {
    return { status: 'valid' };
  }
}

export function validatePhoneNumber(value: string, dialCode: string): FieldCheckResult {
  const trimmed = value.trim();
  if (!trimmed) return { status: 'empty' };
  const digitsOnly = trimmed.replace(/[\s\-()]/g, '');
  if (!/^\+?\d{7,15}$/.test(digitsOnly)) {
    return {
      status: 'error',
      message: `Invalid phone number. Use 7–15 digits (e.g., ${dialCode} 97 555 0142).`,
    };
  }
  if (dialCode && dialCode.length > 1 && !digitsOnly.startsWith(dialCode) && !digitsOnly.startsWith('0')) {
    return {
      status: 'warning',
      message: `Non-local dial prefix (local prefix is ${dialCode}). Verify international code.`,
    };
  }
  return { status: 'valid', message: 'Valid telephone format' };
}

export function validateImei(value: string): FieldCheckResult {
  const trimmed = value.trim().replace(/[\s-]/g, '');
  if (!trimmed) return { status: 'empty' };
  if (!/^\d{15}$/.test(trimmed)) {
    return {
      status: 'error',
      message: `IMEI must be exactly 15 digits (currently ${trimmed.length}).`,
    };
  }
  if (!passesLuhn(trimmed)) {
    return {
      status: 'warning',
      message: '15 digits entered, but Luhn check digit failed — verify handset IMEI.',
    };
  }
  return { status: 'valid', message: 'Valid 15-digit IMEI (Luhn verified)' };
}

export function validateEmailOrHandle(value: string): FieldCheckResult {
  const trimmed = value.trim();
  if (!trimmed) return { status: 'empty' };
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
  const isHandle = /^@[A-Za-z0-9_.-]{2,40}(\s*\(.*\))?$/.test(trimmed);
  if (!isEmail && !isHandle) {
    return {
      status: 'warning',
      message: 'Use a valid email (user@domain.com) or social handle (@username).',
    };
  }
  return { status: 'valid', message: isEmail ? 'Valid email format' : 'Valid social handle' };
}

export function validatePassport(value: string): FieldCheckResult {
  const trimmed = value.trim();
  if (!trimmed) return { status: 'empty' };
  if (!/^[A-Za-z0-9]{6,12}$/.test(trimmed)) {
    return {
      status: 'warning',
      message: 'Passport numbers are typically 6–12 alphanumeric characters without spaces.',
    };
  }
  return { status: 'valid', message: 'Valid passport format' };
}

export function validateVehiclePlate(value: string): FieldCheckResult {
  const trimmed = value.trim();
  if (!trimmed) return { status: 'empty' };
  if (!/^[A-Za-z0-9\s-]{4,14}$/.test(trimmed)) {
    return {
      status: 'warning',
      message: 'Vehicle registration plates should be 4–14 alphanumeric characters.',
    };
  }
  return { status: 'valid', message: 'Valid plate format' };
}

export interface DuplicateIdentifierHit {
  field: string;
  value: string;
  matchedSubjectRef: string;
  matchedSubjectName: string;
}

/**
 * Checks if any entered sensitive identifier already exists on another registered subject
 * to prevent accidental duplicate dossiers.
 */
export function findDuplicateIdentifiers(
  identifiers: SubjectEntity['identifiers'],
  subjects: SubjectEntity[],
  excludeSubjectId?: string
): DuplicateIdentifierHit[] {
  const hits: DuplicateIdentifierHit[] = [];
  const norm = (v?: string) => (v ? v.replace(/[\s-]/g, '').toLowerCase() : '');

  const fields: { key: keyof SubjectEntity['identifiers']; label: string }[] = [
    { key: 'nrcNumber', label: 'National ID' },
    { key: 'passportNumber', label: 'Passport' },
    { key: 'driversLicence', label: "Driver's Licence" },
    { key: 'phoneNumber', label: 'Phone Number' },
    { key: 'mobileMoneyAccount', label: 'Mobile-Money Wallet' },
    { key: 'deviceImei', label: 'Device IMEI' },
    { key: 'registrationPlate', label: 'Vehicle Plate' },
  ];

  for (const f of fields) {
    const val = norm(identifiers[f.key]);
    if (!val || val.length < 4) continue;
    for (const s of subjects) {
      if (excludeSubjectId && s.id === excludeSubjectId) continue;
      if (norm(s.identifiers[f.key]) === val) {
        hits.push({
          field: f.label,
          value: identifiers[f.key] || '',
          matchedSubjectRef: s.entityRef,
          matchedSubjectName: s.displayName,
        });
      }
    }
  }

  return hits;
}

export function validateOccurrenceDate(dateStr: string): { valid: boolean; error?: string; warning?: string } {
  if (!dateStr.trim()) {
    return { valid: false, error: 'Occurrence date is required.' };
  }
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return { valid: false, error: 'Enter a valid occurrence date.' };
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (d > today) {
    return { valid: false, error: 'Occurrence date cannot be in the future.' };
  }
  const yearsAgo = (today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  if (yearsAgo > 50) {
    return { valid: true, warning: 'Historical incident (>50 years ago) — verify occurrence year.' };
  }
  return { valid: true };
}
