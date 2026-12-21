import type {
  BreakGlassGrant,
  CaseRecord,
  ClearanceLevel,
  GsbServiceContract,
  SensitivityLabel,
  UserProfile,
} from '../types/sentinel';

const CLEARANCE_RANK: Record<ClearanceLevel, number> = {
  standard: 1,
  restricted: 2,
  confidential: 3,
  sealed: 4,
};

const SENSITIVITY_RANK: Record<SensitivityLabel, number> = {
  OFFICIAL: 1,
  RESTRICTED: 2,
  CONFIDENTIAL: 3,
  SEALED: 4,
};

export interface CaseAccessDecision {
  canViewRecord: boolean;
  canViewNarrative: boolean;
  canViewSensitiveFields: boolean;
  canEditCase: boolean;
  canApproveGate: boolean;
  canRequestBreakGlass: boolean;
  viaBreakGlass?: boolean;
  reason: string;
}

/**
 * RBAC + ABAC Policy Decision Point (UI-layer mirror of server PDP).
 * Note: In production, all authorization decisions MUST be enforced server-side.
 * System Administrators cannot view case content by default (PRD §4).
 */
export function evaluateCaseAccess(
  user: UserProfile,
  record: CaseRecord,
  activeBreakGlassGrants: BreakGlassGrant[] = []
): CaseAccessDecision {
  if (user.role === 'system_admin') {
    return {
      canViewRecord: false,
      canViewNarrative: false,
      canViewSensitiveFields: false,
      canEditCase: false,
      canApproveGate: false,
      canRequestBreakGlass: false,
      reason: 'System Administrators cannot view operational case content by default (separation of duties).',
    };
  }

  // Check for active time-bound Break-Glass Emergency Grant
  const nowMs = Date.now();
  const activeGrant = activeBreakGlassGrants.find(
    (g) => g.caseId === record.id && g.userId === user.id && g.expiresAtMs > nowMs
  );
  if (activeGrant) {
    return {
      canViewRecord: true,
      canViewNarrative: true,
      canViewSensitiveFields: true,
      canEditCase: false,
      canApproveGate: false,
      canRequestBreakGlass: false,
      viaBreakGlass: true,
      reason: `Active Break-Glass Emergency Grant (${activeGrant.reason}) — Read-only & under mandatory Compliance review.`,
    };
  }

  if (user.role === 'privacy_compliance' || user.role === 'auditor') {
    return {
      canViewRecord: true,
      canViewNarrative: true,
      canViewSensitiveFields: true,
      canEditCase: false,
      canApproveGate: false,
      canRequestBreakGlass: false,
      reason: 'Read-only independent compliance/audit oversight access.',
    };
  }

  const userRank = CLEARANCE_RANK[user.clearance];
  const caseRank = SENSITIVITY_RANK[record.sensitivity];
  const isAssigned = user.assignedCaseIds.includes(record.id) || record.ownerId === user.id;

  if (record.sealed && userRank < CLEARANCE_RANK.sealed && !isAssigned) {
    return {
      canViewRecord: false,
      canViewNarrative: false,
      canViewSensitiveFields: false,
      canEditCase: false,
      canApproveGate: false,
      canRequestBreakGlass: user.role === 'case_supervisor' || user.role === 'investigator',
      reason: 'SEALED compartment: restricted to assigned safeguarding team and compliance oversight.',
    };
  }

  if (userRank < caseRank && !isAssigned) {
    return {
      canViewRecord: true,
      canViewNarrative: false,
      canViewSensitiveFields: false,
      canEditCase: false,
      canApproveGate: false,
      canRequestBreakGlass: user.role === 'case_supervisor' || user.role === 'investigator',
      reason: `Field-redacted: requires ${record.sensitivity} clearance or explicit case assignment.`,
    };
  }

  const canEdit =
    user.role === 'case_supervisor' ||
    (user.role === 'investigator' && isAssigned) ||
    (user.role === 'intake_officer' && record.stage === 'Intake');

  const canApproveGate = user.role === 'case_supervisor';

  return {
    canViewRecord: true,
    canViewNarrative: true,
    canViewSensitiveFields: userRank >= caseRank || isAssigned,
    canEditCase: canEdit,
    canApproveGate,
    canRequestBreakGlass: false,
    reason: isAssigned ? 'Authorised via case assignment and clearance.' : 'Authorised via role and clearance.',
  };
}

export function maskSensitiveValue(value: string | undefined, kind: 'nrc' | 'passport' | 'phone' | 'account'): string {
  if (!value) return '—';
  if (kind === 'nrc') {
    return value.length >= 6 ? `••••${value.slice(-4)}` : '••••••';
  }
  if (kind === 'passport') {
    return value.length >= 5 ? `${value.slice(0, 2)}••••${value.slice(-2)}` : '••••••';
  }
  if (kind === 'phone') {
    return value.length >= 4 ? `••• ••• ${value.slice(-4)}` : '••••••';
  }
  return value.length >= 5 ? `••••••${value.slice(-4)}` : '••••••';
}

export interface GsbPolicyValidationResult {
  valid: boolean;
  errors: string[];
  requiredApproval: string;
}

/**
 * Policy engine validation for Government Service Bus (GSB) partner requests.
 * Blocks bulk/unbounded queries, missing purpose, missing legal basis, or offline contracts.
 */
export function validateGsbRequestPolicy(params: {
  user: UserProfile;
  contract: GsbServiceContract | undefined;
  caseRef: string;
  purposeCode: string;
  legalBasis: string;
  authorityReference: string;
  dataCategory: string;
  targetIdentifier: string;
  dateRangeStart: string;
  dateRangeEnd: string;
  minimisationRationale: string;
}): GsbPolicyValidationResult {
  const errors: string[] = [];

  if (params.user.role === 'system_admin' || params.user.role === 'auditor') {
    errors.push('Your role is not permitted to originate operational GSB partner requests.');
  }

  if (!params.contract) {
    errors.push('A valid GSB service contract must be selected from the catalog.');
  } else {
    if (params.contract.status === 'Offline') {
      errors.push(`Contract ${params.contract.contractCode} is currently Offline (maintenance). Requests cannot be transmitted.`);
    }
    if (!params.contract.permittedPurposes.includes(params.purposeCode)) {
      errors.push(`Purpose code "${params.purposeCode}" is not authorised under ${params.contract.contractCode}.`);
    }
    if (!params.contract.allowedDataCategories.includes(params.dataCategory)) {
      errors.push(`Requested data category is outside the approved contract schema.`);
    }
  }

  if (!params.caseRef.trim()) {
    errors.push('Every GSB request must be bound to an active case reference.');
  }

  if (!params.legalBasis.trim() || params.legalBasis.trim().length < 10) {
    errors.push('Documented legal or policy basis (minimum 10 characters) is mandatory.');
  }

  if (!params.authorityReference.trim()) {
    errors.push('Authority / warrant / supervisory reference number is required.');
  }

  if (!params.targetIdentifier.trim() || params.targetIdentifier.includes('*') || params.targetIdentifier.toLowerCase().includes('all')) {
    errors.push('Target identifier must be specific and single-subject. Wildcards or bulk lookups are prohibited.');
  }

  if (!params.dateRangeStart || !params.dateRangeEnd) {
    errors.push('A bounded date range (start and end) is required; unbounded queries are blocked.');
  } else if (params.contract) {
    const start = new Date(params.dateRangeStart).getTime();
    const end = new Date(params.dateRangeEnd).getTime();
    const diffDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
    if (isNaN(diffDays) || diffDays < 0) {
      errors.push('End date must be on or after start date.');
    } else if (diffDays > params.contract.maxDateRangeDays) {
      errors.push(
        `Requested window (${diffDays} days) exceeds the contract limit of ${params.contract.maxDateRangeDays} days.`
      );
    }
  }

  if (!params.minimisationRationale.trim() || params.minimisationRationale.trim().length < 15) {
    errors.push('Provide a clear data minimisation rationale (at least 15 characters).');
  }

  return {
    valid: errors.length === 0,
    errors,
    requiredApproval: params.contract?.approvalPolicy ?? 'Supervisor Approval Required',
  };
}
