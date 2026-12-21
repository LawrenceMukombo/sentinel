import type {
  ApprovalItem,
  CasePriority,
  CaseRecord,
  CaseTask,
  CaseTemplateType,
  CustodyStatus,
  EvidenceItem,
  PartnerRequestRecord,
  SensitivityLabel,
  SubjectEntity,
  WorkflowStage,
} from '../types/sentinel';

interface ZambianDistrict {
  region: string;
  code: string;
  unit: string;
  location: string;
  lat: number;
  lng: number;
}

const DISTRICTS: ZambianDistrict[] = [
  { region: 'Lusaka Province', code: 'LSK', unit: 'Lusaka Central CID', location: 'Cairo Road / Kamwala, Lusaka', lat: -15.4167, lng: 28.2833 },
  { region: 'Lusaka Province', code: 'LSK', unit: 'Woodlands Station Desk', location: 'Chilenje / Woodlands, Lusaka', lat: -15.4421, lng: 28.3389 },
  { region: 'Lusaka Province', code: 'LSK', unit: 'Matero Division CID', location: 'Matero Commercial Corridor, Lusaka', lat: -15.3682, lng: 28.2481 },
  { region: 'Copperbelt Province', code: 'CB', unit: 'Ndola Central CID', location: 'Ndola CBD / Masala, Copperbelt', lat: -12.9587, lng: 28.6366 },
  { region: 'Copperbelt Province', code: 'CB', unit: 'Kitwe Division CID', location: 'Chisokone / Kitwe Central', lat: -12.8024, lng: 28.2132 },
  { region: 'Copperbelt Province', code: 'CB', unit: 'Chingola Cyber & Fraud', location: 'Chingola Industrial Corridor', lat: -12.5289, lng: 27.8838 },
  { region: 'Southern Province', code: 'SP', unit: 'Livingstone CID', location: 'Mosi-oa-Tunya Rd, Livingstone', lat: -17.8419, lng: 25.8543 },
  { region: 'Southern Province', code: 'SP', unit: 'Choma Provincial HQ', location: 'Choma Great North Road', lat: -16.8089, lng: 26.9875 },
  { region: 'Central Province', code: 'CP', unit: 'Kabwe Central CID', location: 'Kabwe Town Centre', lat: -14.4469, lng: 28.4464 },
  { region: 'Central Province', code: 'CP', unit: 'Kapiri Mposhi Transit Unit', location: 'Kapiri Mposhi Freight Hub', lat: -13.9715, lng: 28.6699 },
  { region: 'Eastern Province', code: 'EP', unit: 'Chipata Division CID', location: 'Chipata / Mwami Border Road', lat: -13.6333, lng: 32.6500 },
  { region: 'Northern Province', code: 'NP', unit: 'Kasama Central CID', location: 'Kasama Town Centre', lat: -10.2129, lng: 31.1808 },
  { region: 'Luapula Province', code: 'LP', unit: 'Mansa Division CID', location: 'Mansa Commercial Area', lat: -11.1998, lng: 28.8943 },
  { region: 'North-Western Province', code: 'NW', unit: 'Solwezi Mining Corridor CID', location: 'Solwezi / Kansanshi Road', lat: -12.1833, lng: 26.4000 },
  { region: 'Western Province', code: 'WP', unit: 'Mongu Central CID', location: 'Mongu Harbour & Market', lat: -15.2484, lng: 23.1274 },
  { region: 'Muchinga Province', code: 'MP', unit: 'Nakonde Border Intelligence', location: 'Nakonde / Tunduma Corridor', lat: -9.3421, lng: 32.7450 },
];

const TEMPLATES: CaseTemplateType[] = [
  'Financial Crime',
  'Cybercrime',
  'General Crime',
  'Major Crime',
  'Safeguarding (Child / Vulnerable)',
  'Missing Person',
  'Intelligence Referral',
];

const STAGES: WorkflowStage[] = [
  'Intake',
  'Triage',
  'Assigned Investigation',
  'Evidence & Tasks',
  'Supervisory Review',
  'Prosecutorial / Disclosure Review',
  'Outcome & Closure',
  'Retention Review',
];

const PRIORITIES: CasePriority[] = ['Critical', 'High', 'Medium', 'Standard'];
const SENSITIVITIES: SensitivityLabel[] = ['OFFICIAL', 'RESTRICTED', 'CONFIDENTIAL', 'OFFICIAL', 'RESTRICTED'];
const SLA_STATUSES: CaseRecord['slaStatus'][] = ['On Track', 'On Track', 'At Risk', 'Overdue'];
const SOURCES: CaseRecord['reportingSource'][] = ['Walk-in', 'Emergency Call', 'Referral', 'Partner Alert', 'Field Mobile'];

const CASE_TITLES_BY_TEMPLATE: Record<CaseTemplateType, string[]> = {
  'Financial Crime': [
    'Mobile-Money Float Agent Impersonation & Reversal Fraud',
    'Payroll Account Diversion via Forged Bank Mandate',
    'Cross-District Fertilizer Voucher Counterfeiting Syndicate',
    'Unauthorised Corporate Cheque Alteration & Clearance',
    'POS Terminal Skimming Ring at Commercial Plaza',
  ],
  Cybercrime: [
    'Business Email Compromise Targeting Logistics Supplier',
    'Spoofed Government Portal Credential Phishing Campaign',
    'Ransomware Intrusion Against Regional Healthcare Clinic',
    'SIM-Box Illegal International Call Termination Setup',
    'Social Media Extortion & Account Hijacking Report',
  ],
  'General Crime': [
    'Commercial Warehouse Solar Inverter & Battery Burglary',
    'Copper Cable Vandalism Along Distribution Feeder Line',
    'Heavy Goods Transit Cargo Pilferage on Great North Road',
    'Motor Vehicle Theft from Shopping Mall Parking Lot',
    'Agricultural Depot Maize & Seed Stock Misappropriation',
  ],
  'Major Crime': [
    'Organised Cross-Border Motor Vehicle Cloning Network',
    'Armed Cash-in-Transit Interception Attempt on Highway',
    'Counterfeit Travel Document & Immigration Stamp Ring',
    'Illicit Mineral Smuggling Consignment Intercepted at Post',
    'Coordinated Commercial Fuel Tanker Hijacking',
  ],
  'Safeguarding (Child / Vulnerable)': [
    'Vulnerable Minor Welfare Protection & School Truancy Alert',
    'Elderly Pensioner Coercion & Property Title Exploitation',
    'Domestic Safeguarding Emergency & Protective Order Referral',
    'Unaccompanied Minor Intercepted at Inter-City Bus Terminus',
  ],
  'Missing Person': [
    'Missing Commuter Last Seen Along Inter-District Highway',
    'Missing Elderly Resident with Memory Condition',
    'Missing Artisan Following Mine Site Shift Handover',
    'Missing Student Reported After Evening Study Session',
  ],
  'Intelligence Referral': [
    'Inter-Agency Border Watchlist Corroboration Referral',
    'Telecom Regulator Suspicious Bulk SIM Registration Notice',
    'Financial Intelligence Suspicious Cash-Out Pattern Advisory',
    'Regional Interpol Stolen Chassis VIN Cross-Check Referral',
  ],
};

const OFFICERS = [
  { id: 'usr-inv-01', name: 'Det. Sgt. Mutale Banda' },
  { id: 'usr-sup-01', name: 'Det. Insp. Mwamba Chanda' },
  { id: 'usr-int-01', name: 'Const. Chileshe Phiri' },
  { id: 'usr-ptn-01', name: 'Insp. Namukolo Sikazwe' },
];

const FIRST_NAMES = [
  'Chanda', 'Mutale', 'Bwalya', 'Mwansa', 'Lombe', 'Kabwe', 'Mulenga', 'Phiri',
  'Banda', 'Tembo', 'Zulu', 'Mwanza', 'Sichone', 'Lungu', 'Mumba', 'Kunda',
  'Chilufya', 'Sakala', 'Ngoma', 'Musonda', 'Kalaba', 'Mbewe', 'Simukonda', 'Chisanga',
];

const LAST_NAMES = [
  'Kunda', 'Phiri', 'Banda', 'Mwale', 'Zulu', 'Chilufya', 'Mwanza', 'Tembo',
  'Sakala', 'Lungu', 'Mulenga', 'Sichone', 'Musonda', 'Kalunga', 'Mumba', 'Ngoma',
  'Simfukwe', 'Chansa', 'Njobvu', 'Mbewe', 'Kabwe', 'Chisala', 'Daka', 'Soko',
];

const CUSTODY_LIST: CustodyStatus[] = [
  'Under Investigation',
  'At Large',
  'In Custody',
  'On Police Bond',
  'On Court Bail',
  'Warrant Issued',
  'Cleared / No Further Action',
];

const BUILDS = ['Slim', 'Medium', 'Athletic', 'Stocky'];
const MARKS = [
  'Small scar on left forearm',
  'Tattoo on right shoulder',
  'Distinctive birthmark near right ear',
  'Healed surgical scar on right wrist',
  'None reported',
];

export function generateBulkSeedDataset(baseCases: CaseRecord[]): {
  extraCases: CaseRecord[];
  extraSubjects: SubjectEntity[];
  extraEvidence: EvidenceItem[];
  extraTasks: CaseTask[];
  extraRequests: PartnerRequestRecord[];
  extraApprovals: ApprovalItem[];
} {
  const extraCases: CaseRecord[] = [];
  const extraSubjects: SubjectEntity[] = [];
  const extraEvidence: EvidenceItem[] = [];
  const extraTasks: CaseTask[] = [];
  const extraRequests: PartnerRequestRecord[] = [];
  const extraApprovals: ApprovalItem[] = [];

  // 1. Generate 115 additional full CRUD cases (total 120 cases across all 10 provinces)
  for (let i = 0; i < 115; i++) {
    const dist = DISTRICTS[i % DISTRICTS.length];
    const template = TEMPLATES[(i * 3 + 1) % TEMPLATES.length];
    const stageIdx = (i * 5 + 2) % STAGES.length;
    const stage = STAGES[stageIdx];
    const priority = PRIORITIES[(i * 7 + (template === 'Major Crime' ? 0 : 2)) % PRIORITIES.length];
    const sensitivity: SensitivityLabel =
      template === 'Safeguarding (Child / Vulnerable)' && i % 4 === 0
        ? 'SEALED'
        : SENSITIVITIES[i % SENSITIVITIES.length];
    const slaStatus = stageIdx >= 6 ? 'On Track' : SLA_STATUSES[(i * 3) % SLA_STATUSES.length];
    const owner = OFFICERS[i % OFFICERS.length];
    const titles = CASE_TITLES_BY_TEMPLATE[template];
    const title = `${titles[i % titles.length]} (#${160 + i})`;

    const dayNum = String(1 + (i % 17)).padStart(2, '0');
    const monthNum = i % 3 === 0 ? '11' : '12';
    const occDate = `2026-${monthNum}-${dayNum}`;
    const caseId = `case-gen-${String(i + 1).padStart(3, '0')}`;
    const caseRef = `SNT-${dist.code}-2026-${String(200 + i).padStart(4, '0')}`;
    const reportRef = `RPT-${dist.code}-2026-${String(1100 + i).padStart(4, '0')}`;

    // Deterministic subtle coordinate jitter so markers spread cleanly around each town
    const jitterLat = (((i * 37) % 100) - 50) * 0.0018;
    const jitterLng = (((i * 53) % 100) - 50) * 0.0018;

    const stageHistory = STAGES.slice(0, stageIdx + 1).map((st, idx) => ({
      stage: st,
      status: (idx < stageIdx ? 'Completed' : 'Active') as 'Completed' | 'Active',
      startedAt: `${occDate}T08:00:00Z`,
      completedAt: idx < stageIdx ? `${occDate}T14:30:00Z` : undefined,
      actorName: idx === 0 ? 'Const. Chileshe Phiri' : idx === 1 ? 'Det. Insp. Mwamba Chanda' : owner.name,
      actorRole: idx === 0 ? 'Intake Officer' : idx === 1 ? 'Case Supervisor' : 'Investigator',
      summary:
        idx < stageIdx
          ? `Completed ${st} gate controls and logged attributable deliverables for ${caseRef}.`
          : `Active operational work in ${st} under ${dist.unit}.`,
      deliverables: [`${st} verification checklist recorded`, `Audit correlation CORR-${200 + i}-${idx + 1}`],
    }));

    extraCases.push({
      id: caseId,
      caseRef,
      reportRef,
      title,
      narrative: `Operational case registered at ${dist.unit} (${dist.region}) regarding ${title.toLowerCase()}. Initial witness accounts, exhibit logs, and jurisdictional verification completed in accordance with Zambia Police SOPs.`,
      template,
      stage,
      stageHistory,
      priority,
      sensitivity,
      unit: dist.unit,
      region: dist.region,
      occurrenceDate: occDate,
      occurrenceLocation: dist.location,
      coordinates: {
        lat: Number((dist.lat + jitterLat).toFixed(5)),
        lng: Number((dist.lng + jitterLng).toFixed(5)),
        accuracyLabel: `${dist.unit} Sector`,
      },
      reportedAt: `${occDate}T09:15:00Z`,
      reportingSource: SOURCES[i % SOURCES.length],
      ownerId: owner.id,
      ownerName: owner.name,
      supervisorName: 'Det. Insp. Mwamba Chanda',
      safeguardingFlags:
        template === 'Safeguarding (Child / Vulnerable)'
          ? ['Vulnerable Person Protection', 'Restricted Identity Compartment']
          : priority === 'Critical' && i % 5 === 0
          ? ['Witness Protection Monitoring']
          : [],
      legalHold: i % 4 === 0,
      legalHoldReason: i % 4 === 0 ? 'Active prosecutorial / exhibit preservation hold' : undefined,
      sealed: sensitivity === 'SEALED',
      conflictOfInterestFlag: false,
      slaDueAt: '2026-12-22T17:00:00Z',
      slaStatus,
      reviewDate: '2026-12-23',
      retentionScheduleId: template === 'Financial Crime' ? 'ret-fin-01' : template === 'Cybercrime' ? 'ret-cyb-01' : 'ret-gen-01',
      disclosureStatus: stageIdx >= 5 ? 'Submitted to NPA' : stageIdx >= 3 ? 'In Preparation' : 'Not Started',
      linkedCaseRefs: [],
      notes: [
        {
          id: `note-gen-${i}`,
          version: 1,
          authorId: owner.id,
          authorName: owner.name,
          createdAt: `${occDate}T11:30:00Z`,
          category: 'Investigation',
          content: `Initial field verification completed at ${dist.location}. Exhibit and subject provenance logged.`,
        },
      ],
      timeline: [
        {
          id: `tl-gen-${i}`,
          timestamp: `${occDate}T09:15:00Z`,
          actorName: owner.name,
          actorRole: 'Investigator',
          eventType: 'status_change',
          summary: `Registered ${caseRef} under ${template} (${stage}).`,
          correlationId: `CORR-ZM-${200 + i}`,
        },
      ],
      provenance: `${dist.unit} Occurrence Intake`,
    });
  }

  const allCases = [...baseCases, ...extraCases];

  // 2. Generate 50 full Subject / Suspect Dossiers (total 55 subjects)
  for (let i = 0; i < 50; i++) {
    const fn = FIRST_NAMES[i % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 5 + 3) % LAST_NAMES.length];
    const linkedCase = allCases[(i * 2 + 5) % allCases.length];
    const custody = CUSTODY_LIST[i % CUSTODY_LIST.length];
    const nrcPrefix = String(190000 + i * 137);
    const phoneSuffix = String(1000 + i * 19).slice(0, 4);

    extraSubjects.push({
      id: `sub-gen-${String(i + 1).padStart(3, '0')}`,
      entityRef: `ENT-PER-2026-${String(400 + i).padStart(4, '0')}`,
      entityType: 'Person',
      displayName: `${fn} ${ln}`,
      aliases: i % 3 === 0 ? [`${fn[0]}. ${ln}`] : [],
      verificationStatus: i % 4 === 0 ? 'Verified' : i % 3 === 0 ? 'Partially Verified' : 'Unverified',
      sourceReliability: i % 3 === 0 ? 'A - Completely Reliable' : 'B - Usually Reliable',
      provenance: `Captured during ${linkedCase.unit} inquiry (${linkedCase.caseRef})`,
      identifiers: {
        nrcNumber: `${nrcPrefix}/10/1`,
        phoneNumber: `+260 97 555 ${phoneSuffix}`,
        mobileMoneyAccount: i % 2 === 0 ? `MM-ZM-097555${phoneSuffix}` : undefined,
        registrationPlate: i % 5 === 0 ? `BAV ${3100 + i} ZM` : undefined,
      },
      address: `Plot ${12 + i}, ${linkedCase.occurrenceLocation}`,
      criminalProfile: {
        dateOfBirth: `19${78 + (i % 24)}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 27)).padStart(2, '0')}`,
        estimatedAge: `${24 + (i % 28)} years`,
        gender: i % 3 === 0 ? 'Female' : 'Male',
        nationality: 'Zambian',
        occupation: i % 2 === 0 ? 'Trader / Transport Operator' : 'Independent Contractor',
        languagesSpoken: ['English', i % 2 === 0 ? 'Bemba' : 'Nyanja'],
        heightCm: `${164 + (i % 22)} cm`,
        build: BUILDS[i % BUILDS.length],
        complexion: 'Dark',
        hairDescription: 'Short black hair',
        distinguishingMarks: MARKS[i % MARKS.length],
        lastKnownLocation: linkedCase.occurrenceLocation,
        frequentAreas: [linkedCase.occurrenceLocation, linkedCase.region],
        allegedOffences: [linkedCase.template],
        modusOperandi: `Linked to ${linkedCase.title}. Requires full evidentiary corroboration before prosecutorial referral.`,
        custodyStatus: custody,
        warrantOrBondRef: custody === 'Warrant Issued' ? `WRT-ZM-2026-${300 + i}` : undefined,
        officerSafetyFlags: custody === 'Warrant Issued' || custody === 'At Large' ? ['Flight Risk Monitoring'] : [],
      },
      participations: [
        {
          caseId: linkedCase.id,
          caseRef: linkedCase.caseRef,
          role: i % 4 === 0 ? 'Witness' : i % 5 === 0 ? 'Complainant' : 'Suspect',
          addedAt: linkedCase.reportedAt,
        },
      ],
      mediaAssets: [],
    });
  }

  // 3. Generate 42 Evidence & Custody Exhibits (total 45 exhibits)
  for (let i = 0; i < 42; i++) {
    const linkedCase = allCases[(i * 3 + 5) % allCases.length];
    const isDigital = i % 2 === 0;
    const refNum = 500 + i;
    extraEvidence.push({
      id: `evd-gen-${String(i + 1).padStart(3, '0')}`,
      evidenceRef: `EVD-2026-0${refNum}`,
      qrCodeRef: `SNT-QR-0${refNum}-ZM`,
      caseId: linkedCase.id,
      caseRef: linkedCase.caseRef,
      kind: isDigital ? 'Digital' : 'Physical',
      description: isDigital
        ? `Hashed digital transaction / communication export for ${linkedCase.caseRef}`
        : `Tamper-evident exhibit parcel #TB-${4100 + i} seized at ${linkedCase.occurrenceLocation}`,
      source: `${linkedCase.unit} Field Seizure`,
      collectorName: linkedCase.ownerName,
      collectedAt: linkedCase.reportedAt,
      storageLocation: isDigital
        ? `Encrypted WORM Vault — ${linkedCase.region}`
        : `Provincial Exhibit Vault — Rack ${String.fromCharCode(65 + (i % 6))}, Locker ${10 + i}`,
      sealStatus: isDigital ? 'Digital Vault Sealed' : 'Intact',
      sha256Hash: isDigital
        ? `${String(i + 10).padStart(2, '0')}a4f8c1d9e2b70341a6c8e90f1234567890abcdef1234567890abcdef${String(i).padStart(4, '0')}`
        : undefined,
      fileSizeLabel: isDigital ? `${(1.2 + (i % 9) * 0.8).toFixed(1)} MB` : undefined,
      hasRedactedDerivative: i % 3 === 0,
      custodyChain: [
        {
          id: `cus-gen-${i}`,
          timestamp: linkedCase.reportedAt,
          action: 'Registered',
          fromParty: 'Field Seizure Officer',
          toParty: 'Sgt. Lubinda Mwanza',
          location: linkedCase.unit,
          dualAcknowledgedBy: 'Sgt. Lubinda Mwanza (ZP-SIM-4091)',
          notes: 'Sealed and verified upon vault ingestion.',
        },
      ],
    });
  }

  // 4. Generate 31 Investigative Tasks (total 35 tasks)
  for (let i = 0; i < 31; i++) {
    const linkedCase = allCases[(i * 3 + 6) % allCases.length];
    extraTasks.push({
      id: `tsk-gen-${i + 1}`,
      caseId: linkedCase.id,
      title:
        i % 3 === 0
          ? `Complete witness statement verification for ${linkedCase.caseRef}`
          : i % 3 === 1
          ? `Reconcile exhibit chain of custody at ${linkedCase.unit}`
          : `Prepare supervisory review brief for ${linkedCase.caseRef}`,
      assigneeName: linkedCase.ownerName,
      dueDate: `2026-12-${String(18 + (i % 10)).padStart(2, '0')}`,
      status: i % 5 === 0 ? 'Overdue' : i % 4 === 0 ? 'Completed' : i % 2 === 0 ? 'In Progress' : 'Open',
      priority: linkedCase.priority,
    });
  }

  // 5. Generate 12 GSB Partner Requests & 9 Pending Approvals
  for (let i = 0; i < 12; i++) {
    const linkedCase = allCases[(i * 4 + 7) % allCases.length];
    const reqRef = `GSB-REQ-2026-0${120 + i}`;
    extraRequests.push({
      id: `preq-gen-${i + 1}`,
      requestRef: reqRef,
      correlationId: `GSB-CORR-${8100 + i}`,
      idempotencyKey: `idem-gen-${i + 1}`,
      caseId: linkedCase.id,
      caseRef: linkedCase.caseRef,
      contractId: i % 3 === 0 ? 'gsb-momo' : i % 3 === 1 ? 'gsb-pass' : 'gsb-zicta',
      partnerName:
        i % 3 === 0
          ? 'Mobile-Money Provider Liaison (Sandbox)'
          : i % 3 === 1
          ? 'Passport Document Validity Service (Sandbox)'
          : 'ZICTA Regulatory Liaison (Sandbox)',
      contractCode:
        i % 3 === 0
          ? 'GSB-SVC-MOMO-PRESERVE-V1'
          : i % 3 === 1
          ? 'GSB-SVC-PASS-VALIDITY-V1'
          : 'GSB-SVC-ZICTA-TELECOM-V1',
      requestedBy: linkedCase.ownerName,
      requestedAt: linkedCase.reportedAt,
      purposeCode: i % 3 === 0 ? 'FINANCIAL_CRIME_PRESERVATION' : i % 3 === 1 ? 'DOCUMENT_VALIDITY_CHECK' : 'CRIMINAL_INVESTIGATION_REFERRAL',
      legalBasis: 'Criminal Procedure Code — Scoped Investigative Inquiry',
      authorityReference: `AUTH-ZM-2026-${500 + i}`,
      dataCategory: i % 3 === 0 ? 'Account Preservation Confirmation' : 'Document Validity Status',
      targetIdentifier: i % 3 === 0 ? `MM-ZM-097555${1000 + i}` : `ZM-DOC-${800000 + i}`,
      dateRangeStart: '2026-12-10',
      dateRangeEnd: '2026-12-15',
      minimisationRationale: 'Scoped strictly to single subject identifier and 5-day incident window.',
      status: i % 2 === 0 ? 'Pending Approval' : 'Approved - Ready to Transmit',
      approvalHistory: [],
    });

    if (i < 9) {
      extraApprovals.push({
        id: `apr-gen-${i + 1}`,
        approvalRef: `APR-2026-0${300 + i}`,
        type: i % 3 === 0 ? 'GSB Partner Request' : i % 3 === 1 ? 'Stage Gate' : 'Disclosure Package',
        caseRef: linkedCase.caseRef,
        title:
          i % 3 === 0
            ? `Approve GSB Request ${reqRef} (${linkedCase.region})`
            : i % 3 === 1
            ? `Supervisory Stage Gate Review for ${linkedCase.caseRef}`
            : `Approve NPA Disclosure Release for ${linkedCase.caseRef}`,
        requestedBy: linkedCase.ownerName,
        requestedAt: linkedCase.reportedAt,
        purposeContext: `${linkedCase.template} · ${linkedCase.unit} · Scoped approval required`,
        requiredRole: 'Case Supervisor',
        status: 'Pending',
        linkedRecordId: i % 3 === 0 ? `preq-gen-${i + 1}` : linkedCase.id,
      });
    }
  }

  return { extraCases, extraSubjects, extraEvidence, extraTasks, extraRequests, extraApprovals };
}
