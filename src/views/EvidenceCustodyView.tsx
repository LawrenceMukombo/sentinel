import React, { useState } from 'react';
import { CheckCircle2, FileCheck2, PackagePlus, QrCode, RefreshCw, ShieldAlert } from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { sha256FromFile } from '../services/cryptoUtils';
import { Card } from '../components/ui/Card';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { StatusChip } from '../components/ui/StatusChip';

export const EvidenceCustodyView: React.FC = () => {
  const { evidence, selectedEvidenceId, setSelectedEvidenceId, cases, currentUser, registerEvidence, transferEvidence, verifyEvidenceHash } = useSentinel();

  // Hash verification state
  const [hashInput, setHashInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<'matched' | 'mismatch' | null>(null);

  // Transfer state
  const [transferTo, setTransferTo] = useState('');
  const [transferLocation, setTransferLocation] = useState('');
  const [dualAck, setDualAck] = useState('');
  const [transferNote, setTransferNote] = useState('');

  // New exhibit state
  const [newCaseId, setNewCaseId] = useState(cases[0]?.id ?? '');
  const [newKind, setNewKind] = useState<'Digital' | 'Physical'>('Digital');
  const [newDesc, setNewDesc] = useState('');
  const [newSource, setNewSource] = useState('');
  const [newLoc, setNewLoc] = useState('Provincial Exhibit Vault — Bay A');
  const [newHash, setNewHash] = useState('');

  const selected = evidence.find((e) => e.id === selectedEvidenceId) ?? evidence[0];

  const handleVerifyHash = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !hashInput.trim()) return;
    const ok = verifyEvidenceHash(selected.id, hashInput);
    setVerifyResult(ok ? 'matched' : 'mismatch');
  };

  const handleFileCheck = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected) return;
    const digest = await sha256FromFile(file);
    setHashInput(digest);
    const ok = verifyEvidenceHash(selected.id, digest);
    setVerifyResult(ok ? 'matched' : 'mismatch');
    e.target.value = '';
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !transferTo.trim() || !transferLocation.trim() || !dualAck.trim()) return;
    transferEvidence(selected.id, transferTo.trim(), transferLocation.trim(), dualAck.trim(), transferNote.trim() || 'Routine custody transfer');
    setTransferTo('');
    setTransferLocation('');
    setDualAck('');
    setTransferNote('');
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const targetCase = cases.find((c) => c.id === newCaseId);
    if (!targetCase || !newDesc.trim() || !newSource.trim()) return;
    registerEvidence({
      caseId: targetCase.id,
      caseRef: targetCase.caseRef,
      kind: newKind,
      description: newDesc.trim(),
      source: newSource.trim(),
      collectorName: currentUser.name,
      collectedAt: new Date().toISOString(),
      storageLocation: newLoc.trim(),
      sealStatus: newKind === 'Digital' ? 'Digital Vault Sealed' : 'Intact',
      sha256Hash: newKind === 'Digital' ? (newHash.trim() || 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855') : undefined,
      hasRedactedDerivative: false,
    });
    setNewDesc('');
    setNewSource('');
    setNewHash('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-[#102033]">
          Evidence Vault & Chain of Custody
        </h1>
        <p className="mt-0.5 text-[13px] text-[#43556a]">
          Register physical and digital exhibits, enforce dual-acknowledgement transfers, and verify cryptographic SHA-256 integrity.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left: Evidence Register */}
        <div className="space-y-6">
          <Card title={`Registered Exhibits (${evidence.length})`} noPadding>
            <ul className="divide-y divide-[#e5ecf3]">
              {evidence.map((ev) => (
                <li key={ev.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEvidenceId(ev.id);
                      setVerifyResult(null);
                      setHashInput('');
                    }}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      ev.id === selected?.id ? 'bg-[#e6f4f7]' : 'hover:bg-[#f8fafc]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#0b6e82]">{ev.evidenceRef}</span>
                      <StatusChip label={ev.kind} tone={ev.kind === 'Digital' ? 'accent' : 'neutral'} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12px] font-medium text-[#102033]">{ev.description}</p>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#5d7087]">
                      <span className="font-mono">{ev.caseRef}</span>
                      <StatusChip label={ev.sealStatus} tone="success" />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Register New Exhibit" subtitle="Immutable original; derivatives tracked separately.">
            <form onSubmit={handleRegister} className="space-y-2.5 text-[12px]">
              <SearchableSelect
                value={newCaseId}
                onChange={setNewCaseId}
                options={cases.map((c) => ({
                  value: c.id,
                  label: `${c.caseRef} — ${c.template}`,
                  sublabel: `${c.title} · ${c.region}`,
                  keywords: `${c.caseRef} ${c.ownerName}`,
                }))}
                searchPlaceholder="Search cases by ref, category, or title…"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as 'Digital' | 'Physical')}
                  className="rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                >
                  <option value="Digital">Digital Exhibit</option>
                  <option value="Physical">Physical Exhibit</option>
                </select>
                <input
                  type="text"
                  value={newLoc}
                  onChange={(e) => setNewLoc(e.target.value)}
                  placeholder="Storage location"
                  className="rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
              </div>
              <input
                type="text"
                required
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Exhibit description *"
                className="w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
              />
              <input
                type="text"
                required
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                placeholder="Source / seizing authority *"
                className="w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
              />
              {newKind === 'Digital' && (
                <input
                  type="text"
                  value={newHash}
                  onChange={(e) => setNewHash(e.target.value)}
                  placeholder="SHA-256 hex digest (optional — default stub if empty)"
                  className="w-full rounded border border-[#b4c2d1] font-mono px-2.5 py-1.5 text-[11px]"
                />
              )}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#0b6e82] px-3 py-1.5 font-medium text-white hover:bg-[#085869]"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                Register & Seal Exhibit
              </button>
            </form>
          </Card>
        </div>

        {/* Right: Selected Exhibit Custody & Hash Verifier */}
        {selected && (
          <div className="space-y-6 xl:col-span-2">
            <Card
              title={`${selected.evidenceRef} — ${selected.caseRef}`}
              subtitle={selected.description}
              action={
                <span className="inline-flex items-center gap-1.5 rounded border border-[#d6dfe8] bg-[#f8fafc] px-2.5 py-1 font-mono text-[11px] text-[#102033]">
                  <QrCode className="h-3.5 w-3.5 text-[#0b6e82]" />
                  {selected.qrCodeRef}
                </span>
              }
            >
              <dl className="grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-3">
                <div>
                  <dt className="text-[#5d7087]">Collector</dt>
                  <dd className="font-medium text-[#102033]">{selected.collectorName}</dd>
                </div>
                <div>
                  <dt className="text-[#5d7087]">Storage Location</dt>
                  <dd className="font-medium text-[#102033]">{selected.storageLocation}</dd>
                </div>
                <div>
                  <dt className="text-[#5d7087]">Seal Status</dt>
                  <dd>
                    <StatusChip label={selected.sealStatus} tone="success" />
                  </dd>
                </div>
              </dl>

              {selected.sha256Hash && (
                <div className="mt-4 rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-3.5">
                  <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-[#102033]">
                    <FileCheck2 className="h-4 w-4 text-[#0b6e82]" />
                    Digital SHA-256 Integrity Verification
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-[#43556a] break-all">
                    Sealed Digest: <strong>{selected.sha256Hash}</strong>
                  </p>
                  <form onSubmit={handleVerifyHash} className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={hashInput}
                      onChange={(e) => setHashInput(e.target.value)}
                      placeholder="Paste SHA-256 hex digest to verify…"
                      className="flex-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <button
                      type="submit"
                      className="rounded bg-[#0b6e82] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#085869]"
                    >
                      Verify Hash
                    </button>
                    <label className="inline-flex cursor-pointer items-center justify-center rounded border border-[#b4c2d1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102033] hover:bg-[#eef2f6]">
                      Verify File
                      <input type="file" onChange={handleFileCheck} className="sr-only" />
                    </label>
                  </form>
                  {verifyResult === 'matched' && (
                    <p className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-[#166534]">
                      <CheckCircle2 className="h-4 w-4" />
                      MATCHED: Cryptographic hash matches sealed original. Custody event recorded.
                    </p>
                  )}
                  {verifyResult === 'mismatch' && (
                    <p className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-[#991b1b]">
                      <ShieldAlert className="h-4 w-4" />
                      MISMATCH DETECTED: Tamper exception logged in chain of custody and audit stream.
                    </p>
                  )}
                </div>
              )}
            </Card>

            {/* Dual-Acknowledgement Transfer */}
            <Card title="Record Dual-Acknowledgement Custody Transfer">
              <form onSubmit={handleTransfer} className="grid grid-cols-1 gap-2.5 text-[12px] sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={transferTo}
                  onChange={(e) => setTransferTo(e.target.value)}
                  placeholder="Receiving officer / laboratory *"
                  className="rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
                <input
                  type="text"
                  required
                  value={transferLocation}
                  onChange={(e) => setTransferLocation(e.target.value)}
                  placeholder="Destination vault / locker *"
                  className="rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
                <input
                  type="text"
                  required
                  value={dualAck}
                  onChange={(e) => setDualAck(e.target.value)}
                  placeholder="Dual-acknowledging officer service # *"
                  className="rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Seal check / transfer note"
                  className="rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded bg-[#0b6e82] px-3.5 py-1.5 font-medium text-white hover:bg-[#085869]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Record Dual-Acknowledged Transfer
                  </button>
                </div>
              </form>
            </Card>

            {/* Unbroken Chain of Custody Timeline */}
            <Card title="Unbroken Chain of Custody" subtitle="Append-only chronological custody ledger.">
              <ol className="space-y-3">
                {selected.custodyChain.map((ev, idx) => (
                  <li key={ev.id} className="rounded border border-[#e5ecf3] bg-[#f8fafc] p-3 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#5d7087]">#{idx + 1}</span>
                        <StatusChip
                          label={ev.action}
                          tone={ev.action === 'Tamper Exception' ? 'danger' : 'accent'}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-[#5d7087]">
                        {ev.timestamp.slice(0, 19).replace('T', ' ')}Z
                      </span>
                    </div>
                    <p className="mt-1.5 text-[#102033]">
                      <strong>From:</strong> {ev.fromParty} → <strong>To:</strong> {ev.toParty} ({ev.location})
                    </p>
                    {ev.dualAcknowledgedBy && (
                      <p className="mt-0.5 text-[11px] text-[#166534]">
                        Dual Acknowledgement: {ev.dualAcknowledgedBy}
                      </p>
                    )}
                    <p className="mt-1 text-[#43556a]">{ev.notes}</p>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};
