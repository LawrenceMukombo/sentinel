import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FilePlus2,
  FilterX,
  Network,
  PackageCheck,
  SlidersHorizontal,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { evaluateCaseAccess } from '../services/policyEngine';
import { WORKFLOW_STAGES } from '../data/seedData';
import { Card } from '../components/ui/Card';
import { DataTable, type DataTableColumn } from '../components/ui/DataTable';
import { gsbStatusTone, priorityTone, sensitivityTone, StatusChip } from '../components/ui/StatusChip';
import { SentinelMap, type MapMarkerItem } from '../components/gis/SentinelMap';
import {
  OrgAccentRibbon,
  OrganizationEmblem,
} from '../components/branding/OrganizationEmblem';
import { ZAMBIA_DEFAULT_CENTER } from '../services/gisConfig';
import type { CaseRecord } from '../types/sentinel';

type DrilldownFilter =
  | { type: 'ALL'; label: string }
  | { type: 'SLA_RISK'; label: string }
  | { type: 'TEMPLATE'; value: string; label: string }
  | { type: 'STAGE'; value: string; label: string }
  | { type: 'PROVINCE'; value: string; label: string }
  | { type: 'PRIORITY'; value: string; label: string };

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const CommandCentreView: React.FC = () => {
  const {
    orgConfig,
    cases,
    tasks,
    subjects,
    evidence,
    gsbContracts,
    approvals,
    currentUser,
    breakGlassGrants,
    setActiveView,
    setSelectedCaseId,
    decideApproval,
    logAuditEvent,
  } = useSentinel();

  // Live clock to the second
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [drilldown, setDrilldown] = useState<DrilldownFilter>({ type: 'ALL', label: 'All Entitled Cases' });
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const visibleCases = useMemo(
    () => cases.filter((c) => evaluateCaseAccess(currentUser, c, breakGlassGrants).canViewRecord),
    [cases, currentUser, breakGlassGrants]
  );

  const overdueOrRisk = useMemo(
    () => visibleCases.filter((c) => c.slaStatus === 'Overdue' || c.slaStatus === 'At Risk'),
    [visibleCases]
  );

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === 'Pending'),
    [approvals]
  );
  const openTasks = useMemo(() => tasks.filter((t) => t.status !== 'Completed'), [tasks]);

  // Apply active drilldown filter to cases for table & map
  const drilledCases = useMemo(() => {
    switch (drilldown.type) {
      case 'SLA_RISK':
        return overdueOrRisk;
      case 'TEMPLATE':
        return visibleCases.filter((c) => c.template === drilldown.value);
      case 'STAGE':
        return visibleCases.filter((c) => c.stage === drilldown.value);
      case 'PROVINCE':
        return visibleCases.filter((c) => c.region === drilldown.value);
      case 'PRIORITY':
        return visibleCases.filter((c) => c.priority === drilldown.value);
      default:
        return visibleCases;
    }
  }, [visibleCases, overdueOrRisk, drilldown]);

  // Aggregations for manager drilldown charts
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    visibleCases.forEach((c) => map.set(c.template, (map.get(c.template) ?? 0) + 1));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [visibleCases]);

  const byProvince = useMemo(() => {
    const map = new Map<string, number>();
    visibleCases.forEach((c) => map.set(c.region, (map.get(c.region) ?? 0) + 1));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [visibleCases]);

  const byStage = useMemo(
    () =>
      WORKFLOW_STAGES.map((st) => ({
        stage: st,
        count: visibleCases.filter((c) => c.stage === st).length,
      })),
    [visibleCases]
  );

  const byPriority = useMemo(() => {
    const levels = ['Critical', 'High', 'Medium', 'Standard'] as const;
    return levels.map((p) => ({
      priority: p,
      count: visibleCases.filter((c) => c.priority === p).length,
    }));
  }, [visibleCases]);

  const mapMarkers: MapMarkerItem[] = useMemo(
    () =>
      drilledCases
        .filter((c) => {
          const access = evaluateCaseAccess(currentUser, c, breakGlassGrants);
          return access.canViewNarrative && Boolean(c.coordinates);
        })
        .slice(0, 80)
        .map((c) => ({
          id: c.id,
          lat: c.coordinates!.lat,
          lng: c.coordinates!.lng,
          label: `${c.caseRef} — ${c.title}`,
          subtitle: `${c.region} · ${c.stage} · ${c.priority}`,
          color:
            c.priority === 'Critical'
              ? '#991b1b'
              : c.priority === 'High'
              ? '#b45309'
              : c.priority === 'Medium'
              ? '#147a3d'
              : '#0b1f3a',
          onSelect: () => {
            setSelectedCaseId(c.id);
            setActiveView('case-workspace');
          },
        })),
    [drilledCases, currentUser, breakGlassGrants, setSelectedCaseId, setActiveView]
  );

  const canDecideApprovals =
    currentUser.role === 'case_supervisor' || currentUser.role === 'privacy_compliance';

  const handleDecision = (
    approvalId: string,
    decision: 'Approved' | 'Rejected' | 'Revision Requested'
  ) => {
    const reason = (decisionNotes[approvalId] || '').trim();
    if (reason.length < 8) {
      setDecisionError('A documented decision rationale (at least 8 characters) is required before signing.');
      return;
    }
    setDecisionError(null);
    decideApproval(approvalId, decision, reason);
  };

  const openCase = (caseId: string) => {
    setSelectedCaseId(caseId);
    setActiveView('case-workspace');
  };

  const formattedDate = now.toLocaleDateString(orgConfig.locale.dateLocale || 'en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const caseColumns: DataTableColumn<CaseRecord>[] = [
    {
      key: 'caseRef',
      header: 'Case Ref',
      sortValue: (c) => c.caseRef,
      render: (c) => (
        <span className="font-mono text-[12px] font-semibold text-[#147a3d]">{c.caseRef}</span>
      ),
    },
    {
      key: 'title',
      header: 'Matter & Province',
      sortValue: (c) => c.title,
      render: (c) => {
        const access = evaluateCaseAccess(currentUser, c, breakGlassGrants);
        return (
          <div>
            <p className="font-medium text-[#0f1f33]">
              {access.canViewNarrative ? c.title : '[Redacted — Insufficient Clearance]'}
            </p>
            <p className="text-[11px] text-[#5a6d84]">
              {c.region} · {c.unit} · {c.ownerName}
            </p>
          </div>
        );
      },
    },
    {
      key: 'template',
      header: 'Category',
      sortValue: (c) => c.template,
      render: (c) => <span className="text-[12px] text-[#3e5066]">{c.template}</span>,
    },
    {
      key: 'stage',
      header: 'Stage',
      sortValue: (c) => c.stage,
      render: (c) => <StatusChip label={c.stage} tone="neutral" />,
    },
    {
      key: 'priority',
      header: 'Priority',
      sortValue: (c) => c.priority,
      render: (c) => <StatusChip label={c.priority} tone={priorityTone(c.priority)} />,
    },
    {
      key: 'sensitivity',
      header: 'Sensitivity',
      sortValue: (c) => c.sensitivity,
      render: (c) => <StatusChip label={c.sensitivity} tone={sensitivityTone(c.sensitivity)} />,
    },
    {
      key: 'sla',
      header: 'SLA',
      sortValue: (c) => c.slaStatus,
      render: (c) => (
        <StatusChip
          label={c.slaStatus}
          tone={
            c.slaStatus === 'Overdue' ? 'danger' : c.slaStatus === 'At Risk' ? 'warning' : 'success'
          }
        />
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (c) => (
        <button
          type="button"
          onClick={() => openCase(c.id)}
          className="rounded border border-[#b0bfd0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0f1f33] hover:border-[#147a3d] hover:text-[#147a3d]"
        >
          Open
        </button>
      ),
    },
  ];

  const maxCatCount = Math.max(1, ...byCategory.map(([, n]) => n));
  const maxProvCount = Math.max(1, ...byProvince.map(([, n]) => n));
  const maxStageCount = Math.max(1, ...byStage.map((s) => s.count));

  return (
    <div className="space-y-6">
      {/* Clean, Configurable Organization Welcome Banner with Single Official Logo & Live Clock */}
      <section
        className="overflow-hidden rounded-xl border border-[#b0bfd0] text-white shadow-sm"
        style={{ backgroundColor: orgConfig.theme.primaryBg }}
      >
        <OrgAccentRibbon colors={orgConfig.theme.ribbonColors} className="h-1.5 w-full" />
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-4">
            <OrganizationEmblem config={orgConfig} size="lg" />
            <div>
              <p
                className="text-[11px] font-semibold uppercase tracking-widest"
                style={{ color: orgConfig.theme.highlightColor }}
              >
                {orgConfig.countryName} · {orgConfig.organizationName} · {orgConfig.platformTitle}
              </p>
              <h1 className="mt-0.5 text-[19px] font-semibold tracking-tight text-white">
                {getGreeting(now.getHours())}, {currentUser.name}
              </h1>
              <p className="mt-0.5 text-[12px] text-[#bfd0e3]">
                {currentUser.roleLabel} · {currentUser.unit} ({currentUser.region}) · Clearance:{' '}
                <span className="font-semibold uppercase text-[#9bd6b2]">{currentUser.clearance}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end">
            <div className="rounded-lg border border-white/15 bg-white/8 px-3.5 py-2 text-right">
              <p className="text-[11px] font-medium text-[#bfd0e3]">{formattedDate}</p>
              <p className="font-mono text-[20px] font-bold tracking-wider text-[#fdf7e3]">
                {formattedTime}{' '}
                <span className="text-[11px] font-normal text-[#9bd6b2]">
                  {orgConfig.locale.timezoneLabel}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveView('new-report')}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: orgConfig.theme.accentColor }}
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                New Incident Report
              </button>
              <button
                type="button"
                onClick={() => setActiveView('gsb-gateway')}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-white/20"
              >
                <Network className="h-3.5 w-3.5" style={{ color: orgConfig.theme.highlightColor }} />
                {orgConfig.interoperability.serviceBusShort} Gateway
              </button>
              <button
                type="button"
                onClick={() => setActiveView('org-config')}
                title="Customize country, agency logo, identifiers, and locale settings"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/5 px-2.5 py-1.5 text-[12px] font-medium text-[#d5e1ee] hover:bg-white/15 hover:text-white"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Configure
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Clickable, Drillable Executive KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <button
          type="button"
          onClick={() => setDrilldown({ type: 'ALL', label: 'All Entitled Cases' })}
          className={`rounded-lg border bg-white p-4 text-left transition-all cursor-pointer ${
            drilldown.type === 'ALL'
              ? 'border-[#147a3d] ring-2 ring-[#147a3d]/25'
              : 'border-[#d5dde7] hover:border-[#147a3d]'
          }`}
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-[#5a6d84]">
            <span>Entitled Active Cases</span>
            <ShieldCheck className="h-4 w-4 text-[#147a3d]" />
          </div>
          <p className="mt-2 text-[26px] font-bold text-[#0f1f33]">{visibleCases.length}</p>
          <p className="mt-1 text-[11px] text-[#147a3d] font-medium">Click to view all cases →</p>
        </button>

        <button
          type="button"
          onClick={() => setDrilldown({ type: 'SLA_RISK', label: 'SLA At Risk & Overdue Cases' })}
          className={`rounded-lg border bg-white p-4 text-left transition-all cursor-pointer ${
            drilldown.type === 'SLA_RISK'
              ? 'border-[#c59300] ring-2 ring-[#c59300]/30'
              : 'border-[#d5dde7] hover:border-[#c59300]'
          }`}
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-[#5a6d84]">
            <span>SLA At Risk / Overdue</span>
            <Clock className="h-4 w-4 text-[#92400e]" />
          </div>
          <p className="mt-2 text-[26px] font-bold text-[#92400e]">{overdueOrRisk.length}</p>
          <p className="mt-1 text-[11px] text-[#5a6d84]">{openTasks.length} open tasks · Click to drill down →</p>
        </button>

        <button
          type="button"
          onClick={() => {
            document.getElementById('approval-queue-section')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="rounded-lg border border-[#d5dde7] bg-white p-4 text-left transition-all cursor-pointer hover:border-[#0b1f3a]"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-[#5a6d84]">
            <span>Pending Approvals</span>
            <AlertTriangle className="h-4 w-4 text-[#c59300]" />
          </div>
          <p className="mt-2 text-[26px] font-bold text-[#0f1f33]">{pendingApprovals.length}</p>
          <p className="mt-1 text-[11px] text-[#5a6d84]">Click to jump to inbox ↓</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('evidence')}
          className="rounded-lg border border-[#d5dde7] bg-white p-4 text-left transition-all cursor-pointer hover:border-[#147a3d]"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-[#5a6d84]">
            <span>Evidence Vault Items</span>
            <PackageCheck className="h-4 w-4 text-[#147a3d]" />
          </div>
          <p className="mt-2 text-[26px] font-bold text-[#0f1f33]">{evidence.length}</p>
          <p className="mt-1 text-[11px] text-[#147a3d] font-medium">Open Custody Vault →</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('subjects')}
          className="rounded-lg border border-[#d5dde7] bg-white p-4 text-left transition-all cursor-pointer hover:border-[#0b1f3a]"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-[#5a6d84]">
            <span>Subjects & Suspects</span>
            <Users className="h-4 w-4 text-[#0b1f3a]" />
          </div>
          <p className="mt-2 text-[26px] font-bold text-[#0f1f33]">{subjects.length}</p>
          <p className="mt-1 text-[11px] text-[#0b1f3a] font-medium">Open Subject Registry →</p>
        </button>
      </div>

      {/* Active Drilldown Filter Banner */}
      {drilldown.type !== 'ALL' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#9bd6b2] bg-[#e9f6ee] px-4 py-2 text-[12px] text-[#0f6130]">
          <span className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
            <strong>Active Manager Drilldown:</strong> {drilldown.label} ({drilledCases.length} matching case
            {drilledCases.length === 1 ? '' : 's'} shown on map & table below)
          </span>
          <button
            type="button"
            onClick={() => setDrilldown({ type: 'ALL', label: 'All Entitled Cases' })}
            className="inline-flex items-center gap-1 rounded border border-[#147a3d] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#147a3d] hover:bg-[#e9f6ee]"
          >
            <FilterX className="h-3.5 w-3.5" /> Clear Drilldown
          </button>
        </div>
      )}

      {/* Manager Drilldown Analytics Charts & Interactive Spatial Map */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Chart 1: Cases by Crime Category */}
        <Card
          title="Cases by Crime Category"
          subtitle="Click any bar to drill down into those cases"
        >
          <div className="space-y-2.5">
            {byCategory.map(([cat, count]) => {
              const pct = Math.round((count / maxCatCount) * 100);
              const active = drilldown.type === 'TEMPLATE' && drilldown.value === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setDrilldown(
                      active
                        ? { type: 'ALL', label: 'All Entitled Cases' }
                        : { type: 'TEMPLATE', value: cat, label: `Category: ${cat}` }
                    )
                  }
                  className={`block w-full rounded p-1.5 text-left transition-colors ${
                    active ? 'bg-[#e9f6ee] ring-1 ring-[#147a3d]' : 'hover:bg-[#f8fafc]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[#0f1f33]">{cat}</span>
                    <span className="font-mono font-semibold text-[#147a3d]">{count}</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#edf1f6]">
                    <div
                      className={`h-full rounded-full ${active ? 'bg-[#c59300]' : 'bg-[#147a3d]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Chart 2: Provincial Caseload Distribution (All 10 Provinces) */}
        <Card
          title="National Caseload by Province"
          subtitle="Click any province to drill down & filter map"
        >
          <div className="space-y-2">
            {byProvince.map(([prov, count]) => {
              const pct = Math.round((count / maxProvCount) * 100);
              const active = drilldown.type === 'PROVINCE' && drilldown.value === prov;
              return (
                <button
                  key={prov}
                  type="button"
                  onClick={() =>
                    setDrilldown(
                      active
                        ? { type: 'ALL', label: 'All Entitled Cases' }
                        : { type: 'PROVINCE', value: prov, label: `Province: ${prov}` }
                    )
                  }
                  className={`block w-full rounded px-1.5 py-1 text-left transition-colors ${
                    active ? 'bg-[#fdf7e3] ring-1 ring-[#c59300]' : 'hover:bg-[#f8fafc]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[#0f1f33]">{prov}</span>
                    <span className="font-mono font-semibold text-[#0b1f3a]">{count}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#edf1f6]">
                    <div
                      className={`h-full rounded-full ${active ? 'bg-[#c59300]' : 'bg-[#0b1f3a]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Chart 3: Workflow Pipeline & Priority Breakdown */}
        <Card
          title="Workflow Stage & Priority Breakdown"
          subtitle="Click any stage or priority chip to drill down"
        >
          <div className="mb-3 flex flex-wrap gap-1.5">
            {byPriority.map((p) => {
              const active = drilldown.type === 'PRIORITY' && drilldown.value === p.priority;
              return (
                <button
                  key={p.priority}
                  type="button"
                  onClick={() =>
                    setDrilldown(
                      active
                        ? { type: 'ALL', label: 'All Entitled Cases' }
                        : { type: 'PRIORITY', value: p.priority, label: `Priority: ${p.priority}` }
                    )
                  }
                  className={`rounded border px-2 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[#0b1f3a] bg-[#0b1f3a] text-white'
                      : 'border-[#d5dde7] bg-[#f8fafc] text-[#0f1f33] hover:border-[#147a3d]'
                  }`}
                >
                  {p.priority}: {p.count}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-[#e5ecf3] pt-2.5">
            {byStage.map((s) => {
              const pct = Math.round((s.count / maxStageCount) * 100);
              const active = drilldown.type === 'STAGE' && drilldown.value === s.stage;
              return (
                <button
                  key={s.stage}
                  type="button"
                  onClick={() =>
                    setDrilldown(
                      active
                        ? { type: 'ALL', label: 'All Entitled Cases' }
                        : { type: 'STAGE', value: s.stage, label: `Stage: ${s.stage}` }
                    )
                  }
                  className={`block w-full rounded px-1.5 py-1 text-left transition-colors ${
                    active ? 'bg-[#e9f6ee] ring-1 ring-[#147a3d]' : 'hover:bg-[#f8fafc]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate font-medium text-[#0f1f33]">{s.stage}</span>
                    <span className="font-mono font-semibold text-[#147a3d]">{s.count}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#edf1f6]">
                    <div
                      className="h-full rounded-full bg-[#147a3d]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Command Centre Interactive Operational Map + GSB Health */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card
          title={`National Spatial Operations Map (${mapMarkers.length} Plotted Incidents)`}
          subtitle={`Synced with active drilldown: ${drilldown.label}. Click any pin to open its Case Workspace.`}
          className="xl:col-span-2"
          action={
            <button
              type="button"
              onClick={() => setActiveView('gis-map')}
              className="text-[12px] font-medium text-[#147a3d] hover:underline"
            >
              Full GIS View →
            </button>
          }
        >
          <SentinelMap
            markers={mapMarkers}
            center={ZAMBIA_DEFAULT_CENTER}
            zoom={6}
            heightClass="h-[340px]"
            defaultBasemap="carto-voyager"
            selectedProvince={drilldown.type === 'PROVINCE' ? drilldown.value : undefined}
          />
        </Card>

        <Card
          title="Government Service Bus (GSB) Health"
          subtitle="Sandbox contract statuses"
          action={
            <button
              type="button"
              onClick={() => setActiveView('gsb-gateway')}
              className="text-[12px] font-medium text-[#147a3d] hover:underline"
            >
              Manage
            </button>
          }
        >
          <ul className="divide-y divide-[#e5ecf3]">
            {gsbContracts.map((svc) => (
              <li key={svc.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-medium text-[#0f1f33]">{svc.domain}</p>
                  <p className="font-mono text-[10px] text-[#5a6d84]">{svc.contractCode}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {svc.healthLatencyMs !== null && (
                    <span className="font-mono text-[11px] text-[#5a6d84]">{svc.healthLatencyMs}ms</span>
                  )}
                  <StatusChip label={svc.status} tone={gsbStatusTone(svc.status)} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Rule-24 Compliant Drilldown Case Queue Table */}
      <Card
        title={`Operational Case Queue — ${drilldown.label}`}
        subtitle="Rule-24 compliant table with search, column sorting, pagination, and audited CSV export."
        noPadding
        action={
          <button
            type="button"
            onClick={() => setActiveView('case-registry')}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#147a3d] hover:underline"
          >
            Full Registry <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
      >
        <DataTable
          data={drilledCases}
          columns={caseColumns}
          rowKey={(c) => c.id}
          defaultPageSize={10}
          exportFilename="sentinel-command-centre-cases.csv"
          onExportCsv={(count) =>
            logAuditEvent({
              action: 'AUDIT_EXPORTED',
              recordType: 'Case',
              recordRef: `CSV(${count} rows)`,
              purpose: `Command Centre drilldown CSV export (${drilldown.label})`,
              outcome: 'Completed',
              details: `Exported ${count} entitled cases to CSV.`,
            })
          }
          searchPlaceholder="Filter drilled cases by ref, title, province, owner…"
          searchFilter={(c, q) =>
            `${c.caseRef} ${c.title} ${c.region} ${c.unit} ${c.ownerName} ${c.template} ${c.stage}`
              .toLowerCase()
              .includes(q)
          }
          emptyMessage="No entitled cases match the current drilldown filter."
        />
      </Card>

      {/* Supervisory & Compliance Approval Queue */}
      <div id="approval-queue-section">
        <Card
          title={`Supervisory & Compliance Approval Queue (${pendingApprovals.length} Pending)`}
          subtitle="Every approval displays its explicit purpose context and records a signed decision in the GPS audit log."
        >
          {decisionError && (
            <div className="mb-3 rounded border border-[#f5b8b8] bg-[#fef2f2] px-3 py-2 text-[12px] text-[#991b1b]">
              {decisionError}
            </div>
          )}

          {pendingApprovals.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#d5dde7] p-6 text-center text-[13px] text-[#5a6d84]">
              No pending approvals in the queue. All current requests have been actioned.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingApprovals.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="rounded-md border border-[#d5dde7] bg-[#f8fafc] p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#147a3d]">
                      {item.approvalRef}
                    </span>
                    <StatusChip label={item.type} tone="accent" />
                    <StatusChip label={item.caseRef} tone="neutral" />
                  </div>
                  <h3 className="mt-1.5 text-[13px] font-semibold text-[#0f1f33]">{item.title}</h3>
                  <p className="mt-1 text-[12px] text-[#3e5066]">
                    <strong>Purpose & Authority Context:</strong> {item.purposeContext}
                  </p>
                  <p className="mt-1 text-[11px] text-[#5a6d84]">
                    Requested by {item.requestedBy} · Required approver: {item.requiredRole}
                  </p>

                  {canDecideApprovals && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-[#e5ecf3] pt-3 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={decisionNotes[item.id] ?? ''}
                        onChange={(e) =>
                          setDecisionNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Enter signed supervisory rationale (mandatory)…"
                        className="flex-1 rounded border border-[#b0bfd0] bg-white px-2.5 py-1.5 text-[12px]"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDecision(item.id, 'Approved')}
                          className="inline-flex items-center gap-1 rounded bg-[#147a3d] px-2.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#0f6130]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(item.id, 'Revision Requested')}
                          className="rounded border border-[#b0bfd0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#0f1f33] hover:bg-[#edf1f6]"
                        >
                          Revise
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(item.id, 'Rejected')}
                          className="inline-flex items-center gap-1 rounded border border-[#f5b8b8] bg-[#fef2f2] px-2.5 py-1.5 text-[12px] font-medium text-[#991b1b] hover:bg-[#fee2e2]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
