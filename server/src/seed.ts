import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { nowIso, todayIso, uid } from "./util";

const today = todayIso();
const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

const ROOT = path.join(fileURLToPath(new URL(".", import.meta.url)), "../..");
export const DATA_DIR = path.join(ROOT, "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

const I = {
  org: "org-kbp",
  admin: "user-admin",
  pm: "user-pm",
  eng: "user-eng",
  sup: "user-sup",
  hse: "user-hse",
  qe: "user-qe",
  owner: "user-owner",
  pKcb: "proj-kcb",
  pMus: "proj-mus",
  pAir: "proj-air",
  sMain: "site-kcb-main",
  sEast: "site-kcb-east",
  sMus: "site-mus-1",
  sAir: "site-air-1",
  get jToday() { return `jnl-kcb-${today.replaceAll("-", "")}`; },
  get jPrev()  { return `jnl-kcb-${yesterday.replaceAll("-", "")}`; },
  get jMus()   { return `jnl-mus-${today.replaceAll("-", "")}`; }
};

function stamp() {
  return { createdAt: nowIso(), updatedAt: nowIso() };
}

export function seedPassword() {
  return process.env.SEED_PASSWORD || "SiteJournal2026!";
}

async function hash(password: string) {
  return bcrypt.hash(password, 12);
}

export async function resetAndSeed() {
  await prisma.$transaction([
    prisma.auditEvent.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.photo.deleteMany(),
    prisma.issue.deleteMany(),
    prisma.instruction.deleteMany(),
    prisma.visitor.deleteMany(),
    prisma.qualityRecord.deleteMany(),
    prisma.safetyRecord.deleteMany(),
    prisma.materialRecord.deleteMany(),
    prisma.equipmentLog.deleteMany(),
    prisma.laborRecord.deleteMany(),
    prisma.activity.deleteMany(),
    prisma.journalSnapshot.deleteMany(),
    prisma.journal.deleteMany(),
    prisma.zone.deleteMany(),
    prisma.site.deleteMany(),
    prisma.projectMember.deleteMany(),
    prisma.session.deleteMany(),
    prisma.project.deleteMany(),
    prisma.user.deleteMany(),
    prisma.organization.deleteMany(),
    prisma.settings.deleteMany()
  ]);
  if (fs.existsSync(UPLOAD_DIR)) {
    for (const file of fs.readdirSync(UPLOAD_DIR)) fs.unlinkSync(path.join(UPLOAD_DIR, file));
  }
  await seedIfEmpty(true);
}

export async function seedIfEmpty(force = false) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const count = await prisma.user.count();
  if (count && !force) return false;

  const password = await hash(seedPassword());
  const demo = [
    { id: "user-superadmin", name: "Super Admin", email: "superadmin@sitejournal.dev", role: "Super Admin", title: "Developer", phone: "" },
    { id: I.admin, name: "Jean Uwase", email: "admin@sitejournal.local", role: "Organization Admin", title: "Organization Admin", phone: "+250 788 000 001" },
    { id: I.pm, name: "Aline Mukamana", email: "pm@sitejournal.local", role: "Project Manager", title: "Project Manager", phone: "+250 788 000 002" },
    { id: I.eng, name: "Eric Ndayisaba", email: "engineer@sitejournal.local", role: "Site Engineer", title: "Site Engineer", phone: "+250 788 000 003" },
    { id: I.sup, name: "Patrick Habimana", email: "supervisor@sitejournal.local", role: "Site Supervisor", title: "Site Supervisor", phone: "+250 788 000 004" },
    { id: I.hse, name: "Grace Ingabire", email: "hse@sitejournal.local", role: "HSE Officer", title: "HSE Officer", phone: "+250 788 000 005" },
    { id: I.qe, name: "Diane Uwimana", email: "quality@sitejournal.local", role: "Quality Engineer", title: "Quality Engineer", phone: "+250 788 000 006" },
    { id: I.owner, name: "Claudine Kayitesi", email: "client@sitejournal.local", role: "Project Owner / Client", title: "Client representative", phone: "+250 788 000 007" }
  ];

  await prisma.organization.create({
    data: { id: I.org, name: "Kigali Build Partners", location: "Kigali, Rwanda" }
  });
  await prisma.settings.create({
    data: {
      id: "default",
      journalDeadline: "18:00",
      approvalPolicy: "two-level",
      requirePhotos: true,
      requireWeather: true,
      requireActivity: true,
      workingDays: JSON.stringify(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]),
      theme: "light",
      language: "en",
      notifyJournal: true,
      notifySafety: true,
      notifyApprovals: true
    }
  });

  for (const u of demo) {
    await prisma.user.create({
      data: { ...u, passwordHash: password, active: true }
    });
  }

  const projects = [
    { id: I.pKcb, name: "Kigali Commercial Building", code: "KCB-01", client: "Kigali Developments Ltd", contractor: "Kigali Build Partners", consultant: "Central Design Studio", location: "KN 4 Ave, Kigali", contractNo: "CNT-2025-118", startDate: "2025-11-03", endDate: "2027-06-30", status: "Active", timezone: "Africa/Kigali", description: "Mixed-use commercial tower with basement parking, podium retail and office floors.", progress: 28 },
    { id: I.pMus, name: "Musanze Housing Estate", code: "MHE-04", client: "Northern Housing Board", contractor: "Kigali Build Partners", consultant: "Ridge Architects", location: "Musanze", contractNo: "CNT-2026-044", startDate: "2026-02-16", endDate: "2027-12-15", status: "Active", timezone: "Africa/Kigali", description: "120-unit housing estate with roads, drainage and community facilities.", progress: 14 },
    { id: I.pAir, name: "Airport Access Road P2", code: "AAR-P2", client: "Rwanda Transport Agency", contractor: "Kigali Build Partners", consultant: "Highway Consult", location: "Kigali International Airport corridor", contractNo: "CNT-2024-077", startDate: "2024-08-01", endDate: "2026-12-20", status: "On hold", timezone: "Africa/Kigali", description: "Dual carriageway widening, drainage and lighting package.", progress: 61 }
  ];
  for (const p of projects) await prisma.project.create({ data: p });

  const assigned = [I.pm, I.eng, I.sup, I.hse, I.qe, I.owner];
  for (const userId of assigned) {
    for (const projectId of [I.pKcb, I.pMus, I.pAir]) {
      await prisma.projectMember.create({ data: { userId, projectId } });
    }
  }

  await prisma.site.createMany({
    data: [
      { id: I.sMain, projectId: I.pKcb, name: "Main Construction Site", location: "Block A / Basement" },
      { id: I.sEast, projectId: I.pKcb, name: "East Boundary Works", location: "External drainage & access" },
      { id: I.sMus, projectId: I.pMus, name: "Phase 1 Plots", location: "Cluster A–C" },
      { id: I.sAir, projectId: I.pAir, name: "Chainage 2+400", location: "Airport corridor" }
    ]
  });
  await prisma.zone.createMany({
    data: [
      { id: "zn-1", siteId: I.sMain, name: "Block A / Grid A1–A5" },
      { id: "zn-2", siteId: I.sMain, name: "Basement B1" },
      { id: "zn-3", siteId: I.sMain, name: "North laydown yard" },
      { id: "zn-4", siteId: I.sEast, name: "East boundary" },
      { id: "zn-5", siteId: I.sMus, name: "Cluster A foundations" }
    ]
  });

  const weatherToday = JSON.stringify({
    morning: "Overcast", afternoon: "Light rain", rain: "Approx. 90 minutes from 15:10",
    temperature: "21°C", wind: "Light SE", siteCondition: "Wet",
    impact: "External drainage stopped; internal works continued"
  });
  const weatherPrev = JSON.stringify({
    morning: "Clear", afternoon: "Clear", rain: "None", temperature: "24°C", wind: "Calm",
    siteCondition: "Dry", impact: "No impact"
  });
  const weatherMus = JSON.stringify({
    morning: "Clear", afternoon: "Windy", rain: "None", temperature: "18°C", wind: "Moderate",
    siteCondition: "Dry", impact: "Dust on haul road; watering arranged"
  });

  await prisma.journal.create({
    data: {
      id: I.jToday, number: `SJ-${today.replaceAll("-", "")}-001`, projectId: I.pKcb, siteId: I.sMain, date: today,
      shift: "Day", status: "Draft", reviewStage: "none", preparedBy: "Patrick Habimana", supervisor: "Patrick Habimana",
      weather: weatherToday,
      summary: "Foundation reinforcement completed at Grid A1–A5. Concrete placement reached 42 m³. Afternoon rain affected external drainage work for approximately 90 minutes.",
      achievements: "Reinforcement inspection passed. 42 m³ C30 placed. Toolbox talk on lifting completed with 54 attendees.",
      problems: "Late concrete truck caused 45 minutes waiting. Rain delayed external drainage.",
      safetySummary: "Toolbox talk completed. One housekeeping observation recorded and corrected. No incidents.",
      qualitySummary: "Reinforcement inspection IR-2026-0824-014 passed before pour. Slump test QT-342 passed.",
      progressSummary: "Footing pour 84% of planned daily quantity. Drainage excavation 44% of planned.",
      decisions: "Reschedule remaining drainage to tomorrow morning. Keep vibrators on standby for residual pour.",
      attention: "Waterproofing sample NCR-018 still awaiting consultant approval.",
      createdAt: `${today}T06:40:00.000Z`, updatedAt: `${today}T15:45:00.000Z`
    }
  });
  await prisma.journal.create({
    data: {
      id: I.jPrev, number: `SJ-${yesterday.replaceAll("-", "")}-001`, projectId: I.pKcb, siteId: I.sMain, date: yesterday,
      shift: "Day", status: "Approved", reviewStage: "none", preparedBy: "Patrick Habimana", supervisor: "Patrick Habimana",
      weather: weatherPrev,
      summary: "Formwork for footing A1–A5 completed. Rebar delivery received and stacked in north yard.",
      achievements: "Formwork inspection passed. Rebar Y16 received 4.2 t.",
      problems: "Minor access congestion at the north gate.",
      safetySummary: "Induction completed for 6 new workers. No incidents.",
      qualitySummary: "Formwork inspection passed with one snag on waler spacing, corrected same day.",
      progressSummary: "Formwork 100% complete for Grid A1–A5.",
      decisions: "Pour scheduled for 24 August subject to inspection.",
      attention: "Confirm concrete batching slot with supplier.",
      reviewerComments: "Approved. Evidence complete.",
      approvedAt: `${yesterday}T18:10:00.000Z`, approvedBy: "Aline Mukamana",
      submittedAt: `${yesterday}T17:20:00.000Z`, reviewedAt: `${yesterday}T18:10:00.000Z`,
      createdAt: `${yesterday}T06:15:00.000Z`, updatedAt: `${yesterday}T18:10:00.000Z`
    }
  });
  await prisma.journal.create({
    data: {
      id: I.jMus, number: `SJ-${today.replaceAll("-", "")}-MUS`, projectId: I.pMus, siteId: I.sMus, date: today,
      shift: "Day", status: "Submitted", reviewStage: "engineer", preparedBy: "Eric Ndayisaba", supervisor: "Eric Ndayisaba",
      weather: weatherMus,
      summary: "Cluster A strip footing excavation continued. Setting-out confirmed for plots 12–18.",
      submittedAt: `${today}T16:05:00.000Z`,
      ...stamp()
    }
  });

  await prisma.activity.createMany({
    data: [
      { id: "act-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Concrete casting — foundation footing", workPackage: "Block A Foundations", location: "Block A / Grid A1–A5", description: "Footing reinforcement, formwork and concrete placement.", startTime: "08:00", endTime: "16:30", quantity: 42, unit: "m³", planned: 50, crew: "Carpenters, steel fixers, concrete crew", owner: "Eric Ndayisaba", status: "Completed", notes: "Waiting time caused by late concrete truck." },
      { id: "act-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "External drainage excavation", workPackage: "External Works", location: "East boundary", description: "Trench excavation for storm drain.", startTime: "08:00", endTime: "15:10", quantity: 35, unit: "m", planned: 80, crew: "Earthworks", owner: "Patrick Habimana", status: "Delayed", notes: "Stopped by afternoon rain." },
      { id: "act-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Material storage reorganization", workPackage: "Logistics", location: "North laydown yard", description: "Segregate rebar and membrane stock.", startTime: "09:00", endTime: "12:00", quantity: 1, unit: "zone", planned: 1, crew: "General labor", owner: "Storekeeper", status: "Completed", notes: "" },
      { id: "act-4", projectId: I.pKcb, siteId: I.sMain, journalId: I.jPrev, name: "Footing formwork", workPackage: "Block A Foundations", location: "Block A / Grid A1–A5", description: "Erect formwork and walers.", startTime: "07:30", endTime: "17:00", quantity: 1, unit: "zone", planned: 1, crew: "Carpenters", owner: "Patrick Habimana", status: "Completed", notes: "" },
      { id: "act-5", projectId: I.pMus, siteId: I.sMus, journalId: I.jMus, name: "Strip footing excavation", workPackage: "Cluster A", location: "Plots 12–18", description: "Excavate to founding level.", startTime: "07:00", endTime: "16:00", quantity: 48, unit: "m", planned: 60, crew: "Earthworks", owner: "Eric Ndayisaba", status: "In progress", notes: "" }
    ]
  });
  await prisma.laborRecord.createMany({
    data: [
      { id: "lab-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, company: "Kigali Build Partners", trade: "Civil / general labor", workers: 18, supervisors: 2, hours: 8, overtime: 0, shift: "Day", workArea: "Block A", activity: "Concrete placement", notes: "" },
      { id: "lab-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, company: "SteelFix RW", trade: "Steel fixers", workers: 8, supervisors: 1, hours: 8, overtime: 1.5, shift: "Day", workArea: "Grid A1–A5", activity: "Foundation reinforcement", notes: "" },
      { id: "lab-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, company: "Kigali Build Partners", trade: "Carpenters", workers: 6, supervisors: 1, hours: 8, overtime: 0, shift: "Day", workArea: "Block A", activity: "Formwork strike prep", notes: "" },
      { id: "lab-4", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, company: "HSE team", trade: "HSE personnel", workers: 2, supervisors: 1, hours: 8, overtime: 0, shift: "Day", workArea: "Site-wide", activity: "Toolbox and inspections", notes: "" }
    ]
  });
  await prisma.equipmentLog.createMany({
    data: [
      { id: "eq-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Tower crane", assetId: "CR-01", owner: "Plant team", operator: "J. Bizimana", location: "Block A", operatingHours: 8, idleHours: 0.5, downtime: 0, downtimeReason: "", fuel: "Electric", status: "In use", notes: "" },
      { id: "eq-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Excavator", assetId: "EX-04", owner: "Earthworks subcontractor", operator: "S. Mugisha", location: "East boundary", operatingHours: 6.5, idleHours: 1.5, downtime: 0, downtimeReason: "", fuel: "48 L diesel", status: "Idle", notes: "Parked during rain." },
      { id: "eq-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Concrete vibrator", assetId: "CV-02", owner: "Kigali Build Partners", operator: "Crew", location: "Grid A1–A5", operatingHours: 5, idleHours: 0, downtime: 0, downtimeReason: "", fuel: "Petrol", status: "In use", notes: "" },
      { id: "eq-4", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Mixer truck", assetId: "TR-09", owner: "Supplier", operator: "Supplier", location: "Pour point", operatingHours: 3, idleHours: 0.8, downtime: 0.75, downtimeReason: "Late arrival", fuel: "", status: "Available", notes: "Second truck delayed 45 min." }
    ]
  });
  await prisma.materialRecord.createMany({
    data: [
      { id: "mat-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Concrete C30", specification: "C30/37, 20mm agg", supplier: "Cimerwa Batching", deliveryNote: "CN-2218", vehicle: "RAB 442 C", qtyDelivered: 42, qtyAccepted: 42, qtyRejected: 0, unit: "m³", rejectReason: "", storage: "Placed in situ", qtyUsed: 42, remaining: 0, notes: "Linked to footing pour." },
      { id: "mat-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Rebar Y16", specification: "Grade 500", supplier: "SteelFix RW", deliveryNote: "DN-8841", vehicle: "RAD 118 B", qtyDelivered: 1.8, qtyAccepted: 1.8, qtyRejected: 0, unit: "t", rejectReason: "", storage: "North yard", qtyUsed: 1.8, remaining: 2.4, notes: "From yesterday stock plus today." },
      { id: "mat-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Waterproofing membrane", specification: "APP 4mm", supplier: "HydroSeal", deliveryNote: "DN-8843", vehicle: "RAE 203 D", qtyDelivered: 12, qtyAccepted: 12, qtyRejected: 0, unit: "rolls", rejectReason: "", storage: "Covered store", qtyUsed: 0, remaining: 12, notes: "Inspection pending." }
    ]
  });
  await prisma.safetyRecord.createMany({
    data: [
      { id: "saf-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Toolbox talk", title: "Lifting operations", location: "Muster point", risk: "Medium", people: "54 attendees", action: "Acknowledged", owner: "Grace Ingabire", dueDate: today, status: "Closed", notes: "Focus on tag lines and exclusion zones." },
      { id: "saf-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Observation", title: "Housekeeping near storage", location: "North laydown yard", risk: "Medium", people: "Store team", action: "Timber offcuts cleared", owner: "Patrick Habimana", dueDate: today, status: "Resolved", notes: "Corrected same day." }
    ]
  });
  await prisma.qualityRecord.createMany({
    data: [
      { id: "qa-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Reinforcement inspection", reference: "IR-2026-0824-014", location: "Grid A1–A5", inspector: "Diane Uwimana", result: "Pass", drawing: "S-101 Rev C", comments: "Cover and laps acceptable.", ncr: "", action: "", status: "Closed" },
      { id: "qa-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Concrete slump test", reference: "QT-342", location: "Pour point", inspector: "Diane Uwimana", result: "Pass", drawing: "Spec 03.4", comments: "Slump 90mm within tolerance.", ncr: "", action: "", status: "Closed" },
      { id: "qa-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, type: "Material approval", reference: "NCR-018", location: "Covered store", inspector: "Consultant", result: "Conditional", drawing: "Spec 07.1", comments: "Waterproofing sample awaiting consultant sign-off.", ncr: "NCR-018", action: "Chase consultant approval", status: "Open" }
    ]
  });
  await prisma.visitor.createMany({
    data: [
      { id: "vis-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Claudine Iradukunda", organization: "Central Design Studio", purpose: "Reinforcement review", host: "Eric Ndayisaba", timeIn: "10:05", timeOut: "11:40", induction: true, ppe: true, accessArea: "Block A basement", notes: "" },
      { id: "vis-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, name: "Yves Habumuremyi", organization: "Cimerwa Batching", purpose: "Delivery coordination", host: "Storekeeper", timeIn: "12:50", timeOut: "13:35", induction: true, ppe: true, accessArea: "Pour point", notes: "" }
    ]
  });
  await prisma.instruction.createMany({
    data: [
      { id: "ins-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "SI-042", kind: "Instruction", subject: "Hold waterproofing until sample approved", issuedBy: "Consultant", receivedBy: "Site Engineer", location: "Basement B1", priority: "High", dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10), detail: "Do not commence membrane works until NCR-018 is closed.", response: "Acknowledged. Works not started.", status: "Responded" },
      { id: "ins-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "RFI-019", kind: "RFI", subject: "Basement sleeve opening size", issuedBy: "Site Engineer", receivedBy: "Architect", location: "Basement B1", priority: "Medium", dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), detail: "Confirm sleeve diameter at grid C/3 for MEP penetration.", response: "", status: "Open" }
    ]
  });
  await prisma.issue.createMany({
    data: [
      { id: "iss-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "DLY-088", category: "Weather", title: "Rain delay — external drainage", location: "East boundary", cause: "Afternoon rain", responsible: "Weather", lostHours: 1.5, impact: "35 m excavated vs 80 m planned", action: "Revise sequence for tomorrow morning", owner: "Patrick Habimana", dueDate: new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10), status: "Open", notes: "Work stopped 15:10–16:40." },
      { id: "iss-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "DLY-089", category: "Late delivery", title: "Late concrete truck", location: "Foundation pour", cause: "Supplier traffic delay", responsible: "Cimerwa Batching", lostHours: 0.75, impact: "Pour finished 8 m³ under daily plan", action: "Confirm next slot with 30 min contingency", owner: "Eric Ndayisaba", dueDate: new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10), status: "In progress", notes: "" },
      { id: "iss-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, number: "ISS-031", category: "Design information", title: "Basement sleeve opening clarification", location: "Basement B1", cause: "Missing detail on S-108", responsible: "Consultant", lostHours: 0, impact: "Waterproofing hold on that bay", action: "RFI-019 issued", owner: "Eric Ndayisaba", dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), status: "Open", notes: "" }
    ]
  });
  await prisma.photo.createMany({
    data: [
      { id: "ph-1", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Grid A1 reinforcement before pour", category: "Progress", takenBy: "Patrick Habimana", takenAt: `${today}T10:42:00.000Z`, location: "Grid A1–A5" },
      { id: "ph-2", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Inspection before concrete placement", category: "Quality", takenBy: "Diane Uwimana", takenAt: `${today}T11:16:00.000Z`, location: "Grid A1–A5" },
      { id: "ph-3", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Concrete delivery CN-2218", category: "Delivery", takenBy: "Storekeeper", takenAt: `${today}T13:21:00.000Z`, location: "Pour point" },
      { id: "ph-4", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Housekeeping observation at north yard", category: "Safety", takenBy: "Grace Ingabire", takenAt: `${today}T09:18:00.000Z`, location: "North laydown yard" },
      { id: "ph-5", projectId: I.pKcb, siteId: I.sMain, journalId: I.jToday, caption: "Rain-affected east drainage trench", category: "Site Condition", takenBy: "Patrick Habimana", takenAt: `${today}T15:20:00.000Z`, location: "East boundary" }
    ]
  });

  const notes = [
    { userId: I.sup, title: "Journal awaiting completion", body: "Today's journal for Main Construction Site is still in draft.", view: "journal", recordId: I.jToday },
    { userId: I.eng, title: "RFI response due", body: "RFI-019 basement sleeve opening is due 27 Aug.", view: "instructions", recordId: "ins-2" },
    { userId: I.pm, title: "NCR open", body: "NCR-018 waterproofing sample still pending consultant approval.", view: "quality", recordId: "qa-3" },
    { userId: I.eng, title: "Journal submitted", body: "SJ-20260824-MUS is awaiting first review.", view: "approvals", recordId: I.jMus }
  ];
  for (const n of notes) {
    await prisma.notification.create({
      data: { id: uid("nt"), createdAt: nowIso(), read: false, ...n }
    });
  }
  await prisma.auditEvent.createMany({
    data: [
      { id: "au-1", at: `${today}T15:45:00.000Z`, actor: "Patrick Habimana", action: "Updated", entity: "Journal", detail: `Draft SJ-${today.replaceAll("-", "")}-001 autosaved` },
      { id: "au-2", at: `${today}T13:21:00.000Z`, actor: "Storekeeper", action: "Uploaded", entity: "Evidence", detail: "Delivery photo CN-2218" },
      { id: "au-3", at: `${today}T11:16:00.000Z`, actor: "Diane Uwimana", action: "Recorded", entity: "Quality", detail: "Reinforcement inspection passed" },
      { id: "au-4", at: `${yesterday}T18:10:00.000Z`, actor: "Aline Mukamana", action: "Approved", entity: "Journal", detail: `SJ-${yesterday.replaceAll("-", "")}-001 locked after approval` },
      { id: "au-5", at: `${yesterday}T17:20:00.000Z`, actor: "Patrick Habimana", action: "Submitted", entity: "Journal", detail: `SJ-${yesterday.replaceAll("-", "")}-001 submitted for review` }
    ]
  });
  return true;
}
