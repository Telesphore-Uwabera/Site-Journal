import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type {
  Activity, AppState, AuditEvent, EquipmentLog, Instruction, Issue, Journal, JournalStatus,
  LaborRecord, MaterialRecord, NotificationItem, Photo, Project, QualityRecord, RecordKind,
  RoleName, SafetyRecord, Settings, Site, User, View, Visitor, Zone
} from "./types";

export const STORAGE_KEY = "site-journal-v2";
export const SESSION_KEY = "site-journal-session";

export function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function formatDate(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}

const I = {
  org: "org-kbp",
  admin: "user-admin",
  pm: "user-pm",
  eng: "user-eng",
  sup: "user-sup",
  hse: "user-hse",
  qe: "user-qe",
  pKcb: "proj-kcb",
  pMus: "proj-mus",
  pAir: "proj-air",
  sMain: "site-kcb-main",
  sEast: "site-kcb-east",
  sMus: "site-mus-1",
  sAir: "site-air-1",
  jToday: "jnl-kcb-2026-0824",
  jPrev: "jnl-kcb-2026-0823",
  jMus: "jnl-mus-2026-0824"
};

function stamp() {
  return { createdAt: nowIso(), updatedAt: nowIso() };
}

function emptyWeather() {
  return { morning: "Clear", afternoon: "Clear", rain: "None", temperature: "22°C", wind: "Light", siteCondition: "Dry" as const, impact: "No impact" };
}

export function createJournal(projectId: string, siteId: string, date: string, userName: string, index: number): Journal {
  return {
    id: uid("jnl"),
    number: `SJ-${date.replaceAll("-", "")}-${String(index).padStart(3, "0")}`,
    projectId,
    siteId,
    date,
    shift: "Day",
    status: "Draft",
    preparedBy: userName,
    supervisor: userName,
    weather: emptyWeather(),
    summary: "",
    achievements: "",
    problems: "",
    safetySummary: "",
    qualitySummary: "",
    progressSummary: "",
    decisions: "",
    attention: "",
    reviewerComments: "",
    amendmentReason: "",
    version: 1,
    ...stamp()
  };
}

function seed(): AppState {
  const users: User[] = [
    { id: I.admin, name: "Jean Uwase", email: "admin@sitejournal.local", password: "SiteJournal2026!", role: "Organization Admin", title: "Organization Admin", phone: "+250 788 000 001", active: true },
    { id: I.pm, name: "Aline Mukamana", email: "pm@sitejournal.local", password: "SiteJournal2026!", role: "Project Manager", title: "Project Manager", phone: "+250 788 000 002", active: true },
    { id: I.eng, name: "Eric Ndayisaba", email: "engineer@sitejournal.local", password: "SiteJournal2026!", role: "Site Engineer", title: "Site Engineer", phone: "+250 788 000 003", active: true },
    { id: I.sup, name: "Patrick Habimana", email: "supervisor@sitejournal.local", password: "SiteJournal2026!", role: "Site Supervisor", title: "Site Supervisor", phone: "+250 788 000 004", active: true, projectIds: [I.pKcb] },
    { id: I.hse, name: "Grace Ingabire", email: "hse@sitejournal.local", password: "SiteJournal2026!", role: "HSE Officer", title: "HSE Officer", phone: "+250 788 000 005", active: true },
    { id: I.qe, name: "Diane Uwimana", email: "quality@sitejournal.local", password: "SiteJournal2026!", role: "Quality Engineer", title: "Quality Engineer", phone: "+250 788 000 006", active: true },
    ...workspaceLogins()
  ];

  const projects: Project[] = [
    { id: I.pKcb, name: "Kigali Commercial Building", code: "KCB-01", client: "Kigali Developments Ltd", contractor: "Kigali Build Partners", consultant: "Central Design Studio", location: "KN 4 Ave, Kigali", contractNo: "CNT-2025-118", startDate: "2025-11-03", endDate: "2027-06-30", status: "Active", timezone: "Africa/Kigali", description: "Mixed-use commercial tower with basement parking, podium retail and office floors.", progress: 28 },
    { id: I.pMus, name: "Musanze Housing Estate", code: "MHE-04", client: "Northern Housing Board", contractor: "Kigali Build Partners", consultant: "Ridge Architects", location: "Musanze", contractNo: "CNT-2026-044", startDate: "2026-02-16", endDate: "2027-12-15", status: "Active", timezone: "Africa/Kigali", description: "120-unit housing estate with roads, drainage and community facilities.", progress: 14 },
    { id: I.pAir, name: "Airport Access Road P2", code: "AAR-P2", client: "Rwanda Transport Agency", contractor: "Kigali Build Partners", consultant: "Highway Consult", location: "Kigali International Airport corridor", contractNo: "CNT-2024-077", startDate: "2024-08-01", endDate: "2026-12-20", status: "On hold", timezone: "Africa/Kigali", description: "Dual carriageway widening, drainage and lighting package.", progress: 61 }
  ];

  const sites: Site[] = [
    { id: I.sMain, projectId: I.pKcb, name: "Main Construction Site", location: "Block A / Basement" },
    { id: I.sEast, projectId: I.pKcb, name: "East Boundary Works", location: "External drainage & access" },
    { id: I.sMus, projectId: I.pMus, name: "Phase 1 Plots", location: "Cluster A–C" },
    { id: I.sAir, projectId: I.pAir, name: "Chainage 2+400", location: "Airport corridor" }
  ];

  const zones: Zone[] = [
    { id: "zn-1", siteId: I.sMain, name: "Block A / Grid A1–A5" },
    { id: "zn-2", siteId: I.sMain, name: "Basement B1" },
    { id: "zn-3", siteId: I.sMain, name: "North laydown yard" },
    { id: "zn-4", siteId: I.sEast, name: "East boundary" },
    { id: "zn-5", siteId: I.sMus, name: "Cluster A foundations" }
  ];

  const jToday: Journal = {
    id: I.jToday,
    number: "SJ-20260824-001",
    projectId: I.pKcb,
    siteId: I.sMain,
    date: "2026-08-24",
    shift: "Day",
    status: "Draft",
    preparedBy: "Patrick Habimana",
    supervisor: "Patrick Habimana",
    weather: { morning: "Overcast", afternoon: "Light rain", rain: "Approx. 90 minutes from 15:10", temperature: "21°C", wind: "Light SE", siteCondition: "Wet", impact: "External drainage stopped; internal works continued" },
    summary: "Foundation reinforcement completed at Grid A1–A5. Concrete placement reached 42 m³. Afternoon rain affected external drainage work for approximately 90 minutes.",
    achievements: "Reinforcement inspection passed. 42 m³ C30 placed. Toolbox talk on lifting completed with 54 attendees.",
    problems: "Late concrete truck caused 45 minutes waiting. Rain delayed external drainage.",
    safetySummary: "Toolbox talk completed. One housekeeping observation recorded and corrected. No incidents.",
    qualitySummary: "Reinforcement inspection IR-2026-0824-014 passed before pour. Slump test QT-342 passed.",
    progressSummary: "Footing pour 84% of planned daily quantity. Drainage excavation 44% of planned.",
    decisions: "Reschedule remaining drainage to tomorrow morning. Keep vibrators on standby for residual pour.",
    attention: "Waterproofing sample NCR-018 still awaiting consultant approval.",
    reviewerComments: "",
    amendmentReason: "",
    version: 1,
    createdAt: "2026-08-24T06:40:00.000Z",
    updatedAt: "2026-08-24T15:45:00.000Z"
  };

  const jPrev: Journal = {
    ...jToday,
    id: I.jPrev,
    number: "SJ-20260823-001",
    date: "2026-08-23",
    status: "Approved",
    weather: { morning: "Clear", afternoon: "Clear", rain: "None", temperature: "24°C", wind: "Calm", siteCondition: "Dry", impact: "No impact" },
    summary: "Formwork for footing A1–A5 completed. Rebar delivery received and stacked in north yard.",
    achievements: "Formwork inspection passed. Rebar Y16 received 4.2 t.",
    problems: "Minor access congestion at the north gate.",
    safetySummary: "Induction completed for 6 new workers. No incidents.",
    qualitySummary: "Formwork inspection passed with one snag on waler spacing, corrected same day.",
    progressSummary: "Formwork 100% complete for Grid A1–A5.",
    decisions: "Pour scheduled for 24 August subject to inspection.",
    attention: "Confirm concrete batching slot with supplier.",
    reviewerComments: "Approved. Evidence complete.",
    approvedAt: "2026-08-23T18:10:00.000Z",
    approvedBy: "Aline Mukamana",
    submittedAt: "2026-08-23T17:20:00.000Z",
    reviewedAt: "2026-08-23T18:10:00.000Z",
    createdAt: "2026-08-23T06:15:00.000Z",
    updatedAt: "2026-08-23T18:10:00.000Z"
  };

  const jMus: Journal = {
    ...createJournal(I.pMus, I.sMus, "2026-08-24", "Eric Ndayisaba", 1),
    id: I.jMus,
    number: "SJ-20260824-MUS",
    status: "Submitted",
    summary: "Cluster A strip footing excavation continued. Setting-out confirmed for plots 12–18.",
    weather: { morning: "Clear", afternoon: "Windy", rain: "None", temperature: "18°C", wind: "Moderate", siteCondition: "Dry", impact: "Dust on haul road; watering arranged" },
    submittedAt: "2026-08-24T16:05:00.000Z"
  };

  return {
    organization: { id: I.org, name: "Kigali Build Partners", location: "Kigali, Rwanda" },
    users,
    sessionUserId: null,
    projects,
    sites,
    zones,
    currentProjectId: I.pKcb,
    currentSiteId: I.sMain,
    currentJournalId: I.jToday,
    journals: [jToday, jPrev, jMus],
    activities: [
      { id: "act-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Concrete casting — foundation footing", workPackage: "Block A Foundations", location: "Block A / Grid A1–A5", description: "Footing reinforcement, formwork and concrete placement.", startTime: "08:00", endTime: "16:30", quantity: 42, unit: "m³", planned: 50, crew: "Carpenters, steel fixers, concrete crew", owner: "Eric Ndayisaba", status: "Completed", notes: "Waiting time caused by late concrete truck." },
      { id: "act-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "External drainage excavation", workPackage: "External Works", location: "East boundary", description: "Trench excavation for storm drain.", startTime: "08:00", endTime: "15:10", quantity: 35, unit: "m", planned: 80, crew: "Earthworks", owner: "Patrick Habimana", status: "Delayed", notes: "Stopped by afternoon rain." },
      { id: "act-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Material storage reorganization", workPackage: "Logistics", location: "North laydown yard", description: "Segregate rebar and membrane stock.", startTime: "09:00", endTime: "12:00", quantity: 1, unit: "zone", planned: 1, crew: "General labor", owner: "Storekeeper", status: "Completed", notes: "" },
      { id: "act-4", projectId: I.pKcb, siteId: I.sMain, journalId: I.jPrev, name: "Footing formwork", workPackage: "Block A Foundations", location: "Block A / Grid A1–A5", description: "Erect formwork and walers.", startTime: "07:30", endTime: "17:00", quantity: 1, unit: "zone", planned: 1, crew: "Carpenters", owner: "Patrick Habimana", status: "Completed", notes: "" },
      { id: "act-5", projectId: I.pMus, siteId: I.sMus, journalId: I.jMus, name: "Strip footing excavation", workPackage: "Cluster A", location: "Plots 12–18", description: "Excavate to founding level.", startTime: "07:00", endTime: "16:00", quantity: 48, unit: "m", planned: 60, crew: "Earthworks", owner: "Eric Ndayisaba", status: "In progress", notes: "" }
    ],
    labor: [
      { id: "lab-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, company: "Kigali Build Partners", trade: "Civil / general labor", workers: 18, supervisors: 2, hours: 8, overtime: 0, shift: "Day", workArea: "Block A", activity: "Concrete placement", notes: "" },
      { id: "lab-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, company: "SteelFix RW", trade: "Steel fixers", workers: 8, supervisors: 1, hours: 8, overtime: 1.5, shift: "Day", workArea: "Grid A1–A5", activity: "Foundation reinforcement", notes: "" },
      { id: "lab-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, company: "Kigali Build Partners", trade: "Carpenters", workers: 6, supervisors: 1, hours: 8, overtime: 0, shift: "Day", workArea: "Block A", activity: "Formwork strike prep", notes: "" },
      { id: "lab-4", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, company: "HSE team", trade: "HSE personnel", workers: 2, supervisors: 1, hours: 8, overtime: 0, shift: "Day", workArea: "Site-wide", activity: "Toolbox and inspections", notes: "" }
    ],
    equipment: [
      { id: "eq-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Tower crane", assetId: "CR-01", owner: "Plant team", operator: "J. Bizimana", location: "Block A", operatingHours: 8, idleHours: 0.5, downtime: 0, downtimeReason: "", fuel: "Electric", status: "In use", notes: "" },
      { id: "eq-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Excavator", assetId: "EX-04", owner: "Earthworks subcontractor", operator: "S. Mugisha", location: "East boundary", operatingHours: 6.5, idleHours: 1.5, downtime: 0, downtimeReason: "", fuel: "48 L diesel", status: "Idle", notes: "Parked during rain." },
      { id: "eq-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Concrete vibrator", assetId: "CV-02", owner: "Kigali Build Partners", operator: "Crew", location: "Grid A1–A5", operatingHours: 5, idleHours: 0, downtime: 0, downtimeReason: "", fuel: "Petrol", status: "In use", notes: "" },
      { id: "eq-4", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Mixer truck", assetId: "TR-09", owner: "Supplier", operator: "Supplier", location: "Pour point", operatingHours: 3, idleHours: 0.8, downtime: 0.75, downtimeReason: "Late arrival", fuel: "", status: "Available", notes: "Second truck delayed 45 min." }
    ],
    materials: [
      { id: "mat-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Concrete C30", specification: "C30/37, 20mm agg", supplier: "Cimerwa Batching", deliveryNote: "CN-2218", vehicle: "RAB 442 C", qtyDelivered: 42, qtyAccepted: 42, qtyRejected: 0, unit: "m³", rejectReason: "", storage: "Placed in situ", qtyUsed: 42, remaining: 0, notes: "Linked to footing pour." },
      { id: "mat-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Rebar Y16", specification: "Grade 500", supplier: "SteelFix RW", deliveryNote: "DN-8841", vehicle: "RAD 118 B", qtyDelivered: 1.8, qtyAccepted: 1.8, qtyRejected: 0, unit: "t", rejectReason: "", storage: "North yard", qtyUsed: 1.8, remaining: 2.4, notes: "From yesterday stock plus today." },
      { id: "mat-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Waterproofing membrane", specification: "APP 4mm", supplier: "HydroSeal", deliveryNote: "DN-8843", vehicle: "RAE 203 D", qtyDelivered: 12, qtyAccepted: 12, qtyRejected: 0, unit: "rolls", rejectReason: "", storage: "Covered store", qtyUsed: 0, remaining: 12, notes: "Inspection pending." }
    ],
    safety: [
      { id: "saf-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Toolbox talk", title: "Lifting operations", location: "Muster point", risk: "Medium", people: "54 attendees", action: "Acknowledged", owner: "Grace Ingabire", dueDate: "2026-08-24", status: "Closed", notes: "Focus on tag lines and exclusion zones." },
      { id: "saf-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Observation", title: "Housekeeping near storage", location: "North laydown yard", risk: "Medium", people: "Store team", action: "Timber offcuts cleared", owner: "Patrick Habimana", dueDate: "2026-08-24", status: "Resolved", notes: "Corrected same day." }
    ],
    quality: [
      { id: "qa-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Reinforcement inspection", reference: "IR-2026-0824-014", location: "Grid A1–A5", inspector: "Diane Uwimana", result: "Pass", drawing: "S-101 Rev C", comments: "Cover and laps acceptable.", ncr: "", action: "", status: "Closed" },
      { id: "qa-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Concrete slump test", reference: "QT-342", location: "Pour point", inspector: "Diane Uwimana", result: "Pass", drawing: "Spec 03.4", comments: "Slump 90mm within tolerance.", ncr: "", action: "", status: "Closed" },
      { id: "qa-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Material approval", reference: "NCR-018", location: "Covered store", inspector: "Consultant", result: "Conditional", drawing: "Spec 07.1", comments: "Waterproofing sample awaiting consultant sign-off.", ncr: "NCR-018", action: "Chase consultant approval", status: "Open" }
    ],
    visitors: [
      { id: "vis-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Claudine Iradukunda", organization: "Central Design Studio", purpose: "Reinforcement review", host: "Eric Ndayisaba", timeIn: "10:05", timeOut: "11:40", induction: true, ppe: true, accessArea: "Block A basement", notes: "" },
      { id: "vis-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Yves Habumuremyi", organization: "Cimerwa Batching", purpose: "Delivery coordination", host: "Storekeeper", timeIn: "12:50", timeOut: "13:35", induction: true, ppe: true, accessArea: "Pour point", notes: "" }
    ],
    instructions: [
      { id: "ins-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "SI-042", kind: "Instruction", subject: "Hold waterproofing until sample approved", issuedBy: "Consultant", receivedBy: "Site Engineer", location: "Basement B1", priority: "High", dueDate: "2026-08-26", detail: "Do not commence membrane works until NCR-018 is closed.", response: "Acknowledged. Works not started.", status: "Responded" },
      { id: "ins-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "RFI-019", kind: "RFI", subject: "Basement sleeve opening size", issuedBy: "Site Engineer", receivedBy: "Architect", location: "Basement B1", priority: "Medium", dueDate: "2026-08-27", detail: "Confirm sleeve diameter at grid C/3 for MEP penetration.", response: "", status: "Open" }
    ],
    issues: [
      { id: "iss-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "DLY-088", category: "Weather", title: "Rain delay — external drainage", location: "East boundary", cause: "Afternoon rain", responsible: "Weather", lostHours: 1.5, impact: "35 m excavated vs 80 m planned", action: "Revise sequence for tomorrow morning", owner: "Patrick Habimana", dueDate: "2026-08-25", status: "Open", notes: "Work stopped 15:10–16:40." },
      { id: "iss-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "DLY-089", category: "Late delivery", title: "Late concrete truck", location: "Foundation pour", cause: "Supplier traffic delay", responsible: "Cimerwa Batching", lostHours: 0.75, impact: "Pour finished 8 m³ under daily plan", action: "Confirm next slot with 30 min contingency", owner: "Eric Ndayisaba", dueDate: "2026-08-25", status: "In progress", notes: "" },
      { id: "iss-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "ISS-031", category: "Design information", title: "Basement sleeve opening clarification", location: "Basement B1", cause: "Missing detail on S-108", responsible: "Consultant", lostHours: 0, impact: "Waterproofing hold on that bay", action: "RFI-019 issued", owner: "Eric Ndayisaba", dueDate: "2026-08-27", status: "Open", notes: "" }
    ],
    photos: [
      { id: "ph-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Grid A1 reinforcement before pour", category: "Progress", takenBy: "Patrick Habimana", takenAt: "2026-08-24T10:42:00.000Z", location: "Grid A1–A5" },
      { id: "ph-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Inspection before concrete placement", category: "Quality", takenBy: "Diane Uwimana", takenAt: "2026-08-24T11:16:00.000Z", location: "Grid A1–A5" },
      { id: "ph-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Concrete delivery CN-2218", category: "Delivery", takenBy: "Storekeeper", takenAt: "2026-08-24T13:21:00.000Z", location: "Pour point" },
      { id: "ph-4", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Housekeeping observation at north yard", category: "Safety", takenBy: "Grace Ingabire", takenAt: "2026-08-24T09:18:00.000Z", location: "North laydown yard" },
      { id: "ph-5", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Rain-affected east drainage trench", category: "Site Condition", takenBy: "Patrick Habimana", takenAt: "2026-08-24T15:20:00.000Z", location: "East boundary" }
    ],
    notifications: [
      { id: "nt-1", title: "Journal awaiting completion", body: "Today's journal for Main Construction Site is still in draft.", createdAt: nowIso(), read: false, view: "journal", recordId: I.jToday },
      { id: "nt-2", title: "RFI response due", body: "RFI-019 basement sleeve opening is due 27 Aug.", createdAt: "2026-08-24T08:00:00.000Z", read: false, view: "instructions", recordId: "ins-2" },
      { id: "nt-3", title: "NCR open", body: "NCR-018 waterproofing sample still pending consultant approval.", createdAt: "2026-08-23T16:00:00.000Z", read: true, view: "quality", recordId: "qa-3" }
    ],
    auditLogs: [
      { id: "au-1", at: "2026-08-24T15:45:00.000Z", actor: "Patrick Habimana", action: "Updated", entity: "Journal", detail: "Draft SJ-20260824-001 autosaved" },
      { id: "au-2", at: "2026-08-24T13:21:00.000Z", actor: "Storekeeper", action: "Uploaded", entity: "Evidence", detail: "Delivery photo CN-2218" },
      { id: "au-3", at: "2026-08-24T11:16:00.000Z", actor: "Diane Uwimana", action: "Recorded", entity: "Quality", detail: "Reinforcement inspection passed" },
      { id: "au-4", at: "2026-08-23T18:10:00.000Z", actor: "Aline Mukamana", action: "Approved", entity: "Journal", detail: "SJ-20260823-001 locked after approval" },
      { id: "au-5", at: "2026-08-23T17:20:00.000Z", actor: "Patrick Habimana", action: "Submitted", entity: "Journal", detail: "SJ-20260823-001 submitted for review" }
    ],
    settings: {
      journalDeadline: "18:00",
      approvalPolicy: "two-level",
      requirePhotos: true,
      requireWeather: true,
      requireActivity: true,
      workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      theme: "light",
      language: "en",
      notifyJournal: true,
      notifySafety: true,
      notifyApprovals: true
    }
  };
}

function workspaceLogins(): User[] {
  return [
    { id: "user-teletech-admin", name: "Teletech Admin", email: "info.teletech.rw@gmail.com", password: "91073@Tecy", role: "Organization Admin", title: "Organization Admin", phone: "", active: true },
    { id: "user-telesphore-sup", name: "Telesphore Uwabera", email: "uwaberatelesphore@gmail.com", password: "91073@Tecy", role: "Site Supervisor", title: "Site Supervisor", phone: "", active: true, projectIds: [I.pKcb, I.pMus] },
    { id: "user-telesphore-rep", name: "Telesphore", email: "telesphore91073@gmail.com", password: "91073@Tecy", role: "Foreman", title: "Foreman", phone: "", active: true, projectIds: [I.pKcb] },
    { id: "user-superadmin", name: "Super Admin", email: "superadmin@sitejournal.dev", password: "91073@Tecy", role: "Super Admin", title: "Developer", phone: "", active: true }
  ];
}

function withWorkspaceLogins(state: AppState): AppState {
  const users = [...state.users];
  for (const extra of workspaceLogins()) {
    const index = users.findIndex(u => u.email.toLowerCase() === extra.email.toLowerCase());
    if (index >= 0) users[index] = { ...extra, ...users[index], id: users[index].id };
    else users.push(extra);
  }
  return {
    ...state,
    users: users.map(u => {
      const next = (u.role as string) === "Reporter" ? { ...u, role: "Foreman" as RoleName, title: u.title === "Reporter" ? "Foreman" : u.title } : u;
      if (roleNeedsProjectAllocation(next.role) && next.projectIds === undefined) {
        return { ...next, projectIds: state.projects.map(p => p.id) };
      }
      return next;
    })
  };
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seed();
    const parsed = JSON.parse(raw) as AppState;
    const base = seed();
    return withWorkspaceLogins({
      ...base,
      ...parsed,
      settings: { ...base.settings, ...parsed.settings },
      organization: { ...base.organization, ...parsed.organization }
    });
  } catch {
    return seed();
  }
}

export function canEditRole(role: RoleName) {
  return !["Auditor / Read-only", "Worker", "Project Owner / Client"].includes(role);
}

export function isSuperAdmin(role: RoleName) {
  return role === "Super Admin";
}

export function canApproveRole(role: RoleName) {
  return ["Super Admin", "Organization Admin", "Project Manager", "Site Engineer", "Project Owner / Client", "Architect / Consultant"].includes(role);
}

export function canManageTeam(role: RoleName) {
  return ["Super Admin", "Organization Admin", "Project Manager"].includes(role);
}

export function canManageProjects(role: RoleName) {
  return ["Super Admin", "Organization Admin", "Project Manager", "Site Engineer"].includes(role);
}

export function roleNeedsProjectAllocation(role: RoleName) {
  return role === "Site Supervisor" || role === "Foreman";
}

export function userProjectIds(user: User | null | undefined, projects: Project[]) {
  if (!user) return projects.map(p => p.id);
  if (!roleNeedsProjectAllocation(user.role)) return projects.map(p => p.id);
  return (user.projectIds ?? []).filter(id => projects.some(p => p.id === id));
}

export function projectsForUser(user: User | null | undefined, projects: Project[]) {
  const allowed = new Set(userProjectIds(user, projects));
  return projects.filter(p => allowed.has(p.id));
}

export function isAssignedToProject(user: User, projectId: string) {
  return (user.projectIds ?? []).includes(projectId);
}

export function projectAssignmentLabel(user: User, projects: Project[]) {
  if (!roleNeedsProjectAllocation(user.role)) return "All projects";
  const names = (user.projectIds ?? []).map(id => projects.find(p => p.id === id)?.code).filter(Boolean);
  return names.length ? names.join(", ") : "Unassigned";
}

export const workspaceRoles: RoleName[] = [
  "Organization Admin", "Project Owner / Client", "Project Manager", "Site Engineer", "Site Supervisor",
  "Foreman", "Quantity Surveyor", "HSE Officer", "Quality Engineer", "Architect / Consultant",
  "Contractor / Subcontractor", "Worker", "Auditor / Read-only"
];

export function assignableRoles(actor: RoleName): RoleName[] {
  if (isSuperAdmin(actor)) return ["Super Admin", ...workspaceRoles];
  return workspaceRoles.filter(role => role !== "Organization Admin");
}

export function canAssignRole(actor: RoleName, target: RoleName) {
  return assignableRoles(actor).includes(target);
}

const allViews: View[] = [
  "dashboard", "projects", "journal", "history", "activities", "resources",
  "materials", "safety", "quality", "visitors", "instructions", "issues",
  "evidence", "approvals", "reports", "team", "settings", "audit"
];

const viewsByRole: Record<RoleName, View[]> = {
  "Super Admin": ["admin", "projects", "reports", "settings", "audit"],
  "Organization Admin": allViews,
  "Project Manager": allViews,
  "Project Owner / Client": ["dashboard", "projects", "history", "instructions", "issues", "evidence", "approvals", "reports"],
  "Site Engineer": ["dashboard", "projects", "journal", "history", "activities", "resources", "materials", "quality", "instructions", "issues", "evidence", "approvals", "reports"],
  "Site Supervisor": ["dashboard", "journal", "history", "activities", "resources", "materials", "safety", "visitors", "issues", "evidence"],
  "Foreman": ["dashboard", "journal", "history", "activities", "resources", "materials", "issues"],
  "Quantity Surveyor": ["dashboard", "journal", "history", "activities", "materials", "reports"],
  "HSE Officer": ["dashboard", "journal", "history", "safety", "visitors", "issues", "evidence", "reports"],
  "Quality Engineer": ["dashboard", "journal", "history", "quality", "issues", "evidence", "reports"],
  "Architect / Consultant": ["dashboard", "projects", "history", "quality", "instructions", "issues", "evidence", "approvals", "reports"],
  "Contractor / Subcontractor": ["dashboard", "journal", "history", "activities", "resources", "materials", "issues", "evidence"],
  "Worker": ["dashboard", "journal", "safety"],
  "Auditor / Read-only": ["dashboard", "history", "reports", "audit"]
};

export function viewsForRole(role: RoleName) {
  return viewsByRole[role] ?? ["dashboard"];
}

export function canAccessView(role: RoleName, view: View) {
  return viewsForRole(role).includes(view);
}

export function homeView(role: RoleName): View {
  if (role === "Super Admin") return "admin";
  const views = viewsForRole(role);
  return views.includes("dashboard") ? "dashboard" : views[0];
}

export function journalEditable(status: JournalStatus) {
  return status === "Draft" || status === "Returned" || status === "Amended";
}

function notify(list: NotificationItem[], item: Omit<NotificationItem, "id" | "createdAt" | "read">): NotificationItem[] {
  return [{ id: uid("nt"), createdAt: nowIso(), read: false, ...item }, ...list].slice(0, 40);
}

function audit(list: AuditEvent[], actor: string, action: string, entity: string, detail: string): AuditEvent[] {
  return [{ id: uid("au"), at: nowIso(), actor, action, entity, detail }, ...list].slice(0, 400);
}

function recordLabel(record: { name?: string; title?: string; caption?: string; number?: string; trade?: string; subject?: string; id?: string }) {
  return record.name || record.title || record.caption || record.number || record.trade || record.subject || record.id || "record";
}

type KindMap = {
  activities: Activity;
  labor: LaborRecord;
  equipment: EquipmentLog;
  materials: MaterialRecord;
  safety: SafetyRecord;
  quality: QualityRecord;
  visitors: Visitor;
  instructions: Instruction;
  issues: Issue;
  photos: Photo;
};

const kindKey: Record<RecordKind, keyof AppState> = {
  activities: "activities",
  labor: "labor",
  equipment: "equipment",
  materials: "materials",
  safety: "safety",
  quality: "quality",
  visitors: "visitors",
  instructions: "instructions",
  issues: "issues",
  photos: "photos"
};

export interface StoreApi {
  state: AppState;
  user: User | null;
  project: Project;
  site: Site;
  journal: Journal;
  visibleProjects: Project[];
  online: boolean;
  saveState: string;
  login: (email: string, password: string) => string | null;
  register: (org: string, project: string, name: string, email: string, password: string) => string | null;
  logout: () => void;
  setViewProject: (projectId: string) => void;
  setViewSite: (siteId: string) => void;
  setJournal: (journalId: string) => void;
  ensureTodayJournal: () => Journal;
  updateJournal: (patch: Partial<Journal>) => void;
  submitJournal: () => string | null;
  returnJournal: (comments: string, journalId?: string) => string | null;
  approveJournal: (journalId?: string) => string | null;
  lockJournal: () => string | null;
  amendJournal: (reason: string) => string | null;
  voidJournal: (reason: string) => string | null;
  addRecord: <K extends RecordKind>(kind: K, record: KindMap[K]) => string | null;
  updateRecord: <K extends RecordKind>(kind: K, id: string, patch: Partial<KindMap[K]>) => string | null;
  removeRecord: <K extends RecordKind>(kind: K, id: string) => string | null;
  addProject: (project: Project, siteName: string) => string | null;
  updateProject: (id: string, patch: Partial<Project>) => string | null;
  removeProject: (id: string) => string | null;
  addSite: (site: Site) => string | null;
  updateSite: (id: string, patch: Partial<Site>) => string | null;
  removeSite: (id: string) => string | null;
  addZone: (zone: Zone) => string | null;
  updateZone: (id: string, patch: Partial<Zone>) => string | null;
  removeZone: (id: string) => string | null;
  inviteUser: (user: User) => string | null;
  updateUser: (id: string, patch: Partial<User>) => string | null;
  assignProjectStaff: (userId: string, projectId: string, assigned: boolean) => string | null;
  removeUser: (id: string) => string | null;
  resetPassword: (email: string, nextPassword: string) => string | null;
  updateSettings: (patch: Partial<Settings>) => void;
  updateOrganization: (patch: Partial<AppState["organization"]>) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  resetDemo: () => void;
  search: (query: string) => SearchHit[];
}

export interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  view: View;
}

const StoreContext = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => {
    const loaded = loadState();
    const session = localStorage.getItem(SESSION_KEY);
    return { ...loaded, sessionUserId: session || loaded.sessionUserId };
  });
  const [saveState, setSaveLabel] = useState("Saved locally");
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    setState(prev => withWorkspaceLogins(prev));
  }, []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
  }, [state.settings.theme]);

  useEffect(() => {
    setSaveLabel("Saving…");
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        if (state.sessionUserId) localStorage.setItem(SESSION_KEY, state.sessionUserId);
        else localStorage.removeItem(SESSION_KEY);
        const at = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        setSaveLabel(online ? `Saved locally · ${at}` : `Saved offline · ${at}`);
      } catch {
        setSaveLabel("Storage full — photo not kept");
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [state, online]);

  const user = state.users.find(u => u.id === state.sessionUserId) ?? null;
  const actor = user?.name ?? "System";

  const api = useMemo<StoreApi>(() => {
    const visibleProjects = projectsForUser(user, state.projects);
    const unassigned = Boolean(user && roleNeedsProjectAllocation(user.role) && !visibleProjects.length);
    const project = unassigned
      ? { id: "unassigned", name: "No project allocated", code: "", client: "", contractor: "", consultant: "", location: "", contractNo: "", startDate: "", endDate: "", status: "On hold" as const, timezone: "", description: "", progress: 0 }
      : (visibleProjects.find(p => p.id === state.currentProjectId) ?? visibleProjects[0] ?? state.projects[0]);
    const site = unassigned
      ? { id: "unassigned", projectId: "unassigned", name: "Not allocated", location: "" }
      : (state.sites.find(s => s.id === state.currentSiteId && s.projectId === project.id)
        ?? state.sites.find(s => s.projectId === project.id)
        ?? state.sites[0]);
    const journal = unassigned
      ? createJournal("unassigned", "unassigned", todayIso(), user?.name ?? "System", 0)
      : (state.journals.find(j => j.id === state.currentJournalId && j.projectId === project.id && j.siteId === site.id)
        ?? state.journals.find(j => j.projectId === project.id && j.siteId === site.id)
        ?? state.journals[0]);

    return {
      state,
      user,
      project,
      site,
      journal,
      visibleProjects,
      online,
      saveState,
      login(email, password) {
        const found = state.users.find(u => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password && u.active);
        if (!found) return "Incorrect email or password.";
        const allowed = userProjectIds(found, state.projects);
        const currentProjectId = allowed.includes(state.currentProjectId) ? state.currentProjectId : (allowed[0] ?? state.currentProjectId);
        const firstSite = state.sites.find(s => s.projectId === currentProjectId);
        const firstJournal = state.journals.find(j => j.projectId === currentProjectId && (!firstSite || j.siteId === firstSite.id));
        setState(prev => ({
          ...prev,
          sessionUserId: found.id,
          currentProjectId,
          currentSiteId: firstSite?.id ?? prev.currentSiteId,
          currentJournalId: firstJournal?.id ?? prev.currentJournalId,
          auditLogs: audit(prev.auditLogs, found.name, "Login", "Session", `${found.email} signed in`)
        }));
        return null;
      },
      register(org, projectName, name, email, password) {
        if (!org.trim() || !projectName.trim() || !name.trim() || !email.trim() || password.length < 8) {
          return "Fill all fields. Password must be at least 8 characters.";
        }
        if (state.users.some(u => u.email.toLowerCase() === email.trim().toLowerCase())) {
          return "That email is already registered in this workspace.";
        }
        const userId = uid("user");
        const projectId = uid("proj");
        const siteId = uid("site");
        const journal = createJournal(projectId, siteId, todayIso(), name.trim(), 1);
        setState(prev => ({
          ...prev,
          organization: { ...prev.organization, name: org.trim() },
          users: [...prev.users, { id: userId, name: name.trim(), email: email.trim(), password, role: "Organization Admin", title: "Organization Admin", phone: "", active: true }],
          sessionUserId: userId,
          projects: [...prev.projects, { id: projectId, name: projectName.trim(), code: "PRJ-NEW", client: "", contractor: org.trim(), consultant: "", location: "", contractNo: "", startDate: todayIso(), endDate: "", status: "Active", timezone: "Africa/Kigali", description: "", progress: 0 }],
          sites: [...prev.sites, { id: siteId, projectId, name: "Main Site", location: "" }],
          currentProjectId: projectId,
          currentSiteId: siteId,
          currentJournalId: journal.id,
          journals: [journal, ...prev.journals],
          auditLogs: audit(prev.auditLogs, name.trim(), "Created", "Organization", `Workspace ${org.trim()} created`)
        }));
        return null;
      },
      logout() {
        setState(prev => ({
          ...prev,
          sessionUserId: null,
          auditLogs: audit(prev.auditLogs, actor, "Logout", "Session", "Signed out")
        }));
      },
      setViewProject(projectId) {
        if (!projectsForUser(user, state.projects).some(p => p.id === projectId)) return;
        const firstSite = state.sites.find(s => s.projectId === projectId);
        const firstJournal = state.journals.find(j => j.projectId === projectId && (!firstSite || j.siteId === firstSite.id));
        setState(prev => ({
          ...prev,
          currentProjectId: projectId,
          currentSiteId: firstSite?.id ?? prev.currentSiteId,
          currentJournalId: firstJournal?.id ?? prev.currentJournalId
        }));
      },
      setViewSite(siteId) {
        const siteRec = state.sites.find(s => s.id === siteId);
        const firstJournal = state.journals.find(j => j.siteId === siteId);
        setState(prev => ({
          ...prev,
          currentSiteId: siteId,
          currentProjectId: siteRec?.projectId ?? prev.currentProjectId,
          currentJournalId: firstJournal?.id ?? prev.currentJournalId
        }));
      },
      setJournal(journalId) {
        const j = state.journals.find(item => item.id === journalId);
        if (!j) return;
        setState(prev => ({ ...prev, currentJournalId: journalId, currentProjectId: j.projectId, currentSiteId: j.siteId }));
      },
      ensureTodayJournal() {
        const existing = state.journals.find(j => j.projectId === project.id && j.siteId === site.id && j.date === todayIso());
        if (existing) {
          setState(prev => ({ ...prev, currentJournalId: existing.id }));
          return existing;
        }
        const created = createJournal(project.id, site.id, todayIso(), actor, state.journals.filter(j => j.date === todayIso()).length + 1);
        setState(prev => ({
          ...prev,
          journals: [created, ...prev.journals],
          currentJournalId: created.id,
          auditLogs: audit(prev.auditLogs, actor, "Created", "Journal", `${created.number} opened for ${created.date}`),
          notifications: notify(prev.notifications, { title: "Today's journal opened", body: `${created.number} created as draft.`, view: "journal", recordId: created.id })
        }));
        return created;
      },
      updateJournal(patch) {
        const commentOnly = Object.keys(patch).every(key => key === "reviewerComments");
        if (!journalEditable(journal.status) && !commentOnly) return;
        if (patch.date && patch.date !== journal.date) {
          const existing = state.journals.find(j => j.projectId === journal.projectId && j.siteId === journal.siteId && j.date === patch.date && j.id !== journal.id);
          if (existing) {
            setState(prev => ({ ...prev, currentJournalId: existing.id }));
            return;
          }
          const count = state.journals.filter(j => j.date === patch.date).length + 1;
          patch = { ...patch, number: `SJ-${patch.date.replaceAll("-", "")}-${String(count).padStart(3, "0")}` };
        }
        setState(prev => ({
          ...prev,
          journals: prev.journals.map(j => j.id === journal.id ? { ...j, ...patch, updatedAt: nowIso() } : j)
        }));
      },
      submitJournal() {
        if (!canEditRole(user?.role ?? "Worker")) return "Your role cannot submit journals.";
        if (!journalEditable(journal.status)) return "This journal cannot be submitted in its current status.";
        if (state.settings.requireWeather && !journal.weather.morning) return "Record weather before submitting.";
        if (state.settings.requireActivity && !state.activities.some(a => a.journalId === journal.id)) return "Add at least one activity before submitting.";
        if (!journal.summary.trim()) return "Write a daily summary before submitting.";
        const needsPhotos = state.settings.requirePhotos && canAccessView(user?.role ?? "Worker", "evidence");
        if (needsPhotos && !state.photos.some(p => p.journalId === journal.id)) return "Attach at least one evidence photo before submitting.";
        setState(prev => ({
          ...prev,
          journals: prev.journals.map(j => j.id === journal.id ? { ...j, status: "Submitted", submittedAt: nowIso(), updatedAt: nowIso() } : j),
          auditLogs: audit(prev.auditLogs, actor, "Submitted", "Journal", `${journal.number} submitted for review`),
          notifications: notify(prev.notifications, { title: "Journal submitted", body: `${journal.number} is awaiting review.`, view: "approvals", recordId: journal.id })
        }));
        return null;
      },
      returnJournal(comments, journalId) {
        if (!canApproveRole(user?.role ?? "Worker")) return "Your role cannot return journals.";
        const target = state.journals.find(j => j.id === (journalId ?? journal.id)) ?? journal;
        if (target.status !== "Submitted") return "Only submitted journals can be returned.";
        if (!comments.trim()) return "Add reviewer comments before returning.";
        setState(prev => ({
          ...prev,
          journals: prev.journals.map(j => j.id === target.id ? { ...j, status: "Returned", reviewerComments: comments, reviewedAt: nowIso(), updatedAt: nowIso() } : j),
          auditLogs: audit(prev.auditLogs, actor, "Returned", "Journal", `${target.number} returned for correction`),
          notifications: notify(prev.notifications, { title: "Journal returned", body: `${target.number} needs correction.`, view: "journal", recordId: target.id })
        }));
        return null;
      },
      approveJournal(journalId) {
        if (!canApproveRole(user?.role ?? "Worker")) return "Your role cannot approve journals.";
        const target = state.journals.find(j => j.id === (journalId ?? journal.id)) ?? journal;
        if (target.status !== "Submitted" && target.status !== "Amended") return "Only submitted journals can be approved.";
        if (user && target.preparedBy === user.name && user.role !== "Organization Admin" && user.role !== "Super Admin") return "You cannot approve your own journal.";
        setState(prev => ({
          ...prev,
          journals: prev.journals.map(j => j.id === target.id ? { ...j, status: "Approved", approvedAt: nowIso(), approvedBy: actor, reviewedAt: nowIso(), updatedAt: nowIso() } : j),
          auditLogs: audit(prev.auditLogs, actor, "Approved", "Journal", `${target.number} approved and locked for direct edits`),
          notifications: notify(prev.notifications, { title: "Journal approved", body: `${target.number} is now an official record.`, view: "journal", recordId: target.id })
        }));
        return null;
      },
      lockJournal() {
        if (!canApproveRole(user?.role ?? "Worker")) return "Your role cannot lock journals.";
        if (journal.status !== "Approved") return "Approve the journal before locking.";
        setState(prev => ({
          ...prev,
          journals: prev.journals.map(j => j.id === journal.id ? { ...j, status: "Locked", updatedAt: nowIso() } : j),
          auditLogs: audit(prev.auditLogs, actor, "Locked", "Journal", `${journal.number} frozen as historical record`)
        }));
        return null;
      },
      amendJournal(reason) {
        if (!canEditRole(user?.role ?? "Worker")) return "Your role cannot amend journals.";
        if (journal.status !== "Approved" && journal.status !== "Locked") return "Only approved or locked journals can be amended.";
        if (!reason.trim()) return "Provide an amendment reason.";
        setState(prev => ({
          ...prev,
          journals: prev.journals.map(j => j.id === journal.id ? { ...j, status: "Amended", amendmentReason: reason, version: j.version + 1, updatedAt: nowIso() } : j),
          auditLogs: audit(prev.auditLogs, actor, "Amended", "Journal", `${journal.number} opened for controlled amendment`),
          notifications: notify(prev.notifications, { title: "Amendment opened", body: `${journal.number} v${journal.version + 1} requires re-review.`, view: "approvals", recordId: journal.id })
        }));
        return null;
      },
      voidJournal(reason) {
        if (!canManageTeam(user?.role ?? "Worker")) return "Your role cannot void journals.";
        if (!reason.trim()) return "Provide a void reason.";
        setState(prev => ({
          ...prev,
          journals: prev.journals.map(j => j.id === journal.id ? { ...j, status: "Voided", amendmentReason: reason, updatedAt: nowIso() } : j),
          auditLogs: audit(prev.auditLogs, actor, "Voided", "Journal", `${journal.number} voided: ${reason}`)
        }));
        return null;
      },
      addRecord(kind, record) {
        if (!canEditRole(user?.role ?? "Worker")) return "Your role cannot add records.";
        const parent = state.journals.find(j => j.id === record.journalId) ?? journal;
        if (!journalEditable(parent.status)) return "This journal is locked. Open today's draft or create an amendment.";
        const key = kindKey[kind];
        const label = recordLabel(record);
        setState(prev => ({
          ...prev,
          [key]: [record, ...(prev[key] as never[])],
          journals: prev.journals.map(j => j.id === parent.id ? { ...j, updatedAt: nowIso() } : j),
          auditLogs: audit(prev.auditLogs, actor, "Created", kind, String(label))
        }));
        return null;
      },
      updateRecord(kind, id, patch) {
        if (!canEditRole(user?.role ?? "Worker")) return "Your role cannot edit records.";
        const key = kindKey[kind];
        const list = state[key] as Array<{ id: string; journalId: string }>;
        const rec = list.find(item => item.id === id);
        if (!rec) return "Record not found.";
        const parent = state.journals.find(j => j.id === rec.journalId);
        if (parent && !journalEditable(parent.status)) return "Approved records cannot be edited. Create an amendment instead.";
        setState(prev => ({
          ...prev,
          [key]: (prev[key] as Array<{ id: string }>).map(item => item.id === id ? { ...item, ...patch } : item),
          auditLogs: audit(prev.auditLogs, actor, "Updated", kind, recordLabel({ ...rec, ...patch }))
        }));
        return null;
      },
      removeRecord(kind, id) {
        if (!canEditRole(user?.role ?? "Worker")) return "Your role cannot delete records.";
        const key = kindKey[kind];
        const list = state[key] as Array<{ id: string; journalId: string }>;
        const rec = list.find(item => item.id === id);
        const parent = state.journals.find(j => j.id === rec?.journalId);
        if (parent && !journalEditable(parent.status)) return "Approved records cannot be deleted. Create an amendment instead.";
        setState(prev => ({
          ...prev,
          [key]: (prev[key] as { id: string }[]).filter(item => item.id !== id),
          auditLogs: audit(prev.auditLogs, actor, "Deleted", kind, rec ? recordLabel(rec) : id)
        }));
        return null;
      },
      addProject(projectRec, siteName) {
        if (!canManageProjects(user?.role ?? "Worker")) return "Your role cannot create projects.";
        if (!projectRec.name.trim()) return "Project name is required.";
        const siteId = uid("site");
        const journalRec = createJournal(projectRec.id, siteId, todayIso(), actor, 1);
        setState(prev => ({
          ...prev,
          projects: [projectRec, ...prev.projects],
          sites: [...prev.sites, { id: siteId, projectId: projectRec.id, name: siteName || "Main Site", location: projectRec.location }],
          journals: [journalRec, ...prev.journals],
          currentProjectId: projectRec.id,
          currentSiteId: siteId,
          currentJournalId: journalRec.id,
          auditLogs: audit(prev.auditLogs, actor, "Created", "Project", projectRec.name)
        }));
        return null;
      },
      updateProject(id, patch) {
        if (!canManageProjects(user?.role ?? "Worker")) return "Your role cannot edit projects.";
        if (patch.name !== undefined && !patch.name.trim()) return "Project name is required.";
        setState(prev => ({
          ...prev,
          projects: prev.projects.map(p => p.id === id ? { ...p, ...patch } : p),
          auditLogs: audit(prev.auditLogs, actor, "Updated", "Project", Object.keys(patch).join(", "))
        }));
        return null;
      },
      removeProject(id) {
        if (!canManageTeam(user?.role ?? "Worker")) return "Your role cannot delete projects.";
        if (state.projects.length <= 1) return "Keep at least one project in the workspace.";
        const next = state.projects.find(p => p.id !== id);
        if (!next) return "Keep at least one project in the workspace.";
        const removed = state.projects.find(p => p.id === id);
        const siteIds = new Set(state.sites.filter(s => s.projectId === id).map(s => s.id));
        setState(prev => {
          const drop = <T extends { projectId: string }>(rows: T[]) => rows.filter(r => r.projectId !== id);
          const firstSite = prev.sites.find(s => s.projectId === next.id);
          const firstJournal = prev.journals.find(j => j.projectId === next.id);
          return {
            ...prev,
            projects: prev.projects.filter(p => p.id !== id),
            sites: prev.sites.filter(s => s.projectId !== id),
            zones: prev.zones.filter(z => !siteIds.has(z.siteId)),
            journals: prev.journals.filter(j => j.projectId !== id),
            activities: drop(prev.activities),
            labor: drop(prev.labor),
            equipment: drop(prev.equipment),
            materials: drop(prev.materials),
            safety: drop(prev.safety),
            quality: drop(prev.quality),
            visitors: drop(prev.visitors),
            instructions: drop(prev.instructions),
            issues: drop(prev.issues),
            photos: drop(prev.photos),
            currentProjectId: next.id,
            currentSiteId: firstSite?.id ?? prev.currentSiteId,
            currentJournalId: firstJournal?.id ?? prev.currentJournalId,
            users: prev.users.map(u => u.projectIds ? { ...u, projectIds: u.projectIds.filter(pid => pid !== id) } : u),
            auditLogs: audit(prev.auditLogs, actor, "Deleted", "Project", removed?.name ?? id)
          };
        });
        return null;
      },
      addSite(siteRec) {
        if (!canManageProjects(user?.role ?? "Worker")) return "Your role cannot add sites.";
        if (!siteRec.name.trim()) return "Site name is required.";
        const journalRec = createJournal(siteRec.projectId, siteRec.id, todayIso(), actor, 1);
        setState(prev => ({
          ...prev,
          sites: [...prev.sites, siteRec],
          journals: [journalRec, ...prev.journals],
          currentSiteId: siteRec.id,
          currentJournalId: journalRec.id,
          auditLogs: audit(prev.auditLogs, actor, "Created", "Site", siteRec.name)
        }));
        return null;
      },
      updateSite(id, patch) {
        if (!canManageProjects(user?.role ?? "Worker")) return "Your role cannot edit sites.";
        if (patch.name !== undefined && !patch.name.trim()) return "Site name is required.";
        setState(prev => ({
          ...prev,
          sites: prev.sites.map(s => s.id === id ? { ...s, ...patch } : s),
          auditLogs: audit(prev.auditLogs, actor, "Updated", "Site", patch.name ?? id)
        }));
        return null;
      },
      removeSite(id) {
        if (!canManageProjects(user?.role ?? "Worker")) return "Your role cannot delete sites.";
        const siteRec = state.sites.find(s => s.id === id);
        if (!siteRec) return "Site not found.";
        const siblings = state.sites.filter(s => s.projectId === siteRec.projectId);
        if (siblings.length <= 1) return "Keep at least one site on this project.";
        if (state.journals.some(j => j.siteId === id)) return "This site still has journals. Void or move them before deleting.";
        const nextSite = siblings.find(s => s.id !== id);
        setState(prev => ({
          ...prev,
          sites: prev.sites.filter(s => s.id !== id),
          zones: prev.zones.filter(z => z.siteId !== id),
          currentSiteId: nextSite && prev.currentSiteId === id ? nextSite.id : prev.currentSiteId,
          currentJournalId: nextSite && prev.currentSiteId === id
            ? (prev.journals.find(j => j.siteId === nextSite.id)?.id ?? prev.currentJournalId)
            : prev.currentJournalId,
          auditLogs: audit(prev.auditLogs, actor, "Deleted", "Site", siteRec.name)
        }));
        return null;
      },
      addZone(zone) {
        if (!canManageProjects(user?.role ?? "Worker")) return "Your role cannot add zones.";
        if (!zone.name.trim()) return "Zone name is required.";
        setState(prev => ({
          ...prev,
          zones: [...prev.zones, zone],
          auditLogs: audit(prev.auditLogs, actor, "Created", "Zone", zone.name)
        }));
        return null;
      },
      updateZone(id, patch) {
        if (!canManageProjects(user?.role ?? "Worker")) return "Your role cannot edit zones.";
        if (patch.name !== undefined && !patch.name.trim()) return "Zone name is required.";
        setState(prev => ({
          ...prev,
          zones: prev.zones.map(z => z.id === id ? { ...z, ...patch } : z)
        }));
        return null;
      },
      removeZone(id) {
        if (!canManageProjects(user?.role ?? "Worker")) return "Your role cannot delete zones.";
        const zone = state.zones.find(z => z.id === id);
        setState(prev => ({
          ...prev,
          zones: prev.zones.filter(z => z.id !== id),
          auditLogs: audit(prev.auditLogs, actor, "Deleted", "Zone", zone?.name ?? id)
        }));
        return null;
      },
      inviteUser(member) {
        if (!canManageTeam(user?.role ?? "Worker")) return "Your role cannot invite users.";
        if (!canAssignRole(user?.role ?? "Worker", member.role)) return "Your role cannot assign that permission.";
        if (!member.name.trim()) return "Full name is required.";
        if (!member.email.trim() || !member.email.includes("@")) return "Enter a valid email address.";
        if (member.password.trim().length < 8) return "Password must be at least 8 characters.";
        if (state.users.some(u => u.email.toLowerCase() === member.email.trim().toLowerCase())) return "A user with that email already exists.";
        const projectIds = roleNeedsProjectAllocation(member.role)
          ? (member.projectIds?.length ? member.projectIds : [state.currentProjectId])
          : undefined;
        setState(prev => ({
          ...prev,
          users: [...prev.users, { ...member, name: member.name.trim(), email: member.email.trim(), projectIds }],
          auditLogs: audit(prev.auditLogs, actor, "Invited", "User", `${member.name} as ${member.role}`),
          notifications: notify(prev.notifications, { title: "Team member added", body: `${member.name} joined as ${member.role}.`, view: isSuperAdmin(member.role) || member.role === "Organization Admin" ? "admin" : "team" })
        }));
        return null;
      },
      updateUser(id, patch) {
        if (!canManageTeam(user?.role ?? "Worker") && id !== user?.id) return "Your role cannot edit users.";
        const target = state.users.find(u => u.id === id);
        if (!target) return "User not found.";
        if (target.role === "Super Admin" && !isSuperAdmin(user?.role ?? "Worker") && id !== user?.id) return "Only Super Admin can change that account.";
        if (patch.role && !canAssignRole(user?.role ?? "Worker", patch.role) && id !== user?.id) return "Your role cannot assign that permission.";
        if (patch.email) {
          const email = patch.email.trim().toLowerCase();
          if (!email.includes("@")) return "Enter a valid email address.";
          if (state.users.some(u => u.id !== id && u.email.toLowerCase() === email)) return "A user with that email already exists.";
        }
        if (patch.password !== undefined && patch.password.trim().length < 8) return "Password must be at least 8 characters.";
        if (patch.active === false && target.role === "Super Admin") {
          const other = state.users.filter(u => u.id !== id && u.role === "Super Admin" && u.active);
          if (!other.length) return "Keep at least one Super Admin.";
        }
        if (patch.active === false && target.role === "Organization Admin") {
          const otherAdmins = state.users.filter(u => u.id !== id && u.role === "Organization Admin" && u.active);
          if (!otherAdmins.length) return "Keep at least one active Organization Admin.";
        }
        if (id === user?.id && patch.active === false) return "You cannot deactivate your own account.";
        setState(prev => ({
          ...prev,
          users: prev.users.map(u => u.id === id ? { ...u, ...patch } : u),
          auditLogs: audit(prev.auditLogs, actor, "Updated", "User", `${target.name} ${Object.keys(patch).join(", ")}`)
        }));
        return null;
      },
      assignProjectStaff(userId, projectId, assigned) {
        if (!canManageTeam(user?.role ?? "Worker")) return "Your role cannot allocate people to projects.";
        const target = state.users.find(u => u.id === userId);
        if (!target) return "User not found.";
        if (!roleNeedsProjectAllocation(target.role)) return "Allocate Site Supervisors and Foremen to projects.";
        if (!state.projects.some(p => p.id === projectId)) return "Project not found.";
        const current = new Set(target.projectIds ?? []);
        if (assigned) current.add(projectId);
        else current.delete(projectId);
        const projectName = state.projects.find(p => p.id === projectId)?.name ?? projectId;
        setState(prev => ({
          ...prev,
          users: prev.users.map(u => u.id === userId ? { ...u, projectIds: [...current] } : u),
          auditLogs: audit(prev.auditLogs, actor, assigned ? "Assigned" : "Unassigned", "User", `${target.name} ${assigned ? "allocated to" : "removed from"} ${projectName}`)
        }));
        return null;
      },
      removeUser(id) {
        if (!canManageTeam(user?.role ?? "Worker")) return "Your role cannot remove users.";
        if (id === user?.id) return "You cannot delete your own account.";
        const target = state.users.find(u => u.id === id);
        if (!target) return "User not found.";
        if (target.role === "Super Admin" && !isSuperAdmin(user?.role ?? "Worker")) return "Only Super Admin can remove that account.";
        if (target.role === "Super Admin") {
          const other = state.users.filter(u => u.id !== id && u.role === "Super Admin" && u.active);
          if (!other.length) return "Keep at least one Super Admin.";
        }
        if (target.role === "Organization Admin") {
          const otherAdmins = state.users.filter(u => u.id !== id && u.role === "Organization Admin" && u.active);
          if (!otherAdmins.length) return "Keep at least one Organization Admin.";
        }
        setState(prev => ({
          ...prev,
          users: prev.users.filter(u => u.id !== id),
          auditLogs: audit(prev.auditLogs, actor, "Deleted", "User", `${target.name} <${target.email}>`)
        }));
        return null;
      },
      resetPassword(email, nextPassword) {
        if (nextPassword.trim().length < 8) return "Password must be at least 8 characters.";
        const target = state.users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
        if (!target) return "No account found for that email on this device.";
        const admin = state.users.find(u => u.id === state.sessionUserId);
        const adminReset = isSuperAdmin(admin?.role ?? "Worker");
        if (!target.active && !adminReset) return "This account is deactivated. Ask Super Admin to restore it.";
        const actorName = adminReset ? (admin?.name ?? "Super Admin") : target.name;
        setState(prev => ({
          ...prev,
          users: prev.users.map(u => u.id === target.id ? { ...u, password: nextPassword } : u),
          auditLogs: audit(prev.auditLogs, actorName, "Updated", "User", adminReset ? `Password reset for ${target.email}` : "Password reset on this device")
        }));
        return null;
      },
      updateSettings(patch) {
        setState(prev => ({
          ...prev,
          settings: { ...prev.settings, ...patch },
          auditLogs: audit(prev.auditLogs, actor, "Updated", "Settings", Object.keys(patch).join(", "))
        }));
      },
      updateOrganization(patch) {
        setState(prev => ({
          ...prev,
          organization: { ...prev.organization, ...patch },
          auditLogs: audit(prev.auditLogs, actor, "Updated", "Organization", Object.keys(patch).join(", "))
        }));
      },
      markRead(id) {
        setState(prev => ({ ...prev, notifications: prev.notifications.map(n => n.id === id ? { ...n, read: true } : n) }));
      },
      markAllRead() {
        setState(prev => ({ ...prev, notifications: prev.notifications.map(n => ({ ...n, read: true })) }));
      },
      resetDemo() {
        const fresh = seed();
        setState({ ...fresh, sessionUserId: state.sessionUserId });
      },
      search(query) {
        const q = query.trim().toLowerCase();
        if (q.length < 2) return [];
        const hits: SearchHit[] = [];
        const allowed = new Set(userProjectIds(user, state.projects));
        const inScope = (projectId: string) => allowed.has(projectId);
        for (const p of state.projects) {
          if (!inScope(p.id)) continue;
          if (`${p.name} ${p.code} ${p.client} ${p.location}`.toLowerCase().includes(q)) {
            hits.push({ id: p.id, title: p.name, subtitle: `${p.code} · ${p.client}`, view: "projects" });
          }
        }
        const viewer = state.users.find(u => u.id === state.sessionUserId);
        if (canManageTeam(viewer?.role ?? "Worker")) {
          for (const u of state.users) {
            if (`${u.name} ${u.email} ${u.role} ${u.phone}`.toLowerCase().includes(q)) {
              hits.push({ id: u.id, title: u.name, subtitle: `${u.email} · ${u.role}`, view: isSuperAdmin(viewer?.role ?? "Worker") ? "admin" : "team" });
            }
          }
        }
        for (const j of state.journals) {
          if (!inScope(j.projectId)) continue;
          if (`${j.number} ${j.summary} ${j.status}`.toLowerCase().includes(q)) {
            hits.push({ id: j.id, title: j.number, subtitle: `${j.date} · ${j.status} · ${j.summary.slice(0, 80)}`, view: "journal" });
          }
        }
        for (const a of state.activities) {
          if (!inScope(a.projectId)) continue;
          if (`${a.name} ${a.location} ${a.workPackage}`.toLowerCase().includes(q)) hits.push({ id: a.id, title: a.name, subtitle: `${a.location} · ${a.status}`, view: "activities" });
        }
        for (const i of state.issues) {
          if (!inScope(i.projectId)) continue;
          if (`${i.number} ${i.title} ${i.category} ${i.cause}`.toLowerCase().includes(q)) hits.push({ id: i.id, title: `${i.number} ${i.title}`, subtitle: `${i.category} · ${i.status}`, view: "issues" });
        }
        for (const m of state.materials) {
          if (!inScope(m.projectId)) continue;
          if (`${m.name} ${m.deliveryNote} ${m.supplier}`.toLowerCase().includes(q)) hits.push({ id: m.id, title: m.name, subtitle: `${m.deliveryNote} · ${m.supplier}`, view: "materials" });
        }
        for (const s of state.safety) {
          if (!inScope(s.projectId)) continue;
          if (`${s.title} ${s.type} ${s.location}`.toLowerCase().includes(q)) hits.push({ id: s.id, title: s.title, subtitle: `${s.type} · ${s.risk}`, view: "safety" });
        }
        for (const qa of state.quality) {
          if (!inScope(qa.projectId)) continue;
          if (`${qa.type} ${qa.reference} ${qa.ncr}`.toLowerCase().includes(q)) hits.push({ id: qa.id, title: qa.type, subtitle: qa.reference, view: "quality" });
        }
        for (const ins of state.instructions) {
          if (!inScope(ins.projectId)) continue;
          if (`${ins.number} ${ins.subject}`.toLowerCase().includes(q)) hits.push({ id: ins.id, title: `${ins.number} ${ins.subject}`, subtitle: ins.status, view: "instructions" });
        }
        for (const lab of state.labor) {
          if (!inScope(lab.projectId)) continue;
          if (`${lab.trade} ${lab.company} ${lab.workArea}`.toLowerCase().includes(q)) hits.push({ id: lab.id, title: lab.trade || lab.company, subtitle: `${lab.company} · ${lab.workers} workers`, view: "resources" });
        }
        for (const eq of state.equipment) {
          if (!inScope(eq.projectId)) continue;
          if (`${eq.name} ${eq.assetId} ${eq.operator}`.toLowerCase().includes(q)) hits.push({ id: eq.id, title: eq.name, subtitle: `${eq.assetId} · ${eq.status}`, view: "resources" });
        }
        for (const v of state.visitors) {
          if (!inScope(v.projectId)) continue;
          if (`${v.name} ${v.organization} ${v.purpose}`.toLowerCase().includes(q)) hits.push({ id: v.id, title: v.name, subtitle: `${v.organization} · ${v.purpose}`, view: "visitors" });
        }
        for (const p of state.photos) {
          if (!inScope(p.projectId)) continue;
          if (`${p.caption} ${p.category}`.toLowerCase().includes(q)) hits.push({ id: p.id, title: p.caption, subtitle: p.category, view: "evidence" });
        }
        return hits.slice(0, 20);
      }
    };
  }, [state, user, actor, online, saveState]);

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("Store missing");
  return ctx;
}

export function compressImage(file: File, max = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.62));
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function downloadText(filename: string, content: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function toCsv(headers: string[], rows: Array<Array<string | number | boolean>>) {
  const esc = (v: string | number | boolean) => `"${String(v).replaceAll('"', '""')}"`;
  return [headers, ...rows].map(row => row.map(esc).join(",")).join("\n");
}

export function journalRecords<K extends RecordKind>(state: AppState, kind: K, journalId: string): KindMap[K][] {
  return (state[kindKey[kind]] as KindMap[K][]).filter(item => item.journalId === journalId);
}

export function projectRecords<K extends RecordKind>(state: AppState, kind: K, projectId: string): KindMap[K][] {
  return (state[kindKey[kind]] as KindMap[K][]).filter(item => item.projectId === projectId);
}
