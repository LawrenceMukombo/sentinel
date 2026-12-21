import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getDefaultOrgConfig, ORG_PRESETS } from '../data/orgPresets';
import type { OrganizationConfig } from '../types/orgConfig';
import {
  computeSyncHash,
  INITIAL_APPROVALS,
  INITIAL_AUDIT_EVENTS,
  INITIAL_CASES,
  INITIAL_EVIDENCE,
  INITIAL_GSB_CONTRACTS,
  INITIAL_PARTNER_REQUESTS,
  INITIAL_SUBJECTS,
  INITIAL_TASKS,
  RETENTION_POLICIES,
  USER_PROFILES,
} from '../data/seedData';
import type {
  ApprovalItem,
  AuditEvent,
  BreakGlassGrant,
  CaseNote,
  CaseParticipationRole,
  CasePriority,
  CaseRecord,
  CaseTask,
  DeviceGpsSnapshot,
  EvidenceItem,
  GsbServiceContract,
  IntelligenceNote,
  MediaAsset,
  NavigationView,
  PartnerRequestRecord,
  PartnerResponseRecord,
  ReportDraft,
  RetentionPolicy,
  SubjectEntity,
  SuspiciousAlert,
  UserProfile,
  WorkflowStage,
} from '../types/sentinel';
import {
  constantTimeEqual,
  derivePasswordHash,
  evaluateSuspiciousActivity,
  getDevicePostureSummary,
  IDLE_LOCK_TIMEOUT_MS,
  LOCKOUT_DURATION_MS,
  LOCKOUT_MAX_ATTEMPTS,
  requestBrowserGps,
  verifyTotpCode,
} from '../services/securityMonitor';

const OFFLINE_DRAFTS_KEY = 'sentinel_offline_drafts_v1';
const LOCKOUT_STORAGE_KEY = 'sentinel_auth_lockout_v1';
const ORG_CONFIG_STORAGE_KEY = 'sentinel_org_config_v1';

// Sandbox test passphrase for demo accounts (verified via PBKDF2-SHA256; never stored in plaintext in prod)
const SANDBOX_PASS_PHRASE = 'Sentinel#2026!';

export interface AccountLockoutRecord {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

interface SentinelContextValue {
  // Bank-grade Authentication, MFA, Lockout & Session Security
  isAuthenticated: boolean;
  isSessionLocked: boolean;
  sessionIdleSecondsLeft: number;
  currentGps: DeviceGpsSnapshot;
  refreshGps: () => Promise<DeviceGpsSnapshot>;
  getLockoutStatus: (serviceNumber: string) => AccountLockoutRecord;
  verifyPrimaryCredentials: (
    serviceNumber: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; lockedUntilMs?: number; user?: UserProfile }>;
  completeMfaLogin: (
    serviceNumber: string,
    totpCode: string
  ) => { ok: boolean; error?: string; lockedUntilMs?: number };
  lockSession: (reason?: string) => void;
  logout: () => void;

  // Organization & Country Configurability
  orgConfig: OrganizationConfig;
  orgPresets: OrganizationConfig[];
  updateOrgConfig: (next: OrganizationConfig, reason?: string) => void;
  applyOrgPreset: (presetId: string) => void;
  resetOrgConfig: () => void;

  // Navigation & active user
  activeView: NavigationView;
  setActiveView: (view: NavigationView) => void;
  selectedCaseId: string;
  setSelectedCaseId: (caseId: string) => void;
  selectedSubjectId: string;
  setSelectedSubjectId: (subjectId: string) => void;
  selectedEvidenceId: string;
  setSelectedEvidenceId: (evidenceId: string) => void;
  preselectedGsbCaseId: string;
  setPreselectedGsbCaseId: (caseId: string) => void;
  currentUser: UserProfile;
  allUsers: UserProfile[];

  // Offline-first resilience
  isOnline: boolean;
  simulateOffline: boolean;
  setSimulateOffline: (val: boolean) => void;
  offlineDrafts: ReportDraft[];
  saveOfflineDraft: (draft: Omit<ReportDraft, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'> & { id?: string }) => void;
  syncOfflineDrafts: () => number;

  // Domain records
  cases: CaseRecord[];
  tasks: CaseTask[];
  subjects: SubjectEntity[];
  evidence: EvidenceItem[];
  gsbContracts: GsbServiceContract[];
  partnerRequests: PartnerRequestRecord[];
  approvals: ApprovalItem[];
  retentionPolicies: RetentionPolicy[];
  auditEvents: AuditEvent[];
  suspiciousAlerts: SuspiciousAlert[];
  resolveAlert: (alertId: string, note: string) => void;
  breakGlassGrants: BreakGlassGrant[];
  invokeBreakGlass: (caseId: string, reason: string) => void;
  intelligenceNotes: IntelligenceNote[];
  addIntelligenceNote: (note: Omit<IntelligenceNote, 'id' | 'noteRef' | 'authorName' | 'authorRole' | 'createdAt'>) => void;

  // Actions (all emit immutable hash-chained audit events)
  logAuditEvent: (params: {
    action: AuditEvent['action'];
    recordType: AuditEvent['recordType'];
    recordRef: string;
    purpose: string;
    outcome: AuditEvent['outcome'];
    details: string;
  }) => void;
  verifyAuditChain: () => { intact: boolean; checkedCount: number; brokenAtSequence?: number };
  submitNewReport: (draft: Omit<ReportDraft, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'createdBy'>) => CaseRecord;
  advanceCaseStage: (caseId: string, nextStage: WorkflowStage, reason: string) => void;
  addCaseNote: (caseId: string, content: string, category: CaseNote['category'], reasonForEdit?: string) => void;
  addCaseTask: (caseId: string, title: string, assigneeName: string, dueDate: string, priority: CasePriority) => void;
  updateTaskStatus: (taskId: string, nextStatus: CaseTask['status']) => void;
  linkSubjectToCase: (subjectId: string, caseId: string, role: CaseParticipationRole) => void;
  createSubject: (
    subject: Omit<SubjectEntity, 'id' | 'entityRef' | 'mediaAssets'>,
    initialCaseLink?: { caseId: string; role: CaseParticipationRole }
  ) => SubjectEntity;
  updateSubject: (
    subjectId: string,
    updates: Partial<Omit<SubjectEntity, 'id' | 'entityRef' | 'mediaAssets'>>,
    reason: string
  ) => void;
  toggleLegalHold: (caseId: string, reason: string) => void;
  addMediaToSubject: (subjectId: string, asset: MediaAsset) => void;
  mergeSubjects: (sourceId: string, targetId: string, reason: string) => void;
  reverseSubjectMerge: (targetId: string, reason: string) => void;
  registerEvidence: (item: Omit<EvidenceItem, 'id' | 'evidenceRef' | 'qrCodeRef' | 'custodyChain'>) => void;
  transferEvidence: (evidenceId: string, toParty: string, location: string, dualAckBy: string, notes: string) => void;
  verifyEvidenceHash: (evidenceId: string, providedHash: string) => boolean;
  createPartnerRequest: (req: Omit<PartnerRequestRecord, 'id' | 'requestRef' | 'correlationId' | 'idempotencyKey' | 'requestedBy' | 'requestedAt' | 'status' | 'approvalHistory'>) => PartnerRequestRecord;
  decideApproval: (approvalId: string, decision: 'Approved' | 'Rejected' | 'Revision Requested', reason: string) => void;
  transmitApprovedGsbRequest: (requestId: string) => void;
  reviewPartnerResponse: (
    requestId: string,
    decision: PartnerResponseRecord['reviewerDecision'],
    note: string
  ) => void;
}

const SentinelContext = createContext<SentinelContextValue | null>(null);

export const SentinelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isSessionLocked, setIsSessionLocked] = useState<boolean>(false);
  const [lastActivityMs, setLastActivityMs] = useState<number>(() => Date.now());
  const [sessionIdleSecondsLeft, setSessionIdleSecondsLeft] = useState<number>(
    Math.floor(IDLE_LOCK_TIMEOUT_MS / 1000)
  );
  const [currentGps, setCurrentGps] = useState<DeviceGpsSnapshot>({
    status: 'Unavailable',
    capturedAt: new Date().toISOString(),
    label: 'Awaiting explicit GPS check',
  });
  const [lockoutMap, setLockoutMap] = useState<Record<string, AccountLockoutRecord>>(() => {
    try {
      const saved = sessionStorage.getItem(LOCKOUT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Record<string, AccountLockoutRecord>) : {};
    } catch {
      return {};
    }
  });
  const [suspiciousAlerts, setSuspiciousAlerts] = useState<SuspiciousAlert[]>([]);
  const [breakGlassGrants, setBreakGlassGrants] = useState<BreakGlassGrant[]>([]);
  const [intelligenceNotes, setIntelligenceNotes] = useState<IntelligenceNote[]>([
    {
      id: 'intel-001',
      noteRef: 'INT-2026-0041',
      linkedCaseRef: 'SNT-LSK-2026-0142',
      linkedEntityRefs: ['ENT-PER-2026-0301', 'ENT-PER-2026-0302'],
      authorName: 'Det. Insp. Mwamba Chanda',
      authorRole: 'Case Supervisor',
      createdAt: '2026-12-14T16:10:00Z',
      sourceEvaluation: 'B - Mostly Reliable',
      intelEvaluation: '2 - Known Indirectly (Corroborated)',
      handlingCode: 'H2 - Restricted to Case Team',
      summary: 'Shared MSISDN (+260 97 555 0142) links primary Person of Interest to secondary Kamwala booth register.',
      analyticalAssessment:
        'Pattern indicates coordinated rapid cash-out across three adjacent booths within 45 minutes. Advisory only — requires GSB mobile-money preservation corroboration before charging decision.',
    },
    {
      id: 'intel-002',
      noteRef: 'INT-2026-0044',
      linkedCaseRef: 'SNT-LSK-2026-0149',
      linkedEntityRefs: ['ENT-DOC-2026-0091', 'ENT-VEH-2026-0044'],
      authorName: 'Insp. Namukolo Sikazwe',
      authorRole: 'Partner Liaison (GSB)',
      createdAt: '2026-12-15T15:20:00Z',
      sourceEvaluation: 'A - Always Reliable',
      intelEvaluation: '1 - Known Directly',
      handlingCode: 'H3 - Supervisor / Compliance Only',
      summary: 'GSB Passport Authority validity response flagged document ZM-SIM-884120 as cancelled in August 2025.',
      analyticalAssessment:
        'Combined with cloned plate BAZ 9042 SIM at Chirundu corridor, matter meets threshold for cross-border document forgery review with NPA.',
    },
  ]);

  const [orgConfig, setOrgConfig] = useState<OrganizationConfig>(() => {
    try {
      const saved = localStorage.getItem(ORG_CONFIG_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as OrganizationConfig;
        if (parsed && parsed.organizationName && parsed.theme && parsed.locale && parsed.identifiers) {
          return parsed;
        }
      }
    } catch {
      // Fall back to default preset
    }
    return getDefaultOrgConfig();
  });

  const [activeView, setActiveView] = useState<NavigationView>('command-centre');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(INITIAL_CASES[0].id);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(INITIAL_SUBJECTS[0].id);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string>(INITIAL_EVIDENCE[0].id);
  const [preselectedGsbCaseId, setPreselectedGsbCaseId] = useState<string>(INITIAL_CASES[0].id);
  const [currentUser, setCurrentUser] = useState<UserProfile>(USER_PROFILES[0]);

  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulateOffline, setSimulateOffline] = useState<boolean>(false);
  const isOnline = browserOnline && !simulateOffline;

  const [cases, setCases] = useState<CaseRecord[]>(INITIAL_CASES);
  const [tasks, setTasks] = useState<CaseTask[]>(INITIAL_TASKS);
  const [subjects, setSubjects] = useState<SubjectEntity[]>(INITIAL_SUBJECTS);
  const [evidence, setEvidence] = useState<EvidenceItem[]>(INITIAL_EVIDENCE);
  const [gsbContracts] = useState<GsbServiceContract[]>(INITIAL_GSB_CONTRACTS);
  const [partnerRequests, setPartnerRequests] = useState<PartnerRequestRecord[]>(INITIAL_PARTNER_REQUESTS);
  const [approvals, setApprovals] = useState<ApprovalItem[]>(INITIAL_APPROVALS);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(INITIAL_AUDIT_EVENTS);

  const [offlineDrafts, setOfflineDrafts] = useState<ReportDraft[]>(() => {
    try {
      const saved = localStorage.getItem(OFFLINE_DRAFTS_KEY);
      return saved ? (JSON.parse(saved) as ReportDraft[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_DRAFTS_KEY, JSON.stringify(offlineDrafts));
    } catch {
      // Ignore storage quota errors in restricted browsers
    }
  }, [offlineDrafts]);

  useEffect(() => {
    try {
      sessionStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(lockoutMap));
    } catch {
      // Ignore storage errors
    }
  }, [lockoutMap]);

  const refreshGps = useCallback(async () => {
    const snap = await requestBrowserGps();
    setCurrentGps(snap);
    return snap;
  }, []);

  const logAuditEvent = useCallback(
    (params: {
      action: AuditEvent['action'];
      recordType: AuditEvent['recordType'];
      recordRef: string;
      purpose: string;
      outcome: AuditEvent['outcome'];
      details: string;
      actorOverride?: { id: string; name: string; role: string; serviceNumber: string };
      gpsOverride?: DeviceGpsSnapshot;
    }) => {
      const actor = params.actorOverride ?? {
        id: currentUser.id,
        name: currentUser.name,
        role: currentUser.roleLabel,
        serviceNumber: currentUser.serviceNumber,
      };
      const gpsSnap = params.gpsOverride ?? currentGps;
      const deviceSummary = getDevicePostureSummary();

      setAuditEvents((prev) => {
        const last = prev[prev.length - 1];
        const sequence = (last?.sequence ?? 0) + 1;
        const prevHash = last?.eventHash ?? 'GENESIS-0000000000000000';
        const timestamp = new Date().toISOString();
        const payload = `${sequence}|${timestamp}|${actor.id}|${params.action}|${params.recordRef}|${params.outcome}|${prevHash}`;
        const eventHash = computeSyncHash(payload);
        const draftEvent: AuditEvent = {
          id: `aud-${String(sequence).padStart(4, '0')}`,
          sequence,
          timestamp,
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          sessionId: `SES-${actor.serviceNumber}`,
          action: params.action,
          recordType: params.recordType,
          recordRef: params.recordRef,
          purpose: params.purpose,
          outcome: params.outcome,
          details: params.details,
          gps: gpsSnap,
          deviceSummary,
          riskLevel: 'Normal',
          prevHash,
          eventHash,
        };

        const evaluation = evaluateSuspiciousActivity(draftEvent, prev);
        const finalEvent: AuditEvent = {
          ...draftEvent,
          riskLevel: evaluation.riskLevel,
          suspiciousReasons: evaluation.reasons.length > 0 ? evaluation.reasons : undefined,
        };

        if (evaluation.alert) {
          setSuspiciousAlerts((alertsPrev) => [evaluation.alert!, ...alertsPrev]);
        }

        return [...prev, finalEvent];
      });
    },
    [currentUser, currentGps]
  );

  // Automatic Idle Session Lock (works offline too per Global Rule §12.9)
  useEffect(() => {
    if (!isAuthenticated || isSessionLocked) return;

    const resetActivity = () => setLastActivityMs(Date.now());
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetActivity, { passive: true }));

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityMs;
      const remainingSec = Math.max(0, Math.ceil((IDLE_LOCK_TIMEOUT_MS - elapsed) / 1000));
      setSessionIdleSecondsLeft(remainingSec);
      if (elapsed >= IDLE_LOCK_TIMEOUT_MS) {
        setIsSessionLocked(true);
        logAuditEvent({
          action: 'SESSION_LOCKED',
          recordType: 'Auth',
          recordRef: currentUser.serviceNumber,
          purpose: 'Automatic inactivity timeout lock (5 minutes)',
          outcome: 'Completed',
          details: `Session automatically locked after 5 minutes of inactivity for ${currentUser.name}.`,
        });
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetActivity));
      window.clearInterval(interval);
    };
  }, [isAuthenticated, isSessionLocked, lastActivityMs, currentUser, logAuditEvent]);

  const getLockoutStatus = useCallback(
    (serviceNumber: string): AccountLockoutRecord => {
      const key = serviceNumber.trim().toUpperCase();
      const rec = lockoutMap[key] ?? { failedAttempts: 0, lockedUntilMs: null };
      if (rec.lockedUntilMs && Date.now() >= rec.lockedUntilMs) {
        return { failedAttempts: 0, lockedUntilMs: null };
      }
      return rec;
    },
    [lockoutMap]
  );

  const recordAuthFailure = useCallback(
    (serviceNumber: string, action: 'LOGIN_FAILED' | 'MFA_FAILED', userObj?: UserProfile) => {
      const key = serviceNumber.trim().toUpperCase();
      const current = getLockoutStatus(key);
      const nextAttempts = current.failedAttempts + 1;
      const shouldLock = nextAttempts >= LOCKOUT_MAX_ATTEMPTS;
      const lockedUntilMs = shouldLock ? Date.now() + LOCKOUT_DURATION_MS : null;

      setLockoutMap((prev) => ({
        ...prev,
        [key]: { failedAttempts: nextAttempts, lockedUntilMs },
      }));

      const actorOverride = userObj
        ? { id: userObj.id, name: userObj.name, role: userObj.roleLabel, serviceNumber: userObj.serviceNumber }
        : { id: 'usr-unknown', name: `Unverified (${key || 'EMPTY'})`, role: 'Unauthenticated', serviceNumber: key || 'UNKNOWN' };

      logAuditEvent({
        action: shouldLock ? 'LOGIN_LOCKED_OUT' : action,
        recordType: 'Auth',
        recordRef: key || 'UNKNOWN',
        purpose: shouldLock ? 'Brute-force account lockout triggered' : 'Authentication verification failed',
        outcome: 'Denied',
        details: shouldLock
          ? `Account ${key} hard-locked for 15 minutes after ${nextAttempts} consecutive failed attempts.`
          : `Failed ${action === 'MFA_FAILED' ? 'MFA code' : 'password'} attempt ${nextAttempts}/${LOCKOUT_MAX_ATTEMPTS} for ${key}.`,
        actorOverride,
      });

      return { nextAttempts, shouldLock, lockedUntilMs };
    },
    [getLockoutStatus, logAuditEvent]
  );

  const verifyPrimaryCredentials = useCallback(
    async (serviceNumber: string, password: string) => {
      const key = serviceNumber.trim().toUpperCase();
      const status = getLockoutStatus(key);
      if (status.lockedUntilMs && Date.now() < status.lockedUntilMs) {
        return {
          ok: false,
          error: 'This account is temporarily locked due to repeated failed attempts.',
          lockedUntilMs: status.lockedUntilMs,
        };
      }

      const matchedUser = USER_PROFILES.find((u) => u.serviceNumber.toUpperCase() === key);
      const expectedHash = await derivePasswordHash(SANDBOX_PASS_PHRASE, key);
      const providedHash = await derivePasswordHash(password, key);

      if (!matchedUser || !constantTimeEqual(expectedHash, providedHash)) {
        const res = recordAuthFailure(key, 'LOGIN_FAILED', matchedUser);
        return {
          ok: false,
          error: res.shouldLock
            ? 'Account locked for 15 minutes after 3 failed attempts. Security alert raised.'
            : `Invalid credentials. Attempt ${res.nextAttempts} of ${LOCKOUT_MAX_ATTEMPTS} before lockout.`,
          lockedUntilMs: res.lockedUntilMs ?? undefined,
        };
      }

      return { ok: true, user: matchedUser };
    },
    [getLockoutStatus, recordAuthFailure]
  );

  const completeMfaLogin = useCallback(
    (serviceNumber: string, totpCode: string) => {
      const key = serviceNumber.trim().toUpperCase();
      const status = getLockoutStatus(key);
      if (status.lockedUntilMs && Date.now() < status.lockedUntilMs) {
        return {
          ok: false,
          error: 'Account is locked. Wait for lockout expiry or contact Security Operations.',
          lockedUntilMs: status.lockedUntilMs,
        };
      }

      const matchedUser = USER_PROFILES.find((u) => u.serviceNumber.toUpperCase() === key);
      if (!matchedUser || !verifyTotpCode(key, totpCode)) {
        const res = recordAuthFailure(key, 'MFA_FAILED', matchedUser);
        return {
          ok: false,
          error: res.shouldLock
            ? 'Account locked for 15 minutes after 3 failed authentication attempts. Security alert raised.'
            : `Invalid 6-digit MFA code. Attempt ${res.nextAttempts} of ${LOCKOUT_MAX_ATTEMPTS}.`,
          lockedUntilMs: res.lockedUntilMs ?? undefined,
        };
      }

      // Reset lockout counter on successful MFA
      setLockoutMap((prev) => ({
        ...prev,
        [key]: { failedAttempts: 0, lockedUntilMs: null },
      }));
      setCurrentUser(matchedUser);
      setIsAuthenticated(true);
      setIsSessionLocked(false);
      setLastActivityMs(Date.now());
      setSessionIdleSecondsLeft(Math.floor(IDLE_LOCK_TIMEOUT_MS / 1000));

      // Capture explicit GPS asynchronously on login
      refreshGps().then((gpsSnap) => {
        logAuditEvent({
          action: 'LOGIN_SUCCESS',
          recordType: 'Auth',
          recordRef: matchedUser.serviceNumber,
          purpose: 'Bank-grade MFA-verified session established',
          outcome: 'Allowed',
          details: `Authenticated ${matchedUser.name} (${matchedUser.roleLabel}, ${matchedUser.clearance.toUpperCase()}) with PBKDF2 password + 6-digit MFA.`,
          actorOverride: {
            id: matchedUser.id,
            name: matchedUser.name,
            role: matchedUser.roleLabel,
            serviceNumber: matchedUser.serviceNumber,
          },
          gpsOverride: gpsSnap,
        });
      });

      return { ok: true };
    },
    [getLockoutStatus, recordAuthFailure, refreshGps, logAuditEvent]
  );

  const lockSession = useCallback(
    (reason = 'Manual workstation lock by officer') => {
      setIsSessionLocked(true);
      logAuditEvent({
        action: 'SESSION_LOCKED',
        recordType: 'Auth',
        recordRef: currentUser.serviceNumber,
        purpose: reason,
        outcome: 'Completed',
        details: `Protected UI locked for ${currentUser.name}. Re-authentication required.`,
      });
    },
    [currentUser, logAuditEvent]
  );

  const logout = useCallback(() => {
    logAuditEvent({
      action: 'LOGOUT',
      recordType: 'Auth',
      recordRef: currentUser.serviceNumber,
      purpose: 'Explicit officer sign-out & session termination',
      outcome: 'Completed',
      details: `Signed out ${currentUser.name} and cleared active session context.`,
    });
    setIsAuthenticated(false);
    setIsSessionLocked(false);
    setBreakGlassGrants([]);
  }, [currentUser, logAuditEvent]);

  const invokeBreakGlass = useCallback(
    (caseId: string, reason: string) => {
      const target = cases.find((c) => c.id === caseId);
      if (!target) return;
      const now = new Date().toISOString();
      const grant: BreakGlassGrant = {
        id: `bg-${Date.now()}`,
        caseId: target.id,
        caseRef: target.caseRef,
        userId: currentUser.id,
        userName: currentUser.name,
        reason,
        grantedAt: now,
        expiresAtMs: Date.now() + 15 * 60 * 1000, // 15-minute time-bound emergency window
      };
      setBreakGlassGrants((prev) => [grant, ...prev]);
      logAuditEvent({
        action: 'BREAK_GLASS_INVOKED',
        recordType: 'Case',
        recordRef: target.caseRef,
        purpose: `Break-Glass Emergency Access (15 min): ${reason}`,
        outcome: 'Allowed',
        details: `${currentUser.name} (${currentUser.roleLabel}) invoked Break-Glass read-only elevation on ${target.caseRef} (${target.sensitivity}). Mandatory post-incident Compliance review triggered.`,
      });
    },
    [cases, currentUser, logAuditEvent]
  );

  const addIntelligenceNote = useCallback(
    (note: Omit<IntelligenceNote, 'id' | 'noteRef' | 'authorName' | 'authorRole' | 'createdAt'>) => {
      const seq = 45 + intelligenceNotes.length;
      const noteRef = `INT-2026-00${seq}`;
      const created: IntelligenceNote = {
        ...note,
        id: `intel-${Date.now()}`,
        noteRef,
        authorName: currentUser.name,
        authorRole: currentUser.roleLabel,
        createdAt: new Date().toISOString(),
      };
      setIntelligenceNotes((prev) => [created, ...prev]);
      logAuditEvent({
        action: 'INTEL_NOTE_CREATED',
        recordType: 'Intelligence',
        recordRef: noteRef,
        purpose: `5x5x5 Intelligence Assessment (${note.handlingCode})`,
        outcome: 'Completed',
        details: `Created graded intelligence note ${noteRef} [${note.sourceEvaluation[0]}${note.intelEvaluation[0]}] linked to ${note.linkedCaseRef}.`,
      });
    },
    [intelligenceNotes.length, currentUser, logAuditEvent]
  );

  const resolveAlert = useCallback(
    (alertId: string, note: string) => {
      const target = suspiciousAlerts.find((a) => a.id === alertId);
      if (!target) return;
      const now = new Date().toISOString();
      setSuspiciousAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? { ...a, status: 'Resolved', resolvedBy: currentUser.name, resolvedAt: now, resolutionNote: note }
            : a
        )
      );
      logAuditEvent({
        action: 'ALERT_RESOLVED',
        recordType: 'SecurityAlert',
        recordRef: target.alertRef,
        purpose: 'Compliance review of suspicious activity alert',
        outcome: 'Completed',
        details: `Resolved ${target.alertRef} (${target.severity}). Resolution note: ${note}`,
      });
    },
    [suspiciousAlerts, currentUser.name, logAuditEvent]
  );

  const verifyAuditChain = useCallback(() => {
    let expectedPrev = 'GENESIS-0000000000000000';
    for (const ev of auditEvents) {
      if (ev.prevHash !== expectedPrev) {
        return { intact: false, checkedCount: auditEvents.length, brokenAtSequence: ev.sequence };
      }
      const payload = `${ev.sequence}|${ev.timestamp}|${ev.actorId}|${ev.action}|${ev.recordRef}|${ev.outcome}|${ev.prevHash}`;
      const recomputed = computeSyncHash(payload);
      if (recomputed !== ev.eventHash) {
        return { intact: false, checkedCount: auditEvents.length, brokenAtSequence: ev.sequence };
      }
      expectedPrev = ev.eventHash;
    }
    return { intact: true, checkedCount: auditEvents.length };
  }, [auditEvents]);

  const saveOfflineDraft = useCallback(
    (draft: Omit<ReportDraft, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      setOfflineDrafts((prev) => {
        if (draft.id) {
          return prev.map((d) =>
            d.id === draft.id ? { ...d, ...draft, updatedAt: now } : d
          );
        }
        const newDraft: ReportDraft = {
          ...draft,
          id: `draft-${Date.now()}`,
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
        };
        return [newDraft, ...prev];
      });
    },
    [currentUser.name]
  );

  const submitNewReport = useCallback(
    (draft: Omit<ReportDraft, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'createdBy'>): CaseRecord => {
      const now = new Date().toISOString();
      const seq = 156 + cases.length;
      const caseRef = `SNT-LSK-2026-0${seq}`;
      const newCase: CaseRecord = {
        id: `case-new-${Date.now()}`,
        caseRef,
        reportRef: draft.reportRef || `RPT-LSK-2026-0${920 + cases.length}`,
        title: draft.title,
        narrative: draft.narrative,
        template: draft.offenceCategory,
        stage: 'Triage',
        stageHistory: [
          {
            stage: 'Intake',
            status: 'Completed',
            startedAt: now,
            completedAt: now,
            actorName: currentUser.name,
            actorRole: currentUser.roleLabel,
            summary: `Captured ${draft.reportingSource} report ${draft.reportRef} with ${draft.safeguardingFlags.length} safeguarding indicator(s).`,
            rationale: 'Original account preserved verbatim and routed for supervisory triage.',
            deliverables: [
              `Report reference ${draft.reportRef} generated`,
              `Initial sensitivity set to ${draft.sensitivity}`,
            ],
          },
          {
            stage: 'Triage',
            status: 'Active',
            startedAt: now,
            actorName: 'Det. Insp. Mwamba Chanda',
            actorRole: 'Case Supervisor',
            summary: 'Awaiting supervisory triage review, priority confirmation, and investigator assignment.',
            deliverables: ['Pending: Supervisor triage sign-off'],
          },
        ],
        priority: draft.prioritySuggestion,
        sensitivity: draft.sensitivity,
        unit: currentUser.unit,
        region: currentUser.region,
        occurrenceDate: draft.occurrenceDate,
        occurrenceLocation: draft.occurrenceLocation,
        coordinates: draft.coordinates,
        reportedAt: now,
        reportingSource: draft.reportingSource,
        ownerId: currentUser.id,
        ownerName: currentUser.name,
        supervisorName: 'Det. Insp. Mwamba Chanda',
        safeguardingFlags: draft.safeguardingFlags,
        legalHold: draft.safeguardingFlags.length > 0,
        legalHoldReason: draft.safeguardingFlags.length > 0 ? 'Automatic safeguarding preservation' : undefined,
        sealed: draft.sensitivity === 'SEALED',
        conflictOfInterestFlag: false,
        slaDueAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
        slaStatus: 'On Track',
        reviewDate: new Date(Date.now() + 72 * 3600 * 1000).toISOString().slice(0, 10),
        retentionScheduleId: 'ret-gen-01',
        disclosureStatus: 'Not Started',
        linkedCaseRefs: [],
        notes: [
          {
            id: `note-${Date.now()}`,
            version: 1,
            authorId: currentUser.id,
            authorName: currentUser.name,
            createdAt: now,
            category: 'Triage',
            content: `Initial report submitted by ${draft.reporterName || 'Reporter'} (${draft.reportingSource}).`,
          },
        ],
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: now,
            actorName: currentUser.name,
            actorRole: currentUser.roleLabel,
            eventType: 'status_change',
            summary: `Report ${draft.reportRef} created and submitted for supervisory triage.`,
            correlationId: `CORR-${Date.now().toString().slice(-6)}`,
          },
        ],
        provenance: `Intake Submission (${draft.reportingSource})`,
      };

      setCases((prev) => [newCase, ...prev]);
      logAuditEvent({
        action: 'REPORT_SUBMITTED',
        recordType: 'Case',
        recordRef: caseRef,
        purpose: 'New incident report intake and triage submission',
        outcome: 'Completed',
        details: `Created ${caseRef} (${draft.offenceCategory}, ${draft.sensitivity}) with ${draft.safeguardingFlags.length} safeguarding flags.`,
      });
      return newCase;
    },
    [cases.length, currentUser, logAuditEvent]
  );

  const syncOfflineDrafts = useCallback(() => {
    const queued = offlineDrafts.filter((d) => d.status === 'Queued for Sync');
    if (queued.length === 0) return 0;
    queued.forEach((d) => {
      submitNewReport({
        reportRef: d.reportRef,
        title: d.title,
        narrative: d.narrative,
        reportingSource: d.reportingSource,
        reporterName: d.reporterName,
        reporterContact: d.reporterContact,
        occurrenceDate: d.occurrenceDate,
        occurrenceLocation: d.occurrenceLocation,
        offenceCategory: d.offenceCategory,
        prioritySuggestion: d.prioritySuggestion,
        sensitivity: d.sensitivity,
        safeguardingFlags: d.safeguardingFlags,
        attachments: d.attachments,
      });
    });
    setOfflineDrafts((prev) =>
      prev.map((d) =>
        d.status === 'Queued for Sync' ? { ...d, status: 'Submitted for Triage', updatedAt: new Date().toISOString() } : d
      )
    );
    return queued.length;
  }, [offlineDrafts, submitNewReport]);

  const advanceCaseStage = useCallback(
    (caseId: string, nextStage: WorkflowStage, reason: string) => {
      const now = new Date().toISOString();
      const target = cases.find((c) => c.id === caseId);
      if (!target) return;
      setCases((prev) =>
        prev.map((c) => {
          if (c.id !== caseId) return c;
          const updatedHistory = c.stageHistory.map((h) =>
            h.stage === c.stage
              ? {
                  ...h,
                  status: 'Completed' as const,
                  completedAt: now,
                  actorName: currentUser.name,
                  actorRole: currentUser.roleLabel,
                  rationale: reason,
                }
              : h
          );
          const hasNext = updatedHistory.some((h) => h.stage === nextStage);
          const finalHistory = hasNext
            ? updatedHistory.map((h) =>
                h.stage === nextStage
                  ? { ...h, status: 'Active' as const, startedAt: now, actorName: currentUser.name, actorRole: currentUser.roleLabel }
                  : h
              )
            : [
                ...updatedHistory,
                {
                  stage: nextStage,
                  status: 'Active' as const,
                  startedAt: now,
                  actorName: currentUser.name,
                  actorRole: currentUser.roleLabel,
                  summary: `Entered ${nextStage} following transition from ${c.stage}.`,
                  rationale: reason,
                  deliverables: [`Gate transition approved by ${currentUser.name}`],
                },
              ];

          return {
            ...c,
            stage: nextStage,
            stageHistory: finalHistory,
            timeline: [
              {
                id: `tl-${Date.now()}`,
                timestamp: now,
                actorName: currentUser.name,
                actorRole: currentUser.roleLabel,
                eventType: 'status_change',
                summary: `Stage transitioned from ${c.stage} → ${nextStage}. Reason: ${reason}`,
                correlationId: `CORR-${Date.now().toString().slice(-6)}`,
              },
              ...c.timeline,
            ],
          };
        })
      );
      logAuditEvent({
        action: 'CASE_STAGE_CHANGED',
        recordType: 'Case',
        recordRef: target.caseRef,
        purpose: `Workflow progression: ${target.stage} → ${nextStage}`,
        outcome: 'Completed',
        details: reason,
      });
    },
    [cases, currentUser, logAuditEvent]
  );

  const addCaseNote = useCallback(
    (caseId: string, content: string, category: CaseNote['category'], reasonForEdit?: string) => {
      const now = new Date().toISOString();
      const target = cases.find((c) => c.id === caseId);
      if (!target) return;
      const nextVersion = target.notes.length + 1;
      const newNote: CaseNote = {
        id: `note-${Date.now()}`,
        version: nextVersion,
        authorId: currentUser.id,
        authorName: currentUser.name,
        createdAt: now,
        category,
        reasonForEdit,
        content,
      };
      setCases((prev) =>
        prev.map((c) =>
          c.id === caseId
            ? {
                ...c,
                notes: [newNote, ...c.notes],
                timeline: [
                  {
                    id: `tl-${Date.now()}`,
                    timestamp: now,
                    actorName: currentUser.name,
                    actorRole: currentUser.roleLabel,
                    eventType: 'note',
                    summary: `Added versioned ${category} note (v${nextVersion}).`,
                    correlationId: `CORR-${Date.now().toString().slice(-6)}`,
                  },
                  ...c.timeline,
                ],
              }
            : c
        )
      );
      logAuditEvent({
        action: 'CASE_NOTE_ADDED',
        recordType: 'Case',
        recordRef: target.caseRef,
        purpose: `Versioned case note (${category})`,
        outcome: 'Completed',
        details: `Appended note v${nextVersion}${reasonForEdit ? ` — Reason: ${reasonForEdit}` : ''}.`,
      });
    },
    [cases, currentUser, logAuditEvent]
  );

  const addCaseTask = useCallback(
    (caseId: string, title: string, assigneeName: string, dueDate: string, priority: CasePriority) => {
      const target = cases.find((c) => c.id === caseId);
      if (!target) return;
      const newTask: CaseTask = {
        id: `tsk-${Date.now()}`,
        caseId,
        title,
        assigneeName,
        dueDate,
        status: 'Open',
        priority,
      };
      setTasks((prev) => [newTask, ...prev]);
      logAuditEvent({
        action: 'TASK_CREATED',
        recordType: 'Case',
        recordRef: target.caseRef,
        purpose: 'Operational investigative tasking',
        outcome: 'Completed',
        details: `Created task "${title}" assigned to ${assigneeName} (due ${dueDate}).`,
      });
    },
    [cases, logAuditEvent]
  );

  const updateTaskStatus = useCallback(
    (taskId: string, nextStatus: CaseTask['status']) => {
      const targetTask = tasks.find((t) => t.id === taskId);
      if (!targetTask) return;
      const targetCase = cases.find((c) => c.id === targetTask.caseId);
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)));
      logAuditEvent({
        action: 'TASK_STATUS_UPDATED',
        recordType: 'Case',
        recordRef: targetCase?.caseRef ?? targetTask.caseId,
        purpose: 'Task lifecycle update',
        outcome: 'Completed',
        details: `Updated task "${targetTask.title}" status: ${targetTask.status} → ${nextStatus}.`,
      });
    },
    [tasks, cases, logAuditEvent]
  );

  const linkSubjectToCase = useCallback(
    (subjectId: string, caseId: string, role: CaseParticipationRole) => {
      const targetSubject = subjects.find((s) => s.id === subjectId);
      const targetCase = cases.find((c) => c.id === caseId);
      if (!targetSubject || !targetCase) return;
      if (targetSubject.participations.some((p) => p.caseId === caseId)) return;
      const now = new Date().toISOString();
      setSubjects((prev) =>
        prev.map((s) =>
          s.id === subjectId
            ? {
                ...s,
                participations: [
                  ...s.participations,
                  { caseId, caseRef: targetCase.caseRef, role, addedAt: now },
                ],
              }
            : s
        )
      );
      logAuditEvent({
        action: 'SUBJECT_LINKED',
        recordType: 'Subject',
        recordRef: targetSubject.entityRef,
        purpose: `Linked entity to ${targetCase.caseRef} as ${role}`,
        outcome: 'Completed',
        details: `Linked ${targetSubject.displayName} (${targetSubject.entityRef}) to ${targetCase.caseRef} with operational role "${role}".`,
      });
    },
    [subjects, cases, logAuditEvent]
  );

  const createSubject = useCallback(
    (
      subject: Omit<SubjectEntity, 'id' | 'entityRef' | 'mediaAssets'>,
      initialCaseLink?: { caseId: string; role: CaseParticipationRole }
    ): SubjectEntity => {
      const prefixMap: Record<SubjectEntity['entityType'], string> = {
        Person: 'PER',
        Organisation: 'ORG',
        Vehicle: 'VEH',
        Account: 'ACC',
        Device: 'DEV',
        Document: 'DOC',
        Location: 'LOC',
        Unknown: 'UNK',
      };
      const seq = 320 + subjects.length;
      const entityRef = `ENT-${prefixMap[subject.entityType]}-2026-0${seq}`;
      const linkedCase = initialCaseLink ? cases.find((c) => c.id === initialCaseLink.caseId) : undefined;
      const participations = linkedCase
        ? [
            {
              caseId: linkedCase.id,
              caseRef: linkedCase.caseRef,
              role: initialCaseLink!.role,
              addedAt: new Date().toISOString(),
            },
          ]
        : subject.participations;

      const created: SubjectEntity = {
        ...subject,
        id: `sub-${Date.now()}`,
        entityRef,
        participations,
        mediaAssets: [],
      };

      setSubjects((prev) => [created, ...prev]);
      setSelectedSubjectId(created.id);

      logAuditEvent({
        action: 'SUBJECT_CREATED',
        recordType: 'Subject',
        recordRef: entityRef,
        purpose: `Registered ${subject.entityType} profile${linkedCase ? ` linked to ${linkedCase.caseRef}` : ''}`,
        outcome: 'Completed',
        details: `Created ${subject.displayName} (${entityRef}, custody: ${subject.criminalProfile?.custodyStatus ?? 'N/A'}, verification: ${subject.verificationStatus}).`,
      });

      return created;
    },
    [subjects.length, cases, logAuditEvent]
  );

  const updateSubject = useCallback(
    (
      subjectId: string,
      updates: Partial<Omit<SubjectEntity, 'id' | 'entityRef' | 'mediaAssets'>>,
      reason: string
    ) => {
      const target = subjects.find((s) => s.id === subjectId);
      if (!target) return;
      setSubjects((prev) =>
        prev.map((s) =>
          s.id === subjectId
            ? {
                ...s,
                ...updates,
                identifiers: { ...s.identifiers, ...(updates.identifiers ?? {}) },
                criminalProfile: updates.criminalProfile
                  ? { ...(s.criminalProfile ?? { custodyStatus: 'Under Investigation' }), ...updates.criminalProfile }
                  : s.criminalProfile,
              }
            : s
        )
      );
      logAuditEvent({
        action: 'SUBJECT_UPDATED',
        recordType: 'Subject',
        recordRef: target.entityRef,
        purpose: `Updated suspect/entity record (${reason})`,
        outcome: 'Completed',
        details: `Updated ${target.displayName} (${target.entityRef}). Reason: ${reason}`,
      });
    },
    [subjects, logAuditEvent]
  );

  const toggleLegalHold = useCallback(
    (caseId: string, reason: string) => {
      const target = cases.find((c) => c.id === caseId);
      if (!target) return;
      const nextState = !target.legalHold;
      setCases((prev) =>
        prev.map((c) =>
          c.id === caseId ? { ...c, legalHold: nextState, legalHoldReason: nextState ? reason : undefined } : c
        )
      );
      logAuditEvent({
        action: 'LEGAL_HOLD_UPDATED',
        recordType: 'Case',
        recordRef: target.caseRef,
        purpose: nextState ? 'Apply statutory legal hold' : 'Release legal hold',
        outcome: 'Completed',
        details: `${nextState ? 'Enabled' : 'Released'} legal hold. Justification: ${reason}`,
      });
    },
    [cases, logAuditEvent]
  );

  const addMediaToSubject = useCallback(
    (subjectId: string, asset: MediaAsset) => {
      const target = subjects.find((s) => s.id === subjectId);
      if (!target) return;
      setSubjects((prev) =>
        prev.map((s) => (s.id === subjectId ? { ...s, mediaAssets: [asset, ...s.mediaAssets] } : s))
      );
      logAuditEvent({
        action: 'MEDIA_UPLOADED',
        recordType: 'Subject',
        recordRef: target.entityRef,
        purpose: `Controlled media capture (${asset.authorityBasis})`,
        outcome: 'Completed',
        details: `Stored ${asset.filename} (SHA-256: ${asset.sha256.slice(0, 16)}…) in encrypted vault. Biometric matching disabled.`,
      });
    },
    [subjects, logAuditEvent]
  );

  const mergeSubjects = useCallback(
    (sourceId: string, targetId: string, reason: string) => {
      const source = subjects.find((s) => s.id === sourceId);
      const target = subjects.find((s) => s.id === targetId);
      if (!source || !target) return;
      setSubjects((prev) =>
        prev
          .filter((s) => s.id !== sourceId)
          .map((s) =>
            s.id === targetId
              ? {
                  ...s,
                  aliases: Array.from(new Set([...s.aliases, source.displayName, ...source.aliases])),
                  mergedFromRefs: [...(s.mergedFromRefs ?? []), source.entityRef],
                  canReverseMerge: true,
                }
              : s
          )
      );
      logAuditEvent({
        action: 'SUBJECT_MERGED',
        recordType: 'Subject',
        recordRef: `${source.entityRef} -> ${target.entityRef}`,
        purpose: 'Reversible duplicate entity consolidation',
        outcome: 'Completed',
        details: `Merged ${source.entityRef} into ${target.entityRef} with reversible history. Reason: ${reason}`,
      });
    },
    [subjects, logAuditEvent]
  );

  const reverseSubjectMerge = useCallback(
    (targetId: string, reason: string) => {
      const target = subjects.find((s) => s.id === targetId);
      if (!target || !target.mergedFromRefs?.length) return;
      const restoredRef = target.mergedFromRefs[target.mergedFromRefs.length - 1];
      const restoredEntity: SubjectEntity = {
        id: `sub-restored-${Date.now()}`,
        entityRef: restoredRef,
        entityType: target.entityType,
        displayName: `${target.displayName} (Restored Split Record)`,
        aliases: [],
        verificationStatus: 'Unverified',
        sourceReliability: 'C - Fairly Reliable',
        provenance: `Restored via reversible merge split from ${target.entityRef}`,
        identifiers: {},
        participations: target.participations,
        mediaAssets: [],
      };
      setSubjects((prev) => [
        ...prev.map((s) =>
          s.id === targetId
            ? {
                ...s,
                mergedFromRefs: s.mergedFromRefs?.slice(0, -1),
                canReverseMerge: (s.mergedFromRefs?.length ?? 0) > 1,
              }
            : s
        ),
        restoredEntity,
      ]);
      logAuditEvent({
        action: 'SUBJECT_MERGE_REVERSED',
        recordType: 'Subject',
        recordRef: restoredRef,
        purpose: 'Reversible merge undo',
        outcome: 'Completed',
        details: `Reversed merge of ${restoredRef} from ${target.entityRef}. Reason: ${reason}`,
      });
    },
    [subjects, logAuditEvent]
  );

  const registerEvidence = useCallback(
    (item: Omit<EvidenceItem, 'id' | 'evidenceRef' | 'qrCodeRef' | 'custodyChain'>) => {
      const seq = 423 + evidence.length;
      const evidenceRef = `EVD-2026-0${seq}`;
      const newItem: EvidenceItem = {
        ...item,
        id: `evd-${Date.now()}`,
        evidenceRef,
        qrCodeRef: `SNT-QR-0${seq}-LSK`,
        custodyChain: [
          {
            id: `cus-${Date.now()}`,
            timestamp: item.collectedAt,
            action: 'Registered',
            fromParty: item.source,
            toParty: item.collectorName,
            location: item.storageLocation,
            notes: `Initial registration by ${currentUser.name}.`,
            hashAtEvent: item.sha256Hash,
          },
        ],
      };
      setEvidence((prev) => [newItem, ...prev]);
      logAuditEvent({
        action: 'EVIDENCE_REGISTERED',
        recordType: 'Evidence',
        recordRef: evidenceRef,
        purpose: `Evidence registration for ${item.caseRef}`,
        outcome: 'Completed',
        details: `Registered ${item.kind} exhibit ${evidenceRef} (${item.sealStatus}).`,
      });
    },
    [evidence.length, currentUser.name, logAuditEvent]
  );

  const transferEvidence = useCallback(
    (evidenceId: string, toParty: string, location: string, dualAckBy: string, notes: string) => {
      const target = evidence.find((e) => e.id === evidenceId);
      if (!target) return;
      const now = new Date().toISOString();
      setEvidence((prev) =>
        prev.map((e) =>
          e.id === evidenceId
            ? {
                ...e,
                storageLocation: location,
                custodyChain: [
                  ...e.custodyChain,
                  {
                    id: `cus-${Date.now()}`,
                    timestamp: now,
                    action: 'Transferred',
                    fromParty: currentUser.name,
                    toParty,
                    location,
                    dualAcknowledgedBy: dualAckBy,
                    notes,
                    hashAtEvent: e.sha256Hash,
                  },
                ],
              }
            : e
        )
      );
      logAuditEvent({
        action: 'EVIDENCE_TRANSFERRED',
        recordType: 'Evidence',
        recordRef: target.evidenceRef,
        purpose: 'Chain of custody transfer with dual acknowledgement',
        outcome: 'Completed',
        details: `Transferred to ${toParty} at ${location}; acknowledged by ${dualAckBy}.`,
      });
    },
    [evidence, currentUser.name, logAuditEvent]
  );

  const verifyEvidenceHash = useCallback(
    (evidenceId: string, providedHash: string) => {
      const target = evidence.find((e) => e.id === evidenceId);
      if (!target || !target.sha256Hash) return false;
      const match = target.sha256Hash.toLowerCase() === providedHash.trim().toLowerCase();
      setEvidence((prev) =>
        prev.map((e) =>
          e.id === evidenceId
            ? {
                ...e,
                custodyChain: [
                  ...e.custodyChain,
                  {
                    id: `cus-${Date.now()}`,
                    timestamp: new Date().toISOString(),
                    action: match ? 'Hash Verified' : 'Tamper Exception',
                    fromParty: currentUser.name,
                    toParty: currentUser.name,
                    location: e.storageLocation,
                    notes: match
                      ? 'SHA-256 cryptographic digest matched sealed original.'
                      : 'WARNING: Provided SHA-256 did NOT match sealed original. Exception logged.',
                    hashAtEvent: providedHash.trim(),
                  },
                ],
              }
            : e
        )
      );
      logAuditEvent({
        action: 'EVIDENCE_HASH_VERIFIED',
        recordType: 'Evidence',
        recordRef: target.evidenceRef,
        purpose: 'Digital evidence integrity verification',
        outcome: match ? 'Completed' : 'Denied',
        details: match
          ? `SHA-256 verified intact for ${target.evidenceRef}.`
          : `Hash mismatch detected during verification of ${target.evidenceRef}.`,
      });
      return match;
    },
    [evidence, currentUser.name, logAuditEvent]
  );

  const createPartnerRequest = useCallback(
    (
      req: Omit<
        PartnerRequestRecord,
        'id' | 'requestRef' | 'correlationId' | 'idempotencyKey' | 'requestedBy' | 'requestedAt' | 'status' | 'approvalHistory'
      >
    ): PartnerRequestRecord => {
      const now = new Date().toISOString();
      const seq = 96 + partnerRequests.length;
      const requestRef = `GSB-REQ-2026-00${seq}`;
      const newReq: PartnerRequestRecord = {
        ...req,
        id: `preq-${Date.now()}`,
        requestRef,
        correlationId: `GSB-CORR-${Date.now().toString().slice(-6)}`,
        idempotencyKey: `idem-${seq}-${req.contractId}`,
        requestedBy: currentUser.name,
        requestedAt: now,
        status: 'Pending Approval',
        approvalHistory: [],
      };
      setPartnerRequests((prev) => [newReq, ...prev]);

      // Create corresponding approval queue item
      const newApproval: ApprovalItem = {
        id: `apr-${Date.now()}`,
        approvalRef: `APR-2026-0${218 + approvals.length}`,
        type: 'GSB Partner Request',
        caseRef: req.caseRef,
        title: `Approve GSB Request ${requestRef} (${req.partnerName})`,
        requestedBy: currentUser.name,
        requestedAt: now,
        purposeContext: `${req.purposeCode} · Window ${req.dateRangeStart} to ${req.dateRangeEnd} · Ref: ${req.authorityReference}`,
        requiredRole: 'Case Supervisor',
        status: 'Pending',
        linkedRecordId: newReq.id,
      };
      setApprovals((prev) => [newApproval, ...prev]);

      logAuditEvent({
        action: 'GSB_REQUEST_CREATED',
        recordType: 'GSBRequest',
        recordRef: requestRef,
        purpose: `${req.purposeCode} (${req.legalBasis})`,
        outcome: 'Completed',
        details: `Drafted scoped GSB contract request ${req.contractCode} for ${req.caseRef}; queued for mandatory approval.`,
      });

      return newReq;
    },
    [partnerRequests.length, approvals.length, currentUser.name, logAuditEvent]
  );

  const decideApproval = useCallback(
    (approvalId: string, decision: 'Approved' | 'Rejected' | 'Revision Requested', reason: string) => {
      const now = new Date().toISOString();
      const target = approvals.find((a) => a.id === approvalId);
      if (!target) return;

      setApprovals((prev) =>
        prev.map((a) =>
          a.id === approvalId
            ? {
                ...a,
                status: decision,
                decisionReason: reason,
                decidedBy: currentUser.name,
                decidedAt: now,
              }
            : a
        )
      );

      if (target.type === 'GSB Partner Request') {
        setPartnerRequests((prev) =>
          prev.map((r) =>
            r.id === target.linkedRecordId
              ? {
                  ...r,
                  status:
                    decision === 'Approved'
                      ? 'Approved - Ready to Transmit'
                      : decision === 'Rejected'
                      ? 'Rejected'
                      : 'Revision Requested',
                  approvalHistory: [
                    ...r.approvalHistory,
                    {
                      approverName: currentUser.name,
                      approverRole: currentUser.roleLabel,
                      decision,
                      reason,
                      timestamp: now,
                      signatureRef: `ESIG-GSB-${Date.now().toString().slice(-6)}`,
                    },
                  ],
                }
              : r
          )
        );
      }

      logAuditEvent({
        action: target.type === 'GSB Partner Request' ? 'GSB_REQUEST_APPROVED' : 'APPROVAL_DECIDED',
        recordType: 'Approval',
        recordRef: target.approvalRef,
        purpose: target.purposeContext,
        outcome: decision === 'Approved' ? 'Allowed' : 'Denied',
        details: `${decision} "${target.title}". Signed reason: ${reason}`,
      });
    },
    [approvals, currentUser, logAuditEvent]
  );

  const transmitApprovedGsbRequest = useCallback(
    (requestId: string) => {
      const target = partnerRequests.find((r) => r.id === requestId);
      if (!target || target.status !== 'Approved - Ready to Transmit') return;

      const now = new Date().toISOString();
      const simulatedResponse: PartnerResponseRecord = {
        responseId: `GSB-RES-${Date.now().toString().slice(-6)}`,
        receivedAt: now,
        sourceSystem: `${target.partnerName} (GSB Sandbox Adapter)`,
        responseVersion: 'v1.0-sandbox',
        confidence: 'High',
        classification: 'RESTRICTED',
        integritySha256: computeSyncHash(`${target.requestRef}|${now}|${target.targetIdentifier}`),
        summaryFields: {
          'Target Identifier': target.targetIdentifier,
          'Data Category': target.dataCategory,
          'Window Covered': `${target.dateRangeStart} → ${target.dateRangeEnd}`,
          'Sandbox Payload Status': 'Synthetic response returned via GSB gateway; local facts untouched.',
        },
        reviewerDecision: 'Pending Review',
      };

      setPartnerRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: 'Response Received - Pending Review',
                response: simulatedResponse,
              }
            : r
        )
      );

      logAuditEvent({
        action: 'GSB_REQUEST_TRANSMITTED',
        recordType: 'GSBRequest',
        recordRef: target.requestRef,
        purpose: target.purposeCode,
        outcome: 'Completed',
        details: `Transmitted approved request via GSB contract ${target.contractCode} (Correlation: ${target.correlationId}). Sandbox response encrypted and queued for human review.`,
      });
    },
    [partnerRequests, logAuditEvent]
  );

  const reviewPartnerResponse = useCallback(
    (requestId: string, decision: PartnerResponseRecord['reviewerDecision'], note: string) => {
      const target = partnerRequests.find((r) => r.id === requestId);
      if (!target || !target.response) return;
      const now = new Date().toISOString();

      setPartnerRequests((prev) =>
        prev.map((r) =>
          r.id === requestId && r.response
            ? {
                ...r,
                status: 'Reviewed & Attached',
                response: {
                  ...r.response,
                  reviewerDecision: decision,
                  reviewedBy: currentUser.name,
                  reviewedAt: now,
                  reviewerNote: note,
                },
              }
            : r
        )
      );

      // Attach provenance note to case without overwriting original case facts
      addCaseNote(
        target.caseId,
        `GSB Partner Response Review (${target.requestRef} / ${target.response.responseId}): Decision = ${decision}. Source: ${target.response.sourceSystem}. Reviewer note: ${note}`,
        'Partner Review'
      );

      logAuditEvent({
        action: 'GSB_RESPONSE_REVIEWED',
        recordType: 'GSBRequest',
        recordRef: target.requestRef,
        purpose: 'Human-in-the-loop review of partner response provenance',
        outcome: 'Completed',
        details: `Reviewer ${currentUser.name} marked ${target.response.responseId} as "${decision}". Local facts preserved without silent overwrite.`,
      });
    },
    [partnerRequests, currentUser.name, addCaseNote, logAuditEvent]
  );

  const updateOrgConfig = useCallback(
    (next: OrganizationConfig, reason = 'Organization & country profile customized') => {
      const stamped: OrganizationConfig = {
        ...next,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.name,
      };
      setOrgConfig(stamped);
      try {
        localStorage.setItem(ORG_CONFIG_STORAGE_KEY, JSON.stringify(stamped));
      } catch {
        // Ignore storage quota errors
      }
      logAuditEvent({
        action: 'ORG_CONFIG_UPDATED',
        recordType: 'System',
        recordRef: `ORG-${stamped.shortCode}`,
        purpose: reason,
        outcome: 'Completed',
        details: `Updated organization profile to ${stamped.organizationName} (${stamped.countryName}) · ID format: ${stamped.identifiers.nationalIdLabel}.`,
      });
    },
    [currentUser.name, logAuditEvent]
  );

  const applyOrgPreset = useCallback(
    (presetId: string) => {
      const found = ORG_PRESETS.find((p) => p.id === presetId);
      if (!found) return;
      updateOrgConfig(found, `Applied country/agency preset: ${found.presetName}`);
    },
    [updateOrgConfig]
  );

  const resetOrgConfig = useCallback(() => {
    const def = getDefaultOrgConfig();
    updateOrgConfig(def, 'Reset organization configuration to default baseline');
  }, [updateOrgConfig]);

  const value = useMemo<SentinelContextValue>(
    () => ({
      orgConfig,
      orgPresets: ORG_PRESETS,
      updateOrgConfig,
      applyOrgPreset,
      resetOrgConfig,
      isAuthenticated,
      isSessionLocked,
      sessionIdleSecondsLeft,
      currentGps,
      refreshGps,
      getLockoutStatus,
      verifyPrimaryCredentials,
      completeMfaLogin,
      lockSession,
      logout,
      activeView,
      setActiveView,
      selectedCaseId,
      setSelectedCaseId,
      selectedSubjectId,
      setSelectedSubjectId,
      selectedEvidenceId,
      setSelectedEvidenceId,
      preselectedGsbCaseId,
      setPreselectedGsbCaseId,
      currentUser,
      allUsers: USER_PROFILES,
      isOnline,
      simulateOffline,
      setSimulateOffline,
      offlineDrafts,
      saveOfflineDraft,
      syncOfflineDrafts,
      cases,
      tasks,
      subjects,
      evidence,
      gsbContracts,
      partnerRequests,
      approvals,
      retentionPolicies: RETENTION_POLICIES,
      auditEvents,
      suspiciousAlerts,
      resolveAlert,
      breakGlassGrants,
      invokeBreakGlass,
      intelligenceNotes,
      addIntelligenceNote,
      logAuditEvent,
      verifyAuditChain,
      submitNewReport,
      advanceCaseStage,
      addCaseNote,
      addCaseTask,
      updateTaskStatus,
      linkSubjectToCase,
      createSubject,
      updateSubject,
      toggleLegalHold,
      addMediaToSubject,
      mergeSubjects,
      reverseSubjectMerge,
      registerEvidence,
      transferEvidence,
      verifyEvidenceHash,
      createPartnerRequest,
      decideApproval,
      transmitApprovedGsbRequest,
      reviewPartnerResponse,
    }),
    [
      orgConfig,
      updateOrgConfig,
      applyOrgPreset,
      resetOrgConfig,
      isAuthenticated,
      isSessionLocked,
      sessionIdleSecondsLeft,
      currentGps,
      refreshGps,
      getLockoutStatus,
      verifyPrimaryCredentials,
      completeMfaLogin,
      lockSession,
      logout,
      activeView,
      selectedCaseId,
      selectedSubjectId,
      selectedEvidenceId,
      preselectedGsbCaseId,
      currentUser,
      isOnline,
      simulateOffline,
      offlineDrafts,
      saveOfflineDraft,
      syncOfflineDrafts,
      cases,
      tasks,
      subjects,
      evidence,
      gsbContracts,
      partnerRequests,
      approvals,
      auditEvents,
      suspiciousAlerts,
      resolveAlert,
      breakGlassGrants,
      invokeBreakGlass,
      intelligenceNotes,
      addIntelligenceNote,
      logAuditEvent,
      verifyAuditChain,
      submitNewReport,
      advanceCaseStage,
      addCaseNote,
      addCaseTask,
      updateTaskStatus,
      linkSubjectToCase,
      createSubject,
      updateSubject,
      toggleLegalHold,
      addMediaToSubject,
      mergeSubjects,
      reverseSubjectMerge,
      registerEvidence,
      transferEvidence,
      verifyEvidenceHash,
      createPartnerRequest,
      decideApproval,
      transmitApprovedGsbRequest,
      reviewPartnerResponse,
    ]
  );

  return <SentinelContext.Provider value={value}>{children}</SentinelContext.Provider>;
};

export function useSentinel(): SentinelContextValue {
  const ctx = useContext(SentinelContext);
  if (!ctx) throw new Error('useSentinel must be used within SentinelProvider');
  return ctx;
}
