export type UserRole =
  | 'intake_officer'
  | 'investigator'
  | 'case_supervisor'
  | 'intelligence_analyst'
  | 'evidence_officer'
  | 'prosecutor_liaison'
  | 'partner_liaison'
  | 'privacy_compliance'
  | 'system_admin'
  | 'auditor';

export type ClearanceLevel = 'standard' | 'restricted' | 'confidential' | 'sealed';

export interface UserProfile {
  id: string;
  serviceNumber: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  unit: string;
  region: string;
  clearance: ClearanceLevel;
  assignedCaseIds: string[];
  mfaVerified: boolean;
  sessionExpiresAt: string;
}

export type WorkflowStage =
  | 'Intake'
  | 'Triage'
  | 'Assigned Investigation'
  | 'Evidence & Tasks'
  | 'Supervisory Review'
  | 'Prosecutorial / Disclosure Review'
  | 'Outcome & Closure'
  | 'Retention Review';

export type CaseTemplateType =
  | 'General Crime'
  | 'Cybercrime'
  | 'Financial Crime'
  | 'Missing Person'
  | 'Safeguarding (Child / Vulnerable)'
  | 'Major Crime'
  | 'Intelligence Referral';

export type CasePriority = 'Critical' | 'High' | 'Medium' | 'Standard';

export type SensitivityLabel = 'OFFICIAL' | 'RESTRICTED' | 'CONFIDENTIAL' | 'SEALED';

export interface CaseNote {
  id: string;
  version: number;
  authorId: string;
  authorName: string;
  createdAt: string;
  reasonForEdit?: string;
  content: string;
  previousVersionId?: string;
  category: 'Investigation' | 'Triage' | 'Safeguarding' | 'Supervisor' | 'Disclosure' | 'Partner Review';
}

export interface CaseTimelineEvent {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  eventType: 'status_change' | 'note' | 'evidence' | 'partner_request' | 'approval' | 'safeguarding' | 'disclosure';
  summary: string;
  correlationId: string;
}

export interface CaseTask {
  id: string;
  caseId: string;
  title: string;
  assigneeName: string;
  dueDate: string;
  status: 'Open' | 'In Progress' | 'Awaiting Review' | 'Completed' | 'Overdue';
  priority: CasePriority;
  mandatoryForGate?: WorkflowStage;
}

export interface GeoCoordinates {
  lat: number;
  lng: number;
  accuracyLabel?: string;
}

export interface StageHistoryEntry {
  stage: WorkflowStage;
  status: 'Completed' | 'Active' | 'Pending';
  startedAt?: string;
  completedAt?: string;
  actorName?: string;
  actorRole?: string;
  summary: string;
  rationale?: string;
  approvalRef?: string;
  deliverables: string[];
}

export interface CaseRecord {
  id: string;
  caseRef: string;
  reportRef: string;
  title: string;
  narrative: string;
  template: CaseTemplateType;
  stage: WorkflowStage;
  stageHistory: StageHistoryEntry[];
  priority: CasePriority;
  sensitivity: SensitivityLabel;
  unit: string;
  region: string;
  occurrenceDate: string;
  occurrenceLocation: string;
  coordinates?: GeoCoordinates;
  reportedAt: string;
  reportingSource: 'Walk-in' | 'Emergency Call' | 'Referral' | 'Partner Alert' | 'Field Mobile';
  ownerId: string;
  ownerName: string;
  supervisorName: string;
  safeguardingFlags: string[];
  legalHold: boolean;
  legalHoldReason?: string;
  sealed: boolean;
  conflictOfInterestFlag: boolean;
  slaDueAt: string;
  slaStatus: 'On Track' | 'At Risk' | 'Overdue';
  reviewDate: string;
  retentionScheduleId: string;
  disclosureStatus: 'Not Started' | 'In Preparation' | 'Submitted to NPA' | 'Returned for Action';
  closureOutcome?: string;
  linkedCaseRefs: string[];
  notes: CaseNote[];
  timeline: CaseTimelineEvent[];
  provenance: string;
}

export interface ReportDraft {
  id: string;
  reportRef: string;
  title: string;
  narrative: string;
  reportingSource: CaseRecord['reportingSource'];
  reporterName: string;
  reporterContact: string;
  occurrenceDate: string;
  occurrenceLocation: string;
  coordinates?: GeoCoordinates;
  offenceCategory: CaseTemplateType;
  prioritySuggestion: CasePriority;
  sensitivity: SensitivityLabel;
  safeguardingFlags: string[];
  attachments: string[];
  status: 'Draft (Offline)' | 'Queued for Sync' | 'Submitted for Triage';
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type EntityType =
  | 'Person'
  | 'Organisation'
  | 'Vehicle'
  | 'Account'
  | 'Device'
  | 'Document'
  | 'Location'
  | 'Unknown';

export type CaseParticipationRole =
  | 'Complainant'
  | 'Victim'
  | 'Witness'
  | 'Suspect'
  | 'Person of Interest'
  | 'Accused'
  | 'Reporting Party'
  | 'Other';

export type VerificationStatus = 'Unverified' | 'Partially Verified' | 'Verified' | 'Contested';

export interface MediaAsset {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  capturedAt: string;
  capturedBy: string;
  source: string;
  authorityBasis: string;
  malwareScanStatus: 'Clean (Verified)' | 'Pending Scan';
  vaultStatus: 'Encrypted (AES-256-GCM / KMS)';
  redactedDerivativeAvailable: boolean;
  biometricMatchingDisabled: true;
  previewDataUrl?: string;
}

export type CustodyStatus =
  | 'Under Investigation'
  | 'At Large'
  | 'In Custody'
  | 'On Police Bond'
  | 'On Court Bail'
  | 'Warrant Issued'
  | 'Cleared / No Further Action'
  | 'Not Applicable';

export interface SuspectCriminalProfile {
  // Identity & Demographics
  dateOfBirth?: string;
  estimatedAge?: string;
  gender?: string;
  nationality?: string;
  occupation?: string;
  languagesSpoken?: string[];

  // Lawful Physical Description (No biometric matching)
  heightCm?: string;
  build?: string;
  complexion?: string;
  hairDescription?: string;
  distinguishingMarks?: string;
  lastSeenClothing?: string;

  // Locations & Movements
  lastKnownLocation?: string;
  frequentAreas?: string[];

  // Crime & Investigative Intelligence (Attributed & Sourced)
  allegedOffences?: string[];
  modusOperandi?: string;
  toolsOrMethods?: string;
  custodyStatus: CustodyStatus;
  warrantOrBondRef?: string;
  courtDocketRef?: string;
  priorHistorySummary?: string;
  knownAssociates?: string[];
  officerSafetyFlags?: string[];
  legalRepresentative?: string;
  nextOfKin?: string;
}

export interface SubjectEntity {
  id: string;
  entityRef: string;
  entityType: EntityType;
  displayName: string;
  aliases: string[];
  verificationStatus: VerificationStatus;
  sourceReliability: 'A - Completely Reliable' | 'B - Usually Reliable' | 'C - Fairly Reliable' | 'D - Unverified Source';
  provenance: string;
  identifiers: {
    nrcNumber?: string;
    passportNumber?: string;
    driversLicence?: string;
    phoneNumber?: string;
    mobileMoneyAccount?: string;
    bankAccount?: string;
    emailOrHandle?: string;
    deviceImei?: string;
    registrationPlate?: string;
  };
  address?: string;
  portraitDataUrl?: string;
  portraitAuthority?: string;
  criminalProfile?: SuspectCriminalProfile;
  participations: {
    caseId: string;
    caseRef: string;
    role: CaseParticipationRole;
    addedAt: string;
  }[];
  mediaAssets: MediaAsset[];
  disputedNote?: string;
  mergedFromRefs?: string[];
  canReverseMerge?: boolean;
}

export interface CustodyEvent {
  id: string;
  timestamp: string;
  action: 'Registered' | 'Sealed' | 'Transferred' | 'Hash Verified' | 'Derivative Created' | 'Tamper Exception' | 'Released';
  fromParty: string;
  toParty: string;
  location: string;
  dualAcknowledgedBy?: string;
  notes: string;
  hashAtEvent?: string;
}

export interface EvidenceItem {
  id: string;
  evidenceRef: string;
  qrCodeRef: string;
  caseId: string;
  caseRef: string;
  kind: 'Physical' | 'Digital';
  description: string;
  source: string;
  collectorName: string;
  collectedAt: string;
  storageLocation: string;
  sealStatus: 'Intact' | 'Broken - Exception Logged' | 'Unsealed (Working)' | 'Digital Vault Sealed';
  sha256Hash?: string;
  fileSizeLabel?: string;
  hasRedactedDerivative: boolean;
  tamperException?: string;
  custodyChain: CustodyEvent[];
}

export type GsbContractStatus = 'Sandbox' | 'Onboarding' | 'Connected' | 'Degraded' | 'Offline';

export interface GsbServiceContract {
  id: string;
  contractCode: string;
  partnerName: string;
  domain:
    | 'ZICTA / Telecom Regulator'
    | 'ISP Liaison'
    | 'Mobile-Money Provider Liaison'
    | 'Immigration'
    | 'Passport Authority'
    | 'NRC / Civil Registration'
    | 'Airport / Aviation Liaison';
  status: GsbContractStatus;
  apiVersion: string;
  transport: 'REST/JSON over GSB mTLS' | 'SOAP/XML via GSB Adapter' | 'Signed Async Webhook via GSB';
  ownerAgency: string;
  permittedPurposes: string[];
  allowedDataCategories: string[];
  prerequisiteAuthority: string;
  approvalPolicy: 'Single Supervisor Approval' | 'Dual Approval (Supervisor + Compliance)' | 'Court Order / Warrant + Supervisor';
  maxDateRangeDays: number;
  retentionDays: number;
  slaResponseHours: number;
  healthLatencyMs: number | null;
  lastHeartbeatAt: string;
  sandboxNotice: string;
}

export type PartnerRequestStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved - Ready to Transmit'
  | 'Transmitted via GSB'
  | 'Response Received - Pending Review'
  | 'Reviewed & Attached'
  | 'Rejected'
  | 'Revision Requested';

export interface PartnerResponseRecord {
  responseId: string;
  receivedAt: string;
  sourceSystem: string;
  responseVersion: string;
  confidence: 'High' | 'Medium' | 'Low / Partial Match';
  classification: SensitivityLabel;
  integritySha256: string;
  summaryFields: Record<string, string>;
  reviewerDecision: 'Pending Review' | 'Accepted as Corroborated Fact' | 'Attached as Unverified Note' | 'Disputed / Flagged';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewerNote?: string;
}

export interface PartnerRequestRecord {
  id: string;
  requestRef: string;
  correlationId: string;
  idempotencyKey: string;
  caseId: string;
  caseRef: string;
  contractId: string;
  partnerName: string;
  contractCode: string;
  requestedBy: string;
  requestedAt: string;
  purposeCode: string;
  legalBasis: string;
  authorityReference: string;
  dataCategory: string;
  targetIdentifier: string;
  dateRangeStart: string;
  dateRangeEnd: string;
  minimisationRationale: string;
  status: PartnerRequestStatus;
  approvalHistory: {
    approverName: string;
    approverRole: string;
    decision: 'Approved' | 'Rejected' | 'Revision Requested';
    reason: string;
    timestamp: string;
    signatureRef: string;
  }[];
  response?: PartnerResponseRecord;
}

export interface ApprovalItem {
  id: string;
  approvalRef: string;
  type: 'Stage Gate' | 'GSB Partner Request' | 'Subject Merge' | 'Disclosure Package' | 'Retention Exception' | 'Break-Glass Review';
  caseRef: string;
  title: string;
  requestedBy: string;
  requestedAt: string;
  purposeContext: string;
  requiredRole: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Revision Requested';
  decisionReason?: string;
  decidedBy?: string;
  decidedAt?: string;
  linkedRecordId: string;
}

export interface RetentionPolicy {
  id: string;
  code: string;
  name: string;
  caseCategory: CaseTemplateType;
  retentionYears: number;
  reviewTrigger: string;
  disposalMethod: string;
  legalAuthority: string;
}

export interface DeviceGpsSnapshot {
  lat?: number;
  lng?: number;
  accuracyMeters?: number;
  status: 'Verified GPS' | 'Permission Denied' | 'Unavailable';
  capturedAt: string;
  label: string;
}

export interface SuspiciousAlert {
  id: string;
  alertRef: string;
  timestamp: string;
  severity: 'Suspicious' | 'Critical';
  actorName: string;
  actorRole: string;
  action: string;
  recordRef: string;
  summary: string;
  gpsLabel: string;
  deviceSummary: string;
  status: 'Open' | 'Resolved';
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface BreakGlassGrant {
  id: string;
  caseId: string;
  caseRef: string;
  userId: string;
  userName: string;
  reason: string;
  grantedAt: string;
  expiresAtMs: number;
}

export interface IntelligenceNote {
  id: string;
  noteRef: string;
  linkedCaseRef: string;
  linkedEntityRefs: string[];
  authorName: string;
  authorRole: string;
  createdAt: string;
  sourceEvaluation: 'A - Always Reliable' | 'B - Mostly Reliable' | 'C - Sometimes Reliable' | 'D - Unreliable / Unknown';
  intelEvaluation: '1 - Known Directly' | '2 - Known Indirectly (Corroborated)' | '3 - Known Indirectly' | '4 - Cannot Be Judged';
  handlingCode: 'H1 - Lawful Internal Share' | 'H2 - Restricted to Case Team' | 'H3 - Supervisor / Compliance Only' | 'H4 - Originator Approval Required';
  summary: string;
  analyticalAssessment: string;
}

export interface AuditEvent {
  id: string;
  sequence: number;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  sessionId: string;
  action:
    | 'LOGIN_SUCCESS'
    | 'LOGIN_FAILED'
    | 'MFA_VERIFIED'
    | 'MFA_FAILED'
    | 'LOGIN_LOCKED_OUT'
    | 'SESSION_LOCKED'
    | 'LOGOUT'
    | 'SEARCH_EXECUTED'
    | 'CASE_VIEWED'
    | 'REPORT_SUBMITTED'
    | 'CASE_STAGE_CHANGED'
    | 'CASE_NOTE_ADDED'
    | 'TASK_CREATED'
    | 'TASK_STATUS_UPDATED'
    | 'SUBJECT_LINKED'
    | 'SUBJECT_CREATED'
    | 'SUBJECT_UPDATED'
    | 'SENSITIVE_FIELD_REVEALED'
    | 'SUBJECT_MERGED'
    | 'SUBJECT_MERGE_REVERSED'
    | 'MEDIA_UPLOADED'
    | 'UPLOAD_BLOCKED'
    | 'EVIDENCE_REGISTERED'
    | 'EVIDENCE_TRANSFERRED'
    | 'EVIDENCE_HASH_VERIFIED'
    | 'GSB_REQUEST_CREATED'
    | 'GSB_REQUEST_APPROVED'
    | 'GSB_REQUEST_TRANSMITTED'
    | 'GSB_RESPONSE_REVIEWED'
    | 'APPROVAL_DECIDED'
    | 'LEGAL_HOLD_UPDATED'
    | 'AUDIT_EXPORTED'
    | 'ALERT_RESOLVED'
    | 'BREAK_GLASS_INVOKED'
    | 'INTEL_NOTE_CREATED'
    | 'DISCLOSURE_EXPORTED'
    | 'BIOMETRIC_CAPTURED'
    | 'BIOMETRIC_ANALYSIS_RUN'
    | 'ORG_CONFIG_UPDATED'
    | 'ROLE_CONTEXT_SWITCHED';
  recordType: 'Auth' | 'Case' | 'Report' | 'Subject' | 'Evidence' | 'GSBRequest' | 'Approval' | 'Audit' | 'SecurityAlert' | 'Intelligence' | 'Biometrics' | 'System';
  recordRef: string;
  purpose: string;
  outcome: 'Allowed' | 'Redacted' | 'Denied' | 'Completed';
  details: string;
  gps?: DeviceGpsSnapshot;
  deviceSummary?: string;
  riskLevel: 'Normal' | 'Elevated' | 'Suspicious' | 'Critical';
  suspiciousReasons?: string[];
  prevHash: string;
  eventHash: string;
}

export type NavigationView =
  | 'command-centre'
  | 'new-report'
  | 'case-registry'
  | 'case-workspace'
  | 'gis-map'
  | 'link-analysis'
  | 'biometrics-lab'
  | 'subjects'
  | 'evidence'
  | 'gsb-gateway'
  | 'workflow-designer'
  | 'org-config'
  | 'audit-compliance';
