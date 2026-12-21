# Sentinel Case Intelligence

## Product Requirements Document

**Version:** 1.0 · **Status:** Draft for discovery and stakeholder validation · **Date:** 17 December 2026

## 1. Product summary

Sentinel is a secure criminal case-management and investigative operations platform for police services. It provides a single authoritative case record from first report through investigation, prosecution referral, closure, and retention review. It supports controlled, lawful API-based exchanges with authorised stakeholders such as the communications regulator (e.g., ZICTA), ISPs, mobile-money providers, Immigration, passport and civil-registration/NRC authorities, and airport systems.

The platform is not an unrestricted surveillance or bulk-data system. Every sensitive lookup or partner request must be tied to a permitted purpose and case, use least-privilege access, follow a documented legal/policy basis, be auditable, and be subject to applicable approvals, retention limits, and independent oversight.

## 2. Goals

- Create a complete, searchable, tamper-evident record for every report presented to police officers.
- Standardise intake, safeguarding, triage, assignment, investigative tasks, evidence handling, disclosure, outcomes, and closure.
- Reduce duplicate subjects and cases while preserving provenance and confidence of every assertion.
- Make authorised partner-data requests reliable, policy-controlled, traceable, and API-first.
- Give supervisors real-time workload, priority, SLA, approval, and data-quality visibility.
- Protect victims, witnesses, suspects, officers, and partner data with strong security, privacy, and human accountability controls.

## 3. Non-goals

- Replacing a court case-management system, prosecutor case file, laboratory LIMS, or national identity/passport system in phase 1.
- Determining guilt, risk, credibility, eligibility, or enforcement action automatically. Analytics may prioritise work but cannot make consequential decisions without authorised human review.
- Bulk collection, continuous tracking, dragnet searches, or onward sharing without a specific authorised purpose.
- Providing public access to investigation records.

## 4. Users and roles

| Role | Core permissions |
|---|---|
| Reporting/intake officer | Create reports, capture initial statements and safeguarding information, submit for triage |
| Investigator | Work assigned cases, manage tasks and evidence, draft partner requests |
| Case supervisor | Assign cases, approve stages and defined requests, manage SLAs |
| Intelligence analyst | Conduct authorised link analysis and create intelligence notes; no autonomous action authority |
| Evidence officer | Register, seal, transfer, and audit physical/digital evidence |
| Prosecutor liaison | Prepare disclosure/referral package and record charging/outcome updates |
| Partner liaison | Manage API credentials, schemas, response quality, and partner exceptions |
| Privacy/compliance officer | Review access, retention, exceptions, and data-subject process where legally applicable |
| System administrator | Manage configuration and access infrastructure; cannot view case content by default |
| Auditor/oversight | Read-only, independently scoped audit and compliance access |

Access uses RBAC plus attribute-based controls: unit, region, clearance, case assignment, case sensitivity, purpose, and time-bound grant.

## 5. Primary workflows

### 5.1 Report-to-case

1. Officer creates an incident/report with source, reporter, location, time, offence indicators, safeguarding flags, and attachments.
2. System detects possible duplicates and assigns a report reference without overwriting the original account.
3. Supervisor triages urgency, jurisdiction, vulnerability, conflict, and resource needs.
4. A case is created or linked; an owner, workflow template, classification, and review date are assigned.
5. Every update is time-stamped, attributed, versioned, and logged.

### 5.2 Subject and photo capture

Subject records represent a person, organisation, vehicle, account, device, or unknown entity. The system must distinguish asserted, observed, verified, and disputed details.

- Capture a photograph only with documented source, date, consent/legal authority where required, quality, and chain-of-custody metadata.
- Store photo/media in encrypted object storage; never use it for unapproved face recognition or identity matching.
- Capture aliases, identifiers, contact details, addresses, relationship links, and case role only where relevant and authorised.
- Support duplicate review and merge with reversible, supervisor-approved history.
- Show a visible status: unverified, partially verified, verified, or contested; do not infer identity from incomplete information.

### 5.3 Investigation and case workflow

Configurable templates: general crime, cybercrime, financial crime, missing person, child/vulnerable-person safeguarding, major crime, and intelligence referral.

Standard stages: Intake → Triage → Assigned investigation → Evidence/tasks → Supervisory review → Prosecutorial/disclosure review → Outcome/closure → Retention review. Each stage has required fields, owner, due date, approval gates, and escalation rules.

### 5.4 Partner request workflow

1. Officer selects a connected partner and approved request type from a catalog.
2. The form requires case reference, narrow purpose, legal/policy basis, requested data category, date range, and minimisation rationale.
3. Policy engine validates role, workflow state, required authority, field-level scope, and retention policy.
4. Required approver(s) approve, reject, or request revision; all decisions are signed and logged.
5. Gateway sends the scoped API request using partner-specific adapters.
6. Response is encrypted, integrity-checked, classified, attached to the case with provenance, and accessible only to entitled users.
7. The request is retained and reviewed according to policy; exports and onward sharing are controlled and logged.

## 6. Functional requirements

### FR-1: Case registry and search

- Unique human-readable case/report/evidence/request references.
- Full-text and structured search across authorised records: case ID, date/location, classification, officer, status, entity reference, and approved partner-request reference.
- Result filtering by unit, date, workflow state, sensitivity, jurisdiction, and assigned officer.
- Search result redaction based on access policy; query, result count, and record opens are audited.
- Saved searches, alerts, and supervisor queues with explicit access scope.

### FR-2: Case record

- Narrative, structured fields, classifications, incidents, locations, persons/entities, related cases, tasks, attachments, and activity timeline.
- Versioned notes: edit history, author, timestamp, reason, and correction mechanism.
- Case sensitivity labels, legal hold, sealing, restricted participant lists, and conflict-of-interest flag.
- Assignment, reassignment, SLA timers, mandatory review dates, and escalation.
- Closure reason, outcome, disclosure/referral status, retention trigger, and reopening controls.

### FR-3: Evidence management

- Register physical and digital evidence with item ID, source, collector, hash (digital), location, seal status, and chain of custody.
- QR/barcode support, secure evidence-store location controls, transfers with dual acknowledgement, and tamper/exception reporting.
- Original media immutable; working copies and redactions are separate derivatives with provenance.
- Evidence access, download, export, and disclosure events are auditable.

### FR-4: Subject/entity management

- Entity types: person, organisation, vehicle, account, device, document, location, unknown.
- Role per case: complainant, victim, witness, suspect, person of interest, accused, reporting party, or other; role is not a determination of guilt.
- Alias/identifier history, source reliability, verification status, relationship graph, and duplicate-resolution queue.
- Field-level sensitivity and masking for contact, identity, immigration/passport, financial, and biometric data.

### FR-5: Media capture

- Browser/mobile upload and approved camera capture for photos, scans, audio, and video.
- Malware scan, file signature verification, metadata extraction, encryption, perceptual/cryptographic hashing, secure preview, and redaction workflow.
- Camera capture records device/operator/time/location only under policy and with accuracy indicators.
- No covert capture, remote activation, or automatic biometric matching in the base product.

### FR-6: Workflow, tasking, and approvals

- Configurable state machine; immutable history of transitions.
- Work queues, assignments, task templates, reminders, dependencies, overdue escalations, and supervisory review.
- Multi-level approval for high-sensitivity actions, partner requests, merges, disclosures, evidence disposal, and retention exceptions.
- Separation of duties and conflict-of-interest declarations.

### FR-7: Partner API gateway

Partners are integrated through a gateway, never by embedding credentials in client devices or connecting users directly to partner databases.

Initial adapter catalog:

| Partner domain | Example narrowly scoped API uses | Mandatory controls |
|---|---|---|
| ZICTA / telecom regulator | Referral/routing of authorised telecom request | Request authority, approved template, audit receipt |
| ISP liaison | Approved subscriber/network information request | Case/purpose, scope/date range, approval, secure response |
| Mobile-money provider liaison | Authorised account/transaction preservation or disclosure request | Legal basis, minimised fields, dual approval, retention tag |
| Immigration | Immigration status or authorised travel-record verification | Identity confidence, purpose, approval, source attribution |
| Passport authority | Document validity/identity verification | Specific identifier, authority, response confidence |
| NRC / civil registration | Authorised identity-reference verification | Query limits, sensitive-data masking, access review |
| Airport/aviation liaison | Case-specific operational or travel-record request | Legal authority, date window, human approval, no bulk lookup |

Gateway requirements:

- REST/JSON first; support SOAP, SFTP, message queue, and signed document exchange through adapters where partners require them.
- Mutual TLS, OAuth 2.1/OIDC workload identity, short-lived tokens, key rotation, request signing, IP allow-listing, and encrypted payloads.
- Canonical data model; adapter mapping, validation, schema versioning, idempotency, retry/dead-letter handling, and correlation IDs.
- Request catalog with allowed fields, prerequisites, approvals, purpose codes, retention, and response classification.
- Rate limits, quotas, circuit breakers, health dashboard, sandbox, contract tests, and partner reconciliation.
- No raw partner response is silently used to overwrite a local record; preserve source, response version, confidence, and reviewer decision.

### FR-8: Analytics and command centre

- Operational counts, assignment load, SLA risk, evidence backlog, approval queue, integration health, and data-quality metrics.
- Geographic and relationship views are permissioned and use only case-authorised data.
- Any prioritisation model must be explainable, monitored for error/bias, independently validated, and advisory only. No automated suspect scoring, arrest recommendation, or eligibility decision.

### FR-9: Audit, compliance, and records management

- Append-only audit stream: actor, time, device/session, action, record, reason/purpose, before/after where appropriate, approval, and outcome.
- WORM/immutable storage or cryptographically chained logs with independent access and alerting for integrity failures.
- Configurable retention schedules, legal holds, review/extension/expiry workflow, defensible disposal records, and disclosure export packages.
- Quarterly access recertification, privileged-action review, DPIA/PIA register, and incident/breach workflow.

## 7. Data model (core entities)

`Report`, `Case`, `Incident`, `Subject`, `Organisation`, `IdentityReference`, `CaseParticipation`, `EvidenceItem`, `MediaAsset`, `CustodyEvent`, `Task`, `WorkflowInstance`, `Approval`, `PartnerRequest`, `PartnerResponse`, `DisclosurePackage`, `User`, `Role`, `AccessGrant`, `RetentionPolicy`, `LegalHold`, `AuditEvent`, and `Notification`.

Every entity includes ID, tenant/agency, classification, creator, timestamps, source/provenance, lifecycle state, and audit correlation ID. Sensitive data is separately classified and encrypted using field-level or envelope encryption.

## 8. Security, privacy, and safety requirements

- Zero-trust architecture, MFA/phishing-resistant authentication, SSO (OIDC/SAML), managed devices, least privilege, device/session risk controls, and just-in-time elevation.
- Encryption in transit (TLS 1.3) and at rest (AES-256 or equivalent); HSM/KMS-backed keys, per-tenant/per-class key hierarchy, rotation, backup, and restore test.
- Segregated environments; no production data in development/test; synthetic test data by default.
- Field-level masking, sensitivity compartments, need-to-know groups, sealed cases, and break-glass access requiring reason, notification, and post-review.
- Secure SDLC: threat modelling, code review, SAST/DAST, dependency/SBOM scanning, penetration testing, secrets management, and vulnerability SLAs.
- Privacy by design: purpose limitation, minimisation, accuracy/correction processes, retention, data-sharing register, and lawful cross-border transfer controls.
- Risk assessments and documented governance before enabling biometrics, geolocation, or any high-risk data source.
- Accessibility target WCAG 2.2 AA; localisation, low-bandwidth operation, and offline capture only with encrypted, managed-device sync.

## 9. Non-functional requirements

| Area | Target |
|---|---|
| Availability | 99.95% monthly for core case functions, excluding planned maintenance |
| Performance | 95% of authorised case search responses under 2 seconds; case open under 3 seconds at normal load |
| Scalability | Horizontally scalable API/search/media services; capacity sized from validated case and attachment volumes |
| Resilience | Multi-zone deployment, encrypted backups, tested disaster recovery; RPO ≤ 15 minutes, RTO ≤ 4 hours for core records |
| Auditability | 100% of reads/changes/exports of sensitive records attributable and integrity verifiable |
| Interoperability | Versioned OpenAPI contracts; canonical schemas; published error codes and partner sandbox |
| Observability | Central metrics/logs/traces, security monitoring, integration dashboards, and actionable alerts |

## 10. Architecture (target)

```text
Web / managed mobile clients
           │  SSO + device posture + policy enforcement
           ▼
API gateway / BFF ─────── Identity & access / policy decision point
           │
 ┌─────────┼───────────────────────────────────────────────┐
 ▼         ▼                ▼                 ▼             ▼
Case svc  Workflow svc    Evidence/media     Search       Audit/records
           │                vault             index        immutable store
           └──── Partner request service ─── Integration gateway ─── Partner APIs
                                                    (mTLS, adapter, approvals)
```

Suggested implementation: modular services with an event bus; relational database for transactional records; encrypted object storage for media; search index containing only policy-approved indexed fields; API gateway and service mesh; HSM/KMS; SIEM; separate reporting replica. Detailed vendor/cloud choice follows government hosting, sovereignty, and procurement requirements.

## 11. Screens and UX scope

1. Command centre: queues, SLA risk, approvals, integration health, workload.
2. New report/intake: guided, accessible report capture and safeguarding prompts.
3. Case registry: permitted search, filters, saved views, bulk assignment only with authority.
4. Case workspace: summary, timeline, tasks, evidence, related entities, requests, disclosure, audit.
5. Subject/entity workspace: controlled identity and media capture, verification, associations, access history.
6. Evidence intake/custody: scan/register/seal/transfer/release with audit receipt.
7. Partner gateway: request catalog, approval inbox, status, response review, health/credentials (admin).
8. Workflow designer: administrator-only templates, gates, SLAs, notifications.
9. Audit/compliance: search audit events, retention holds, exception review, report export.

## 12. Delivery plan

### Phase 0 — Discovery and governance (6–10 weeks)

Confirm operating model, legal authorities, records schedule, partner agreements, DPIA/PIA, data classification, case taxonomy, user research, service design, threat model, architecture, and pilot success measures.

### Phase 1 — Minimum viable operational platform (12–16 weeks)

SSO/RBAC, case/report intake, registry/search, basic workflow/tasking, subject/entity records, media upload, evidence register, audit logging, supervisor dashboard, reporting, and API gateway foundation. Use mock/sandbox integrations only until approval.

### Phase 2 — Controlled ecosystem integration (12–20 weeks)

Partner request catalog, approval routing, 2–3 highest-value adapter pilots, response ingestion/provenance, records retention, disclosure package, mobile managed capture, and operational resilience testing.

### Phase 3 — Scale and assurance (ongoing)

Additional adapters, data migration, regional rollout, advanced analytics governed by model-risk controls, independent security assessment, DR exercise, training, adoption measurement, and audit/oversight review.

## 13. Acceptance criteria

- An intake officer can create a complete report, attach media, save draft, and submit for triage; the system creates an immutable audit trail.
- A supervisor can classify, assign, and track a case through a configurable workflow with overdue escalation.
- An investigator can find only records they are entitled to see; unauthorised fields/results remain unavailable and are not leaked through search.
- An evidence officer can demonstrate an unbroken chain of custody for a sample item, including digital hash verification.
- A partner-data request cannot be transmitted without required case, purpose, scope, legal/policy authority, and approvals.
- A received partner response is stored with source/provenance and does not overwrite local facts without user review.
- A compliance reviewer can reconstruct who viewed, changed, exported, or shared a sensitive record and validate log integrity.
- Retention/hold rules prevent premature deletion and create an auditable disposal record after authorised expiry.
- Penetration test, accessibility assessment, recovery exercise, and operational readiness review meet agreed exit thresholds.

## 14. Key risks and mitigations

| Risk | Mitigation |
|---|---|
| Unlawful or excessive data access | Purpose-bound requests, granular policy controls, approvals, immutable logs, recurring review |
| Partner API inconsistency or outage | Adapter isolation, canonical schema, retries/queue, fallbacks, service-level agreements, reconciliation |
| Identity/record error causing harm | Provenance, verification states, correction path, reversible merges, human review |
| Sensitive media misuse | Encrypted vault, access compartments, watermarking/export control, strict retention |
| Insider threat | Least privilege, phishing-resistant MFA, session/device control, anomaly alerts, independent audit |
| Scope expansion into surveillance | Governance board, explicit non-goals, DPIA, public/legal oversight, launch gates |
| Legacy-data migration quality | Profiling, staged migration, source provenance, reconciliation, rollback plan |

## 15. Open decisions

- Jurisdiction-specific legal bases, warrants/orders, oversight routes, and data-retention schedules.
- Data residency/classification requirements and approved government cloud/on-premises deployment model.
- Which partner agencies have executed data-sharing agreements and production API capability.
- National identity/passport unique identifiers and permitted matching rules.
- Case taxonomy, severity definitions, service levels, and approval delegation matrix.
- Offline/mobile-device policy and evidence-store operating procedures.

## 16. Prototype

A clickable front-end concept accompanies this PRD: `index.html`. It illustrates the command centre, registry, case workspace, subject record, workflow queue, partner gateway, and audit view using fictional data only. It has no live integrations, data collection, authentication, or production security controls.
