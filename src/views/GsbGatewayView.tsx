import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Network, Send, ShieldCheck } from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { validateGsbRequestPolicy } from '../services/policyEngine';
import { Card } from '../components/ui/Card';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { gsbStatusTone, StatusChip } from '../components/ui/StatusChip';
import type { PartnerResponseRecord } from '../types/sentinel';

export const GsbGatewayView: React.FC = () => {
  const {
    gsbContracts,
    cases,
    preselectedGsbCaseId,
    partnerRequests,
    currentUser,
    createPartnerRequest,
    transmitApprovedGsbRequest,
    reviewPartnerResponse,
  } = useSentinel();

  const [selectedContractId, setSelectedContractId] = useState<string>(gsbContracts[0].id);
  const selectedContract = gsbContracts.find((c) => c.id === selectedContractId) ?? gsbContracts[0];

  const [caseId, setCaseId] = useState<string>(preselectedGsbCaseId || cases[0]?.id || '');

  useEffect(() => {
    if (preselectedGsbCaseId) {
      setCaseId(preselectedGsbCaseId);
    }
  }, [preselectedGsbCaseId]);
  const [purposeCode, setPurposeCode] = useState<string>(selectedContract.permittedPurposes[0]);
  const [dataCategory, setDataCategory] = useState<string>(selectedContract.allowedDataCategories[0]);
  const [legalBasis, setLegalBasis] = useState('');
  const [authorityReference, setAuthorityReference] = useState('');
  const [targetIdentifier, setTargetIdentifier] = useState('');
  const [dateRangeStart, setDateRangeStart] = useState('2026-12-10');
  const [dateRangeEnd, setDateRangeEnd] = useState('2026-12-15');
  const [minimisationRationale, setMinimisationRationale] = useState('');
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const selectedCase = cases.find((c) => c.id === caseId);

  const handleContractChange = (newId: string) => {
    setSelectedContractId(newId);
    const c = gsbContracts.find((x) => x.id === newId);
    if (c) {
      setPurposeCode(c.permittedPurposes[0]);
      setDataCategory(c.allowedDataCategories[0]);
    }
  };

  const policyCheck = useMemo(
    () =>
      validateGsbRequestPolicy({
        user: currentUser,
        contract: selectedContract,
        caseRef: selectedCase?.caseRef ?? '',
        purposeCode,
        legalBasis,
        authorityReference,
        dataCategory,
        targetIdentifier,
        dateRangeStart,
        dateRangeEnd,
        minimisationRationale,
      }),
    [
      currentUser,
      selectedContract,
      selectedCase,
      purposeCode,
      legalBasis,
      authorityReference,
      dataCategory,
      targetIdentifier,
      dateRangeStart,
      dateRangeEnd,
      minimisationRationale,
    ]
  );

  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyCheck.valid || !selectedCase) return;
    const created = createPartnerRequest({
      caseId: selectedCase.id,
      caseRef: selectedCase.caseRef,
      contractId: selectedContract.id,
      partnerName: selectedContract.partnerName,
      contractCode: selectedContract.contractCode,
      purposeCode,
      legalBasis: legalBasis.trim(),
      authorityReference: authorityReference.trim(),
      dataCategory,
      targetIdentifier: targetIdentifier.trim(),
      dateRangeStart,
      dateRangeEnd,
      minimisationRationale: minimisationRationale.trim(),
    });
    setSubmitMessage(
      `Request ${created.requestRef} created and routed to the Supervisory Approval Queue. It cannot be transmitted via the Government Service Bus until formally approved.`
    );
    setTargetIdentifier('');
    setLegalBasis('');
    setAuthorityReference('');
    setMinimisationRationale('');
  };

  const handleReviewDecision = (
    requestId: string,
    decision: PartnerResponseRecord['reviewerDecision']
  ) => {
    const note = (reviewNotes[requestId] || '').trim() || 'Reviewed and provenance confirmed.';
    reviewPartnerResponse(requestId, decision, note);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-[#102033]">
          Government Service Bus (GSB) Partner Gateway
        </h1>
        <p className="mt-0.5 text-[13px] text-[#43556a]">
          Interoperate with authorised agencies strictly through versioned <strong>GSB service contracts</strong>. No direct partner database access, bulk lookups, or silent overwrites of local case facts.
        </p>
      </div>

      {/* GSB Service Contract Catalog */}
      <Card
        title="GSB Service Contract Catalog (Sandbox / Mock Adapters)"
        subtitle="Select a service contract to inspect its legal prerequisites, approval policy, and rate/window limits."
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {gsbContracts.map((svc) => {
            const active = svc.id === selectedContract.id;
            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => handleContractChange(svc.id)}
                className={`rounded-md border p-3 text-left transition-colors ${
                  active
                    ? 'border-[#0b6e82] bg-[#e6f4f7]'
                    : 'border-[#d6dfe8] bg-white hover:bg-[#f8fafc]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusChip label={svc.status} tone={gsbStatusTone(svc.status)} />
                  <span className="font-mono text-[10px] text-[#5d7087]">{svc.apiVersion}</span>
                </div>
                <p className="mt-2 text-[13px] font-semibold text-[#102033]">{svc.domain}</p>
                <p className="mt-0.5 font-mono text-[10px] text-[#0b6e82]">{svc.contractCode}</p>
                <p className="mt-1.5 text-[11px] text-[#5d7087]">
                  Max window: {svc.maxDateRangeDays}d · Retention: {svc.retentionDays}d
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Scoped Request Composer + Policy Engine */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card
          title="Draft Scoped GSB Partner Request"
          subtitle={`Active Contract: ${selectedContract.contractCode} (${selectedContract.transport})`}
          className="xl:col-span-2"
        >
          <div className="mb-4 rounded border border-[#f5d08a] bg-[#fef9eb] px-3 py-2 text-[12px] text-[#92400e]">
            <strong>Sandbox Notice:</strong> {selectedContract.sandboxNotice}
          </div>

          {submitMessage && (
            <div className="mb-4 rounded border border-[#abefc6] bg-[#ecfdf3] px-3 py-2.5 text-[12px] font-medium text-[#166534]">
              {submitMessage}
            </div>
          )}

          <form onSubmit={handleCreateRequest} className="space-y-3.5 text-[12px]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="gsb-case" className="block font-medium text-[#102033]">
                  Bound Case Reference *
                </label>
                <SearchableSelect
                  id="gsb-case"
                  value={caseId}
                  onChange={setCaseId}
                  options={cases.map((c) => ({
                    value: c.id,
                    label: `${c.caseRef} — ${c.template}`,
                    sublabel: `${c.title} · ${c.region}`,
                    keywords: `${c.caseRef} ${c.ownerName}`,
                  }))}
                  searchPlaceholder="Search bound case by ref or title…"
                  className="mt-1"
                />
              </div>

              <div>
                <label htmlFor="gsb-purpose" className="block font-medium text-[#102033]">
                  Permitted Purpose Code *
                </label>
                <select
                  id="gsb-purpose"
                  value={purposeCode}
                  onChange={(e) => setPurposeCode(e.target.value)}
                  className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-2 font-mono text-[11px]"
                >
                  {selectedContract.permittedPurposes.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="gsb-cat" className="block font-medium text-[#102033]">
                  Minimised Data Category *
                </label>
                <select
                  id="gsb-cat"
                  value={dataCategory}
                  onChange={(e) => setDataCategory(e.target.value)}
                  className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-2"
                >
                  {selectedContract.allowedDataCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="gsb-target" className="block font-medium text-[#102033]">
                  Specific Target Identifier (No Wildcards) *
                </label>
                <input
                  id="gsb-target"
                  type="text"
                  value={targetIdentifier}
                  onChange={(e) => setTargetIdentifier(e.target.value)}
                  placeholder="e.g., ZM-SIM-884120 or MM-ZM-0975550142"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-2 font-mono"
                />
              </div>

              <div>
                <label htmlFor="gsb-legal" className="block font-medium text-[#102033]">
                  Legal / Statutory Basis *
                </label>
                <input
                  id="gsb-legal"
                  type="text"
                  value={legalBasis}
                  onChange={(e) => setLegalBasis(e.target.value)}
                  placeholder="e.g., Criminal Procedure Code / Preservation Order"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-2"
                />
              </div>

              <div>
                <label htmlFor="gsb-auth" className="block font-medium text-[#102033]">
                  Authority / Warrant Reference *
                </label>
                <input
                  id="gsb-auth"
                  type="text"
                  value={authorityReference}
                  onChange={(e) => setAuthorityReference(e.target.value)}
                  placeholder="e.g., PRES-ORD-2026-114"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-2 font-mono"
                />
              </div>

              <div>
                <label htmlFor="gsb-start" className="block font-medium text-[#102033]">
                  Bounded Start Date *
                </label>
                <input
                  id="gsb-start"
                  type="date"
                  value={dateRangeStart}
                  onChange={(e) => setDateRangeStart(e.target.value)}
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-2"
                />
              </div>

              <div>
                <label htmlFor="gsb-end" className="block font-medium text-[#102033]">
                  Bounded End Date (Max {selectedContract.maxDateRangeDays} days) *
                </label>
                <input
                  id="gsb-end"
                  type="date"
                  value={dateRangeEnd}
                  onChange={(e) => setDateRangeEnd(e.target.value)}
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-2"
                />
              </div>
            </div>

            <div>
              <label htmlFor="gsb-min" className="block font-medium text-[#102033]">
                Data Minimisation Rationale *
              </label>
              <textarea
                id="gsb-min"
                rows={2}
                value={minimisationRationale}
                onChange={(e) => setMinimisationRationale(e.target.value)}
                placeholder="Explain why this exact scope and date range is the narrowest necessary for the case."
                className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-2"
              />
            </div>

            <div className="flex items-center justify-between border-t border-[#e5ecf3] pt-3">
              <span className="text-[11px] text-[#5d7087]">
                Approval Gate: <strong className="text-[#102033]">{selectedContract.approvalPolicy}</strong>
              </span>
              <button
                type="submit"
                disabled={!policyCheck.valid}
                className="inline-flex items-center gap-1.5 rounded bg-[#0b6e82] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#085869] disabled:opacity-50"
              >
                <Network className="h-4 w-4" />
                Submit for Mandatory Approval
              </button>
            </div>
          </form>
        </Card>

        {/* Live Policy Engine Check */}
        <Card title="GSB Policy Engine Pre-Flight" subtitle="Automated governance gate before approval routing.">
          <div className="space-y-3 text-[12px]">
            <div className="rounded border border-[#e5ecf3] bg-[#f8fafc] p-3">
              <p className="font-semibold text-[#102033]">Contract Prerequisites</p>
              <p className="mt-1 text-[#43556a]">{selectedContract.prerequisiteAuthority}</p>
              <p className="mt-1.5 text-[11px] text-[#5d7087]">
                Security: mTLS + OAuth 2.1 Workload Identity + Request Signing + Idempotency Key
              </p>
            </div>

            {policyCheck.valid ? (
              <div className="rounded border border-[#abefc6] bg-[#ecfdf3] p-3 text-[#166534]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4" /> Policy Checks Passed
                </p>
                <p className="mt-1 text-[11px]">
                  Request meets contract schema, purpose limitation, and bounded window rules. Ready for supervisory approval queue.
                </p>
              </div>
            ) : (
              <div className="rounded border border-[#f5b8b8] bg-[#fef2f2] p-3 text-[#991b1b]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4" /> Blocked by Policy Engine ({policyCheck.errors.length})
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px]">
                  {policyCheck.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Partner Requests & Human-in-the-Loop Response Review */}
      <Card
        title="Active GSB Requests & Response Provenance Review"
        subtitle="Partner responses are encrypted and never silently overwrite local case records without explicit human review."
      >
        <div className="space-y-4">
          {partnerRequests.map((req) => (
            <div key={req.id} className="rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-4 text-[12px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#0b6e82]">{req.requestRef}</span>
                    <StatusChip label={req.caseRef} tone="neutral" />
                    <StatusChip label={req.status} tone={req.status === 'Reviewed & Attached' ? 'success' : 'accent'} />
                  </div>
                  <p className="mt-1 font-semibold text-[#102033]">
                    {req.partnerName} · <span className="font-mono text-[11px]">{req.contractCode}</span>
                  </p>
                  <p className="mt-0.5 text-[#43556a]">
                    Purpose: <span className="font-mono">{req.purposeCode}</span> · Target:{' '}
                    <span className="font-mono">{req.targetIdentifier}</span> · Window: {req.dateRangeStart} to{' '}
                    {req.dateRangeEnd}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5d7087]">
                    Correlation: <span className="font-mono">{req.correlationId}</span> · Authority:{' '}
                    <span className="font-mono">{req.authorityReference}</span>
                  </p>
                </div>

                {req.status === 'Approved - Ready to Transmit' && (
                  <button
                    type="button"
                    onClick={() => transmitApprovedGsbRequest(req.id)}
                    className="inline-flex items-center gap-1.5 rounded bg-[#0b6e82] px-3 py-1.5 font-medium text-white hover:bg-[#085869]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Transmit via GSB (Sandbox)
                  </button>
                )}

                {req.status === 'Pending Approval' && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#f5d08a] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-medium text-[#92400e]">
                    <Lock className="h-3.5 w-3.5" />
                    Blocked until approved in Command Centre
                  </span>
                )}
              </div>

              {/* Response Provenance Panel */}
              {req.response && (
                <div className="mt-3 rounded border border-[#9bd0dc] bg-white p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#085869]">
                      Encrypted GSB Response ({req.response.responseId}) · Confidence: {req.response.confidence}
                    </span>
                    <StatusChip
                      label={req.response.reviewerDecision}
                      tone={req.response.reviewerDecision === 'Pending Review' ? 'warning' : 'success'}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#5d7087]">
                    Source: {req.response.sourceSystem} · Version: {req.response.responseVersion} · Integrity SHA-256:{' '}
                    <span className="font-mono">{req.response.integritySha256.slice(0, 20)}…</span>
                  </p>

                  <dl className="mt-2.5 grid grid-cols-1 gap-2 rounded bg-[#f8fafc] p-2.5 sm:grid-cols-2">
                    {Object.entries(req.response.summaryFields).map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-[11px] text-[#5d7087]">{k}</dt>
                        <dd className="font-medium text-[#102033]">{v}</dd>
                      </div>
                    ))}
                  </dl>

                  {req.response.reviewerDecision === 'Pending Review' ? (
                    <div className="mt-3 flex flex-col gap-2 border-t border-[#e5ecf3] pt-3 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={reviewNotes[req.id] ?? ''}
                        onChange={(e) => setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))}
                        placeholder="Reviewer assessment note (preserving local facts)…"
                        className="flex-1 rounded border border-[#b4c2d1] px-2.5 py-1.5 text-[12px]"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReviewDecision(req.id, 'Accepted as Corroborated Fact')}
                          className="inline-flex items-center gap-1 rounded bg-[#166534] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#14532d]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Accept & Attach Provenance
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewDecision(req.id, 'Attached as Unverified Note')}
                          className="rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#102033] hover:bg-[#eef2f6]"
                        >
                          Attach as Note Only
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewDecision(req.id, 'Disputed / Flagged')}
                          className="rounded border border-[#f5b8b8] bg-[#fef2f2] px-2.5 py-1.5 text-[11px] font-medium text-[#991b1b]"
                        >
                          Dispute
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-[11px] text-[#166534]">
                      Reviewed by {req.response.reviewedBy} · Note: {req.response.reviewerNote}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
