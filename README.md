CONSTRUCTION SITE JOURNAL
Digital Site Diary, Daily Reporting & Construction Management Platform
Product Concept & Complete System Specification

| Document Item | Specification |
| --- | --- |
| Product type | Web + mobile construction site journal / site diary platform |
| Primary purpose | Capture, organize, verify, approve, search and report daily construction-site activities |
| Primary users | Client/Owner, Project Manager, Site Engineer, Site Supervisor, Contractor, Foreman, QS, HSE Officer, Architect, Consultant, Workers, Admin |
| Core record | Daily Site Journal Entry |
| Key differentiator | A time-stamped, evidence-backed, approval-ready digital record of what happened on site |
| Deployment model | Cloud SaaS, with project-based access control and optional offline mobile capture |
| Target market | Construction companies, contractors, consultants, developers, project owners and public/private projects |
| Document status | Build-ready product requirements specification |


## 1. Executive Summary
The Construction Site Journal is a digital platform for recording the day-to-day reality of a construction project. It replaces fragmented paper diaries, WhatsApp updates, spreadsheets, scattered photographs and informal verbal reporting with one structured, searchable and auditable project record.
The system should allow authorized site personnel to create a daily journal entry covering work performed, workforce, equipment, materials, deliveries, weather, inspections, safety incidents, visitors, delays, instructions, progress, photographs, documents and issues. Entries can be reviewed and approved by the appropriate project authority and then become part of the project's permanent record.
The platform is not merely a form for writing a daily report. It should function as a project evidence system: every important event should be connected to a project, date, location/zone, responsible person, supporting evidence and workflow status.
The recommended product principle is: Record what happened. Attach evidence. Assign responsibility. Review it. Keep the history.

### 1.1 Problem Being Solved
- Site records are often written on paper and later lost, damaged or difficult to search.
- Daily reports may be created days after the actual work, reducing reliability.
- Photographs are stored separately from the written report and lack context.
- Site instructions and incidents can be buried in messaging applications.
- Project managers lack a consistent view across multiple sites.
- Contractors and consultants may disagree about when work, delays or instructions occurred.
- Manual monthly reporting consumes time and introduces transcription errors.
- There is limited traceability showing who entered, edited, reviewed or approved a record.
- Poor connectivity on construction sites makes cloud-only forms frustrating for field users.

### 1.2 Product Goal
Create a reliable digital site diary that becomes the project's chronological source of truth for daily site activities, evidence, decisions, progress and exceptions.

### 1.3 Core Product Principle
A journal entry should answer: What happened? Where? When? Who was involved? How much? What evidence exists? What went wrong? What was decided? Who must act next? Was the record reviewed and approved?

## 2. Product Scope

| Area | Included |
| --- | --- |
| Project setup | Projects, contracts, sites, phases, zones, work packages and project teams |
| Daily journal | Structured daily entry with narrative and structured records |
| Work activities | Activity, location, quantity, unit, progress, crew and notes |
| Labor | Workers, trades, headcount, hours, overtime and subcontractor labor |
| Equipment | Plant/equipment used, operating hours, downtime and fuel/usage notes |
| Materials | Delivered, received, used, rejected, remaining and storage information |
| Weather | Weather conditions, temperature/rain where available, work impact |
| Safety/HSE | Observations, incidents, near misses, toolbox talks and corrective actions |
| Quality | Inspections, tests, defects, NCRs and corrective actions |
| Visitors | Visitor log, organization, purpose, entry/exit and host |
| Instructions | Site instructions, RFIs, consultant/client directions and responses |
| Issues/delays | Issue register, delay events, cause, impact, owner and resolution |
| Photos/evidence | Timestamped photos, captions, location/zone and attachments |
| Progress | Daily quantities, milestones, completion percentages and progress notes |
| Approvals | Review, return for correction, approval, locking and audit history |
| Reporting | Daily, weekly, monthly and custom reports; PDF/Excel export |
| Notifications | Assignments, overdue actions, approvals, incidents and reminders |
| Dashboard | Project/site status, journal completion, issues, incidents and progress |
| Offline | Mobile field capture with synchronization when connectivity returns |


## 3. Users, Roles & Permissions

The application organizes all users across **6 functional authority levels** and **14 specialized roles**:

### 3.1 Role & Authority Level Matrix

| Level | Role | Demo Account | Primary Responsibilities & Functions | Project Visibility | Write Records | Approve Journals | Route / Endpoint |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **L1** | **Super Admin** | `superadmin@sitejournal.dev` | Platform health, tenant ops, security auditing, developer tools, provisions Org Admins | Platform-wide | No | No | `/super-admin/#health` |
| **L2** | **Organization Admin** | `admin@sitejournal.local` | Corporate governance, project & site creation, team invitations, company settings | All Projects | Yes | Yes (All Stages) | `/admin/#dashboard` |
| **L3** | **Project Manager** | `pm@sitejournal.local` | Project execution lead, schedule & delay resolution, final sign-off, team allocations | Allocated | Yes | Yes (Final Stage) | `/project-manager/#dashboard` |
| **L3** | **Site Engineer** | `engineer@sitejournal.local` | Technical supervision, 1st-stage review, RFIs/instructions, QA tests, material verification | Allocated | Yes | Yes (Stage 1) | `/site-engineer/#dashboard` |
| **L3** | **Project Owner / Client** | `client@sitejournal.local` | Client governance, milestone progress tracking, final sign-off, read-only field registers | Allocated | No | Yes (Final Sign-off) | `/client/#dashboard` |
| **L3** | **Architect / Consultant** | *(Invite via Team)* | Design compliance, architectural specifications, RFI responses, consultant approvals | Allocated | No | Yes (Consultant) | `/consultant/#dashboard` |
| **L4** | **Site Supervisor** | `supervisor@sitejournal.local` | Daily journal diary lead, logs activities, labor, plant, safety, weather, submits journal | Allocated | Yes | No (Submit only) | `/site-supervisor/#dashboard` |
| **L4** | **Foreman** | *(Invite via Team)* | Crew workforce logging, work hours, overtime, equipment usage, material consumption | Allocated | Yes | No | `/foreman/#dashboard` |
| **L4** | **Contractor / Sub** | *(Invite via Team)* | Trade package reporting, labor headcounts, plant hours, installed quantities | Allocated | Yes | No | `/subcontractor/#dashboard` |
| **L4** | **Worker** | *(Invite via Team)* | Field personnel shift info, active work package notices, safety toolbox talks | Allocated | No | No | `/worker/#dashboard` |
| **L5** | **HSE Officer** | `hse@sitejournal.local` | Health & safety governance, toolbox talks, incident reports, PPE & visitor logs | Allocated | Yes | No | `/hse-officer/#dashboard` |
| **L5** | **Quality Engineer** | `quality@sitejournal.local` | Quality assurance, inspection pass/fail, defect tracking, Non-Conformance Reports (NCRs) | Allocated | Yes | No | `/quality-engineer/#dashboard` |
| **L5** | **Quantity Surveyor** | *(Invite via Team)* | Installed quantity audits, target variance analysis, material reconciliations, reports | Allocated | Yes | No | `/quantity-surveyor/#dashboard` |
| **L6** | **Auditor / Read-only** | *(Invite via Team)* | Independent compliance review, immutable audit trail verification, data exports | Allocated | No | No | `/auditor/#dashboard` |

*Note: All demo accounts use the standard password **`SiteJournal2026!`**.*

### 3.2 Detailed Functional Breakdown by Role

#### 1. Platform Super Admin (`/super-admin/`)
- **Operations & Security:** Monitors database connections, active user sessions, failed login attempts (locked accounts), and error logs.
- **Admin Provisioning:** Creates, activates, deactivates, and resets Organization Admins.
- **System Maintenance:** Triggers demo database resets and inspects immutable system activity logs.
- **Endpoints:** `#health`, `#admins`, `#security`, `#workspace`, `#support`, `#activity`.

#### 2. Organization Admin (`/admin/`)
- **Project Setup:** Creates and configures projects, contract details, site locations, and work zones.
- **Team Management:** Invites new staff, assigns any company role, and sets project access boundaries.
- **Approvals & Governance:** Can review and approve daily journals at any workflow stage (Stage 1 and Final).
- **Workspace Settings:** Configures daily journal submission deadlines, approval policies (single vs. two-level), and working days.
- **Endpoints:** Full access across all 18 views (`#dashboard`, `#projects`, `#approvals`, `#team`, `#settings`, `#audit`, etc.).

#### 3. Project Manager (`/project-manager/`)
- **Delivery Control Desk:** Real-time visibility into journal compliance %, pending approvals, schedule delays, and critical safety/quality items.
- **Approvals & Sign-off:** Grants final approval and locking on submitted daily site journals.
- **Issue & Delay Management:** Logs and assigns delay causes (weather, material shortage, equipment breakdown, design hold) and tracks lost work hours.
- **Team Allocation:** Assigns Site Supervisors and Foremen to projects.
- **Endpoints:** `#dashboard`, `#projects`, `#approvals`, `#issues`, `#instructions`, `#reports`, `#team`, `#audit`.

#### 4. Site Engineer (`/site-engineer/`)
- **Technical Review (Stage 1):** Performs first-line technical verification of submitted daily site journals before escalation to the PM.
- **Technical Registers:** Manages RFIs / Site Instructions, responses, QA inspections, and material deliveries.
- **Activities & Progress:** Records and verifies completed work packages against planned target quantities.
- **Endpoints:** `#dashboard`, `#projects`, `#journal`, `#history`, `#activities`, `#resources`, `#materials`, `#quality`, `#instructions`, `#issues`, `#evidence`, `#approvals`, `#reports`.

#### 5. Project Owner / Client (`/client/`)
- **Governance & Monitoring:** Executive summary of overall project progress %, active milestone delays, and audited daily journals.
- **Client Sign-off:** Can provide final client-level approval on daily site diaries.
- **Evidence Inspection:** Browses high-resolution, timestamped photo evidence and site diary history.
- **Endpoints:** `#dashboard`, `#projects`, `#history`, `#instructions`, `#issues`, `#evidence`, `#approvals`, `#reports`.

#### 6. Site Supervisor (`/site-supervisor/`)
- **Daily Site Diary Execution:** Runs the primary daily journal (`#journal`), logs shift weather, narrative summary, workforce counts, and photos.
- **Activity Logging:** Records daily installed quantities with standard work package tags and variance calculation.
- **Submission:** Submits the completed daily journal for engineering and management approval upon shift completion.
- **Endpoints:** `#dashboard`, `#journal`, `#history`, `#activities`, `#resources`, `#materials`, `#safety`, `#visitors`, `#issues`, `#evidence`.

#### 7. HSE Officer (`/hse-officer/`)
- **Safety Control Center:** Logs toolbox talks, site safety observations, near misses, and safety stoppage incidents.
- **Visitor Induction & PPE:** Manages the visitor access log, ensuring mandatory PPE and safety inductions are recorded.
- **Safety Reporting:** Generates safety compliance summaries and tracks corrective actions.
- **Endpoints:** `#dashboard`, `#journal`, `#history`, `#safety`, `#visitors`, `#issues`, `#evidence`, `#reports`.

#### 8. Quality Engineer (`/quality-engineer/`)
- **Quality Control & Testing:** Logs QA/QC inspections, material tests (concrete slump, compaction, tensile tests), and pass/fail results.
- **Non-Conformance Reports (NCRs):** Issues NCR tickets with drawing references, defect descriptions, and required corrective actions.
- **Endpoints:** `#dashboard`, `#journal`, `#history`, `#quality`, `#issues`, `#evidence`, `#reports`.

#### 9. Quantity Surveyor (`/quantity-surveyor/`)
- **Commercial & Quantity Audits:** Tracks installed quantities against planned targets, unit rates, and delivery note receipts.
- **Material Reconciliation:** Verifies quantities delivered, used on site, stored, or rejected.
- **Endpoints:** `#dashboard`, `#journal`, `#history`, `#activities`, `#materials`, `#reports`.

#### 10. Architect / Consultant (`/consultant/`)
- **Design & Technical Review:** Reviews quality records, responds to RFIs and contractor technical queries, and provides consultant sign-off.
- **Endpoints:** `#dashboard`, `#projects`, `#history`, `#quality`, `#instructions`, `#issues`, `#evidence`, `#approvals`, `#reports`.

#### 11. Contractor / Subcontractor (`/subcontractor/`)
- **Package Reporting:** Enters daily trade labor headcount, overtime hours, machinery utilization, and installed work package output.
- **Endpoints:** `#dashboard`, `#journal`, `#history`, `#activities`, `#resources`, `#materials`, `#issues`, `#evidence`.

#### 12. Foreman (`/foreman/`)
- **Field Crew Capture:** Logs labor attendance by trade/contractor, equipment operating & idle hours, and material usage.
- **Endpoints:** `#dashboard`, `#journal`, `#history`, `#activities`, `#resources`, `#materials`, `#issues`.

#### 13. Worker (`/worker/`)
- **Field Transparency:** Read-only view of today's active journal, shift hours, and safety notices.
- **Endpoints:** `#dashboard`, `#journal`, `#safety`.

#### 14. Auditor / Read-Only (`/auditor/`)
- **Independent Inspection:** Complete read-only access to all historic daily journals, statistical reports, and the immutable system audit trail.
- **Endpoints:** `#dashboard`, `#history`, `#reports`, `#audit`.

---

### 3.3 Authentication & Password Self-Service

- **Self-Service Password Reset:** Users can click **"Forgot your password?"** on the login screen to receive a secure, time-limited reset token and set a new password without administrator intervention.
- **Admin Password Controls:** Organization Admins and Project Managers can also directly set temporary passwords or generate one-click reset links from the Team Management panel (`#team`).
- **Account Lockout:** Accounts are temporarily locked after 5 consecutive failed login attempts to prevent brute-force attacks.

---

### 3.4 Role Flow Charts

These charts match the current Site Journal build: local login, role-filtered navigation, journal workflow, and Super Admin control of Organization Admins.

#### Sign-in and home screen

```mermaid
flowchart TD
  A[Open Site Journal] --> B[Login]
  B --> C{Credentials valid and account active?}
  C -->|No| B
  B --> D[Forgot password]
  D --> E[Set new password on this device]
  E --> B
  C -->|Yes| F{Role}
  F -->|Super Admin| G[Admin Panel]
  F -->|Organization Admin or Project Manager| H[Command Center - all modules]
  F -->|Site Engineer| I[Command Center - technical + approvals]
  F -->|Site Supervisor| J[Command Center - field journal]
  F -->|Foreman| K[Command Center - crew journal]
  F -->|HSE Officer| L[Command Center - safety]
  F -->|Quality Engineer| M[Command Center - quality]
  F -->|Quantity Surveyor| N[Command Center - quantities]
  F -->|Architect or Consultant| O[Command Center - review]
  F -->|Project Owner or Client| P[Command Center - oversight]
  F -->|Contractor or Subcontractor| Q[Command Center - assigned work]
  F -->|Worker| R[Command Center - limited journal]
  F -->|Auditor| S[Command Center - read-only audit]
```

#### Daily journal lifecycle

```mermaid
flowchart TD
  A[Open today's journal] --> B[Draft]
  B --> C[Record summary, weather, activities, labor, equipment, materials, HSE, quality, visitors, issues, photos]
  C --> D{Required fields complete?}
  D -->|No| B
  D -->|Yes| E[Submit for review]
  E --> F[Submitted]
  F --> G{Reviewer}
  G -->|Return with comments| H[Returned]
  H --> B
  G -->|Approve| I[Approved]
  I --> J[Lock]
  J --> K[Locked historical record]
  K --> L[Amend with reason]
  L --> M[Amended]
  M --> F
  B --> N[Void with reason]
  F --> N
  I --> N
```

Who can act on the journal:

| Action | Who |
| --- | --- |
| Create / edit draft, returned or amended journals | Organization Admin, Project Manager, Site Engineer, Site Supervisor, Foreman, QS, HSE, Quality Engineer, Architect/Consultant, Contractor |
| Submit | Same as create/edit |
| Approve, return, lock | Organization Admin, Project Manager, Site Engineer, Project Owner/Client, Architect/Consultant |
| Amend an approved/locked journal | Create/edit roles |
| Void | Organization Admin, Project Manager |
| Read-only | Super Admin (platform only), Worker, Auditor, Project Owner/Client (no field CRUD) |
| Cannot approve own journal | Everyone except Organization Admin |

#### Super Admin — developer

Controls the workspace. End users never see this panel or the Online / Saved locally status. Super Admin does not fill daily journals or site registers.

```mermaid
flowchart TD
  A[Login as Super Admin] --> B[Admin Panel]
  B --> C[Register Organization Admin]
  B --> D[Create any role including Super Admin]
  B --> E[Edit, deactivate or delete any user]
  B --> F[Reset demo data]
  B --> G[See Online / Saved locally diagnostics]
  C --> H[Admin can sign in and run the company workspace]
  B --> I[Projects and sites]
  B --> J[Statistics with project and date filters]
  B --> K[Settings]
  B --> L[Audit trail with activity filters]
```

**Functions:** Admin Panel (system overview, account management, activity log); create any role; edit / deactivate / reset password / delete users; filter accounts and logs; projects and sites; workspace statistics with pie/bar charts and CSV; settings. No daily journal, registers, approvals or Command Center.

#### Organization Admin

Runs the company workspace after Super Admin creates the account.

```mermaid
flowchart TD
  A[Login as Organization Admin] --> B[Command Center]
  B --> C[Projects and sites]
  C --> C1[Create / edit / delete project]
  C --> C2[Add / edit site and zone]
  B --> D[Team and roles]
  D --> D1[Invite PM, engineer, supervisor, foreman, specialists]
  D --> D2[Cannot create Super Admin or another Organization Admin]
  B --> E[Daily journal and all registers]
  B --> F[Approvals]
  F --> F1[Approve or return submitted journals]
  B --> G[Reports, settings, audit trail]
```

**Functions:** All screens except Admin Panel. CRUD on projects, sites, zones, journals and registers. Invite operational staff. Approve, lock, amend, void. Settings and audit.

#### Project Manager

Same screens as Organization Admin. Manages delivery, not the developer console.

```mermaid
flowchart TD
  A[Login as Project Manager] --> B[Command Center]
  B --> C[Projects, sites, team]
  B --> D[Today's journal]
  B --> E[Approvals queue]
  E --> F[Review / approve / return]
  B --> G[Reports and audit]
```

**Functions:** Full project access; invite non-admin staff; review and approve journals; reports and settings.

#### Project Owner / Client

Oversight only. Cannot write field records.

```mermaid
flowchart TD
  A[Login as Owner / Client] --> B[Command Center]
  B --> C[Projects and history]
  B --> D[Instructions / RFIs]
  B --> E[Issues and evidence]
  B --> F[Approvals and reports]
  F --> G[Approve or return a submitted journal]
```

**Functions:** View dashboards, history, instructions, issues, evidence, reports. Approve or return. No create/edit/delete on registers.

#### Site Engineer

Technical record and first-line approval.

```mermaid
flowchart TD
  A[Login as Site Engineer] --> B[Command Center]
  B --> C[Projects and sites]
  B --> D[Daily journal]
  D --> D1[Summary, activities, labor, equipment, materials]
  D --> D2[Quality, instructions, issues, evidence]
  B --> E[Approvals]
  E --> F[Approve or return]
  B --> G[Reports]
```

**Functions:** Journal CRUD; activities, resources, materials, quality, instructions, issues, evidence; edit projects/sites/zones; approve journals. No HSE, visitors, team, settings or audit.

#### Site Supervisor

Daily field operations.

```mermaid
flowchart TD
  A[Login as Site Supervisor] --> B[Command Center]
  B --> C[Today's journal]
  C --> C1[Summary and weather]
  C --> C2[Activities, labor, equipment, materials]
  C --> C3[Safety, visitors, issues, photos]
  C --> D[Submit for review]
  B --> E[History]
```

**Functions:** Create and submit the daily journal. CRUD on activities, labor, equipment, materials, safety, visitors, issues and evidence. No approvals, quality, RFIs, reports, team or settings.

#### Foreman

Crew and activity reporting.

```mermaid
flowchart TD
  A[Login as Foreman] --> B[Command Center]
  B --> C[Today's journal]
  C --> C1[Summary]
  C --> C2[Activities]
  C --> C3[Labor and equipment]
  C --> C4[Issues]
  C --> D[Submit]
  B --> E[History]
```

**Functions:** Journal, activities, labor/equipment, issues. Cannot open safety, materials, quality, visitors, evidence, approvals or admin screens. Photo/safety checks are not required for this role to submit.

#### Quantity Surveyor

Quantities and cost evidence.

```mermaid
flowchart TD
  A[Login as QS] --> B[Command Center]
  B --> C[Journal]
  B --> D[Activities]
  B --> E[Materials]
  B --> F[Reports / CSV export]
```

**Functions:** Journal, activities, materials, reports. No HSE, quality, team or approvals.

#### HSE Officer

Safety as a first-class record.

```mermaid
flowchart TD
  A[Login as HSE Officer] --> B[Command Center]
  B --> C[Journal]
  B --> D[Safety register]
  D --> D1[Toolbox, observation, incident, near miss]
  B --> E[Visitors]
  B --> F[Issues and evidence]
  B --> G[Safety report export]
```

**Functions:** Journal, safety, visitors, issues, evidence, reports. No labor/equipment, materials, quality or approvals.

#### Quality Engineer

Inspections, tests and NCRs.

```mermaid
flowchart TD
  A[Login as Quality Engineer] --> B[Command Center]
  B --> C[Journal]
  B --> D[Quality register]
  D --> D1[Inspection / test / NCR]
  B --> E[Issues and evidence]
  B --> F[Quality report export]
```

**Functions:** Journal, quality, issues, evidence, reports. No HSE, labor or approvals.

#### Architect / Consultant

Technical oversight and selected approvals.

```mermaid
flowchart TD
  A[Login as Architect / Consultant] --> B[Command Center]
  B --> C[Projects]
  B --> D[Quality, instructions, issues, evidence]
  B --> E[Approvals]
  E --> F[Approve or return]
  B --> G[Reports]
```

**Functions:** View/edit quality, RFIs, issues and evidence. Approve journals. No daily labor/equipment capture, team or settings.

#### Contractor / Subcontractor

Report assigned package work.

```mermaid
flowchart TD
  A[Login as Contractor] --> B[Command Center]
  B --> C[Journal]
  C --> C1[Activities]
  C --> C2[Labor and equipment]
  C --> C3[Materials]
  C --> C4[Issues and photos]
  C --> D[Submit]
```

**Functions:** Journal, activities, resources, materials, issues, evidence. No approvals, HSE, quality, team or settings.

#### Worker

Limited participation. Read-only on records.

```mermaid
flowchart TD
  A[Login as Worker] --> B[Command Center]
  B --> C[View today's journal]
  B --> D[View safety]
```

**Functions:** Dashboard, journal and safety screens only. Cannot create, edit or delete records and cannot submit or approve.

#### Auditor / Read-only

Independent review.

```mermaid
flowchart TD
  A[Login as Auditor] --> B[Command Center]
  B --> C[Journal history]
  B --> D[Reports]
  B --> E[Audit trail]
```

**Functions:** History, reports and audit only. No journal editor, registers, team, settings or approvals.

#### How roles work together on a typical day

```mermaid
flowchart LR
  subgraph Field
    FM[Foreman records crew and activities]
    SV[Supervisor completes journal, HSE, visitors, photos]
    CT[Contractor reports package work]
  end
  subgraph Specialists
    HSE[HSE records incidents]
    QE[Quality records inspections]
    QS[QS checks quantities and materials]
  end
  subgraph Review
    EN[Site Engineer reviews]
    PM[Project Manager approves]
    AR[Architect / Client may approve]
  end
  subgraph Control
    OA[Organization Admin manages users and projects]
    SA[Super Admin registers admins]
  end
  FM --> SV
  CT --> SV
  HSE --> SV
  QE --> SV
  SV --> EN
  EN --> PM
  PM --> AR
  SA --> OA
  OA --> SV
  QS --> PM
```

## 4. Project Structure
The data model should support projects of different sizes. A small project may have one site and a few zones; a major project may have multiple sites, buildings, floors, blocks, work packages and contractors.
- Organization → Project → Site → Zone/Area → Work Package → Activity
- Project → Contract → Contractor/Subcontractor
- Project → Users/Teams
- Project → Journal Entries
- Journal Entry → Activities, Labor, Equipment, Materials, Weather, Safety, Quality, Visitors, Instructions, Issues, Photos and Attachments

### 4.1 Project Setup Fields
- Project name and project code
- Client/owner
- Main contractor
- Consultant/architect
- Project location
- Contract number
- Start date and planned completion date
- Contract value (optional/restricted)
- Project status
- Site timezone
- Working days and standard working hours
- Project description
- Sites, zones, buildings, floors and work packages
- Project-specific journal templates
- Approval workflow

## 5. Daily Site Journal — Core Concept
The Daily Site Journal is the central record. One journal normally represents one site for one working date, although the architecture should support multiple site entries per day when a project has multiple locations.

| Section | What it records |
| --- | --- |
| Header | Project, site, journal date, shift, author, weather and status |
| Summary | Executive summary of the day's work |
| Work activities | Tasks completed, quantities, locations and progress |
| Labor | Headcount, trades, hours and subcontractors |
| Equipment | Equipment/plant used, hours, downtime and notes |
| Materials | Deliveries, receipts, usage, rejections and stock notes |
| Weather | Conditions and impact on work |
| Safety | Toolbox talks, observations, incidents and near misses |
| Quality | Inspections, tests, defects and NCRs |
| Visitors | Visitors and site access |
| Instructions | Instructions received or issued |
| Issues/delays | Problems, causes, impact and actions |
| Photos | Evidence with captions and context |
| Documents | Drawings, delivery notes, inspection forms and other files |
| Progress | Daily progress and milestone status |
| Actions | Open actions, owner and due date |
| Sign-off | Prepared by, reviewed by, approved by and timestamps |


## 6. Daily Journal Data Fields

### 6.1 Header
- Journal ID / unique number
- Project
- Site
- Date
- Shift: Day/Night/Other
- Prepared by
- Supervisor on duty
- Weather summary
- Overall status: Draft / Submitted / Returned / Approved / Locked
- Created timestamp
- Last updated timestamp

### 6.2 Daily Summary
- Summary of major work completed
- Key achievements
- Key problems
- Safety summary
- Quality summary
- Progress summary
- Important decisions
- Items requiring management attention

### 6.3 Work Activity Record

| Field | Example |
| --- | --- |
| Activity | Concrete casting — foundation footing |
| Work package | Block A Foundations |
| Location | Block A / Grid A1–A5 |
| Description | Footing reinforcement, formwork and concrete placement |
| Start time | 08:00 |
| End time | 16:30 |
| Quantity | 42 |
| Unit | m³ |
| Planned quantity | 50 m³ |
| Daily progress | 84% of planned daily quantity |
| Crew | Carpenters, steel fixers, concrete crew |
| Responsible person | Site Engineer |
| Status | Completed / In progress / Delayed |
| Evidence | Photos, inspection request, delivery note |
| Notes | Waiting time caused by concrete truck delay |


## 7. Labor / Workforce Management
The journal should capture the workforce present on site without turning the journal into a full payroll system. Payroll can be integrated later.
- Company/contractor
- Trade/category
- Number of workers
- Number of supervisors
- Hours worked
- Overtime hours
- Shift
- Work area
- Activity performed
- Absent/late notes where required
- Worker safety/toolbox acknowledgement where applicable
Example categories: engineers, foremen, masons, carpenters, steel fixers, electricians, plumbers, welders, machine operators, laborers, surveyors and HSE personnel.

## 8. Equipment & Plant
- Equipment name/type
- Asset/equipment ID
- Owner or contractor
- Operator
- Location
- Start/end operating time
- Operating hours
- Idle hours
- Downtime
- Reason for downtime
- Fuel/energy usage if tracked
- Maintenance issue
- Photo/evidence
- Status: Available / In use / Idle / Breakdown / Maintenance

## 9. Materials & Deliveries
- Material name
- Specification/grade
- Supplier
- Delivery note number
- Vehicle/reference number
- Quantity delivered
- Unit
- Quantity accepted
- Quantity rejected
- Reason for rejection
- Storage location
- Quantity used
- Remaining quantity if known
- Inspection/approval reference
- Delivery photos and documents
Material records should be linked to the journal date and work activity whenever possible so the project can later answer which material was delivered, where it went and what work it supported.

## 10. Weather & Environmental Conditions
- Morning condition
- Afternoon condition
- Rain occurrence and approximate duration
- Temperature where available
- Wind condition where relevant
- Site condition: dry/wet/muddy
- Weather impact on work
- Activities stopped or postponed
- Safety/environmental observations
Weather should support both manual entry and optional future weather API integration. Imported weather data must be labeled as externally sourced and should not silently replace site observations.

## 11. HSE / Safety Module
Safety information should be treated as a first-class record rather than a paragraph buried in the daily report.

| Record | Fields |
| --- | --- |
| Toolbox talk | Topic, time, presenter, attendees, acknowledgement |
| Safety observation | Observation, category, location, risk level, photo, corrective action |
| Near miss | Description, location, people involved, potential consequence, immediate action |
| Incident | Date/time, type, people involved, description, immediate response, severity, investigation status |
| Unsafe condition | Condition, location, risk, responsible party, due date |
| PPE issue | Person/team, missing PPE, action taken |
| Emergency | Type, time, response, escalation and outcome |
| Corrective action | Action, owner, due date, status, closure evidence |

Serious incidents should trigger immediate notifications and escalation. The platform must not imply that submitting a digital record is itself an adequate emergency response.

## 12. Quality Control Module
- Inspection request
- Inspection date/time
- Inspection type
- Location
- Drawing/specification reference
- Inspection checklist
- Inspector
- Result: Pass / Conditional / Fail
- Comments
- Test result
- Defect/NCR reference
- Corrective action
- Reinspection date
- Approval/sign-off
- Supporting photographs/documents

### 12.1 Examples
- Reinforcement inspection
- Formwork inspection
- Concrete pour inspection
- Blockwork inspection
- Waterproofing inspection
- Electrical installation inspection
- Plumbing pressure test
- Material approval
- Site measurement
- Snagging/defect inspection

## 13. Visitors & Access Log
- Visitor name
- Organization
- Phone/email if required
- Purpose
- Host
- Time in
- Time out
- Induction completed
- PPE issued
- Access area
- Signature/acknowledgement
- Photo/ID reference where legally and operationally appropriate

## 14. Site Instructions, RFIs & Communications
The platform should preserve important project instructions as structured records rather than relying on chat history.
- Instruction/RFI number
- Date/time
- Issued by
- Received by
- Subject
- Detailed instruction/question
- Related drawing/specification
- Location/work package
- Priority
- Required response date
- Response
- Attachments
- Status: Open / Responded / Closed
- Full audit history
Where messaging is integrated later, the system should store the authoritative record and reference the conversation rather than treating an informal chat message as automatically approved project instruction.

## 15. Issues, Delays & Disruptions
- Issue number
- Date/time discovered
- Category
- Description
- Location
- Cause
- Responsible party
- Affected activity
- Start of impact
- End of impact
- Estimated lost hours
- Estimated quantity/progress impact
- Commercial impact if tracked
- Evidence
- Immediate action
- Corrective action
- Owner
- Due date
- Status

### 15.1 Delay Categories
- Weather
- Material shortage
- Late delivery
- Equipment breakdown
- Labor shortage
- Design information
- Client/consultant instruction
- Inspection/approval delay
- Access/site condition
- Utility/service interruption
- Safety stoppage
- Subcontractor performance
- Other

## 16. Photo & Evidence Management
Photos are one of the most valuable parts of a digital site journal. The system should preserve context instead of treating images as generic attachments.
- Capture directly from mobile camera
- Upload from device
- Automatic upload timestamp
- Journal date association
- Project/site/zone association
- Optional GPS coordinates
- Caption
- Category
- Taken by
- Related activity/issue/inspection
- Before/after classification
- Evidence hash or integrity identifier where required
- Download/export
- Original file preservation
- Thumbnail generation
Recommended photo categories: Progress, Safety, Quality, Material, Equipment, Defect, Delivery, Inspection, Site Condition, Other.

## 17. Daily Journal Workflow
1. User opens the project and selects the site and date.
1. System creates a new journal or opens the existing draft.
1. User records weather and daily summary.
1. User records activities and progress.
1. User adds labor and equipment information.
1. User records materials and deliveries.
1. User records safety and quality events.
1. User records visitors, instructions, issues and delays.
1. User uploads photographs and supporting documents.
1. System validates required fields and highlights missing information.
1. User submits the journal for review.
1. Reviewer checks the entry and may return it with comments.
1. Author corrects and resubmits if necessary.
1. Authorized reviewer approves the journal.
1. System records approval timestamp and locks the approved version.
1. Later corrections create an amendment/version rather than silently changing the approved historical record.

## 18. Journal Status Model

| Status | Meaning | Can edit? | Next step |
| --- | --- | --- | --- |
| Draft | Being prepared | Yes | Submit |
| Submitted | Awaiting review | Limited/No depending on policy | Review |
| Returned | Reviewer requested correction | Yes | Resubmit |
| Approved | Accepted as official record | No direct editing | Amend if necessary |
| Locked | Historical record frozen | No | Create amendment |
| Amended | Approved record has controlled correction | Only through amendment workflow | Review/approve amendment |
| Voided | Record invalidated with reason | No | Retain audit history |


## 19. Review & Approval Workflow
- Configurable reviewer by project or site.
- Optional two-level approval: Site Engineer → Project Manager.
- Consultant/client approval can be required for selected records.
- Reviewer can comment on specific sections.
- Returned entries preserve the original submission and reviewer comments.
- Approval creates a signed/locked version.
- Amendments require reason, author, timestamp and reviewer.
- No user should be able to erase the audit trail.

## 20. Dashboards

### 20.1 Project Manager Dashboard
- Today's sites and journal completion
- Journals pending review
- Open issues and overdue actions
- Safety incidents/near misses
- Quality defects/NCRs
- Major delays
- Daily progress
- Material delivery exceptions
- Equipment breakdowns
- Recent instructions/RFIs
- Project timeline and milestones

### 20.2 Site Dashboard
- Today's journal status
- Work activities
- Labor count
- Equipment status
- Material deliveries
- Safety events
- Quality inspections
- Open issues
- Today's photos
- Pending actions

### 20.3 Executive Dashboard
- Projects at a glance
- Project health indicators
- Journal compliance
- Open high-risk issues
- Safety trend
- Progress trend
- Delay trend
- Contractor performance indicators
- Outstanding approvals

## 21. Reports

| Report | Output |
| --- | --- |
| Daily Site Journal | PDF / web / print |
| Weekly Site Report | PDF / Excel |
| Monthly Progress Report | PDF / Excel |
| Labor Report | Excel / CSV |
| Equipment Utilization | Excel / CSV |
| Material Delivery Report | Excel / CSV |
| Safety Report | PDF / Excel |
| Quality Report | PDF / Excel |
| Issue & Delay Register | Excel / PDF |
| Instruction/RFI Register | Excel / PDF |
| Photo Evidence Report | PDF |
| Visitor Log | PDF / Excel |
| Project Audit Report | PDF / CSV |

Reports should be generated from structured records, not from manually retyping the journal. PDF reports should include project metadata, date, author, approval status and a report generation timestamp.

## 22. Notifications & Alerts
- Journal not started by configured deadline
- Journal incomplete
- Journal submitted
- Journal returned for correction
- Journal approved
- High-risk safety incident
- Overdue corrective action
- Inspection due
- RFI/instruction response due
- Issue due date approaching
- Material delivery exception
- Equipment breakdown
- Project milestone approaching
Notification channels can include in-app notifications, email and optional SMS/WhatsApp integrations. Critical safety escalation should use a channel appropriate to the organization's emergency procedure.

## 23. Mobile Application / Field Experience
The mobile experience is critical because the person creating the journal may be standing in dust, rain, noise or an area with poor connectivity. The interface must therefore prioritize speed and large, simple controls.
- Quick-create today's journal
- One-tap photo capture
- Voice-to-text for notes where supported
- Offline draft storage
- Background synchronization
- Sync status indicator
- Conflict handling
- Large buttons and readable forms
- Minimal typing
- Reusable templates
- Recently used activities
- Camera/gallery evidence picker
- Location/zone selection
- Fast incident reporting

### 23.1 Offline Sync Principle
Field users should be able to create records offline. Each locally created record receives a client-generated UUID and local timestamp. When connectivity returns, the client synchronizes with the server. The backend must prevent duplicate creation and preserve the original event time.
- Local queue of unsynchronized records
- Upload status: Pending / Uploading / Synced / Failed
- Retry mechanism
- Idempotency keys
- Conflict resolution
- User-visible sync errors
- Photo upload queue
- Last successful synchronization timestamp

## 24. Web Application Screens

| Screen | Main content |
| --- | --- |
| Login/Register | Authentication, organization selection, password reset, MFA |
| Home Dashboard | Projects, today's tasks, alerts and pending approvals |
| Projects | Project list, status and access |
| Project Overview | Sites, progress, journals, issues and recent activity |
| Site Overview | Today's journal, activities, safety, quality and photos |
| New Journal | Step-by-step daily journal form |
| Journal Details | Full entry, evidence, comments, approval history |
| Activity Log | Activities, quantities and progress |
| Labor | Workforce records |
| Equipment | Plant/equipment records |
| Materials | Deliveries and usage |
| Safety | Incidents, observations, near misses and actions |
| Quality | Inspections, tests, defects and NCRs |
| Visitors | Visitor/access records |
| Instructions/RFIs | Requests, instructions and responses |
| Issues/Delays | Issue register and action tracking |
| Photos/Documents | Evidence library |
| Reports | Generate, filter and export reports |
| Users & Roles | Project team and permissions |
| Settings | Templates, workflows, categories and project configuration |
| Audit Log | Immutable activity history |


## 25. Recommended Technical Architecture
A modular web architecture is recommended, with a mobile-first field client and a secure backend API. The platform should be designed so that reporting, file storage, notifications and integrations can scale independently.

| Layer | Recommended responsibility |
| --- | --- |
| Web frontend | Project dashboards, forms, reports, administration |
| Mobile app/PWA | Offline field capture, camera, fast journal entry |
| API/backend | Business logic, authorization, workflow and integrations |
| Database | Projects, journals, users, activities, issues and audit data |
| Object storage | Photos, PDFs, drawings and attachments |
| Authentication | Identity, sessions, MFA, password recovery |
| Notification service | Email/SMS/push/in-app notifications |
| Report service | PDF/Excel generation |
| Search | Full-text and filtered project record search |
| Background jobs | Sync processing, report generation, notifications |
| Audit service | Immutable event history |
| Monitoring | Errors, performance, uptime and security events |


### 25.1 Suggested Technology Options
One practical stack is React/Next.js for the web interface, React Native or Flutter for mobile, Node.js/NestJS or a comparable backend, PostgreSQL for transactional data, object storage such as S3-compatible storage for evidence, Redis for queues/cache where required, and WebSocket/push services for real-time updates. The exact stack can change without changing the product requirements.
For a first build, avoid unnecessary microservices. A well-structured modular monolith is likely faster and cheaper to develop, test and operate. Split services only when scale or operational requirements justify it.

## 26. Core Database Model
The following is a build-oriented starting model. The final schema should be normalized where appropriate while keeping reporting queries practical.

| Table | Purpose |
| --- | --- |
| organizations | Companies/tenants using the platform |
| users | User identities |
| roles | Permission roles |
| permissions | Atomic permissions |
| user_roles | User-role assignments |
| projects | Construction projects |
| project_members | Project-level access |
| sites | Physical project sites |
| zones | Buildings/areas/floors/zones |
| work_packages | Scopes/packages |
| activities | Reusable/project activities |
| journal_entries | Daily site journals |
| journal_activities | Activities performed in a journal |
| labor_records | Daily workforce records |
| equipment | Equipment master records |
| equipment_logs | Daily equipment usage |
| materials | Material master records |
| material_deliveries | Material deliveries |
| material_usage | Material consumption records |
| weather_records | Daily weather observations |
| safety_records | Safety observations/incidents/near misses |
| safety_actions | Corrective actions |
| quality_inspections | Inspections/tests |
| quality_defects | Defects/NCRs |
| visitors | Visitor records |
| instructions | Site instructions |
| rfis | Requests for information |
| issues | Issues and delays |
| issue_actions | Actions assigned from issues |
| photos | Photo evidence |
| documents | Uploaded files |
| comments | Comments on records |
| approvals | Review/approval records |
| amendments | Controlled changes to approved records |
| notifications | User notifications |
| report_jobs | Generated report requests |
| audit_logs | Immutable audit events |
| project_templates | Journal/configuration templates |
| activity_categories | Activity categories |
| contractors | Contractors/subcontractors |
| contacts | Project contacts |


## 27. Important Database Relationships
- One organization has many projects.
- One project has many sites.
- One site has many zones.
- One project has many project members.
- One site has many journal entries.
- One journal entry has many activities, labor records, equipment logs and material deliveries.
- One journal entry can have many safety and quality records.
- One journal entry can have many photos and documents.
- One issue can have many actions and comments.
- One inspection can generate defects or corrective actions.
- One journal has a review/approval history.
- One approved journal can have multiple controlled amendments.
- Every important mutation creates an audit event.

## 28. API Requirements

| API area | Examples |
| --- | --- |
| Auth | register, login, refresh, logout, MFA, password reset |
| Organizations | organizations, users, roles, invitations |
| Projects | projects, sites, zones, members |
| Journals | create, update, submit, review, approve, amend |
| Activities | activity catalog, journal activities, quantities |
| Labor | workforce records |
| Equipment | equipment and usage logs |
| Materials | deliveries, usage, approvals |
| Safety | incidents, observations, near misses, actions |
| Quality | inspections, defects, NCRs |
| Issues | issues, delays, actions |
| Instructions/RFIs | create, respond, close |
| Evidence | upload, metadata, download, thumbnails |
| Reports | generate, status, download |
| Notifications | list, read, preferences |
| Audit | authorized audit queries |
| Search | global/project search and filters |


## 29. Security & Data Protection
- Strong authentication and secure session handling.
- Role-based access control.
- Tenant isolation so one organization's records cannot leak to another.
- Encryption in transit and at rest.
- Secure object-storage access using signed URLs or equivalent.
- Server-side authorization on every protected operation.
- Input validation and output encoding.
- Protection against SQL injection, XSS, CSRF and common API abuse.
- Rate limiting and brute-force protection.
- Audit logs for important actions.
- Backup and disaster recovery procedures.
- Defined retention and deletion policies.
- Controlled export of project data.
- Secure handling of worker and visitor personal information.
- Optional MFA for administrators and approval roles.
- No silent deletion of approved project records.
For Rwanda deployments, the final implementation should be reviewed against applicable local requirements for personal data protection, employment/workplace records, construction documentation, contractual record keeping and any client/public-sector requirements. Legal requirements should be confirmed before production launch.

## 30. Audit Trail
The audit trail is a core trust feature. It should record who performed an action, what record was affected, what happened, when it happened and, where appropriate, the previous and new values.
- Login/logout events where appropriate
- Record creation
- Record edits
- Record deletion/voiding
- Submission
- Return for correction
- Approval
- Amendment
- Permission changes
- User invitations/removals
- File uploads/deletions
- Exports
- Report generation
- Security events

## 31. Search & Filtering
- Search by project
- Search by site/zone
- Search by date range
- Search by activity
- Search by person
- Search by contractor
- Search by issue
- Search by instruction/RFI number
- Search by journal status
- Search by safety category
- Search by quality status
- Search photo captions
- Search report/document metadata
A user should be able to answer questions such as: 'Show all delays caused by material shortages on Block B during July' or 'Find every journal entry containing concrete delivery records for this project.'

## 32. Templates & Configurability
Different projects have different reporting requirements. The platform should therefore support configurable journal templates.
- Required vs optional fields
- Project-specific activity categories
- Project-specific safety categories
- Project-specific quality checklists
- Approval levels
- Working hours and journal deadline
- Custom fields
- Custom report sections
- Default weather fields
- Required evidence rules
- Role-specific visibility

## 33. Integrations — Future Ready
- Accounting/ERP systems
- Document management systems
- Cloud storage
- Email
- SMS
- WhatsApp Business where appropriate
- Weather APIs
- GPS/maps
- Project scheduling software
- BIM/CDE platforms
- Time attendance systems
- Procurement systems
- IoT equipment telemetry
- Digital signature providers
Integrations should use documented APIs/webhooks and must not make the core journal dependent on a third-party service.

## 34. MVP — What to Build First
The first version should prove the daily journal workflow before attempting advanced BIM, AI or IoT features.

### 34.1 MVP — User & Organization
- Registration/login
- Organization creation
- User invitation
- Roles and permissions
- Project membership

### 34.2 MVP — Project
- Create project
- Create sites and zones
- Add team members
- Project settings

### 34.3 MVP — Journal
- Create daily journal
- Daily summary
- Activities
- Labor
- Equipment
- Materials
- Weather
- Safety
- Quality
- Visitors
- Instructions
- Issues/delays
- Photos/documents
- Submit/review/approve

### 34.4 MVP — Reporting
- Daily journal PDF
- Journal list/filtering
- Project dashboard
- Export to Excel/CSV
- Audit history

### 34.5 MVP — Mobile
- Responsive mobile web or PWA
- Camera capture
- Offline draft
- Synchronization
- Fast activity/labor entry

## 35. Phase 2
- Dedicated mobile apps
- Advanced offline synchronization
- Employer/contractor portals
- Advanced dashboards
- Custom report builder
- Automated reminders
- Digital signatures
- Weather API integration
- Advanced issue analytics
- Approval workflows by project type
- Bulk imports/exports

## 36. Phase 3
- BIM/model integration
- Map/GIS site visualization
- IoT equipment integration
- Computer vision for progress evidence
- AI-assisted report summaries
- AI anomaly detection
- Predictive delay analytics
- Schedule integration
- Cost and earned-value integrations
- External API marketplace
AI should summarize and detect patterns, not invent site facts. Generated summaries should always be traceable to underlying journal records.

## 37. AI Opportunities
- Convert voice notes into structured journal text.
- Suggest activity categories from free-text descriptions.
- Detect missing required information.
- Summarize the daily journal for management.
- Identify repeated issues and delay patterns.
- Summarize safety observations.
- Extract delivery information from uploaded documents.
- Suggest report sections from structured data.
- Compare planned vs reported progress where schedule data is available.
- Flag suspicious inconsistencies such as an activity marked complete while the associated inspection is failed.
Every AI-generated item should be labeled as AI-assisted and remain editable/confirmable by a human.

## 38. Business Model

| Model | Description |
| --- | --- |
| Per project | Monthly fee per active project |
| Per organization | Tiered plan based on users/projects/storage |
| Per user | Seat-based pricing |
| Usage-based | Charge based on journal volume, storage or reports |
| Enterprise | Custom pricing, SSO, integrations, SLA and dedicated support |
| Freemium/Trial | Limited project or user count to demonstrate the product |

A practical commercial approach is a project-based subscription with included users and storage, plus enterprise features for large contractors.

## 39. Non-Functional Requirements

| Requirement | Target |
| --- | --- |
| Availability | Designed for high availability appropriate to SaaS tier |
| Performance | Normal dashboard interactions should feel near-instant under normal load |
| Mobile usability | Core journal capture must be usable on phones |
| Offline capability | Core field capture should work without continuous internet |
| Scalability | Support multiple organizations and projects without redesign |
| Security | OWASP-aligned secure development practices |
| Auditability | Critical actions traceable |
| Backup | Automated backups with tested restoration |
| Observability | Application logs, metrics and error tracking |
| Accessibility | Readable forms, keyboard support where applicable, sufficient contrast |
| Localization | Date/time, units, language and project-specific formatting should be configurable |


## 40. Key Business Rules
- A journal belongs to exactly one project and site.
- Only authorized project members can access project records.
- A journal date cannot be silently changed after approval.
- Approved records cannot be directly overwritten.
- Amendments must preserve the original record.
- Every uploaded evidence file must retain metadata.
- A user cannot approve their own submission when separation of duties is required.
- Required sections must be completed before submission.
- Critical safety incidents trigger configured escalation.
- Deleted records remain represented in the audit history where retention policy requires it.
- Exports must respect the requesting user's permissions.
- All times should be stored consistently and displayed in the project's configured timezone.
- Offline records must be idempotent to prevent duplicate synchronization.

## 41. Example Daily Journal
Project: Kigali Commercial Building — Block A
Date: 24 August 2026 | Shift: Day | Site: Main Construction Site
- Weather: Light rain in the afternoon; approximately 90 minutes of rain affected external works.
- Work: Foundation reinforcement completed at Grid A1–A5; 42 m³ of concrete placed.
- Labor: 38 workers on site across civil, steel fixing, carpentry and general labor.
- Equipment: 1 excavator, 1 crane, 2 concrete vibrators and 3 trucks used.
- Materials: Concrete delivery received; one delivery arrived late and caused approximately 45 minutes of waiting.
- Safety: Toolbox talk conducted on lifting operations; one housekeeping observation recorded and corrected.
- Quality: Reinforcement inspection passed before concrete placement.
- Issue: Rain delayed external drainage work; rescheduling action assigned to Site Supervisor.
- Evidence: 18 progress/safety/quality photos attached.
- Status: Submitted for Project Engineer review.

## 42. Recommended Navigation
- Dashboard
- Projects
- Sites
- Today's Journal
- Journal History
- Activities
- Labor
- Equipment
- Materials
- Safety
- Quality
- Instructions / RFIs
- Issues / Delays
- Photos / Documents
- Reports
- Team
- Settings
- Audit Log

## 43. UX Design Principles
- Field-first: the most common action should be fast on a phone.
- Progressive disclosure: do not overwhelm users with every field at once.
- Save automatically where safe.
- Always show whether data is synced.
- Make evidence capture effortless.
- Use structured fields for reporting and free text for context.
- Show clear status and ownership of actions.
- Never hide important approval history.
- Use consistent terminology across web and mobile.
- Design for low bandwidth and intermittent connectivity.

## 44. Development Plan

| Sprint/Stage | Deliverable |
| --- | --- |
| Stage 1 | Requirements confirmation, UX flows, database architecture |
| Stage 2 | Authentication, organization, roles, projects and sites |
| Stage 3 | Daily journal core and activity records |
| Stage 4 | Labor, equipment, materials and weather |
| Stage 5 | Safety, quality, issues and instructions |
| Stage 6 | Photos/documents, approvals and audit trail |
| Stage 7 | Dashboards and PDF/Excel reporting |
| Stage 8 | Mobile/offline functionality |
| Stage 9 | Testing, security hardening and pilot |
| Stage 10 | Production launch and monitoring |


## 45. Testing Strategy
- Unit tests for business rules.
- API integration tests.
- Permission/authorization tests.
- Offline synchronization tests.
- File upload and large-image tests.
- Approval/amendment workflow tests.
- Audit trail tests.
- PDF report tests.
- Cross-device responsive testing.
- Low-bandwidth testing.
- Security testing.
- Backup restoration testing.
- User acceptance testing with real site personnel.

### 45.1 Critical Acceptance Tests
- A supervisor can create a journal with no internet connection.
- The journal synchronizes once connectivity returns without duplicate records.
- A project member cannot view another project's private records.
- An approved journal cannot be silently edited.
- A returned journal retains reviewer comments.
- Every approval is visible with approver and timestamp.
- A daily PDF contains the same approved information as the system record.
- A safety incident triggers the configured alert.
- A photo remains associated with the correct journal and activity.

## 46. Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| Users continue using WhatsApp/paper | Make capture faster than manual reporting; allow photo/voice-first entry |
| Poor connectivity | Offline-first field capture |
| Too many fields | Configurable templates and progressive disclosure |
| Low data quality | Required fields, validation and review workflow |
| False historical records | Timestamping, audit logs and controlled amendments |
| Sensitive data exposure | RBAC, tenant isolation, encryption and minimal disclosure |
| Resistance from site staff | Pilot with actual supervisors/engineers and simplify UX |
| Feature creep | Protect the MVP around daily journal + evidence + approval |
| AI hallucination | AI suggestions must be traceable and human-confirmed |
| Large photo storage costs | Compression, thumbnails, retention rules and tiered storage |


## 47. What Makes This Product Valuable
- A single chronological record of site reality.
- Evidence attached to the event rather than scattered elsewhere.
- Faster reporting for site teams.
- Better visibility for project managers and clients.
- Traceable instructions, issues and approvals.
- Improved safety and quality follow-up.
- Searchable historical project knowledge.
- Better preparation for disputes, audits and claims.
- Foundation for later project analytics, AI and BIM integrations.

## 48. Final Product Definition
The Construction Site Journal should be built as a digital project record system centered on the Daily Site Journal. The journal is the chronological spine of the application, while activities, labor, equipment, materials, weather, safety, quality, visitors, instructions, issues, evidence and approvals provide structured detail around each day.
The first release should not attempt to become a complete construction ERP. Its job is to make daily site reporting exceptionally reliable, fast and useful. Once that foundation is adopted, scheduling, procurement, cost, BIM, IoT and AI features can be connected around the same project record.
Recommended product positioning: “The digital site diary for construction teams — record work, prove progress, track issues and keep the project record organized.”

## 49. Build Checklist
- Define organizations and tenancy model
- Define user roles and permissions
- Create project/site/zone structure
- Design journal creation flow
- Design journal database schema
- Build activities and quantities
- Build labor records
- Build equipment records
- Build material delivery records
- Build weather section
- Build safety records
- Build quality records
- Build visitors
- Build instructions/RFIs
- Build issues/delays
- Build photo/document evidence
- Build review/approval workflow
- Build audit trail
- Build project dashboard
- Build daily PDF report
- Build Excel/CSV export
- Build responsive mobile experience
- Implement offline drafts
- Implement synchronization
- Implement notifications
- Implement backups and monitoring
- Perform permission/security testing
- Pilot with a real construction project
- Collect site-user feedback
- Launch MVP

## 50. Suggested MVP Screen Flow
Login → Organization → Dashboard → Project → Site → Today's Journal → Summary → Activities → Labor → Equipment → Materials → Weather → Safety → Quality → Issues/Delays → Photos/Documents → Review → Submit → Approval → Daily Report.
For field use, the fastest path should also be available: Open Today's Journal → Add Photo → Add Activity → Add Labor → Add Issue → Save/Sync.
