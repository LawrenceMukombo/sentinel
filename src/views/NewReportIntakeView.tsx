import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, CloudOff, FilePlus2, Save, ShieldAlert } from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { validateOccurrenceDate, validatePhoneNumber } from '../services/dataIntegrity';
import { Card } from '../components/ui/Card';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { StatusChip } from '../components/ui/StatusChip';
import { SentinelMap } from '../components/gis/SentinelMap';
import { ZAMBIA_DEFAULT_CENTER } from '../services/gisConfig';
import type { CasePriority, CaseRecord, CaseTemplateType, SensitivityLabel } from '../types/sentinel';

const SAFEGUARDING_OPTIONS = [
  'Minor / Child Under 18',
  'Immediate Welfare Risk',
  'Domestic / Gender-Based Violence',
  'Financial Vulnerability - Elderly Victim',
  'Witness Intimidation Risk',
  'Restricted Identity Compartment',
];

const TEMPLATES: CaseTemplateType[] = [
  'General Crime',
  'Cybercrime',
  'Financial Crime',
  'Missing Person',
  'Safeguarding (Child / Vulnerable)',
  'Major Crime',
  'Intelligence Referral',
];

const REPORTING_SOURCES: CaseRecord['reportingSource'][] = [
  'Walk-in',
  'Emergency Call',
  'Referral',
  'Partner Alert',
  'Field Mobile',
];

const PRIORITY_OPTIONS: { value: CasePriority; label: string; activeClass: string }[] = [
  { value: 'Standard', label: 'Standard', activeClass: 'border-[#475569] bg-[#f1f5f9] text-[#0f172a]' },
  { value: 'Medium', label: 'Medium', activeClass: 'border-[#0b6e82] bg-[#e6f4f7] text-[#085869]' },
  { value: 'High', label: 'High', activeClass: 'border-[#d97706] bg-[#fef9eb] text-[#92400e]' },
  { value: 'Critical', label: 'Critical', activeClass: 'border-[#dc2626] bg-[#fef2f2] text-[#991b1b]' },
];

const SENSITIVITY_OPTIONS: SensitivityLabel[] = ['OFFICIAL', 'RESTRICTED', 'CONFIDENTIAL', 'SEALED'];

export const NewReportIntakeView: React.FC = () => {
  const {
    orgConfig,
    cases,
    isOnline,
    offlineDrafts,
    saveOfflineDraft,
    submitNewReport,
    setSelectedCaseId,
    setActiveView,
  } = useSentinel();

  const [title, setTitle] = useState('');
  const [narrative, setNarrative] = useState('');
  const [reportingSource, setReportingSource] = useState<CaseRecord['reportingSource']>('Walk-in');
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [occurrenceDate, setOccurrenceDate] = useState('2026-12-17');
  const [occurrenceLocation, setOccurrenceLocation] = useState('');
  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lng: number } | null>({
    lat: ZAMBIA_DEFAULT_CENTER[0],
    lng: ZAMBIA_DEFAULT_CENTER[1],
  });
  const [offenceCategory, setOffenceCategory] = useState<CaseTemplateType>('General Crime');
  const [prioritySuggestion, setPrioritySuggestion] = useState<CasePriority>('Medium');
  const [sensitivity, setSensitivity] = useState<SensitivityLabel>('OFFICIAL');
  const [safeguardingFlags, setSafeguardingFlags] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; message: string } | null>(null);

  const dateCheck = useMemo(() => validateOccurrenceDate(occurrenceDate), [occurrenceDate]);
  const contactCheck = useMemo(
    () => validatePhoneNumber(reporterContact, orgConfig.identifiers.phoneDialCode),
    [reporterContact, orgConfig.identifiers.phoneDialCode]
  );

  // Automatic non-destructive duplicate detection
  const possibleDuplicates = useMemo(() => {
    const query = `${title} ${occurrenceLocation}`.trim().toLowerCase();
    if (query.length < 4) return [];
    const tokens = query.split(/\s+/).filter((t) => t.length >= 4);
    if (tokens.length === 0) return [];
    return cases.filter((c) => {
      const hay = `${c.title} ${c.occurrenceLocation} ${c.narrative}`.toLowerCase();
      return tokens.some((tok) => hay.includes(tok));
    });
  }, [title, occurrenceLocation, cases]);

  const toggleFlag = (flag: string) => {
    setSafeguardingFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]
    );
  };

  const resetForm = () => {
    setTitle('');
    setNarrative('');
    setReporterName('');
    setReporterContact('');
    setOccurrenceLocation('');
    setSafeguardingFlags([]);
  };

  const handleSaveDraft = (queueForSync = false) => {
    if (!title.trim()) {
      setFeedback({ type: 'error', message: 'Enter at least a report title before saving a draft.' });
      return;
    }
    const reportRef = `RPT-LSK-2026-0${930 + offlineDrafts.length}`;
    saveOfflineDraft({
      reportRef,
      title: title.trim(),
      narrative: narrative.trim(),
      reportingSource,
      reporterName: reporterName.trim(),
      reporterContact: reporterContact.trim(),
      occurrenceDate,
      occurrenceLocation: occurrenceLocation.trim(),
      coordinates: pinnedCoords
        ? { lat: pinnedCoords.lat, lng: pinnedCoords.lng, accuracyLabel: 'Officer Map Pin' }
        : undefined,
      offenceCategory,
      prioritySuggestion,
      sensitivity,
      safeguardingFlags,
      attachments: [],
      status: queueForSync ? 'Queued for Sync' : 'Draft (Offline)',
    });
    setFeedback({
      type: 'warning',
      message: queueForSync
        ? `Offline Mode: Report ${reportRef} safely queued locally. It will sync to Triage when connectivity is restored.`
        : `Draft ${reportRef} saved locally without overwriting any existing records.`,
    });
    if (queueForSync) resetForm();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateCheck.valid) {
      setFeedback({ type: 'error', message: dateCheck.error || 'Invalid occurrence date.' });
      return;
    }
    if (contactCheck.status === 'error') {
      setFeedback({ type: 'error', message: contactCheck.message || 'Invalid reporter contact number.' });
      return;
    }
    if (title.trim().length < 6 || narrative.trim().length < 20 || !occurrenceLocation.trim()) {
      setFeedback({
        type: 'error',
        message: 'Complete title (min 6 chars), occurrence location, and initial narrative (min 20 chars).',
      });
      return;
    }

    if (!isOnline) {
      handleSaveDraft(true);
      return;
    }

    const reportRef = `RPT-LSK-2026-0${940 + cases.length}`;
    const created = submitNewReport({
      reportRef,
      title: title.trim(),
      narrative: narrative.trim(),
      reportingSource,
      reporterName: reporterName.trim(),
      reporterContact: reporterContact.trim(),
      occurrenceDate,
      occurrenceLocation: occurrenceLocation.trim(),
      coordinates: pinnedCoords
        ? { lat: pinnedCoords.lat, lng: pinnedCoords.lng, accuracyLabel: 'Officer Map Pin' }
        : undefined,
      offenceCategory,
      prioritySuggestion,
      sensitivity,
      safeguardingFlags,
      attachments: [],
    });

    setFeedback({
      type: 'success',
      message: `Report ${reportRef} submitted for supervisory triage as ${created.caseRef}. Immutable audit event recorded.`,
    });
    resetForm();
    setSelectedCaseId(created.id);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-[#102033]">
          New Incident Report & Guided Intake
        </h1>
        <p className="mt-0.5 text-[13px] text-[#43556a]">
          Capture an authoritative, immutable first account with safeguarding indicators, duplicate check, and offline-first draft resilience.
        </p>
      </div>

      {!isOnline && (
        <div className="flex items-start gap-2.5 rounded-md border border-[#f5d08a] bg-[#fef9eb] p-3.5 text-[12px] text-[#92400e]">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Offline Field Capture Active:</strong> Submitting this form will store the report in the durable
            local sync queue. No data will be lost; click <em>Sync Drafts</em> in the top bar once connectivity returns.
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-2 rounded-md border px-4 py-3 text-[13px] ${
            feedback.type === 'success'
              ? 'border-[#abefc6] bg-[#ecfdf3] text-[#166534]'
              : feedback.type === 'warning'
              ? 'border-[#f5d08a] bg-[#fef9eb] text-[#92400e]'
              : 'border-[#f5b8b8] bg-[#fef2f2] text-[#991b1b]'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {feedback.message}
          </span>
          {feedback.type === 'success' && (
            <button
              type="button"
              onClick={() => setActiveView('case-workspace')}
              className="rounded bg-[#166534] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#14532d]"
            >
              Open Case
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Report Details" subtitle="Original account is preserved verbatim and versioned." className="xl:col-span-2">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label htmlFor="rpt-title" className="block text-[12px] font-medium text-[#102033]">
                  Incident / Report Title *
                </label>
                <input
                  id="rpt-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Unauthorised Mobile-Money Withdrawal at Matero Market"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-3 py-2 text-[13px]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[12px] font-medium text-[#102033]">
                  Reporting Source
                </label>
                <div role="radiogroup" aria-label="Reporting Source" className="mt-1.5 flex flex-wrap gap-1.5">
                  {REPORTING_SOURCES.map((src) => {
                    const active = reportingSource === src;
                    return (
                      <label
                        key={src}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-all ${
                          active
                            ? 'border-[#0b6e82] bg-[#0b6e82] text-white shadow-xs'
                            : 'border-[#c6d3e1] bg-white text-[#43556a] hover:border-[#0b6e82]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="reportingSource"
                          value={src}
                          checked={active}
                          onChange={() => setReportingSource(src)}
                          className="sr-only"
                        />
                        {src}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="rpt-category" className="block text-[12px] font-medium text-[#102033]">
                  Workflow Template / Offence Category
                </label>
                <SearchableSelect
                  id="rpt-category"
                  value={offenceCategory}
                  onChange={(val) => setOffenceCategory(val as CaseTemplateType)}
                  options={TEMPLATES.map((t) => ({ value: t, label: t }))}
                  searchPlaceholder="Search offence category…"
                  size="md"
                  className="mt-1"
                />
              </div>

              <div>
                <label htmlFor="rpt-date" className="block text-[12px] font-medium text-[#102033]">
                  Occurrence Date *
                </label>
                <input
                  id="rpt-date"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  required
                  value={occurrenceDate}
                  onChange={(e) => setOccurrenceDate(e.target.value)}
                  className={`mt-1 w-full rounded border px-3 py-2 text-[13px] ${
                    !dateCheck.valid ? 'border-[#dc2626] bg-[#fef2f2]' : 'border-[#b4c2d1]'
                  }`}
                />
                {!dateCheck.valid && dateCheck.error && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#991b1b]">
                    <AlertCircle className="h-3.5 w-3.5" /> {dateCheck.error}
                  </p>
                )}
                {dateCheck.valid && dateCheck.warning && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#92400e]">
                    <AlertTriangle className="h-3.5 w-3.5" /> {dateCheck.warning}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="rpt-loc" className="block text-[12px] font-medium text-[#102033]">
                  Occurrence Location *
                </label>
                <input
                  id="rpt-loc"
                  type="text"
                  required
                  value={occurrenceLocation}
                  onChange={(e) => setOccurrenceLocation(e.target.value)}
                  placeholder={`Town, ${orgConfig.locale.adminDivisionLabel.toLowerCase()}, or landmark`}
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-3 py-2 text-[13px]"
                />
              </div>

              <div>
                <label htmlFor="rpt-name" className="block text-[12px] font-medium text-[#102033]">
                  Reporter Name
                </label>
                <input
                  id="rpt-name"
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Full name or Anonymous"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-3 py-2 text-[13px]"
                />
              </div>

              <div>
                <label htmlFor="rpt-contact" className="block text-[12px] font-medium text-[#102033]">
                  Reporter Contact ({orgConfig.identifiers.phoneDialCode} · Masked after save)
                </label>
                <input
                  id="rpt-contact"
                  type="tel"
                  value={reporterContact}
                  onChange={(e) => setReporterContact(e.target.value)}
                  placeholder={orgConfig.identifiers.phonePlaceholder}
                  className={`mt-1 w-full rounded border px-3 py-2 font-mono text-[13px] ${
                    contactCheck.status === 'error' ? 'border-[#dc2626] bg-[#fef2f2]' : 'border-[#b4c2d1]'
                  }`}
                />
                {contactCheck.status === 'error' && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#991b1b]">
                    <AlertCircle className="h-3.5 w-3.5" /> {contactCheck.message}
                  </p>
                )}
                {contactCheck.status === 'valid' && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#166534]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {contactCheck.message}
                  </p>
                )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-[12px] font-medium text-[#102033]">
                  Suggested Triage Priority
                </label>
                <div role="radiogroup" aria-label="Suggested Triage Priority" className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PRIORITY_OPTIONS.map((opt) => {
                    const active = prioritySuggestion === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-[12px] font-semibold transition-all ${
                          active
                            ? `${opt.activeClass} ring-1 ring-current/25`
                            : 'border-[#c6d3e1] bg-white text-[#43556a] hover:bg-[#f8fafc]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="prioritySuggestion"
                          value={opt.value}
                          checked={active}
                          onChange={() => setPrioritySuggestion(opt.value)}
                          className="h-3.5 w-3.5 accent-current"
                        />
                        {opt.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[12px] font-medium text-[#102033]">
                  Initial Sensitivity Label
                </label>
                <div role="radiogroup" aria-label="Initial Sensitivity Label" className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SENSITIVITY_OPTIONS.map((sens) => {
                    const active = sensitivity === sens;
                    return (
                      <label
                        key={sens}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-[11px] font-bold tracking-wide transition-all ${
                          active
                            ? 'border-[#0b1f3a] bg-[#0b1f3a] text-white'
                            : 'border-[#c6d3e1] bg-white text-[#43556a] hover:bg-[#f8fafc]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="sensitivity"
                          value={sens}
                          checked={active}
                          onChange={() => setSensitivity(sens)}
                          className="sr-only"
                        />
                        {sens}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Safeguarding Indicators */}
            <fieldset className="rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-3.5">
              <legend className="flex items-center gap-1.5 px-1 text-[12px] font-semibold text-[#102033]">
                <ShieldAlert className="h-4 w-4 text-[#0b6e82]" />
                Safeguarding & Vulnerability Prompts
              </legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SAFEGUARDING_OPTIONS.map((flag) => (
                  <label key={flag} className="flex items-center gap-2 text-[12px] text-[#102033]">
                    <input
                      type="checkbox"
                      checked={safeguardingFlags.includes(flag)}
                      onChange={() => toggleFlag(flag)}
                      className="h-4 w-4 rounded border-[#b4c2d1] text-[#0b6e82]"
                    />
                    {flag}
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Interactive GIS Location Picker */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-[#102033]">Incident Spatial Pin (GIS)</span>
                {pinnedCoords && (
                  <span className="font-mono text-[11px] text-[#0b6e82]">
                    {pinnedCoords.lat.toFixed(5)}, {pinnedCoords.lng.toFixed(5)}
                  </span>
                )}
              </div>
              <SentinelMap
                center={pinnedCoords ? [pinnedCoords.lat, pinnedCoords.lng] : ZAMBIA_DEFAULT_CENTER}
                zoom={12}
                heightClass="h-[220px]"
                defaultBasemap="carto-voyager"
                pickerMode
                onPickCoordinates={(lat, lng) => setPinnedCoords({ lat, lng })}
                markers={
                  pinnedCoords
                    ? [
                        {
                          id: 'intake-pin',
                          lat: pinnedCoords.lat,
                          lng: pinnedCoords.lng,
                          label: occurrenceLocation || 'New Incident Pin',
                          subtitle: 'Click anywhere on map to adjust coordinates',
                          color: '#0b6e82',
                        },
                      ]
                    : []
                }
              />
            </div>

            <div>
              <label htmlFor="rpt-narrative" className="block text-[12px] font-medium text-[#102033]">
                Initial Statement / Narrative *
              </label>
              <textarea
                id="rpt-narrative"
                rows={5}
                required
                value={narrative}
                onChange={(e) => setNarrative(e.target.value)}
                placeholder="Record factual account as presented. Distinguish observed facts from reported assertions."
                className="mt-1 w-full rounded border border-[#b4c2d1] px-3 py-2 text-[13px]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5ecf3] pt-4">
              <button
                type="button"
                onClick={() => handleSaveDraft(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#b4c2d1] bg-white px-3.5 py-2 text-[13px] font-medium text-[#102033] hover:bg-[#eef2f6]"
              >
                <Save className="h-4 w-4" />
                Save Local Draft
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0b6e82] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#085869]"
              >
                <FilePlus2 className="h-4 w-4" />
                {isOnline ? 'Submit for Supervisor Triage' : 'Queue Offline for Sync'}
              </button>
            </div>
          </form>
        </Card>

        {/* Right Column: Duplicate Detection & Local Draft Queue */}
        <div className="space-y-6">
          <Card
            title="Live Duplicate Detection"
            subtitle="Advisory matches only — never overwrites original intake."
          >
            {possibleDuplicates.length === 0 ? (
              <p className="text-[12px] text-[#5d7087]">
                Enter title or location keywords to check for potentially related existing cases.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {possibleDuplicates.map((c) => (
                  <li key={c.id} className="rounded border border-[#f5d08a] bg-[#fef9eb] p-2.5 text-[12px]">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#92400e]">{c.caseRef}</span>
                      <StatusChip label={c.stage} tone="warning" />
                    </div>
                    <p className="mt-1 font-medium text-[#102033]">{c.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#5d7087]">{c.occurrenceLocation}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="Local Drafts & Offline Queue"
            subtitle="Persisted safely in encrypted-capable local storage."
          >
            {offlineDrafts.length === 0 ? (
              <p className="text-[12px] text-[#5d7087]">No locally saved drafts.</p>
            ) : (
              <ul className="space-y-2">
                {offlineDrafts.map((d) => (
                  <li key={d.id} className="rounded border border-[#d6dfe8] bg-[#f8fafc] p-2.5 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#0b6e82]">{d.reportRef}</span>
                      <StatusChip
                        label={d.status}
                        tone={
                          d.status === 'Submitted for Triage'
                            ? 'success'
                            : d.status === 'Queued for Sync'
                            ? 'warning'
                            : 'neutral'
                        }
                      />
                    </div>
                    <p className="mt-1 font-medium text-[#102033]">{d.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#5d7087]">{d.offenceCategory}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
