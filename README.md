# Sentinel Case Intelligence — Operations Console & GSB Gateway (Sandbox Prototype)

> **Important Transparency Notice:** This repository contains a **working sandbox prototype** with **synthetic seed data** and **mock Government Service Bus (GSB) adapters**. It is **not** connected to, approved by, or operated by SMART Zambia, Zambia Police, ZICTA, Immigration, Passport, NRC, airport, telecom, or mobile-money entities.

---

## 1. Information Architecture & Core Modules

Sentinel is structured as a calm, high-legibility operational console with **categorized, collapsible sidebar navigation** (WCAG 2.2 AA, responsive across `1440px` operations displays, `1024px` laptops, and `390px` mobile triage):

| Category | Module | Key Capabilities |
|---|---|---|
| **Case Operations** | **Command Centre** | Entitled case counts, SLA risk, supervisory approval queue with signed rationale, evidence vault summary, and GSB contract health. |
| | **New Report / Intake** | Guided report capture, safeguarding indicators, live non-destructive duplicate suggestions, and **offline-first durable local draft queue** with sync badge. |
| | **Case Registry & Search** | Permission-aware full-text & structured search with live RBAC + ABAC redaction and audited search logging. |
| | **Case Workspace** | 8-stage controlled lifecycle stepper, versioned notes with edit reason, immutable timeline, linked subjects/evidence/GSB requests, and legal hold controls. |
| **Entities & Custody** | **Subjects & Media Vault** | Entity types, provenance & verification states (`Unverified`, `Partially Verified`, `Verified`, `Contested`), audited field masking, reversible supervisor merges, and encrypted SHA-256 media upload (**biometric matching disabled**). |
| | **Evidence & Custody** | Physical/digital exhibit register, QR references, dual-acknowledgement transfers, and live Web Crypto SHA-256 hash verification. |
| **Government Service Bus** | **GSB Partner Gateway** | Catalog of 7 mock **GSB service contracts** (`Sandbox`, `Onboarding`, `Degraded`, `Offline`), policy-gated scoped request composer, approval-gated transmission, and human-in-the-loop response provenance review (no silent overwrite of local facts). |
| **Governance & Oversight** | **Workflow & Templates** | Canonical 8-stage state machine and configurable offence templates with SLA and escalation rules. |
| | **Audit & Retention** | Append-only cryptographically hash-chained audit stream, one-click chain integrity verifier, statutory retention schedules, legal holds, and audited JSON export. |

---

## 2. Core Data Model

Implemented in [`src/types/sentinel.ts`](src/types/sentinel.ts) and seeded with synthetic records in [`src/data/seedData.ts`](src/data/seedData.ts):

- `UserProfile`, `CaseRecord`, `ReportDraft`, `CaseNote`, `CaseTimelineEvent`, `CaseTask`
- `SubjectEntity`, `MediaAsset`
- `EvidenceItem`, `CustodyEvent`
- `GsbServiceContract`, `PartnerRequestRecord`, `PartnerResponseRecord`
- `ApprovalItem`, `RetentionPolicy`, `AuditEvent`

---

## 3. RBAC + ABAC Access-Control Model

Implemented in [`src/services/policyEngine.ts`](src/services/policyEngine.ts). Use the **Active Role Switcher** in the top bar to test enforcement live:

- **Case Supervisor** (`CONFIDENTIAL`): Views/edits unit cases, signs approval gates, executes reversible merges, manages legal holds.
- **Investigator** (`RESTRICTED`): Works assigned cases, drafts GSB partner requests, cannot self-approve GSB transmission.
- **Intake Officer** (`STANDARD`): Creates reports and safeguarding intakes; narratives on `RESTRICTED` / `CONFIDENTIAL` / `SEALED` cases are automatically redacted or excluded.
- **Evidence Officer** (`RESTRICTED`): Registers exhibits, verifies SHA-256 digests, and records dual-acknowledged custody transfers.
- **Partner Liaison (GSB)** (`RESTRICTED`): Monitors GSB service contracts and manages request lifecycle.
- **Compliance / Audit Officer** (`SEALED`): Independent read-only oversight across all cases, audit chains, and legal holds.
- **System Administrator** (`STANDARD`): **Cannot view operational case content by default** (separation of duties per PRD §4).

> **Production Note:** Client-side masking and policy evaluation in this prototype are a usability layer only. Production deployment must enforce all RBAC/ABAC decisions server-side at the API gateway / Policy Decision Point (PDP).

---

## 4. Threat Model Highlights

| Threat | Control Implemented / Designed |
|---|---|
| Unlawful or bulk partner data queries | Policy engine blocks wildcards, missing legal basis, missing case reference, and date windows exceeding contract limits. |
| Silent alteration of local case facts by partner APIs | GSB responses are stored encrypted with source/version/confidence and require explicit human review (`Accept & Attach Provenance`, `Attach as Note`, or `Dispute`). |
| Insider access to sealed or unassigned cases | RBAC + ABAC compartment checks; System Admins blocked from case narratives; every sensitive field reveal is audit-logged. |
| Evidence or audit log tampering | Web Crypto SHA-256 verification for digital exhibits; sequential hash-chained append-only audit stream with live integrity verification. |
| Unauthorized biometric surveillance | Automated face recognition and biometric matching are explicitly disabled in the base product (`biometricMatchingDisabled: true`). |

---

## 5. Replacing Mock GSB Adapters with Approved Production Contracts

1. Complete formal agency onboarding, Data-Sharing Agreements (DSAs), DPIA/PIA sign-off, and legal counsel review.
2. Obtain formal **Government Service Bus (GSB)** workload identity credentials, mTLS client certificates, and OAuth 2.1 client registrations via approved secret management (never commit secrets or `.env` files).
3. Implement a dedicated `gsb-gateway` service conforming to [`contracts/openapi-gsb-gateway.yaml`](contracts/openapi-gsb-gateway.yaml) with per-partner versioned adapters, circuit breakers, retry/dead-letter queues, and SIEM log forwarding.
4. Run contract tests against the official GSB staging/sandbox environment before flipping any contract status from `Sandbox` / `Onboarding` to `Connected`.

---

## 6. Local Development Setup

```bash
npm install
npm run check     # TypeScript strict type checking
npm run build     # Production Vite bundle
npm run dev       # Start local UI on http://localhost:5173
npm run server    # Optional: start local Sandbox API stub on http://localhost:4010
```

### OpenAPI Contracts
- Case Management API: [`contracts/openapi-case-management.yaml`](contracts/openapi-case-management.yaml)
- GSB Gateway API: [`contracts/openapi-gsb-gateway.yaml`](contracts/openapi-gsb-gateway.yaml)
