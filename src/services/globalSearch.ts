import type {
  ApprovalItem,
  AuditEvent,
  CaseRecord,
  CaseTask,
  EvidenceItem,
  GsbServiceContract,
  NavigationView,
  PartnerRequestRecord,
  SubjectEntity,
  SuspiciousAlert,
  UserProfile,
} from '../types/sentinel';
import { evaluateCaseAccess, maskSensitiveValue } from './policyEngine';

export type GlobalSearchCategory =
  | 'Case'
  | 'Suspect / Subject'
  | 'Evidence'
  | 'Task'
  | 'GSB Contract'
  | 'GSB Request'
  | 'Approval'
  | 'Security Alert'
  | 'Audit Event';

export interface GlobalSearchResult {
  id: string;
  category: GlobalSearchCategory;
  reference: string;
  title: string;
  subtitle: string;
  matchedField: string;
  matchedSnippet: string;
  matchQuality: 'Exact Match' | 'Strong Match' | 'Near Match';
  score: number;
  targetView: NavigationView;
  targetCaseId?: string;
  targetSubjectId?: string;
  targetEvidenceId?: string;
}

/**
 * Lightweight Levenshtein distance for typo-tolerant near-exact matching.
 */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[b.length];
}

function scoreFieldMatch(
  queryRaw: string,
  fieldLabel: string,
  fieldValue: string | undefined
): { score: number; field: string; snippet: string } | null {
  if (!fieldValue) return null;
  const q = queryRaw.trim().toLowerCase();
  const val = fieldValue.trim();
  const valLower = val.toLowerCase();
  if (!q || !valLower) return null;

  // 1. Exact full match (e.g., exact caseRef, NRC, passport, evidenceRef)
  if (valLower === q) {
    return { score: 100, field: fieldLabel, snippet: val };
  }

  // 2. Starts-with exact prefix
  if (valLower.startsWith(q)) {
    return { score: 94, field: fieldLabel, snippet: val.slice(0, 110) };
  }

  // 3. Exact substring match
  const idx = valLower.indexOf(q);
  if (idx !== -1) {
    const start = Math.max(0, idx - 25);
    const snippet = (start > 0 ? '…' : '') + val.slice(start, start + 110) + (start + 110 < val.length ? '…' : '');
    return { score: 86, field: fieldLabel, snippet };
  }

  // 4. Multi-token or typo-tolerant near-exact match on words
  const qTokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const valWords = valLower.split(/[\s,./\-:;()]+/).filter((w) => w.length >= 2);

  let matchedTokens = 0;
  let fuzzyPenalty = 0;

  for (const qt of qTokens) {
    if (valLower.includes(qt)) {
      matchedTokens += 1;
      continue;
    }
    // Check fuzzy word match (1 edit for short words, 2 edits for >=6 chars)
    const maxDist = qt.length >= 6 ? 2 : qt.length >= 4 ? 1 : 0;
    if (maxDist > 0) {
      let bestDist = Infinity;
      for (const vw of valWords) {
        if (Math.abs(vw.length - qt.length) > maxDist) continue;
        const d = levenshtein(qt, vw);
        if (d < bestDist) bestDist = d;
      }
      if (bestDist <= maxDist) {
        matchedTokens += 1;
        fuzzyPenalty += bestDist * 6;
      }
    }
  }

  if (matchedTokens > 0 && matchedTokens === qTokens.length) {
    const score = Math.max(55, 80 - fuzzyPenalty);
    return { score, field: fieldLabel, snippet: val.slice(0, 110) };
  }

  return null;
}

function bestMatchAcrossFields(
  query: string,
  fields: Array<[string, string | undefined]>
): { score: number; field: string; snippet: string } | null {
  let best: { score: number; field: string; snippet: string } | null = null;
  for (const [label, value] of fields) {
    const res = scoreFieldMatch(query, label, value);
    if (res && (!best || res.score > best.score)) {
      best = res;
    }
  }
  return best;
}

function qualityLabel(score: number): GlobalSearchResult['matchQuality'] {
  if (score >= 94) return 'Exact Match';
  if (score >= 80) return 'Strong Match';
  return 'Near Match';
}

export function runGlobalSearch(params: {
  query: string;
  currentUser: UserProfile;
  cases: CaseRecord[];
  subjects: SubjectEntity[];
  evidence: EvidenceItem[];
  tasks: CaseTask[];
  gsbContracts: GsbServiceContract[];
  partnerRequests: PartnerRequestRecord[];
  approvals: ApprovalItem[];
  auditEvents: AuditEvent[];
  suspiciousAlerts: SuspiciousAlert[];
  limit?: number;
}): GlobalSearchResult[] {
  const q = params.query.trim();
  if (q.length < 2) return [];

  const results: GlobalSearchResult[] = [];
  const { currentUser } = params;
  const isAdmin = currentUser.role === 'system_admin';
  const canRevealIdentifiers = !isAdmin && currentUser.clearance !== 'standard';

  // 1. Cases (strictly RBAC + ABAC filtered; never match redacted narrative!)
  for (const c of params.cases) {
    const access = evaluateCaseAccess(currentUser, c);
    if (!access.canViewRecord) continue;

    const fields: Array<[string, string | undefined]> = [
      ['Case Reference', c.caseRef],
      ['Report Reference', c.reportRef],
      ['Unit', c.unit],
      ['Stage', c.stage],
      ['Template', c.template],
    ];

    if (access.canViewNarrative) {
      fields.push(
        ['Title', c.title],
        ['Narrative', c.narrative],
        ['Location', c.occurrenceLocation],
        ['Owner', c.ownerName],
        ['Safeguarding', c.safeguardingFlags.join(', ')],
        ['Case Notes', c.notes.map((n) => n.content).join(' ')]
      );
    }

    const match = bestMatchAcrossFields(q, fields);
    if (match) {
      results.push({
        id: `res-case-${c.id}`,
        category: 'Case',
        reference: c.caseRef,
        title: access.canViewNarrative ? c.title : '[Redacted Case Record]',
        subtitle: `${c.template} · ${c.stage} · ${c.sensitivity}`,
        matchedField: match.field,
        matchedSnippet: match.snippet,
        matchQuality: qualityLabel(match.score),
        score: match.score,
        targetView: 'case-workspace',
        targetCaseId: c.id,
      });
    }
  }

  // 2. Subjects & Suspects (blocked for System Admin per separation of duties)
  if (!isAdmin) {
    for (const s of params.subjects) {
      const cp = s.criminalProfile;
      const fields: Array<[string, string | undefined]> = [
        ['Entity Reference', s.entityRef],
        ['Name', s.displayName],
        ['Aliases', s.aliases.join(', ')],
        ['Type', s.entityType],
        ['Verification', s.verificationStatus],
        ['Address', s.address],
        ['Provenance', s.provenance],
        ['Vehicle Plate', s.identifiers.registrationPlate],
        ['Email / Handle', s.identifiers.emailOrHandle],
        ['Occupation', cp?.occupation],
        ['Nationality', cp?.nationality],
        ['Custody Status', cp?.custodyStatus],
        ['Alleged Offences', cp?.allegedOffences?.join(', ')],
        ['Modus Operandi', cp?.modusOperandi],
        ['Distinguishing Marks', cp?.distinguishingMarks],
        ['Last Known Location', cp?.lastKnownLocation],
        ['Frequent Areas', cp?.frequentAreas?.join(', ')],
        ['Warrant / Bond Ref', cp?.warrantOrBondRef],
        ['Officer Safety Flags', cp?.officerSafetyFlags?.join(', ')],
      ];

      if (canRevealIdentifiers) {
        fields.push(
          ['NRC Number', s.identifiers.nrcNumber],
          ['Passport Number', s.identifiers.passportNumber],
          ['Phone Number', s.identifiers.phoneNumber],
          ['Mobile-Money Account', s.identifiers.mobileMoneyAccount],
          ['Device IMEI', s.identifiers.deviceImei]
        );
      }

      const match = bestMatchAcrossFields(q, fields);
      if (match) {
        // Mask sensitive identifiers in dropdown preview
        let safeSnippet = match.snippet;
        if (match.field === 'NRC Number') safeSnippet = maskSensitiveValue(s.identifiers.nrcNumber, 'nrc');
        if (match.field === 'Passport Number') safeSnippet = maskSensitiveValue(s.identifiers.passportNumber, 'passport');
        if (match.field === 'Phone Number') safeSnippet = maskSensitiveValue(s.identifiers.phoneNumber, 'phone');
        if (match.field === 'Mobile-Money Account') safeSnippet = maskSensitiveValue(s.identifiers.mobileMoneyAccount, 'account');

        const roleTag = s.participations[0]?.role ?? s.entityType;
        results.push({
          id: `res-sub-${s.id}`,
          category: 'Suspect / Subject',
          reference: s.entityRef,
          title: s.displayName,
          subtitle: `${roleTag} · ${cp?.custodyStatus ?? s.verificationStatus} · ${s.entityType}`,
          matchedField: match.field,
          matchedSnippet: safeSnippet,
          matchQuality: qualityLabel(match.score),
          score: match.score,
          targetView: 'subjects',
          targetSubjectId: s.id,
        });
      }
    }

    // 3. Evidence & Exhibits
    for (const ev of params.evidence) {
      const match = bestMatchAcrossFields(q, [
        ['Evidence Ref', ev.evidenceRef],
        ['QR Code', ev.qrCodeRef],
        ['Case Ref', ev.caseRef],
        ['Description', ev.description],
        ['Storage Location', ev.storageLocation],
        ['Collector', ev.collectorName],
        ['SHA-256 Digest', ev.sha256Hash],
      ]);
      if (match) {
        results.push({
          id: `res-evd-${ev.id}`,
          category: 'Evidence',
          reference: ev.evidenceRef,
          title: ev.description,
          subtitle: `${ev.kind} · ${ev.caseRef} · ${ev.sealStatus}`,
          matchedField: match.field,
          matchedSnippet: match.snippet,
          matchQuality: qualityLabel(match.score),
          score: match.score,
          targetView: 'evidence',
          targetEvidenceId: ev.id,
        });
      }
    }

    // 4. Tasks
    for (const t of params.tasks) {
      const match = bestMatchAcrossFields(q, [
        ['Task Title', t.title],
        ['Assignee', t.assigneeName],
        ['Status', t.status],
      ]);
      if (match) {
        results.push({
          id: `res-tsk-${t.id}`,
          category: 'Task',
          reference: t.dueDate,
          title: t.title,
          subtitle: `Assigned to ${t.assigneeName} · ${t.status}`,
          matchedField: match.field,
          matchedSnippet: match.snippet,
          matchQuality: qualityLabel(match.score),
          score: match.score - 2,
          targetView: 'case-workspace',
          targetCaseId: t.caseId,
        });
      }
    }

    // 5. GSB Partner Requests
    for (const req of params.partnerRequests) {
      const match = bestMatchAcrossFields(q, [
        ['GSB Request Ref', req.requestRef],
        ['Case Ref', req.caseRef],
        ['Partner', req.partnerName],
        ['Contract Code', req.contractCode],
        ['Purpose Code', req.purposeCode],
        ['Target Identifier', req.targetIdentifier],
        ['Authority Ref', req.authorityReference],
        ['Correlation ID', req.correlationId],
      ]);
      if (match) {
        results.push({
          id: `res-preq-${req.id}`,
          category: 'GSB Request',
          reference: req.requestRef,
          title: `${req.partnerName} (${req.purposeCode})`,
          subtitle: `${req.caseRef} · ${req.status}`,
          matchedField: match.field,
          matchedSnippet: match.snippet,
          matchQuality: qualityLabel(match.score),
          score: match.score,
          targetView: 'gsb-gateway',
          targetCaseId: req.caseId,
        });
      }
    }

    // 6. Approvals
    for (const ap of params.approvals) {
      const match = bestMatchAcrossFields(q, [
        ['Approval Ref', ap.approvalRef],
        ['Title', ap.title],
        ['Case Ref', ap.caseRef],
        ['Purpose', ap.purposeContext],
        ['Requester', ap.requestedBy],
      ]);
      if (match) {
        results.push({
          id: `res-apr-${ap.id}`,
          category: 'Approval',
          reference: ap.approvalRef,
          title: ap.title,
          subtitle: `${ap.type} · ${ap.status} · ${ap.caseRef}`,
          matchedField: match.field,
          matchedSnippet: match.snippet,
          matchQuality: qualityLabel(match.score),
          score: match.score - 1,
          targetView: 'command-centre',
        });
      }
    }
  }

  // 7. GSB Contracts (available to all authenticated roles)
  for (const svc of params.gsbContracts) {
    const match = bestMatchAcrossFields(q, [
      ['Contract Code', svc.contractCode],
      ['Partner Domain', svc.domain],
      ['Partner Name', svc.partnerName],
      ['Status', svc.status],
    ]);
    if (match) {
      results.push({
        id: `res-gsb-${svc.id}`,
        category: 'GSB Contract',
        reference: svc.contractCode,
        title: svc.domain,
        subtitle: `${svc.status} · ${svc.transport}`,
        matchedField: match.field,
        matchedSnippet: match.snippet,
        matchQuality: qualityLabel(match.score),
        score: match.score - 2,
        targetView: 'gsb-gateway',
      });
    }
  }

  // 8. Security Alerts & Audit Events
  for (const al of params.suspiciousAlerts) {
    const match = bestMatchAcrossFields(q, [
      ['Alert Ref', al.alertRef],
      ['Summary', al.summary],
      ['Actor', al.actorName],
      ['Action', al.action],
      ['GPS', al.gpsLabel],
    ]);
    if (match) {
      results.push({
        id: `res-alrt-${al.id}`,
        category: 'Security Alert',
        reference: al.alertRef,
        title: al.summary,
        subtitle: `${al.severity} · ${al.actorName} · ${al.status}`,
        matchedField: match.field,
        matchedSnippet: match.snippet,
        matchQuality: qualityLabel(match.score),
        score: match.score,
        targetView: 'audit-compliance',
      });
    }
  }

  for (const ev of params.auditEvents.slice(-50)) {
    const match = bestMatchAcrossFields(q, [
      ['Audit Action', ev.action],
      ['Record Ref', ev.recordRef],
      ['Actor', ev.actorName],
      ['Details', ev.details],
      ['GPS', ev.gps?.label],
    ]);
    if (match) {
      results.push({
        id: `res-aud-${ev.id}`,
        category: 'Audit Event',
        reference: `#${ev.sequence} ${ev.action}`,
        title: `${ev.recordRef} — ${ev.purpose}`,
        subtitle: `${ev.actorName} · ${ev.riskLevel} · ${ev.gps?.label ?? 'No GPS'}`,
        matchedField: match.field,
        matchedSnippet: match.snippet,
        matchQuality: qualityLabel(match.score),
        score: match.score - 5,
        targetView: 'audit-compliance',
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, params.limit ?? 15);
}
