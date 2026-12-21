import React, { useMemo, useState } from 'react';
import { Lock, Search, ShieldCheck } from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { evaluateCaseAccess } from '../services/policyEngine';
import { Card } from '../components/ui/Card';
import { DataTable, type DataTableColumn } from '../components/ui/DataTable';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { priorityTone, sensitivityTone, StatusChip } from '../components/ui/StatusChip';
import { WORKFLOW_STAGES } from '../data/seedData';
import type { CaseRecord } from '../types/sentinel';

export const CaseRegistryView: React.FC = () => {
  const { cases, currentUser, breakGlassGrants, logAuditEvent, setSelectedCaseId, setActiveView } = useSentinel();

  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [sensitivityFilter, setSensitivityFilter] = useState('ALL');
  const [provinceFilter, setProvinceFilter] = useState('ALL');
  const [lastAuditedSearch, setLastAuditedSearch] = useState<string | null>(null);

  const provinces = useMemo(
    () => Array.from(new Set(cases.map((c) => c.region))).sort(),
    [cases]
  );

  const evaluatedResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cases
      .map((record) => ({
        record,
        access: evaluateCaseAccess(currentUser, record, breakGlassGrants),
      }))
      .filter(({ record, access }) => {
        if (!access.canViewRecord) return false;
        if (stageFilter !== 'ALL' && record.stage !== stageFilter) return false;
        if (sensitivityFilter !== 'ALL' && record.sensitivity !== sensitivityFilter) return false;
        if (provinceFilter !== 'ALL' && record.region !== provinceFilter) return false;
        if (!q) return true;
        const searchableText = access.canViewNarrative
          ? `${record.caseRef} ${record.reportRef} ${record.title} ${record.narrative} ${record.ownerName} ${record.unit} ${record.region} ${record.occurrenceLocation}`.toLowerCase()
          : `${record.caseRef} ${record.unit} ${record.stage}`.toLowerCase();
        return searchableText.includes(q);
      });
  }, [cases, currentUser, breakGlassGrants, query, stageFilter, sensitivityFilter, provinceFilter]);

  const hiddenCount = cases.filter(
    (c) => !evaluateCaseAccess(currentUser, c, breakGlassGrants).canViewRecord
  ).length;

  const handleRunAuditedSearch = (e: React.FormEvent) => {
    e.preventDefault();
    logAuditEvent({
      action: 'SEARCH_EXECUTED',
      recordType: 'Case',
      recordRef: `QUERY(${evaluatedResults.length} hits)`,
      purpose: 'Authorised case registry search',
      outcome: hiddenCount > 0 ? 'Redacted' : 'Allowed',
      details: `Query="${query || '*'}", Stage=${stageFilter}, Sensitivity=${sensitivityFilter}, Province=${provinceFilter}. Returned ${evaluatedResults.length} entitled records.`,
    });
    setLastAuditedSearch(`Search audited (${evaluatedResults.length} entitled results).`);
  };

  const handleOpenCase = (caseId: string, caseRef: string) => {
    logAuditEvent({
      action: 'CASE_VIEWED',
      recordType: 'Case',
      recordRef: caseRef,
      purpose: 'Operational case inspection from registry',
      outcome: 'Allowed',
      details: `Opened ${caseRef} workspace.`,
    });
    setSelectedCaseId(caseId);
    setActiveView('case-workspace');
  };

  const columns: DataTableColumn<{ record: CaseRecord; access: ReturnType<typeof evaluateCaseAccess> }>[] = [
    {
      key: 'caseRef',
      header: 'Case & Report Ref',
      sortValue: (r) => r.record.caseRef,
      csvValue: (r) => r.record.caseRef,
      render: ({ record }) => (
        <div>
          <p className="font-mono text-[12px] font-semibold text-[#147a3d]">{record.caseRef}</p>
          <p className="font-mono text-[10px] text-[#5a6d84]">{record.reportRef}</p>
        </div>
      ),
    },
    {
      key: 'title',
      header: 'Title, Province & Owner',
      sortValue: (r) => (r.access.canViewNarrative ? r.record.title : ''),
      csvValue: (r) => (r.access.canViewNarrative ? r.record.title : '[REDACTED]'),
      render: ({ record, access }) =>
        access.canViewNarrative ? (
          <div>
            <p className="font-medium text-[#0f1f33]">{record.title}</p>
            <p className="text-[11px] text-[#5a6d84]">
              {record.region} · {record.occurrenceLocation} · {record.ownerName}
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-[12px] text-[#92400e]">
            <Lock className="h-3.5 w-3.5" />
            <span>[Title & Narrative Redacted — {access.reason}]</span>
          </div>
        ),
    },
    {
      key: 'template',
      header: 'Category',
      sortValue: (r) => r.record.template,
      render: ({ record }) => <span className="text-[12px] text-[#3e5066]">{record.template}</span>,
    },
    {
      key: 'stage',
      header: 'Stage',
      sortValue: (r) => r.record.stage,
      render: ({ record }) => <StatusChip label={record.stage} tone="neutral" />,
    },
    {
      key: 'priority',
      header: 'Priority',
      sortValue: (r) => r.record.priority,
      render: ({ record }) => <StatusChip label={record.priority} tone={priorityTone(record.priority)} />,
    },
    {
      key: 'sensitivity',
      header: 'Sensitivity',
      sortValue: (r) => r.record.sensitivity,
      render: ({ record }) => <StatusChip label={record.sensitivity} tone={sensitivityTone(record.sensitivity)} />,
    },
    {
      key: 'action',
      header: 'Workspace',
      align: 'right',
      render: ({ record }) => (
        <button
          type="button"
          onClick={() => handleOpenCase(record.id, record.caseRef)}
          className="rounded border border-[#b0bfd0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0f1f33] hover:border-[#147a3d] hover:text-[#147a3d]"
        >
          Open Case
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-[#0f1f33]">
          Case Registry & Permission-Aware Search
        </h1>
        <p className="mt-0.5 text-[13px] text-[#3e5066]">
          Rule-24 compliant national registry strictly scoped by RBAC + ABAC clearance across all 10 Zambian provinces.
        </p>
      </div>

      <Card>
        <form onSubmit={handleRunAuditedSearch} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label htmlFor="reg-search" className="block text-[11px] font-medium text-[#5a6d84]">
              Search Case Ref, Title, Unit, Officer, or Location
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#5a6d84]" />
              <input
                id="reg-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g., SNT-LSK-2026-0142 or Mobile-Money"
                className="w-full rounded border border-[#b0bfd0] py-2 pl-9 pr-3 text-[13px]"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="reg-prov" className="block text-[11px] font-medium text-[#5a6d84]">
              Province
            </label>
            <SearchableSelect
              id="reg-prov"
              value={provinceFilter}
              onChange={setProvinceFilter}
              emptyOption={{ value: 'ALL', label: 'All 10 Provinces' }}
              options={provinces.map((p) => ({ value: p, label: p }))}
              searchPlaceholder="Search province…"
              className="mt-1"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="reg-stage" className="block text-[11px] font-medium text-[#5a6d84]">
              Workflow Stage
            </label>
            <SearchableSelect
              id="reg-stage"
              value={stageFilter}
              onChange={setStageFilter}
              emptyOption={{ value: 'ALL', label: 'All Stages' }}
              options={WORKFLOW_STAGES.map((s) => ({ value: s, label: s }))}
              searchPlaceholder="Search stage…"
              className="mt-1"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="reg-sens" className="block text-[11px] font-medium text-[#5a6d84]">
              Sensitivity
            </label>
            <select
              id="reg-sens"
              value={sensitivityFilter}
              onChange={(e) => setSensitivityFilter(e.target.value)}
              className="mt-1 w-full rounded border border-[#b0bfd0] bg-white px-2.5 py-2 text-[12px]"
            >
              <option value="ALL">All Levels</option>
              <option value="OFFICIAL">OFFICIAL</option>
              <option value="RESTRICTED">RESTRICTED</option>
              <option value="CONFIDENTIAL">CONFIDENTIAL</option>
              <option value="SEALED">SEALED</option>
            </select>
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              className="w-full rounded bg-[#147a3d] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#0f6130]"
            >
              Run Audited Search
            </button>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e5ecf3] pt-2.5 text-[12px] text-[#5a6d84]">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#147a3d]" />
            Showing <strong>{evaluatedResults.length}</strong> entitled record(s).{' '}
            {hiddenCount > 0 && (
              <span className="text-[#92400e]">
                ({hiddenCount} record(s) excluded by {currentUser.roleLabel} policy)
              </span>
            )}
          </span>
          {lastAuditedSearch && <span className="font-mono text-[11px] text-[#147a3d]">{lastAuditedSearch}</span>}
        </div>
      </Card>

      <Card noPadding>
        <DataTable
          data={evaluatedResults}
          columns={columns}
          rowKey={(r) => r.record.id}
          defaultPageSize={25}
          exportFilename="sentinel-case-registry.csv"
          onExportCsv={(count) =>
            logAuditEvent({
              action: 'AUDIT_EXPORTED',
              recordType: 'Case',
              recordRef: `CSV(${count} rows)`,
              purpose: 'Case Registry filtered CSV export',
              outcome: 'Completed',
              details: `Exported ${count} entitled cases from Case Registry.`,
            })
          }
          emptyMessage={
            currentUser.role === 'system_admin'
              ? 'System Administrators are blocked from viewing operational case records by policy.'
              : 'No entitled records match your search criteria.'
          }
        />
      </Card>
    </div>
  );
};
