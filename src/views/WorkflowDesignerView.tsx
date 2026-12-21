import React from 'react';
import { GitBranch, ShieldCheck } from 'lucide-react';
import { WORKFLOW_STAGES } from '../data/seedData';
import { Card } from '../components/ui/Card';
import { DataTable, type DataTableColumn } from '../components/ui/DataTable';
import { StatusChip } from '../components/ui/StatusChip';

interface TemplateConfig {
  name: string;
  slaHours: number;
  mandatoryGates: string[];
  defaultSensitivity: string;
  escalation: string;
}

const TEMPLATE_CONFIGS: TemplateConfig[] = [
  {
    name: 'General Crime',
    slaHours: 72,
    mandatoryGates: ['Triage Sign-Off', 'Supervisory Review', 'Retention Schedule Tag'],
    defaultSensitivity: 'OFFICIAL',
    escalation: 'Unit Supervisor after 48h overdue',
  },
  {
    name: 'Financial Crime',
    slaHours: 48,
    mandatoryGates: ['Triage Sign-Off', 'GSB Dual Approval', 'Evidence Hash Audit', 'NPA Disclosure Review'],
    defaultSensitivity: 'RESTRICTED',
    escalation: 'Provincial CID Commander after 24h overdue',
  },
  {
    name: 'Cybercrime',
    slaHours: 36,
    mandatoryGates: ['Digital Volatile Preservation', 'Warrant / ZICTA GSB Routing Gate', 'Supervisory Review'],
    defaultSensitivity: 'RESTRICTED',
    escalation: 'Cyber Unit Lead after 24h overdue',
  },
  {
    name: 'Safeguarding (Child / Vulnerable)',
    slaHours: 4,
    mandatoryGates: ['Immediate Welfare Check', 'Compartment Sealing', 'Guardian Consent Log', 'Compliance Review'],
    defaultSensitivity: 'SEALED',
    escalation: 'Duty Commander immediate escalation at 2h',
  },
  {
    name: 'Major Crime',
    slaHours: 24,
    mandatoryGates: ['Senior Investigating Officer Assignment', 'Forensic Chain Audit', 'Prosecutorial Gate'],
    defaultSensitivity: 'CONFIDENTIAL',
    escalation: 'Regional Deputy Commissioner after 12h overdue',
  },
];

const COLUMNS: DataTableColumn<TemplateConfig>[] = [
  {
    key: 'name',
    header: 'Template',
    sortValue: (t) => t.name,
    render: (t) => <span className="font-semibold text-[#0f1f33]">{t.name}</span>,
  },
  {
    key: 'slaHours',
    header: 'Triage SLA',
    sortValue: (t) => t.slaHours,
    csvValue: (t) => `${t.slaHours}h`,
    render: (t) => <span className="font-mono text-[12px]">{t.slaHours}h</span>,
  },
  {
    key: 'defaultSensitivity',
    header: 'Default Sensitivity',
    sortValue: (t) => t.defaultSensitivity,
    render: (t) => <StatusChip label={t.defaultSensitivity} tone="accent" />,
  },
  {
    key: 'gates',
    header: 'Mandatory Approval Gates',
    csvValue: (t) => t.mandatoryGates.join('; '),
    render: (t) => (
      <div className="flex flex-wrap gap-1">
        {t.mandatoryGates.map((g) => (
          <StatusChip key={g} label={g} tone="neutral" />
        ))}
      </div>
    ),
  },
  {
    key: 'escalation',
    header: 'Escalation Policy',
    sortValue: (t) => t.escalation,
    render: (t) => <span className="text-[12px] text-[#3e5066]">{t.escalation}</span>,
  },
];

export const WorkflowDesignerView: React.FC = () => (
  <div className="space-y-6">
    <div>
      <h1 className="text-[20px] font-semibold tracking-tight text-[#0f1f33]">
        Workflow Templates & Approval Gates
      </h1>
      <p className="mt-0.5 text-[13px] text-[#3e5066]">
        Standardised 8-stage state machine with configurable templates, mandatory approval gates, and SLA escalation paths.
      </p>
    </div>

    <Card title="Canonical 8-Stage Operational State Machine" subtitle="Every stage transition is immutable, attributed, and audited.">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {WORKFLOW_STAGES.map((stage, idx) => (
          <div key={stage} className="rounded border border-[#d5dde7] bg-[#f8fafc] p-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold text-[#147a3d]">STAGE 0{idx + 1}</span>
              <GitBranch className="h-3.5 w-3.5 text-[#5a6d84]" />
            </div>
            <p className="mt-1 text-[13px] font-semibold text-[#0f1f33]">{stage}</p>
          </div>
        ))}
      </div>
    </Card>

    <Card title="Configured Case Workflow Templates" subtitle="Rule-24 compliant governance matrix." noPadding>
      <DataTable
        data={TEMPLATE_CONFIGS}
        columns={COLUMNS}
        rowKey={(t) => t.name}
        defaultPageSize={10}
        exportFilename="sentinel-workflow-templates.csv"
        searchPlaceholder="Filter workflow templates…"
        searchFilter={(t, q) =>
          `${t.name} ${t.defaultSensitivity} ${t.escalation} ${t.mandatoryGates.join(' ')}`
            .toLowerCase()
            .includes(q)
        }
      />
    </Card>

    <div className="flex items-center gap-2 rounded-md border border-[#d5dde7] bg-white p-3.5 text-[12px] text-[#3e5066]">
      <ShieldCheck className="h-4 w-4 shrink-0 text-[#147a3d]" />
      Separation of Duties: System Administrators manage workflow templates and infrastructure but cannot view operational case narratives by default.
    </div>
  </div>
);
