import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Lock,
  MapPin,
  Network,
  PackageCheck,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { evaluateCaseAccess, maskSensitiveValue } from '../services/policyEngine';
import { sha256FromText } from '../services/cryptoUtils';
import { WORKFLOW_STAGES } from '../data/seedData';
import { Card } from '../components/ui/Card';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { SubjectPortrait } from '../components/ui/SubjectPortrait';
import { priorityTone, sensitivityTone, StatusChip, verificationTone } from '../components/ui/StatusChip';
import { SentinelMap } from '../components/gis/SentinelMap';
import type {
  CaseNote,
  CaseParticipationRole,
  CasePriority,
  CaseTask,
  WorkflowStage,
} from '../types/sentinel';

const DEFAULT_STAGE_REQUIREMENTS: Record<WorkflowStage, string[]> = {
  Intake: ['Capture initial statement verbatim', 'Apply safeguarding indicators', 'Run non-destructive duplicate check'],
  Triage: ['Assign priority & sensitivity label', 'Verify jurisdiction & unit', 'Confirm SLA timer and review date'],
  'Assigned Investigation': ['Assign lead investigator', 'Link key subjects/entities with provenance', 'Document initial investigative plan'],
  'Evidence & Tasks': ['Vault physical/digital exhibits with SHA-256 hashes', 'Draft scoped GSB requests if legally required', 'Complete mandatory investigative tasks'],
  'Supervisory Review': ['Review investigative completeness & minimisation', 'Approve pending GSB or merge requests', 'Verify chain-of-custody integrity'],
  'Prosecutorial / Disclosure Review': ['Assemble NPA disclosure package', 'Apply redactions to working derivatives', 'Record prosecutorial liaison handoff'],
  'Outcome & Closure': ['Record formal closure outcome & reason', 'Confirm all exhibits accounted for', 'Verify disclosure completion'],
  'Retention Review': ['Confirm statutory retention schedule', 'Verify absence of active legal holds', 'Log compliance review / disposal certificate'],
};

const ROLES_LIST: CaseParticipationRole[] = [
  'Complainant',
  'Victim',
  'Witness',
  'Suspect',
  'Person of Interest',
  'Accused',
  'Reporting Party',
  'Other',
];

const TASK_STATUSES: CaseTask['status'][] = ['Open', 'In Progress', 'Awaiting Review', 'Completed', 'Overdue'];

export const CaseWorkspaceView: React.FC = () => {
  const {
    cases,
    selectedCaseId,
    setSelectedCaseId,
    setSelectedSubjectId,
    setSelectedEvidenceId,
    setPreselectedGsbCaseId,
    currentUser,
    breakGlassGrants,
    invokeBreakGlass,
    logAuditEvent,
    tasks,
    subjects,
    evidence,
    partnerRequests,
    retentionPolicies,
    advanceCaseStage,
    addCaseNote,
    addCaseTask,
    updateTaskStatus,
    linkSubjectToCase,
    toggleLegalHold,
    setActiveView,
  } = useSentinel();

  const record = cases.find((c) => c.id === selectedCaseId) ?? cases[0];
  const access = evaluateCaseAccess(currentUser, record, breakGlassGrants);

  const [inspectedStage, setInspectedStage] = useState<WorkflowStage>(record.stage);
  const [noteContent, setNoteContent] = useState('');
  const [noteCategory, setNoteCategory] = useState<CaseNote['category']>('Investigation');
  const [noteReason, setNoteReason] = useState('');
  const [stageReason, setStageReason] = useState('');
  const [holdReason, setHoldReason] = useState('');
  const [breakGlassReason, setBreakGlassReason] = useState('');
  const [redactPiiInDisclosure, setRedactPiiInDisclosure] = useState(true);
  const [lastDisclosureSeal, setLastDisclosureSeal] = useState<string | null>(null);

  // Right-side interactive forms
  const [showLinkSubject, setShowLinkSubject] = useState(false);
  const [linkSubjectId, setLinkSubjectId] = useState('');
  const [linkSubjectRole, setLinkSubjectRole] = useState<CaseParticipationRole>('Witness');

  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState(currentUser.name);
  const [newTaskDue, setNewTaskDue] = useState('2026-12-21');
  const [newTaskPriority, setNewTaskPriority] = useState<CasePriority>('Medium');

  useEffect(() => {
    setInspectedStage(record.stage);
  }, [record.id, record.stage]);

  const caseTasks = tasks.filter((t) => t.caseId === record.id);
  const caseSubjects = subjects.filter((s) => s.participations.some((p) => p.caseId === record.id));
  const unlinkableSubjects = subjects.filter((s) => !s.participations.some((p) => p.caseId === record.id));
  const caseEvidence = evidence.filter((e) => e.caseId === record.id);
  const caseRequests = partnerRequests.filter((r) => r.caseId === record.id);
  const retention = retentionPolicies.find((r) => r.id === record.retentionScheduleId);

  const currentStageIdx = WORKFLOW_STAGES.indexOf(record.stage);
  const nextStage: WorkflowStage | undefined = WORKFLOW_STAGES[currentStageIdx + 1];

  const inspectedStageIdx = WORKFLOW_STAGES.indexOf(inspectedStage);
  const inspectedHistory = record.stageHistory.find((h) => h.stage === inspectedStage);
  const inspectedStatus: 'Completed' | 'Active' | 'Pending' =
    inspectedStageIdx < currentStageIdx
      ? 'Completed'
      : inspectedStageIdx === currentStageIdx
      ? 'Active'
      : 'Pending';

  const handleAdvance = () => {
    if (!nextStage || stageReason.trim().length < 8) return;
    advanceCaseStage(record.id, nextStage, stageReason.trim());
    setStageReason('');
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (noteContent.trim().length < 5) return;
    addCaseNote(record.id, noteContent.trim(), noteCategory, noteReason.trim() || undefined);
    setNoteContent('');
    setNoteReason('');
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (newTaskTitle.trim().length < 4) return;
    addCaseTask(record.id, newTaskTitle.trim(), newTaskAssignee.trim() || currentUser.name, newTaskDue, newTaskPriority);
    setNewTaskTitle('');
    setShowAddTask(false);
  };

  const handleLinkSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = linkSubjectId || unlinkableSubjects[0]?.id;
    if (!targetId) return;
    linkSubjectToCase(targetId, record.id, linkSubjectRole);
    setLinkSubjectId('');
    setShowLinkSubject(false);
  };

  const handleExportDisclosurePackage = async () => {
    const bundlePayload = {
      packageVersion: '1.0',
      generatedAt: new Date().toISOString(),
      preparedBy: `${currentUser.name} (${currentUser.serviceNumber})`,
      piiRedacted: redactPiiInDisclosure,
      caseSummary: {
        caseRef: record.caseRef,
        reportRef: record.reportRef,
        title: record.title,
        stage: record.stage,
        sensitivity: record.sensitivity,
        occurrenceDate: record.occurrenceDate,
        occurrenceLocation: record.occurrenceLocation,
        coordinates: record.coordinates,
        narrative: record.narrative,
        legalHold: record.legalHold,
      },
      subjects: caseSubjects.map((s) => ({
        entityRef: s.entityRef,
        displayName: s.displayName,
        role: s.participations.find((p) => p.caseId === record.id)?.role,
        verificationStatus: s.verificationStatus,
        custodyStatus: s.criminalProfile?.custodyStatus,
        identifiers: redactPiiInDisclosure
          ? {
              nrcNumber: maskSensitiveValue(s.identifiers.nrcNumber, 'nrc'),
              passportNumber: maskSensitiveValue(s.identifiers.passportNumber, 'passport'),
              phoneNumber: maskSensitiveValue(s.identifiers.phoneNumber, 'phone'),
              mobileMoneyAccount: maskSensitiveValue(s.identifiers.mobileMoneyAccount, 'account'),
            }
          : s.identifiers,
      })),
      evidenceManifest: caseEvidence.map((e) => ({
        evidenceRef: e.evidenceRef,
        qrCodeRef: e.qrCodeRef,
        kind: e.kind,
        description: e.description,
        sealStatus: e.sealStatus,
        sha256Hash: e.sha256Hash,
        custodyEventsCount: e.custodyChain.length,
      })),
      gsbPartnerProvenance: caseRequests.map((r) => ({
        requestRef: r.requestRef,
        contractCode: r.contractCode,
        purposeCode: r.purposeCode,
        status: r.status,
        reviewerDecision: r.response?.reviewerDecision ?? 'No Response Yet',
      })),
    };

    const jsonText = JSON.stringify(bundlePayload, null, 2);
    const manifestSha256 = await sha256FromText(jsonText);
    const sealedBundle = JSON.stringify({ manifestSha256, ...bundlePayload }, null, 2);

    logAuditEvent({
      action: 'DISCLOSURE_EXPORTED',
      recordType: 'Case',
      recordRef: record.caseRef,
      purpose: `Court / NPA Disclosure Package Export (PII Redacted: ${redactPiiInDisclosure ? 'YES' : 'NO'})`,
      outcome: 'Completed',
      details: `Sealed disclosure package generated for ${record.caseRef} with SHA-256 manifest ${manifestSha256.slice(0, 16)}…`,
    });

    setLastDisclosureSeal(manifestSha256);
    const blob = new Blob([sealedBundle], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel-disclosure-${record.caseRef}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!access.canViewRecord) {
    return (
      <Card>
        <div className="mx-auto max-w-[560px] py-8 text-center">
          <Lock className="mx-auto h-8 w-8 text-[#991b1b]" />
          <h1 className="mt-3 text-[16px] font-semibold text-[#102033]">Access Denied — Policy Control</h1>
          <p className="mt-1 text-[13px] text-[#43556a]">{access.reason}</p>

          {access.canRequestBreakGlass && (
            <div className="mt-5 rounded-md border border-[#f5b8b8] bg-[#fef2f2] p-4 text-left text-[12px]">
              <p className="flex items-center gap-1.5 font-semibold text-[#991b1b]">
                <ShieldAlert className="h-4 w-4" /> Emergency Break-Glass Elevation (15-Minute Read-Only)
              </p>
              <p className="mt-1 text-[#43556a]">
                Use strictly for immediate life/welfare or statutory emergencies. Invoking Break-Glass logs a{' '}
                <strong>CRITICAL</strong> GPS-attributed event and triggers mandatory Compliance Officer post-review.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={breakGlassReason}
                  onChange={(e) => setBreakGlassReason(e.target.value)}
                  placeholder="Document emergency welfare / statutory justification (min 12 chars)…"
                  className="flex-1 rounded border border-[#f5b8b8] bg-white px-2.5 py-1.5 text-[12px]"
                />
                <button
                  type="button"
                  disabled={breakGlassReason.trim().length < 12}
                  onClick={() => {
                    invokeBreakGlass(record.id, breakGlassReason.trim());
                    setBreakGlassReason('');
                  }}
                  className="rounded bg-[#991b1b] px-3 py-1.5 font-medium text-white hover:bg-[#7f1d1d] disabled:opacity-50"
                >
                  Invoke Break-Glass
                </button>
              </div>
            </div>
          )}
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {access.viaBreakGlass && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-md border border-[#f5b8b8] bg-[#fef2f2] px-4 py-2.5 text-[12px] font-medium text-[#991b1b]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            <strong>BREAK-GLASS EMERGENCY SESSION ACTIVE (15-MIN READ-ONLY):</strong> {access.reason}
          </span>
        </div>
      )}

      {/* Case Selector + Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[13px] font-semibold text-[#0b6e82]">{record.caseRef}</span>
            <StatusChip label={record.sensitivity} tone={sensitivityTone(record.sensitivity)} />
            <StatusChip label={record.priority} tone={priorityTone(record.priority)} />
            <StatusChip label={record.stage} tone="accent" />
            {record.legalHold && <StatusChip label="Legal Hold Active" tone="danger" />}
          </div>
          <h1 className="mt-1.5 text-[20px] font-semibold tracking-tight text-[#102033]">
            {access.canViewNarrative ? record.title : '[Title Redacted — Insufficient Clearance]'}
          </h1>
          <p className="mt-0.5 text-[12px] text-[#5d7087]">
            Report Ref: <span className="font-mono">{record.reportRef}</span> · Unit: {record.unit} · Owner:{' '}
            {record.ownerName} · Supervisor: {record.supervisorName}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="ws-case-switch" className="text-[11px] font-medium text-[#5d7087] shrink-0">
            Switch Case:
          </label>
          <SearchableSelect
            id="ws-case-switch"
            value={record.id}
            onChange={setSelectedCaseId}
            options={cases.map((c) => ({
              value: c.id,
              label: `${c.caseRef} (${c.stage})`,
              sublabel: `${c.title} · ${c.region}`,
              keywords: `${c.caseRef} ${c.template} ${c.ownerName}`,
            }))}
            searchPlaceholder="Search cases by ref, title, or province…"
            className="min-w-[240px]"
          />
        </div>
      </div>

      {/* Interactive Workflow Stage Stepper + Stage Details Panel */}
      <Card
        title="Controlled Workflow Lifecycle"
        subtitle={`Template: ${record.template} · Review Date: ${record.reviewDate} · Click any stage below to inspect what was completed.`}
      >
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {WORKFLOW_STAGES.map((stage, idx) => {
            const done = idx < currentStageIdx;
            const current = idx === currentStageIdx;
            const isSelected = inspectedStage === stage;
            return (
              <li key={stage}>
                <button
                  type="button"
                  onClick={() => setInspectedStage(stage)}
                  aria-pressed={isSelected}
                  className={`h-full w-full rounded border px-2.5 py-2 text-left text-[11px] font-medium transition-all cursor-pointer ${
                    current
                      ? 'border-[#0b6e82] bg-[#e6f4f7] text-[#085869]'
                      : done
                      ? 'border-[#abefc6] bg-[#ecfdf3] text-[#166534] hover:border-[#166534]'
                      : 'border-[#e5ecf3] bg-[#f8fafc] text-[#5d7087] hover:border-[#b4c2d1]'
                  } ${isSelected ? 'ring-2 ring-[#0b6e82] ring-offset-1 shadow-xs' : ''}`}
                >
                  <span className="flex items-center justify-between text-[10px] opacity-80">
                    <span>Stage {idx + 1}</span>
                    {done && <CheckCircle2 className="h-3 w-3" />}
                  </span>
                  <span className="mt-0.5 block line-clamp-2">{stage}</span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* Stage Details Inspector (opens for whichever stage is clicked) */}
        <div className="mt-4 rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-4 text-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ecf3] pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold text-[#0b6e82]">
                STAGE 0{inspectedStageIdx + 1}
              </span>
              <h3 className="text-[13px] font-semibold text-[#102033]">{inspectedStage}</h3>
              <StatusChip
                label={inspectedStatus}
                tone={
                  inspectedStatus === 'Completed'
                    ? 'success'
                    : inspectedStatus === 'Active'
                    ? 'accent'
                    : 'neutral'
                }
              />
              {inspectedHistory?.approvalRef && (
                <StatusChip label={`Approval: ${inspectedHistory.approvalRef}`} tone="info" />
              )}
            </div>
            {inspectedHistory?.completedAt && (
              <span className="font-mono text-[11px] text-[#5d7087]">
                Completed: {inspectedHistory.completedAt.slice(0, 16).replace('T', ' ')}Z
              </span>
            )}
            {!inspectedHistory?.completedAt && inspectedHistory?.startedAt && (
              <span className="font-mono text-[11px] text-[#5d7087]">
                Started: {inspectedHistory.startedAt.slice(0, 16).replace('T', ' ')}Z
              </span>
            )}
          </div>

          {inspectedHistory ? (
            <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-2">
                <p className="text-[#102033]">
                  <strong>Work Performed:</strong> {inspectedHistory.summary}
                </p>
                {inspectedHistory.rationale && (
                  <p className="text-[#43556a]">
                    <strong>Gate Rationale:</strong> {inspectedHistory.rationale}
                  </p>
                )}
                {inspectedHistory.actorName && (
                  <p className="text-[11px] text-[#5d7087]">
                    Attributed Officer: <strong>{inspectedHistory.actorName}</strong> ({inspectedHistory.actorRole})
                  </p>
                )}
              </div>
              <div className="rounded border border-[#e5ecf3] bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5d7087]">
                  Recorded Deliverables & Outcomes
                </p>
                <ul className="mt-1.5 space-y-1 text-[12px] text-[#102033]">
                  {inspectedHistory.deliverables.map((d, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0b6e82]" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-[#43556a]">
                This stage has not yet been entered. Required gate deliverables before completion:
              </p>
              <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {DEFAULT_STAGE_REQUIREMENTS[inspectedStage].map((req, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-1.5 rounded border border-[#e5ecf3] bg-white px-2.5 py-2 text-[11px] text-[#43556a]"
                  >
                    <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5d7087]" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Stage Transition Control */}
        {nextStage && (
          <div className="mt-4 flex flex-col gap-2 border-t border-[#e5ecf3] pt-3 sm:flex-row sm:items-center">
            <input
              type="text"
              value={stageReason}
              onChange={(e) => setStageReason(e.target.value)}
              disabled={!access.canEditCase && !access.canApproveGate}
              placeholder={`Enter documented rationale to advance to "${nextStage}" (min 8 chars)…`}
              className="flex-1 rounded border border-[#b4c2d1] px-3 py-1.5 text-[12px] disabled:bg-[#eef2f6]"
            />
            <button
              type="button"
              onClick={handleAdvance}
              disabled={(!access.canEditCase && !access.canApproveGate) || stageReason.trim().length < 8}
              className="inline-flex items-center justify-center gap-1.5 rounded bg-[#0b6e82] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#085869] disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Advance to {nextStage}
            </button>
          </div>
        )}
      </Card>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left 2 Columns */}
        <div className="space-y-6 xl:col-span-2">
          {/* Narrative & Safeguarding */}
          <Card title="Authoritative Case Summary & Provenance" subtitle={`Provenance: ${record.provenance}`}>
            {access.canViewNarrative ? (
              <>
                <p className="text-[13px] leading-relaxed text-[#102033]">{record.narrative}</p>
                <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[#e5ecf3] pt-3 text-[12px] sm:grid-cols-3">
                  <div>
                    <dt className="text-[#5d7087]">Occurrence Date</dt>
                    <dd className="font-medium text-[#102033]">{record.occurrenceDate}</dd>
                  </div>
                  <div>
                    <dt className="text-[#5d7087]">Location</dt>
                    <dd className="font-medium text-[#102033]">{record.occurrenceLocation}</dd>
                  </div>
                  <div>
                    <dt className="text-[#5d7087]">Disclosure Status</dt>
                    <dd className="font-medium text-[#102033]">{record.disclosureStatus}</dd>
                  </div>
                </dl>
                {record.safeguardingFlags.length > 0 && (
                  <div className="mt-3 rounded border border-[#f5d08a] bg-[#fef9eb] p-2.5 text-[12px] text-[#92400e]">
                    <strong className="flex items-center gap-1.5">
                      <ShieldAlert className="h-4 w-4" /> Safeguarding Indicators:
                    </strong>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {record.safeguardingFlags.map((flag) => (
                        <StatusChip key={flag} label={flag} tone="warning" />
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 rounded border border-[#f5d08a] bg-[#fef9eb] p-3 text-[12px] text-[#92400e]">
                <Lock className="h-4 w-4 shrink-0" />
                Narrative and sensitive case attributes are redacted under your current clearance ({access.reason}).
              </div>
            )}
          </Card>

          {/* Incident GIS Spatial Context */}
          {access.canViewNarrative && record.coordinates && (
            <Card
              title="Incident Spatial Context (GIS)"
              subtitle={`${record.occurrenceLocation} · ${record.coordinates.lat.toFixed(4)}, ${record.coordinates.lng.toFixed(4)} (${record.coordinates.accuracyLabel || 'Geocoded Location'})`}
              action={
                <button
                  type="button"
                  onClick={() => setActiveView('gis-map')}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0b6e82] hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5" /> Full Operational Map
                </button>
              }
            >
              <SentinelMap
                center={[record.coordinates.lat, record.coordinates.lng]}
                zoom={13}
                heightClass="h-[260px]"
                defaultBasemap="carto-voyager"
                markers={[
                  {
                    id: record.id,
                    lat: record.coordinates.lat,
                    lng: record.coordinates.lng,
                    label: `${record.caseRef} — ${record.occurrenceLocation}`,
                    subtitle: record.coordinates.accuracyLabel,
                    color: record.priority === 'Critical' ? '#991b1b' : '#0b6e82',
                    radiusMeters: 400,
                  },
                ]}
              />
            </Card>
          )}

          {/* Versioned Notes */}
          <Card title="Versioned Case Notes" subtitle="Append-only version history with edit reason attribution.">
            {access.canEditCase && (
              <form onSubmit={handleAddNote} className="mb-4 space-y-2.5 rounded-md border border-[#e5ecf3] bg-[#f8fafc] p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={noteCategory}
                    onChange={(e) => setNoteCategory(e.target.value as CaseNote['category'])}
                    className="rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="Investigation">Investigation</option>
                    <option value="Triage">Triage</option>
                    <option value="Safeguarding">Safeguarding</option>
                    <option value="Supervisor">Supervisor</option>
                    <option value="Disclosure">Disclosure</option>
                  </select>
                  <input
                    type="text"
                    value={noteReason}
                    onChange={(e) => setNoteReason(e.target.value)}
                    placeholder="Reason for correction / update (optional)"
                    className="rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <textarea
                  rows={2}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Append factual investigation note…"
                  className="w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[12px]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded bg-[#0b6e82] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#085869]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Append Versioned Note
                  </button>
                </div>
              </form>
            )}

            {record.notes.length === 0 ? (
              <p className="text-[12px] text-[#5d7087]">No case notes recorded yet.</p>
            ) : (
              <ul className="space-y-3">
                {record.notes.map((n) => (
                  <li key={n.id} className="rounded border border-[#e5ecf3] p-3 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusChip label={`v${n.version}`} tone="accent" />
                        <StatusChip label={n.category} tone="neutral" />
                        <span className="font-medium text-[#102033]">{n.authorName}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[#5d7087]">{n.createdAt.slice(0, 16).replace('T', ' ')}Z</span>
                    </div>
                    {n.reasonForEdit && (
                      <p className="mt-1 text-[11px] italic text-[#5d7087]">Update reason: {n.reasonForEdit}</p>
                    )}
                    <p className="mt-1.5 text-[#102033]">{n.content}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Immutable Timeline */}
          <Card title="Immutable Activity Timeline" subtitle="Chronological, correlation-tagged operational history.">
            <ul className="space-y-3">
              {record.timeline.map((ev) => (
                <li key={ev.id} className="flex items-start gap-3 border-l-2 border-[#0b6e82] pl-3 text-[12px]">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-[#102033]">{ev.summary}</p>
                    <p className="mt-0.5 text-[11px] text-[#5d7087]">
                      {ev.actorName} ({ev.actorRole}) · {ev.timestamp.slice(0, 16).replace('T', ' ')}Z ·{' '}
                      <span className="font-mono">{ev.correlationId}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {/* Right Column: Fully Interactive Linked Entities, Tasks & Evidence, GSB Requests, Retention */}
        <div className="space-y-6">
          {/* Linked Subjects & Entities */}
          <Card
            title="Linked Subjects & Entities"
            action={
              <div className="flex items-center gap-2">
                {access.canEditCase && unlinkableSubjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowLinkSubject((v) => !v)}
                    className="inline-flex items-center gap-1 rounded border border-[#b4c2d1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#102033] hover:bg-[#eef2f6]"
                  >
                    <Plus className="h-3 w-3" /> Link
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveView('subjects')}
                  className="text-[12px] font-medium text-[#0b6e82] hover:underline"
                >
                  Workspace
                </button>
              </div>
            }
          >
            <p className="mb-2 text-[11px] text-[#5d7087]">
              Click any entity to inspect its full record & media vault. Case role is never a finding of guilt.
            </p>

            {showLinkSubject && unlinkableSubjects.length > 0 && (
              <form onSubmit={handleLinkSubject} className="mb-3 space-y-2 rounded border border-[#9bd0dc] bg-[#e6f4f7] p-2.5 text-[12px]">
                <SearchableSelect
                  value={linkSubjectId || unlinkableSubjects[0].id}
                  onChange={setLinkSubjectId}
                  options={unlinkableSubjects.map((s) => ({
                    value: s.id,
                    label: `${s.displayName} (${s.entityRef})`,
                    sublabel: `${s.entityType} · ${s.verificationStatus}`,
                    keywords: `${s.aliases.join(' ')} ${s.identifiers.nrcNumber ?? ''}`,
                  }))}
                  searchPlaceholder="Search subjects by name, ref, or alias…"
                />
                <div className="flex items-center gap-2">
                  <SearchableSelect
                    value={linkSubjectRole}
                    onChange={(val) => setLinkSubjectRole(val as CaseParticipationRole)}
                    options={ROLES_LIST.map((r) => ({ value: r, label: r }))}
                    searchPlaceholder="Search role…"
                    className="flex-1"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[#0b6e82] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#085869]"
                  >
                    Link Entity
                  </button>
                </div>
              </form>
            )}

            {caseSubjects.length === 0 ? (
              <p className="text-[12px] text-[#5d7087]">No subjects linked yet.</p>
            ) : (
              <ul className="space-y-2">
                {caseSubjects.map((s) => {
                  const role = s.participations.find((p) => p.caseId === record.id)?.role ?? 'Other';
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubjectId(s.id);
                          setActiveView('subjects');
                        }}
                        className="flex w-full items-center gap-2.5 rounded border border-[#e5ecf3] bg-[#f8fafc] p-2.5 text-left text-[12px] transition-colors hover:border-[#0b6e82] hover:bg-[#e6f4f7]/50"
                      >
                        <SubjectPortrait
                          src={s.portraitDataUrl}
                          name={s.displayName}
                          authority={s.portraitAuthority}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-[#102033]">{s.displayName}</span>
                            <StatusChip label={role} tone="neutral" />
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[11px]">
                            <span className="font-mono text-[#5d7087]">{s.entityRef}</span>
                            <span className="flex items-center gap-1.5">
                              <StatusChip label={s.verificationStatus} tone={verificationTone(s.verificationStatus)} />
                              <ExternalLink className="h-3 w-3 text-[#0b6e82]" />
                            </span>
                          </div>
                          {s.criminalProfile?.heightCm && (
                            <p className="mt-0.5 truncate text-[10px] text-[#5d7087]">
                              {s.criminalProfile.heightCm} · {s.criminalProfile.build || '—'} ·{' '}
                              {s.criminalProfile.distinguishingMarks || s.criminalProfile.custodyStatus}
                            </p>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Interactive Tasks & Evidence */}
          <Card
            title="Tasks & Evidence"
            action={
              <div className="flex items-center gap-2">
                {access.canEditCase && (
                  <button
                    type="button"
                    onClick={() => setShowAddTask((v) => !v)}
                    className="inline-flex items-center gap-1 rounded border border-[#b4c2d1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#102033] hover:bg-[#eef2f6]"
                  >
                    <Plus className="h-3 w-3" /> Task
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveView('evidence')}
                  className="text-[12px] font-medium text-[#0b6e82] hover:underline"
                >
                  Custody Vault
                </button>
              </div>
            }
          >
            <div className="space-y-3">
              {showAddTask && (
                <form onSubmit={handleCreateTask} className="space-y-2 rounded border border-[#9bd0dc] bg-[#e6f4f7] p-2.5 text-[12px]">
                  <input
                    type="text"
                    required
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Task description *"
                    className="w-full rounded border border-[#b4c2d1] bg-white px-2 py-1 text-[12px]"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={newTaskAssignee}
                      onChange={(e) => setNewTaskAssignee(e.target.value)}
                      placeholder="Assignee"
                      className="rounded border border-[#b4c2d1] bg-white px-2 py-1 text-[11px]"
                    />
                    <input
                      type="date"
                      value={newTaskDue}
                      onChange={(e) => setNewTaskDue(e.target.value)}
                      className="rounded border border-[#b4c2d1] bg-white px-2 py-1 text-[11px]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={newTaskPriority}
                      onChange={(e) => setNewTaskPriority(e.target.value as CasePriority)}
                      className="rounded border border-[#b4c2d1] bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="Standard">Standard</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Critical">Critical</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded bg-[#0b6e82] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#085869]"
                    >
                      Add Task
                    </button>
                  </div>
                </form>
              )}

              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[#5d7087]">
                  Tasks ({caseTasks.length})
                </h3>
                {caseTasks.length === 0 ? (
                  <p className="mt-1 text-[12px] text-[#5d7087]">No open tasks.</p>
                ) : (
                  <ul className="mt-1.5 space-y-2">
                    {caseTasks.map((t) => (
                      <li key={t.id} className="rounded border border-[#e5ecf3] p-2.5 text-[12px]">
                        <p className="font-medium text-[#102033]">{t.title}</p>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5d7087]">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" /> Due {t.dueDate}
                          </span>
                          {access.canEditCase ? (
                            <select
                              aria-label={`Status for task ${t.title}`}
                              value={t.status}
                              onChange={(e) => updateTaskStatus(t.id, e.target.value as CaseTask['status'])}
                              className="rounded border border-[#b4c2d1] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#102033]"
                            >
                              {TASK_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <StatusChip
                              label={t.status}
                              tone={t.status === 'Overdue' ? 'danger' : t.status === 'Completed' ? 'success' : 'info'}
                            />
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-[#e5ecf3] pt-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[#5d7087]">
                  Evidence Items ({caseEvidence.length})
                </h3>
                {caseEvidence.length === 0 ? (
                  <p className="mt-1 text-[12px] text-[#5d7087]">No exhibits registered.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1.5">
                    {caseEvidence.map((e) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEvidenceId(e.id);
                            setActiveView('evidence');
                          }}
                          className="w-full rounded border border-[#e5ecf3] bg-[#f8fafc] p-2.5 text-left text-[12px] transition-colors hover:border-[#0b6e82] hover:bg-[#e6f4f7]/50"
                        >
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1 font-mono text-[11px] font-semibold text-[#0b6e82]">
                              <PackageCheck className="h-3.5 w-3.5" /> {e.evidenceRef}
                            </span>
                            <span className="flex items-center gap-1.5">
                              <StatusChip label={e.sealStatus} tone="success" />
                              <ExternalLink className="h-3 w-3 text-[#0b6e82]" />
                            </span>
                          </div>
                          <p className="mt-1 text-[#102033]">{e.description}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Card>

          {/* Interactive GSB Partner Requests */}
          <Card
            title="GSB Partner Requests"
            action={
              <button
                type="button"
                onClick={() => {
                  setPreselectedGsbCaseId(record.id);
                  setActiveView('gsb-gateway');
                }}
                className="text-[12px] font-medium text-[#0b6e82] hover:underline"
              >
                New Request
              </button>
            }
          >
            {caseRequests.length === 0 ? (
              <p className="text-[12px] text-[#5d7087]">No GSB partner requests linked to this case.</p>
            ) : (
              <ul className="space-y-2">
                {caseRequests.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPreselectedGsbCaseId(record.id);
                        setActiveView('gsb-gateway');
                      }}
                      className="w-full rounded border border-[#e5ecf3] bg-[#f8fafc] p-2.5 text-left text-[12px] transition-colors hover:border-[#0b6e82] hover:bg-[#e6f4f7]/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 font-mono text-[11px] font-semibold text-[#0b6e82]">
                          <Network className="h-3.5 w-3.5" /> {r.requestRef}
                        </span>
                        <span className="flex items-center gap-1">
                          <StatusChip label={r.status} tone="info" />
                          <ExternalLink className="h-3 w-3 text-[#0b6e82]" />
                        </span>
                      </div>
                      <p className="mt-1 font-medium text-[#102033]">{r.partnerName}</p>
                      <p className="mt-0.5 text-[11px] text-[#5d7087]">Purpose: {r.purposeCode}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Court-Ready Sealed Disclosure & NPA Referral Package */}
          {access.canViewNarrative && (
            <Card
              title="NPA Disclosure & Court Package"
              subtitle="Tamper-evident SHA-256 sealed export with PII redaction."
            >
              <div className="space-y-2.5 text-[12px]">
                <label className="flex items-center gap-2 text-[#102033]">
                  <input
                    type="checkbox"
                    checked={redactPiiInDisclosure}
                    onChange={(e) => setRedactPiiInDisclosure(e.target.checked)}
                    className="h-4 w-4 rounded border-[#b4c2d1] text-[#0b6e82]"
                  />
                  <span>Redact sensitive PII (NRC, Passport, Phone, Wallets)</span>
                </label>
                <button
                  type="button"
                  onClick={() => void handleExportDisclosurePackage()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#0f2744] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#17365c]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Sealed Disclosure Bundle
                </button>
                {lastDisclosureSeal && (
                  <p className="flex items-start gap-1.5 rounded border border-[#abefc6] bg-[#ecfdf3] p-2 font-mono text-[10px] text-[#166534] break-all">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    SHA-256 Seal: {lastDisclosureSeal}
                  </p>
                )}
              </div>
            </Card>
          )}

          {/* Retention & Legal Hold */}
          <Card title="Retention & Legal Hold">
            <div className="space-y-2 text-[12px]">
              <p>
                <span className="text-[#5d7087]">Schedule:</span>{' '}
                <strong className="text-[#102033]">{retention?.name ?? record.retentionScheduleId}</strong>
              </p>
              <p>
                <span className="text-[#5d7087]">Period:</span> {retention?.retentionYears ?? 7} years
              </p>
              <p>
                <span className="text-[#5d7087]">Legal Hold:</span>{' '}
                <strong>{record.legalHold ? `Active (${record.legalHoldReason})` : 'None'}</strong>
              </p>
              {(currentUser.role === 'case_supervisor' || currentUser.role === 'privacy_compliance') && (
                <div className="mt-3 space-y-2 border-t border-[#e5ecf3] pt-2.5">
                  <input
                    type="text"
                    value={holdReason}
                    onChange={(e) => setHoldReason(e.target.value)}
                    placeholder="Document legal hold justification…"
                    className="w-full rounded border border-[#b4c2d1] px-2.5 py-1.5 text-[12px]"
                  />
                  <button
                    type="button"
                    disabled={holdReason.trim().length < 6}
                    onClick={() => {
                      toggleLegalHold(record.id, holdReason.trim());
                      setHoldReason('');
                    }}
                    className="w-full rounded border border-[#b4c2d1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102033] hover:bg-[#eef2f6] disabled:opacity-50"
                  >
                    {record.legalHold ? 'Release Legal Hold (Audited)' : 'Apply Legal Hold (Audited)'}
                  </button>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
