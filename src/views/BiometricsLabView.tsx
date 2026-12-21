import React, { useMemo, useState } from 'react';
import {
  AudioLines,
  CheckCircle2,
  Dna,
  Eye,
  Fingerprint,
  Lock,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { sha256FromFile, sha256FromText } from '../services/cryptoUtils';
import { validateUploadFile } from '../services/securityMonitor';
import { Card } from '../components/ui/Card';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { StatusChip } from '../components/ui/StatusChip';
import { SubjectPortrait } from '../components/ui/SubjectPortrait';

type BiometricTab = 'facial' | 'fingerprint' | 'multimodal';

type RidgePattern = 'Whorl' | 'Ulnar Loop' | 'Radial Loop' | 'Plain Arch' | 'Tented Arch';

interface FingerRecord {
  fingerCode: string;
  label: string;
  pattern: RidgePattern;
  nfiqQuality: number;
  minutiaeCount: number;
  templateHash: string;
  capturedAt: string;
}

interface MultimodalRecord {
  id: string;
  subjectId: string;
  subjectRef: string;
  subjectName: string;
  modality: 'Iris (ISO 19794-6)' | 'Voiceprint (Forensic Audio)' | 'DNA / LIMS Profile Ref';
  qualityOrStatus: string;
  referenceCode: string;
  templateHash: string;
  authorityRef: string;
  capturedAt: string;
  capturedBy: string;
}

const TENPRINT_SLOTS = [
  { code: 'R1', label: 'Right Thumb' },
  { code: 'R2', label: 'Right Index' },
  { code: 'R3', label: 'Right Middle' },
  { code: 'R4', label: 'Right Ring' },
  { code: 'R5', label: 'Right Little' },
  { code: 'L1', label: 'Left Thumb' },
  { code: 'L2', label: 'Left Index' },
  { code: 'L3', label: 'Left Middle' },
  { code: 'L4', label: 'Left Ring' },
  { code: 'L5', label: 'Left Little' },
];

const PATTERNS: RidgePattern[] = ['Whorl', 'Ulnar Loop', 'Radial Loop', 'Plain Arch', 'Tented Arch'];

export const BiometricsLabView: React.FC = () => {
  const { subjects, cases, currentUser, logAuditEvent, setSelectedSubjectId, setActiveView } = useSentinel();

  const [activeTab, setActiveTab] = useState<BiometricTab>('facial');

  // Mandatory Governance Authority Gate
  const [boundCaseRef, setBoundCaseRef] = useState<string>(cases[0]?.caseRef ?? '');
  const [authorityRef, setAuthorityRef] = useState<string>('CPC-S118-BIO-2026-041');
  const [purposeText, setPurposeText] = useState<string>('Forensic candidate corroboration for active criminal investigation');

  // Facial Recognition Lab state
  const [probeImageUrl, setProbeImageUrl] = useState<string>(subjects[0]?.portraitDataUrl ?? '');
  const [probeFilename, setProbeFilename] = useState<string>('booth_cctv_still_20261212.png');
  const [probeSha256, setProbeSha256] = useState<string>(
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );
  const [facialResults, setFacialResults] = useState<
    Array<{
      subjectId: string;
      entityRef: string;
      displayName: string;
      portraitDataUrl?: string;
      similarityPct: number;
      poseQuality: string;
      examinerDecision: 'Pending Examiner Review' | 'Corroborated for Review' | 'Inconclusive' | 'Excluded';
    }>
  >([]);
  const [facialStatus, setFacialStatus] = useState<string | null>(null);

  // Fingerprint & AFIS state
  const [fpSubjectId, setFpSubjectId] = useState<string>(subjects[0]?.id ?? '');
  const [selectedFingerCode, setSelectedFingerCode] = useState<string>('R2');
  const [capturePattern, setCapturePattern] = useState<RidgePattern>('Whorl');
  const [captureQuality, setCaptureQuality] = useState<number>(88);
  const [captureMinutiae, setCaptureMinutiae] = useState<number>(42);
  const [enrolledPrints, setEnrolledPrints] = useState<Record<string, FingerRecord[]>>({
    'sub-001': [
      {
        fingerCode: 'R1',
        label: 'Right Thumb',
        pattern: 'Whorl',
        nfiqQuality: 91,
        minutiaeCount: 48,
        templateHash: 'a91f4d08c2e37b11904a8e2c771d0e5b21aa90c4f82e110b3a4f78d9c01234ef',
        capturedAt: '2026-12-14T10:15:00Z',
      },
      {
        fingerCode: 'R2',
        label: 'Right Index',
        pattern: 'Ulnar Loop',
        nfiqQuality: 87,
        minutiaeCount: 39,
        templateHash: 'c42b9e11d8a45f02318c7d9e442f1a6c32bb81d5e93f221c4b5e89e0d12345ab',
        capturedAt: '2026-12-14T10:16:00Z',
      },
    ],
  });
  const [latentPattern, setLatentPattern] = useState<RidgePattern>('Whorl');
  const [latentMinutiae, setLatentMinutiae] = useState<number>(44);
  const [afisCandidates, setAfisCandidates] = useState<
    Array<{ subjectId: string; entityRef: string; displayName: string; finger: string; score: number; minutiaeDelta: number }>
  >([]);

  // Multimodal Biometrics (Iris, Voiceprint, DNA / LIMS)
  const [mmSubjectId, setMmSubjectId] = useState<string>(subjects[0]?.id ?? '');
  const [mmModality, setMmModality] = useState<MultimodalRecord['modality']>('Iris (ISO 19794-6)');
  const [mmRefCode, setMmRefCode] = useState<string>('IRIS-ZM-2026-019');
  const [mmQuality, setMmQuality] = useState<string>('ISO Quality 94/100 (Both Eyes Verified)');
  const [multimodalRecords, setMultimodalRecords] = useState<MultimodalRecord[]>([
    {
      id: 'mm-01',
      subjectId: 'sub-001',
      subjectRef: 'ENT-PER-2026-0301',
      subjectName: 'Bwalya Mulenga',
      modality: 'Voiceprint (Forensic Audio)',
      qualityOrStatus: 'SNR 24.5 dB · 48s Complainant Call Recording',
      referenceCode: 'VOX-LSK-2026-008',
      templateHash: 'f82c19d4e701a4b29c6d8e1f0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
      authorityRef: 'CPC-S118-BIO-2026-041',
      capturedAt: '2026-12-15T11:20:00Z',
      capturedBy: 'Det. Sgt. Mutale Banda',
    },
    {
      id: 'mm-02',
      subjectId: 'sub-004',
      subjectRef: 'ENT-DOC-2026-0091',
      subjectName: 'Travel Document #ZM-SIM-884120',
      modality: 'DNA / LIMS Profile Ref',
      qualityOrStatus: 'Swab Submitted to National Forensic Lab (Pending STR)',
      referenceCode: 'LIMS-NFSL-2026-4412',
      templateHash: 'b14d9e8c7a6f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d',
      authorityRef: 'COURT-ORD-CHR-2026-19',
      capturedAt: '2026-12-15T14:40:00Z',
      capturedBy: 'Sgt. Lubinda Mwanza',
    },
  ]);

  const authorityValid = boundCaseRef.trim().length > 0 && authorityRef.trim().length >= 6 && purposeText.trim().length >= 10;

  const enrolledFpSubject = subjects.find((s) => s.id === fpSubjectId) ?? subjects[0];
  const currentSubjectPrints = enrolledPrints[enrolledFpSubject?.id ?? ''] ?? [];

  const subjectsWithPortraits = useMemo(
    () => subjects.filter((s) => s.entityType === 'Person').slice(0, 12),
    [subjects]
  );

  if (currentUser.role === 'system_admin') {
    return (
      <Card>
        <div className="py-10 text-center">
          <Lock className="mx-auto h-7 w-7 text-[#991b1b]" />
          <p className="mt-2 text-[14px] font-semibold text-[#0f1f33]">Biometrics & AFIS Lab Restricted</p>
          <p className="mt-1 text-[12px] text-[#5a6d84]">
            System Administrators cannot access operational biometric templates or forensic matching tools.
          </p>
        </div>
      </Card>
    );
  }

  const handleProbeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateUploadFile(file);
    if (!check.valid || !file.type.startsWith('image/')) {
      setFacialStatus(`BLOCKED: ${check.reason || 'Only PNG, JPEG, or WEBP facial probe images are allowed.'}`);
      e.target.value = '';
      return;
    }
    const sha = await sha256FromFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setProbeImageUrl(String(reader.result || ''));
      setProbeFilename(file.name);
      setProbeSha256(sha);
      setFacialStatus(`Loaded probe "${file.name}" (SHA-256: ${sha.slice(0, 16)}…). Ready for governed analysis.`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRunFacialAnalysis = () => {
    if (!authorityValid) {
      setFacialStatus('Enter valid Case Reference, Legal/Warrant Authority Reference, and Purpose before running analysis.');
      return;
    }

    // Deterministic advisory forensic candidate ranking for sandbox demonstration
    const candidates = subjectsWithPortraits
      .map((s, idx) => {
        const exactSamePortrait = Boolean(s.portraitDataUrl && probeImageUrl && s.portraitDataUrl === probeImageUrl);
        const baseScore = exactSamePortrait
          ? 96.4
          : Math.max(41.2, Number((88.5 - idx * 6.8 + ((probeSha256.charCodeAt(idx % probeSha256.length) % 7) - 3)).toFixed(1)));
        return {
          subjectId: s.id,
          entityRef: s.entityRef,
          displayName: s.displayName,
          portraitDataUrl: s.portraitDataUrl,
          similarityPct: Math.min(98.9, baseScore),
          poseQuality: exactSamePortrait ? 'Frontal · Sharpness 94/100' : 'Advisory · Sharpness 82/100',
          examinerDecision: 'Pending Examiner Review' as const,
        };
      })
      .sort((a, b) => b.similarityPct - a.similarityPct)
      .slice(0, 5);

    setFacialResults(candidates);
    setFacialStatus(`Completed governed facial comparison against ${subjectsWithPortraits.length} enrolled profiles. Human forensic examiner review required.`);

    logAuditEvent({
      action: 'BIOMETRIC_ANALYSIS_RUN',
      recordType: 'Biometrics',
      recordRef: boundCaseRef,
      purpose: `Facial Recognition Analysis (${authorityRef}): ${purposeText}`,
      outcome: 'Completed',
      details: `Compared probe "${probeFilename}" (SHA-256: ${probeSha256.slice(0, 14)}…) against ${subjectsWithPortraits.length} enrolled subjects. Top advisory score: ${candidates[0]?.similarityPct ?? 0}%.`,
    });
  };

  const handleSetExaminerDecision = (
    subjectId: string,
    decision: 'Corroborated for Review' | 'Inconclusive' | 'Excluded'
  ) => {
    setFacialResults((prev) =>
      prev.map((r) => (r.subjectId === subjectId ? { ...r, examinerDecision: decision } : r))
    );
    const target = facialResults.find((r) => r.subjectId === subjectId);
    if (target) {
      logAuditEvent({
        action: 'BIOMETRIC_ANALYSIS_RUN',
        recordType: 'Biometrics',
        recordRef: target.entityRef,
        purpose: `Forensic Examiner Decision on Facial Candidate (${boundCaseRef})`,
        outcome: 'Completed',
        details: `Examiner ${currentUser.name} marked candidate ${target.displayName} (${target.similarityPct}%) as "${decision}".`,
      });
    }
  };

  const handleEnrollFingerprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorityValid || !enrolledFpSubject) return;
    const slot = TENPRINT_SLOTS.find((s) => s.code === selectedFingerCode) ?? TENPRINT_SLOTS[0];
    const hash = await sha256FromText(
      `${enrolledFpSubject.entityRef}|${slot.code}|${capturePattern}|${captureMinutiae}|${Date.now()}`
    );
    const rec: FingerRecord = {
      fingerCode: slot.code,
      label: slot.label,
      pattern: capturePattern,
      nfiqQuality: captureQuality,
      minutiaeCount: captureMinutiae,
      templateHash: hash,
      capturedAt: new Date().toISOString(),
    };
    setEnrolledPrints((prev) => {
      const existing = (prev[enrolledFpSubject.id] ?? []).filter((f) => f.fingerCode !== slot.code);
      return { ...prev, [enrolledFpSubject.id]: [...existing, rec] };
    });
    logAuditEvent({
      action: 'BIOMETRIC_CAPTURED',
      recordType: 'Biometrics',
      recordRef: enrolledFpSubject.entityRef,
      purpose: `Fingerprint Tenprint Enrollment (${slot.label}) — ${authorityRef}`,
      outcome: 'Completed',
      details: `Enrolled ${slot.label} (${capturePattern}, NFIQ ${captureQuality}/100, ${captureMinutiae} minutiae) for ${enrolledFpSubject.displayName}.`,
    });
  };

  const handleRunAfisSearch = () => {
    if (!authorityValid) return;
    const hits: Array<{ subjectId: string; entityRef: string; displayName: string; finger: string; score: number; minutiaeDelta: number }> = [];
    Object.entries(enrolledPrints).forEach(([subId, prints]) => {
      const sub = subjects.find((s) => s.id === subId);
      if (!sub) return;
      prints.forEach((fp) => {
        const patternMatch = fp.pattern === latentPattern ? 35 : 8;
        const delta = Math.abs(fp.minutiaeCount - latentMinutiae);
        const minutiaeScore = Math.max(0, 60 - delta * 2.5);
        const total = Math.min(99, Math.round(patternMatch + minutiaeScore));
        hits.push({
          subjectId: sub.id,
          entityRef: sub.entityRef,
          displayName: sub.displayName,
          finger: `${fp.fingerCode} (${fp.label} · ${fp.pattern})`,
          score: total,
          minutiaeDelta: delta,
        });
      });
    });
    hits.sort((a, b) => b.score - a.score);
    setAfisCandidates(hits);
    logAuditEvent({
      action: 'BIOMETRIC_ANALYSIS_RUN',
      recordType: 'Biometrics',
      recordRef: boundCaseRef,
      purpose: `AFIS Latent Fingerprint Search (${authorityRef})`,
      outcome: 'Completed',
      details: `Ran AFIS minutiae search (Pattern: ${latentPattern}, Minutiae: ${latentMinutiae}). Returned ${hits.length} ranked advisory candidate(s).`,
    });
  };

  const handleEnrollMultimodal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorityValid || !mmRefCode.trim()) return;
    const sub = subjects.find((s) => s.id === mmSubjectId) ?? subjects[0];
    if (!sub) return;
    const hash = await sha256FromText(`${sub.entityRef}|${mmModality}|${mmRefCode}|${Date.now()}`);
    const newRec: MultimodalRecord = {
      id: `mm-${Date.now()}`,
      subjectId: sub.id,
      subjectRef: sub.entityRef,
      subjectName: sub.displayName,
      modality: mmModality,
      qualityOrStatus: mmQuality.trim() || 'Verified',
      referenceCode: mmRefCode.trim(),
      templateHash: hash,
      authorityRef: authorityRef.trim(),
      capturedAt: new Date().toISOString(),
      capturedBy: currentUser.name,
    };
    setMultimodalRecords((prev) => [newRec, ...prev]);
    setMmRefCode('');
    logAuditEvent({
      action: 'BIOMETRIC_CAPTURED',
      recordType: 'Biometrics',
      recordRef: sub.entityRef,
      purpose: `${mmModality} Enrollment (${authorityRef})`,
      outcome: 'Completed',
      details: `Enrolled ${mmModality} reference ${newRec.referenceCode} for ${sub.displayName} (SHA-256: ${hash.slice(0, 14)}…).`,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-[#0f1f33]">
          Forensic Biometrics & AFIS Identification Lab
        </h1>
        <p className="mt-0.5 text-[13px] text-[#3e5066]">
          Governed facial recognition analysis, 10-print / latent fingerprint AFIS comparison, iris templates, voiceprints, and DNA/LIMS references — strictly warrant/authority-gated and human-verified.
        </p>
      </div>

      {/* Mandatory Statutory Authority & Governance Gate */}
      <Card
        title="Mandatory Biometric Statutory Authority Gate"
        subtitle="All biometric enrollments and comparisons require a bound case, legal authority reference, and permitted purpose. Every run is GPS-audited."
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-[12px]">
          <div>
            <label className="block font-medium text-[#0f1f33]">Bound Case Reference *</label>
            <SearchableSelect
              value={boundCaseRef}
              onChange={setBoundCaseRef}
              options={cases.map((c) => ({
                value: c.caseRef,
                label: `${c.caseRef} — ${c.template}`,
                sublabel: `${c.title} · ${c.region}`,
                keywords: `${c.caseRef} ${c.ownerName}`,
              }))}
              searchPlaceholder="Search all cases by ref or title…"
              className="mt-1"
            />
          </div>
          <div>
            <label className="block font-medium text-[#0f1f33]">Warrant / Statutory Authority Ref *</label>
            <input
              type="text"
              value={authorityRef}
              onChange={(e) => setAuthorityRef(e.target.value)}
              placeholder="e.g., CPC-S118-BIO-2026-041"
              className="mt-1 w-full rounded border border-[#b0bfd0] px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#0f1f33]">Permitted Forensic Purpose *</label>
            <input
              type="text"
              value={purposeText}
              onChange={(e) => setPurposeText(e.target.value)}
              className="mt-1 w-full rounded border border-[#b0bfd0] px-2.5 py-1.5"
            />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 rounded border border-[#f5d08a] bg-[#fef9eb] px-3 py-2 text-[11px] text-[#92400e]">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            <strong>Human-in-the-Loop Forensic Rule:</strong> Similarity scores are <strong>advisory only</strong> and
            never constitute sole proof of identity or guilt. A qualified forensic examiner must sign off every match.
          </span>
        </div>
      </Card>

      {/* Modality Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#d5dde7] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('facial')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-[12px] font-semibold transition-colors ${
            activeTab === 'facial'
              ? 'bg-[#0b1f3a] text-white'
              : 'border border-[#d5dde7] bg-white text-[#3e5066] hover:bg-[#edf1f6]'
          }`}
        >
          <ScanFace className="h-4 w-4 text-[#ead286]" />
          Facial Recognition Analysis
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('fingerprint')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-[12px] font-semibold transition-colors ${
            activeTab === 'fingerprint'
              ? 'bg-[#0b1f3a] text-white'
              : 'border border-[#d5dde7] bg-white text-[#3e5066] hover:bg-[#edf1f6]'
          }`}
        >
          <Fingerprint className="h-4 w-4 text-[#9bd6b2]" />
          Fingerprint Capture & AFIS Minutiae
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('multimodal')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-[12px] font-semibold transition-colors ${
            activeTab === 'multimodal'
              ? 'bg-[#0b1f3a] text-white'
              : 'border border-[#d5dde7] bg-white text-[#3e5066] hover:bg-[#edf1f6]'
          }`}
        >
          <Dna className="h-4 w-4 text-[#ead286]" />
          Iris, Voiceprint & DNA / LIMS
        </button>
      </div>

      {/* TAB 1: FACIAL RECOGNITION ANALYSIS */}
      {activeTab === 'facial' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Card title="1. Probe Image & Landmark Analysis" subtitle="Upload CCTV still or suspect photograph for morphometric comparison.">
            <div className="space-y-3 text-[12px]">
              <div className="relative mx-auto flex h-[220px] w-[190px] items-center justify-center overflow-hidden rounded-lg border-2 border-[#0b1f3a] bg-[#0f1f33]">
                {probeImageUrl ? (
                  <img src={probeImageUrl} alt="Facial Probe" className="h-full w-full object-cover" />
                ) : (
                  <ScanFace className="h-12 w-12 text-[#9eb5cf]" />
                )}
                {/* Subtle 68-point forensic landmark alignment overlay */}
                <svg
                  viewBox="0 0 190 220"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  <rect x="38" y="34" width="114" height="132" rx="14" fill="none" stroke="#147a3d" strokeWidth="1.5" strokeDasharray="5,3" />
                  <circle cx="72" cy="84" r="3" fill="#ead286" />
                  <circle cx="118" cy="84" r="3" fill="#ead286" />
                  <line x1="72" y1="84" x2="118" y2="84" stroke="#ead286" strokeWidth="1" />
                  <circle cx="95" cy="108" r="2.5" fill="#9bd6b2" />
                  <path d="M76 132 Q95 140 114 132" fill="none" stroke="#9bd6b2" strokeWidth="1.2" />
                </svg>
              </div>

              <div className="rounded border border-[#e5ecf3] bg-[#f8fafc] p-2.5 text-[11px] space-y-1">
                <p><strong>Probe File:</strong> <span className="font-mono">{probeFilename}</span></p>
                <p className="font-mono text-[10px] text-[#5a6d84] break-all">SHA-256: {probeSha256.slice(0, 32)}…</p>
                <p className="text-[#147a3d]"><strong>Morphometrics:</strong> Inter-pupillary aligned · 68 landmarks mapped</p>
              </div>

              <div className="flex flex-col gap-2">
                <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[#b0bfd0] bg-white px-3 py-2 font-medium text-[#0f1f33] hover:bg-[#edf1f6]">
                  <Upload className="h-4 w-4 text-[#147a3d]" />
                  Upload Probe Photograph
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleProbeUpload} className="sr-only" />
                </label>

                <button
                  type="button"
                  disabled={!authorityValid || !probeImageUrl}
                  onClick={handleRunFacialAnalysis}
                  className="inline-flex items-center justify-center gap-1.5 rounded bg-[#147a3d] px-3 py-2 font-semibold text-white hover:bg-[#0f6130] disabled:opacity-50"
                >
                  <ScanFace className="h-4 w-4" />
                  Run Governed Facial Search (Audited)
                </button>
              </div>

              {facialStatus && (
                <p className="rounded border border-[#9bd6b2] bg-[#e9f6ee] p-2 text-[11px] text-[#0f6130]">
                  {facialStatus}
                </p>
              )}
            </div>
          </Card>

          <Card
            title="2. Advisory Candidate Matches & Examiner Sign-Off"
            subtitle="Side-by-side human verification required for every candidate."
            className="xl:col-span-2"
          >
            {facialResults.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-[#5a6d84]">
                Click <strong>Run Governed Facial Search</strong> to compare the probe image against enrolled subject portraits.
              </div>
            ) : (
              <ul className="space-y-3">
                {facialResults.map((cand) => (
                  <li key={cand.subjectId} className="rounded-md border border-[#d5dde7] bg-[#f8fafc] p-3.5 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <SubjectPortrait src={cand.portraitDataUrl} name={cand.displayName} size="md" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-[#147a3d]">{cand.entityRef}</span>
                            <StatusChip
                              label={`${cand.similarityPct}% Advisory Similarity`}
                              tone={cand.similarityPct >= 85 ? 'warning' : 'neutral'}
                            />
                            <StatusChip
                              label={cand.examinerDecision}
                              tone={
                                cand.examinerDecision === 'Corroborated for Review'
                                  ? 'success'
                                  : cand.examinerDecision === 'Excluded'
                                  ? 'danger'
                                  : 'info'
                              }
                            />
                          </div>
                          <p className="mt-1 text-[13px] font-semibold text-[#0f1f33]">{cand.displayName}</p>
                          <p className="text-[11px] text-[#5a6d84]">{cand.poseQuality}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSetExaminerDecision(cand.subjectId, 'Corroborated for Review')}
                          className="rounded bg-[#147a3d] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#0f6130]"
                        >
                          Corroborate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetExaminerDecision(cand.subjectId, 'Inconclusive')}
                          className="rounded border border-[#b0bfd0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0f1f33]"
                        >
                          Inconclusive
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetExaminerDecision(cand.subjectId, 'Excluded')}
                          className="rounded border border-[#f5b8b8] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-medium text-[#991b1b]"
                        >
                          Exclude
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubjectId(cand.subjectId);
                            setActiveView('subjects');
                          }}
                          className="rounded border border-[#0b1f3a] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0b1f3a]"
                        >
                          Open Dossier
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: FINGERPRINT CAPTURE & AFIS MINUTIAE ANALYSIS */}
      {activeTab === 'fingerprint' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card title="10-Print Tenprint Card Capture & Enrollment" subtitle="ISO/IEC 19794-2 minutiae template enrollment with NFIQ 2.0 quality grading.">
            <form onSubmit={handleEnrollFingerprint} className="space-y-3.5 text-[12px]">
              <div>
                <label className="block font-medium text-[#0f1f33]">Target Subject / Suspect</label>
                <SearchableSelect
                  value={fpSubjectId}
                  onChange={setFpSubjectId}
                  options={subjects.map((s) => ({
                    value: s.id,
                    label: `${s.entityRef} — ${s.displayName}`,
                    sublabel: `${s.entityType} · ${s.verificationStatus}`,
                    keywords: `${s.aliases.join(' ')} ${s.identifiers.nrcNumber ?? ''}`,
                  }))}
                  searchPlaceholder="Search all subjects by name or ref…"
                  className="mt-1"
                />
              </div>

              {/* Visual 10-Finger Grid */}
              <div className="grid grid-cols-5 gap-1.5">
                {TENPRINT_SLOTS.map((slot) => {
                  const enrolled = currentSubjectPrints.find((f) => f.fingerCode === slot.code);
                  const active = selectedFingerCode === slot.code;
                  return (
                    <button
                      key={slot.code}
                      type="button"
                      onClick={() => setSelectedFingerCode(slot.code)}
                      className={`rounded border p-2 text-center transition-all ${
                        active
                          ? 'border-[#0b1f3a] bg-[#0b1f3a] text-white'
                          : enrolled
                          ? 'border-[#9bd6b2] bg-[#e9f6ee] text-[#0f6130]'
                          : 'border-[#d5dde7] bg-[#f8fafc] text-[#5a6d84] hover:border-[#147a3d]'
                      }`}
                    >
                      <Fingerprint className="mx-auto h-4 w-4" />
                      <span className="mt-0.5 block font-mono text-[10px] font-bold">{slot.code}</span>
                      <span className="block truncate text-[9px]">{enrolled ? enrolled.pattern : 'Empty'}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#0f1f33]">Ridge Pattern</label>
                  <select
                    value={capturePattern}
                    onChange={(e) => setCapturePattern(e.target.value as RidgePattern)}
                    className="mt-1 w-full rounded border border-[#b0bfd0] bg-white px-2 py-1.5"
                  >
                    {PATTERNS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#0f1f33]">NFIQ 2.0 Quality</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={captureQuality}
                    onChange={(e) => setCaptureQuality(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-[#b0bfd0] px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#0f1f33]">Minutiae Points</label>
                  <input
                    type="number"
                    min={6}
                    max={120}
                    value={captureMinutiae}
                    onChange={(e) => setCaptureMinutiae(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-[#b0bfd0] px-2 py-1.5 font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!authorityValid}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#147a3d] px-3 py-2 font-semibold text-white hover:bg-[#0f6130] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Capture & Seal {selectedFingerCode} Print Template (SHA-256)
              </button>
            </form>

            {currentSubjectPrints.length > 0 && (
              <div className="mt-4 border-t border-[#e5ecf3] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6d84]">
                  Enrolled Prints for {enrolledFpSubject?.displayName} ({currentSubjectPrints.length}/10)
                </p>
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {currentSubjectPrints.map((fp) => (
                    <li key={fp.fingerCode} className="flex items-center justify-between rounded border border-[#e5ecf3] bg-[#f8fafc] px-2.5 py-1.5">
                      <span>
                        <strong className="font-mono text-[#0b1f3a]">{fp.fingerCode}</strong> ({fp.label}) ·{' '}
                        <strong>{fp.pattern}</strong> · {fp.minutiaeCount} minutiae
                      </span>
                      <StatusChip label={`NFIQ ${fp.nfiqQuality}`} tone="success" />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card title="Latent Print AFIS Minutiae Search" subtitle="Compare lifted crime-scene latent print against enrolled AFIS templates.">
            <div className="space-y-3 text-[12px]">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#0f1f33]">Observed Latent Pattern</label>
                  <select
                    value={latentPattern}
                    onChange={(e) => setLatentPattern(e.target.value as RidgePattern)}
                    className="mt-1 w-full rounded border border-[#b0bfd0] bg-white px-2.5 py-1.5"
                  >
                    {PATTERNS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#0f1f33]">Extracted Minutiae Points</label>
                  <input
                    type="number"
                    min={6}
                    max={120}
                    value={latentMinutiae}
                    onChange={(e) => setLatentMinutiae(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-[#b0bfd0] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={!authorityValid}
                onClick={handleRunAfisSearch}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#0b1f3a] px-3 py-2 font-semibold text-white hover:bg-[#132f55] disabled:opacity-50"
              >
                <Fingerprint className="h-4 w-4 text-[#9bd6b2]" />
                Run AFIS Minutiae Comparison (Audited)
              </button>

              {afisCandidates.length > 0 && (
                <ul className="space-y-2 border-t border-[#e5ecf3] pt-3">
                  {afisCandidates.map((hit, idx) => (
                    <li key={`${hit.subjectId}-${idx}`} className="flex items-center justify-between gap-2 rounded border border-[#d5dde7] bg-[#f8fafc] p-2.5">
                      <div>
                        <p className="font-semibold text-[#0f1f33]">
                          {hit.displayName} <span className="font-mono text-[11px] text-[#147a3d]">({hit.entityRef})</span>
                        </p>
                        <p className="text-[11px] text-[#5a6d84]">
                          {hit.finger} · Minutiae Delta: ±{hit.minutiaeDelta}
                        </p>
                      </div>
                      <StatusChip label={`AFIS Score ${hit.score}%`} tone={hit.score >= 80 ? 'success' : 'warning'} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: IRIS, VOICEPRINT & DNA / LIMS */}
      {activeTab === 'multimodal' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Card title="Enroll Iris, Voiceprint or DNA / LIMS Ref" subtitle="Encrypted template hash storage with statutory authority.">
            <form onSubmit={handleEnrollMultimodal} className="space-y-3 text-[12px]">
              <div>
                <label className="block font-medium text-[#0f1f33]">Subject / Entity</label>
                <SearchableSelect
                  value={mmSubjectId}
                  onChange={setMmSubjectId}
                  options={subjects.map((s) => ({
                    value: s.id,
                    label: `${s.entityRef} — ${s.displayName}`,
                    sublabel: `${s.entityType} · ${s.verificationStatus}`,
                    keywords: `${s.aliases.join(' ')} ${s.identifiers.nrcNumber ?? ''}`,
                  }))}
                  searchPlaceholder="Search all subjects by name or ref…"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="block font-medium text-[#0f1f33]">Biometric Modality</label>
                <select
                  value={mmModality}
                  onChange={(e) => setMmModality(e.target.value as MultimodalRecord['modality'])}
                  className="mt-1 w-full rounded border border-[#b0bfd0] bg-white px-2.5 py-1.5"
                >
                  <option value="Iris (ISO 19794-6)">Iris Scan Template (ISO/IEC 19794-6)</option>
                  <option value="Voiceprint (Forensic Audio)">Voiceprint (Forensic Audio Sample)</option>
                  <option value="DNA / LIMS Profile Ref">DNA / Forensic Lab Reference (LIMS)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#0f1f33]">Lab / Template Reference Code *</label>
                <input
                  type="text"
                  required
                  value={mmRefCode}
                  onChange={(e) => setMmRefCode(e.target.value)}
                  placeholder="e.g., IRIS-ZM-2026-024 or LIMS-NFSL-4418"
                  className="mt-1 w-full rounded border border-[#b0bfd0] px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-[#0f1f33]">Quality / Forensic Status</label>
                <input
                  type="text"
                  value={mmQuality}
                  onChange={(e) => setMmQuality(e.target.value)}
                  className="mt-1 w-full rounded border border-[#b0bfd0] px-2.5 py-1.5"
                />
              </div>
              <button
                type="submit"
                disabled={!authorityValid}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#147a3d] px-3 py-2 font-semibold text-white hover:bg-[#0f6130] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                Enroll Biometric Reference (Audited)
              </button>
            </form>
          </Card>

          <Card
            title={`Enrolled Multimodal Biometric Vault (${multimodalRecords.length})`}
            subtitle="Iris scans, forensic voiceprints, and National Forensic Lab DNA/LIMS references."
            className="xl:col-span-2"
          >
            <ul className="space-y-3 text-[12px]">
              {multimodalRecords.map((rec) => (
                <li key={rec.id} className="rounded-md border border-[#d5dde7] bg-[#f8fafc] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {rec.modality.startsWith('Iris') ? (
                        <Eye className="h-4 w-4 text-[#0b1f3a]" />
                      ) : rec.modality.startsWith('Voice') ? (
                        <AudioLines className="h-4 w-4 text-[#147a3d]" />
                      ) : (
                        <Dna className="h-4 w-4 text-[#c59300]" />
                      )}
                      <span className="font-mono font-semibold text-[#147a3d]">{rec.referenceCode}</span>
                      <StatusChip label={rec.modality} tone="accent" />
                      <StatusChip label={rec.subjectRef} tone="neutral" />
                    </div>
                    <span className="font-mono text-[11px] text-[#5a6d84]">
                      {rec.capturedAt.slice(0, 16).replace('T', ' ')}Z
                    </span>
                  </div>
                  <p className="mt-1.5 font-semibold text-[#0f1f33]">{rec.subjectName}</p>
                  <p className="mt-0.5 text-[#3e5066]">{rec.qualityOrStatus}</p>
                  <p className="mt-1 font-mono text-[10px] text-[#5a6d84] break-all">
                    Authority: {rec.authorityRef} · SHA-256: {rec.templateHash.slice(0, 32)}…
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
};
