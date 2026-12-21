# Build Agent Prompt — Sentinel GSB Case Intelligence

You are a senior product engineer and government-digital-service designer. Design and build **Sentinel**, a clean, professional, production-oriented criminal case-management information system for a Zambian law-enforcement setting. Build an internal operational application; do not build an FBI/CIA visual imitation, surveillance dashboard, or public portal.

## Grounding: Zambia Government Service Bus (GSB)

Treat the Government Service Bus as the mandated interoperability boundary for government integrations. The GSB is an interoperable government platform for electronic services, and Zambia's e-government ecosystem includes identity/authentication, electronic signature, notification, audit, portal, and payment shared capabilities. Sentinel must integrate government registers **through governed service contracts on the GSB**, not through direct database access or ad-hoc credentials. Design adapters so that a service can be connected after formal onboarding, data-sharing agreements, security review, and contract testing.

References for product grounding:

- [SMART Zambia / ZamPortal overview](https://zamportal.gov.zm/director-sibulowa-introduces-the-gsb/)
- [Electronic Government Division strategy](https://www.szi.gov.zm/wp-content/uploads/2023/08/Strategic-Plan-EGD_25th-August-2023-final.pdf)
- [Government Service Bus components described in the Auditor General report](https://www.ago.gov.zm/wp-content/uploads/2025/03/Auditor-Generals-Main-Report-2022.pdf)

Do not claim a real system is integrated, approved, or operated by SMART Zambia, Zambia Police, ZICTA, Immigration, passport, NRC, airport, telecom, or financial-service entities unless the project owner supplies that confirmation. Use sandbox/mock endpoints and clearly label them as such.

## Product mandate

Build a trustworthy system to record every report received by police, progress it through a controlled workflow, manage evidence and case-linked entities, and make narrowly scoped, approved API requests to partner systems. The system must make actions reviewable by supervisors, auditors, and data-protection personnel.

### Primary users

- Intake officer: records reports and safeguarding information.
- Investigator: works assigned cases, tasks, evidence, and drafted data requests.
- Supervisor: triages, assigns, approves, and monitors workload/service levels.
- Evidence officer: records chain of custody.
- Partner liaison: manages GSB service contracts and request status.
- Compliance/audit officer: reviews immutable logs, access, retention, and exceptions.

## Required functionality

1. **Command centre**: concise case workload, priority/overdue work, approval queue, evidence backlog, GSB integration health, and officer workload.
2. **Report and case intake**: structured report, narrative, source, occurrence date/location, safeguarding indicators, attachments, classification, duplicate suggestions, and supervisor triage.
3. **Case registry and search**: permission-aware full-text/structured search; filtering by status, unit, date, type, owner, and sensitivity. Redact results/fields a user is not permitted to see.
4. **Case workspace**: summary, immutable timeline, participants, tasks, evidence, linked matters, workflow state, disclosure/referral, and closure/retention controls.
5. **Subject/entity workspace**: people, organisations, vehicles, accounts, devices, documents, and unknown entities. Capture an entity's role in a case; show source/provenance and verification status. A person’s role is never a finding of guilt.
6. **Photo/media capture**: browser/mobile capture or upload, source and authority metadata, secure encrypted vault, hash/checksum, malware scan, access audit, redaction workflow, and chain of custody. Do not implement face recognition or automated identity matching.
7. **Evidence custody**: evidence ID, source, collector, location, seal state, hashes, QR/barcode, transfers, acknowledgements, and exception records.
8. **Workflow and approvals**: stages Intake → Triage → Investigation → Supervisory review → Prosecutorial/disclosure review → Closure → Retention review. Support required fields, due dates, approval gates, delegation, and escalation.
9. **GSB partner gateway**: catalog of allowed service contracts; request forms require case, purpose, legal/policy basis, narrow data category, date range, and minimisation rationale. Require approval before transmission. Record request/response provenance and prevent silent overwrite of local facts.
10. **Audit and retention**: append-only audit events for sensitive reads, searches, changes, exports, requests, approvals, and downloads; legal holds, retention schedules, controlled disposal, and audit report export.

## GSB integration design

Use a dedicated `gsb-gateway` service with versioned adapters. It must offer:

- Canonical request/response schemas and an OpenAPI contract per service.
- Service discovery/catalog: owner, permitted purpose codes, data fields, prerequisite authority, approval policy, retention, SLA, health, and sandbox/production state.
- Workload identity, mTLS, short-lived OAuth/OIDC access tokens, request signing, key rotation, correlation IDs, idempotency keys, schema validation, quotas, circuit breakers, retry/dead-letter queues, and reconciliation.
- Integration with shared digital capabilities when formally approved: authentication/identity, digital signatures, notifications, and audit. Abstract these behind interfaces; never hard-code credentials or vendor-specific assumptions.
- Store received information encrypted with source, timestamp, response version, confidence, reviewer decision, and access label.

Initial service cards may represent *mock/sandbox* connectors for: Immigration, passport/document verification, civil registration/NRC identity reference, ZICTA regulatory liaison, ISP liaison, mobile-money provider liaison, and airport/aviation liaison. Telecom, financial, travel, identity, and biometric data are high-sensitivity and must require explicit authority and granular access controls.

## Security, privacy, and governance constraints

- Use RBAC + ABAC: role, unit, assignment, classification, purpose, case sensitivity, and time-bound access.
- Use MFA-ready SSO, least privilege, managed session controls, encryption in transit/at rest, KMS/HSM-style key boundaries, field masking, and break-glass access with a reason and after-the-fact review.
- Treat all partner data as purpose-limited. No direct partner database access, bulk/dragnet searches, continuous tracking, unbounded date ranges, or onward sharing without documented authority.
- Require human review for consequential decisions. Analytics can surface workload or data-quality signals only; do not score people for risk, credibility, guilt, or enforcement action.
- Preserve correction, dispute, source, and confidence information; support reversible merge rather than destructive identity consolidation.
- Design to support Zambian data-protection, electronic-transaction, records, criminal-procedure, and agency policies; legal counsel must confirm the applicable rules before production rollout.

## Visual design direction

Build a calm, premium, modern government operations console.

- Use a light, neutral base or restrained navy/white interface with one accessible teal/blue accent. Avoid military camouflage, movie-spy imagery, skulls, weapons, red-alert theatrics, dense neon dashboards, and fictitious agency badges.
- Use clear hierarchy, generous whitespace, 8px spacing rhythm, 12–14px body copy, highly legible tables, status chips, compact cards, and deliberate empty/error/loading states.
- Use the words **Government Service Bus** and **GSB service contract** in integration areas. Keep partner status clear: `Sandbox`, `Onboarding`, `Connected`, `Degraded`, `Offline`.
- Every sensitive action must show its purpose/approval context rather than bury it in an icon.
- Make responsive layouts for 1440px operations screens, 1024px laptop, and 390px mobile triage. Meet WCAG 2.2 AA.

## Suggested technical architecture

- Front end: TypeScript, React/Next.js, accessible component library, design tokens, client-side field masking only as a usability layer—not security.
- Backend: modular API services, relational transactional store, encrypted object store for media, policy-approved search index, event bus, immutable audit store, and observability stack.
- API: REST/JSON with OpenAPI; async events/webhooks for long-running GSB requests. Use generated clients, validation, typed error codes, and observability correlation IDs.
- Deployment: segregated development/test/production, synthetic test data outside production, secret manager, CI/CD security checks, SBOM, backups and recovery exercises.

## Acceptance checks

- A report can be created, triaged, assigned, investigated, closed, and placed into retention review with attributable audit history.
- Search never exposes unauthorised case/subject fields.
- Evidence chain of custody is complete and a digital file hash can be verified.
- A GSB request cannot be sent without case, purpose, allowed request type, scope, authority fields, and required approvals.
- Integration responses retain source/provenance and cannot automatically overwrite case facts.
- A compliance user can reconstruct all reads, changes, exports, approvals, and partner exchanges for a record.
- The UI clearly identifies all mock/sandbox integrations.

## Deliverables

1. A responsive, polished working prototype with realistic fictional data.
2. Design system/tokens and reusable components.
3. API contract stubs for case management and `gsb-gateway` service catalog/request lifecycle.
4. Seed data clearly labelled fictional and sandbox-only.
5. Developer README covering environment setup, threat model, access-control model, and how to replace mock adapters with formally approved GSB contracts.

Start by proposing the information architecture and data model, then implement the command centre, case registry, case workspace, GSB gateway, and audit log. Keep the interface operationally calm, transparent, and evidence-led.
