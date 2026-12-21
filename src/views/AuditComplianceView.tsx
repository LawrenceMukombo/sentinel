import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, MapPin, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { Card } from '../components/ui/Card';
import { DataTable, type DataTableColumn } from '../components/ui/DataTable';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { StatusChip } from '../components/ui/StatusChip';
import type { AuditEvent } from '../types/sentinel';

export const AuditComplianceView: React.FC = () => {
  const {
    auditEvents,
    suspiciousAlerts,
    resolveAlert,
    breakGlassGrants,
    retentionPolicies,
    cases,
    currentUser,
    verifyAuditChain,
    logAuditEvent,
  } = useSentinel();

  const [actionFilter, setActionFilter] = useState('ALL');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [chainResult, setChainResult] = useState<{
    intact: boolean;
    checkedCount: number;
    brokenAtSequence?: number;
  } | null>(null);

  const canResolveAlerts =
    currentUser.role === 'privacy_compliance' ||
    currentUser.role === 'case_supervisor' ||
    currentUser.role === 'auditor';

  const filteredEvents = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return [...auditEvents]
      .reverse()
      .filter((ev) => {
        if (actionFilter !== 'ALL' && ev.action !== actionFilter) return false;
        if (riskFilter !== 'ALL' && ev.riskLevel !== riskFilter) return false;
        if (!q) return true;
        return `${ev.actorName} ${ev.action} ${ev.recordRef} ${ev.purpose} ${ev.details} ${ev.gps?.label ?? ''}`
          .toLowerCase()
          .includes(q);
      });
  }, [auditEvents, actionFilter, riskFilter, searchText]);

  const openAlerts = suspiciousAlerts.filter((a) => a.status === 'Open');

  const handleVerifyChain = () => {
    setChainResult(verifyAuditChain());
  };

  const handleExportJson = () => {
    logAuditEvent({
      action: 'AUDIT_EXPORTED',
      recordType: 'Audit',
      recordRef: `EXPORT(${filteredEvents.length} events)`,
      purpose: 'Compliance & oversight audit package export',
      outcome: 'Completed',
      details: `Exported ${filteredEvents.length} hash-chained audit events with GPS & risk metadata to JSON.`,
    });

    const blob = new Blob([JSON.stringify(filteredEvents, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel-audit-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const legalHoldCases = cases.filter((c) => c.legalHold);

  const auditColumns: DataTableColumn<AuditEvent>[] = [
    {
      key: 'seq',
      header: 'Seq / Time (UTC)',
      sortValue: (ev) => ev.sequence,
      csvValue: (ev) => `#${ev.sequence} ${ev.timestamp}`,
      render: (ev) => (
        <span className="font-mono text-[11px] text-[#5a6d84] whitespace-nowrap">
          #{ev.sequence} · {ev.timestamp.slice(0, 19).replace('T', ' ')}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor & Device',
      sortValue: (ev) => ev.actorName,
      render: (ev) => (
        <div>
          <p className="font-medium text-[#0f1f33]">{ev.actorName}</p>
          <p className="text-[11px] text-[#5a6d84]">
            {ev.actorRole} · {ev.deviceSummary || 'Managed Session'}
          </p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action & Record',
      sortValue: (ev) => ev.action,
      render: (ev) => (
        <div>
          <span className="font-mono text-[11px] font-semibold text-[#147a3d]">{ev.action}</span>
          <p className="font-mono text-[11px] text-[#3e5066]">{ev.recordRef}</p>
        </div>
      ),
    },
    {
      key: 'gps',
      header: 'GPS Location',
      sortValue: (ev) => ev.gps?.label ?? '',
      render: (ev) => (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#3e5066] whitespace-nowrap">
          <MapPin className="h-3 w-3 text-[#147a3d]" />
          {ev.gps?.label ?? 'Unavailable'}
        </span>
      ),
    },
    {
      key: 'purpose',
      header: 'Purpose & Details',
      sortValue: (ev) => ev.purpose,
      render: (ev) => (
        <div className="max-w-[300px]">
          <p className="font-medium text-[#0f1f33]">{ev.purpose}</p>
          <p className="mt-0.5 text-[11px] text-[#5a6d84]">{ev.details}</p>
        </div>
      ),
    },
    {
      key: 'risk',
      header: 'Risk / Outcome',
      sortValue: (ev) => ev.riskLevel,
      render: (ev) => (
        <div className="space-y-1">
          <div>
            <StatusChip
              label={ev.riskLevel}
              tone={
                ev.riskLevel === 'Critical'
                  ? 'danger'
                  : ev.riskLevel === 'Suspicious'
                  ? 'warning'
                  : ev.riskLevel === 'Elevated'
                  ? 'info'
                  : 'neutral'
              }
            />
          </div>
          <div>
            <StatusChip
              label={ev.outcome}
              tone={
                ev.outcome === 'Denied'
                  ? 'danger'
                  : ev.outcome === 'Redacted'
                  ? 'warning'
                  : 'success'
              }
            />
          </div>
        </div>
      ),
    },
    {
      key: 'hash',
      header: 'Hash',
      sortValue: (ev) => ev.eventHash,
      render: (ev) => (
        <span className="font-mono text-[10px] text-[#5a6d84]">{ev.eventHash.slice(0, 12)}…</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#102033]">
            Audit Stream, Suspicious Activity & Records Retention
          </h1>
          <p className="mt-0.5 text-[13px] text-[#43556a]">
            Append-only, hash-chained audit trail with explicit GPS attribution, device posture, and real-time anomaly detection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleVerifyChain}
            className="inline-flex items-center gap-1.5 rounded bg-[#0b6e82] px-3.5 py-2 text-[12px] font-medium text-white hover:bg-[#085869]"
          >
            <ShieldCheck className="h-4 w-4" />
            Verify Hash Chain Integrity
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded border border-[#b4c2d1] bg-white px-3.5 py-2 text-[12px] font-medium text-[#102033] hover:bg-[#eef2f6]"
          >
            <Download className="h-4 w-4" />
            Export Audit JSON
          </button>
        </div>
      </div>

      {/* Zero-Trust Security Posture Telemetry Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#d6dfe8] bg-white p-3.5 text-[12px]">
          <p className="text-[11px] font-medium text-[#5d7087]">Authentication & Lockout</p>
          <p className="mt-1 font-semibold text-[#166534]">PBKDF2 + 6-Digit MFA Active</p>
          <p className="mt-0.5 text-[11px] text-[#5d7087]">3-strike 15m lockout · 5m idle lock</p>
        </div>
        <div className="rounded-lg border border-[#d6dfe8] bg-white p-3.5 text-[12px]">
          <p className="text-[11px] font-medium text-[#5d7087]">Open Security Alerts</p>
          <p className={`mt-1 text-[18px] font-semibold ${openAlerts.length > 0 ? 'text-[#991b1b]' : 'text-[#166534]'}`}>
            {openAlerts.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#5d7087]">Real-time anomaly monitor armed</p>
        </div>
        <div className="rounded-lg border border-[#d6dfe8] bg-white p-3.5 text-[12px]">
          <p className="text-[11px] font-medium text-[#5d7087]">Active Break-Glass Grants</p>
          <p className="mt-1 text-[18px] font-semibold text-[#102033]">
            {breakGlassGrants.filter((g) => g.expiresAtMs > Date.now()).length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#5d7087]">15-min emergency elevation tracker</p>
        </div>
        <div className="rounded-lg border border-[#d6dfe8] bg-white p-3.5 text-[12px]">
          <p className="text-[11px] font-medium text-[#5d7087]">Audit Chain Events</p>
          <p className="mt-1 text-[18px] font-semibold text-[#102033]">{auditEvents.length}</p>
          <p className="mt-0.5 text-[11px] text-[#5d7087]">Sequential GPS-attributed chain</p>
        </div>
      </div>

      {chainResult && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-md border px-4 py-3 text-[13px] font-medium ${
            chainResult.intact
              ? 'border-[#abefc6] bg-[#ecfdf3] text-[#166534]'
              : 'border-[#f5b8b8] bg-[#fef2f2] text-[#991b1b]'
          }`}
        >
          {chainResult.intact ? (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              CRYPTOGRAPHIC CHAIN INTACT: Verified all {chainResult.checkedCount} sequential audit events from Genesis block with zero tampering.
            </>
          ) : (
            <>
              <ShieldAlert className="h-4 w-4 shrink-0" />
              INTEGRITY FAILURE: Chain mismatch detected at sequence #{chainResult.brokenAtSequence}.
            </>
          )}
        </div>
      )}

      {/* Real-Time Suspicious Activity & Security Alerts */}
      <Card
        title={`Suspicious Activity & Security Alerts (${openAlerts.length} Open / ${suspiciousAlerts.length} Total)`}
        subtitle="Automatically flags brute-force lockouts, rapid PII unmasking, repeated policy denials, tamper mismatches, and blocked uploads."
      >
        {suspiciousAlerts.length === 0 ? (
          <p className="text-[12px] text-[#5d7087]">
            No suspicious activity alerts triggered in this session. Anomaly monitoring is active.
          </p>
        ) : (
          <div className="space-y-3">
            {suspiciousAlerts.map((al) => (
              <div
                key={al.id}
                className={`rounded-md border p-3.5 text-[12px] ${
                  al.status === 'Resolved'
                    ? 'border-[#d6dfe8] bg-[#f8fafc]'
                    : al.severity === 'Critical'
                    ? 'border-[#f5b8b8] bg-[#fef2f2]'
                    : 'border-[#f5d08a] bg-[#fef9eb]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#102033]">{al.alertRef}</span>
                    <StatusChip label={al.severity} tone={al.severity === 'Critical' ? 'danger' : 'warning'} />
                    <StatusChip label={al.action} tone="neutral" />
                    <StatusChip label={al.status} tone={al.status === 'Resolved' ? 'success' : 'danger'} />
                  </div>
                  <span className="font-mono text-[11px] text-[#5d7087]">
                    {al.timestamp.slice(0, 19).replace('T', ' ')}Z
                  </span>
                </div>
                <p className="mt-1.5 font-medium text-[#102033]">{al.summary}</p>
                <p className="mt-1 text-[11px] text-[#43556a]">
                  Actor: <strong>{al.actorName}</strong> ({al.actorRole}) · Record:{' '}
                  <span className="font-mono">{al.recordRef}</span> · GPS:{' '}
                  <span className="font-mono">{al.gpsLabel}</span> · Device: {al.deviceSummary}
                </p>

                {al.status === 'Open' && canResolveAlerts && (
                  <div className="mt-2.5 flex flex-col gap-2 border-t border-black/10 pt-2.5 sm:flex-row">
                    <input
                      type="text"
                      value={resolutionNotes[al.id] ?? ''}
                      onChange={(e) => setResolutionNotes((prev) => ({ ...prev, [al.id]: e.target.value }))}
                      placeholder="Document compliance review & resolution note (min 8 chars)…"
                      className="flex-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1 text-[12px]"
                    />
                    <button
                      type="button"
                      disabled={(resolutionNotes[al.id] ?? '').trim().length < 8}
                      onClick={() => resolveAlert(al.id, resolutionNotes[al.id].trim())}
                      className="rounded bg-[#0b6e82] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#085869] disabled:opacity-50"
                    >
                      Mark Reviewed & Resolved
                    </button>
                  </div>
                )}
                {al.status === 'Resolved' && (
                  <p className="mt-1.5 text-[11px] text-[#166534]">
                    Resolved by {al.resolvedBy}: {al.resolutionNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Rule-24 Compliant Audit Stream DataTable */}
      <Card
        title={`Append-Only Audit Stream (${filteredEvents.length} events)`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter actor, GPS, record…"
              className="rounded border border-[#b0bfd0] px-2.5 py-1 text-[12px]"
            />
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="rounded border border-[#b0bfd0] bg-white px-2.5 py-1 text-[12px]"
            >
              <option value="ALL">All Risk Levels</option>
              <option value="Critical">Critical</option>
              <option value="Suspicious">Suspicious</option>
              <option value="Elevated">Elevated</option>
              <option value="Normal">Normal</option>
            </select>
            <SearchableSelect
              value={actionFilter}
              onChange={setActionFilter}
              emptyOption={{ value: 'ALL', label: 'All Actions' }}
              options={[
                { value: 'LOGIN_SUCCESS', label: 'LOGIN_SUCCESS' },
                { value: 'LOGIN_FAILED', label: 'LOGIN_FAILED' },
                { value: 'MFA_FAILED', label: 'MFA_FAILED' },
                { value: 'LOGIN_LOCKED_OUT', label: 'LOGIN_LOCKED_OUT' },
                { value: 'SESSION_LOCKED', label: 'SESSION_LOCKED' },
                { value: 'BREAK_GLASS_INVOKED', label: 'BREAK_GLASS_INVOKED' },
                { value: 'SEARCH_EXECUTED', label: 'SEARCH_EXECUTED' },
                { value: 'SENSITIVE_FIELD_REVEALED', label: 'SENSITIVE_FIELD_REVEALED' },
                { value: 'UPLOAD_BLOCKED', label: 'UPLOAD_BLOCKED' },
                { value: 'EVIDENCE_HASH_VERIFIED', label: 'EVIDENCE_HASH_VERIFIED' },
                { value: 'GSB_REQUEST_TRANSMITTED', label: 'GSB_REQUEST_TRANSMITTED' },
                { value: 'ORG_CONFIG_UPDATED', label: 'ORG_CONFIG_UPDATED' },
              ]}
              searchPlaceholder="Search audit action…"
              className="min-w-[200px]"
            />
          </div>
        }
        noPadding
      >
        <DataTable
          data={filteredEvents}
          columns={auditColumns}
          rowKey={(ev) => ev.id}
          defaultPageSize={10}
          exportFilename="sentinel-audit-stream.csv"
          rowClassName={(ev) =>
            ev.riskLevel === 'Critical'
              ? 'bg-[#fef2f2]/60'
              : ev.riskLevel === 'Suspicious'
              ? 'bg-[#fef9eb]/60'
              : 'hover:bg-[#f8fafc]'
          }
          emptyMessage="No audit events match your current filters."
        />
      </Card>

      {/* Retention Schedules & Active Legal Holds */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="Statutory Retention Schedules" subtitle="Prevents premature disposal; requires compliance approval at expiry.">
          <ul className="divide-y divide-[#e5ecf3] text-[12px]">
            {retentionPolicies.map((pol) => (
              <li key={pol.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#102033]">{pol.name}</span>
                  <StatusChip label={`${pol.retentionYears} Years`} tone="accent" />
                </div>
                <p className="mt-0.5 text-[11px] text-[#5d7087]">
                  Trigger: {pol.reviewTrigger} · Disposal: {pol.disposalMethod}
                </p>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={`Active Legal Holds (${legalHoldCases.length})`} subtitle="Disposal strictly blocked while legal hold is active.">
          <ul className="divide-y divide-[#e5ecf3] text-[12px]">
            {legalHoldCases.map((c) => (
              <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#0b6e82]">{c.caseRef}</span>
                  <StatusChip label="HOLD ACTIVE" tone="danger" />
                </div>
                <p className="mt-0.5 font-medium text-[#102033]">{c.title}</p>
                <p className="mt-0.5 text-[11px] text-[#5d7087]">Reason: {c.legalHoldReason}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
};
