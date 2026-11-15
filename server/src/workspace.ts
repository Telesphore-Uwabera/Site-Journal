import type { AppState, Journal, Photo, Settings, User as ClientUser, Weather } from "../../src/types";
import { cloudinaryUrl } from "./cloudinary";
import { prisma } from "./db";
import { asRole, canSeeProject, emptyWeather, parseJson, type AuthedUser } from "./util";

const DATE_WINDOW_DAYS = 90;

function blank(value: string | null | undefined) {
  return value ? value : undefined;
}

export function publicUser(user: {
  id: string; name: string; email: string; role: string; title: string; phone: string; active: boolean;
  mustChangePassword?: boolean; lastLoginAt?: string; failedLogins?: number; lockedUntil?: string;
  memberships?: { projectId: string }[];
}, projectIds?: string[]): ClientUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: asRole(user.role),
    title: user.title,
    phone: user.phone,
    active: user.active,
    projectIds: projectIds ?? user.memberships?.map(m => m.projectId) ?? [],
    mustChangePassword: Boolean(user.mustChangePassword),
    lastLoginAt: user.lastLoginAt || undefined,
    failedLogins: user.failedLogins ?? 0,
    lockedUntil: user.lockedUntil || undefined
  };
}

export function serializeJournal(row: {
  weather: string;
  submittedAt: string;
  reviewedAt: string;
  approvedAt: string;
  approvedBy: string;
  [key: string]: unknown;
}): Journal {
  return {
    id: String(row.id),
    number: String(row.number),
    projectId: String(row.projectId),
    siteId: String(row.siteId),
    date: String(row.date),
    shift: row.shift as Journal["shift"],
    status: row.status as Journal["status"],
    preparedBy: String(row.preparedBy),
    supervisor: String(row.supervisor),
    weather: parseJson<Weather>(row.weather, emptyWeather()),
    summary: String(row.summary),
    achievements: String(row.achievements),
    problems: String(row.problems),
    safetySummary: String(row.safetySummary),
    qualitySummary: String(row.qualitySummary),
    progressSummary: String(row.progressSummary),
    decisions: String(row.decisions),
    attention: String(row.attention),
    reviewerComments: String(row.reviewerComments),
    amendmentReason: String(row.amendmentReason),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
    submittedAt: blank(row.submittedAt),
    reviewedAt: blank(row.reviewedAt),
    approvedAt: blank(row.approvedAt),
    approvedBy: blank(row.approvedBy),
    version: Number(row.version),
    reviewStage: (row.reviewStage as Journal["reviewStage"]) || "none",
    engineerApprovedBy: blank(String(row.engineerApprovedBy ?? "")),
    engineerApprovedAt: blank(String(row.engineerApprovedAt ?? ""))
  };
}

export function serializePhoto(row: {
  id: string; projectId: string; siteId: string; journalId: string; caption: string;
  category: string; takenBy: string; takenAt: string; location: string; fileName: string;
}): Photo {
  return {
    id: row.id,
    projectId: row.projectId,
    siteId: row.siteId,
    journalId: row.journalId,
    caption: row.caption,
    category: row.category as Photo["category"],
    takenBy: row.takenBy,
    takenAt: row.takenAt,
    location: row.location,
    // fileName stores Cloudinary public_id — resolve to a CDN URL
    url: cloudinaryUrl(row.fileName)
  };
}

export function serializeSettings(row: {
  journalDeadline: string; approvalPolicy: string; requirePhotos: boolean; requireWeather: boolean;
  requireActivity: boolean; workingDays: string; theme: string; language: string;
  notifyJournal: boolean; notifySafety: boolean; notifyApprovals: boolean;
}): Settings {
  return {
    journalDeadline: row.journalDeadline,
    approvalPolicy: row.approvalPolicy === "two-level" ? "two-level" : "single",
    requirePhotos: row.requirePhotos,
    requireWeather: row.requireWeather,
    requireActivity: row.requireActivity,
    workingDays: parseJson<string[]>(row.workingDays, ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]),
    theme: row.theme === "dark" ? "dark" : "light",
    language: row.language,
    notifyJournal: row.notifyJournal,
    notifySafety: row.notifySafety,
    notifyApprovals: row.notifyApprovals
  };
}

export async function loadWorkspace(user: AuthedUser): Promise<AppState> {
  // Only load journals from the last DATE_WINDOW_DAYS days to keep workspace payload manageable
  const dateFrom = new Date(Date.now() - DATE_WINDOW_DAYS * 86400000).toISOString().slice(0, 10);
  const [organization, settingsRow, users, projects, sites, zones, journals, activities, labor, equipment, materials, safety, quality, visitors, instructions, issues, photos, notifications, auditLogs] = await Promise.all([
    prisma.organization.findFirst(),
    prisma.settings.findUnique({ where: { id: "default" } }),
    prisma.user.findMany({ include: { memberships: true }, orderBy: { name: "asc" } }),
    prisma.project.findMany({ orderBy: { name: "asc" } }),
    prisma.site.findMany({ orderBy: { name: "asc" } }),
    prisma.zone.findMany({ orderBy: { name: "asc" } }),
    prisma.journal.findMany({ where: { date: { gte: dateFrom } }, orderBy: [{ date: "desc" }, { number: "desc" }] }),
    prisma.activity.findMany(),
    prisma.laborRecord.findMany(),
    prisma.equipmentLog.findMany(),
    prisma.materialRecord.findMany(),
    prisma.safetyRecord.findMany(),
    prisma.qualityRecord.findMany(),
    prisma.visitor.findMany(),
    prisma.instruction.findMany(),
    prisma.issue.findMany(),
    prisma.photo.findMany({ orderBy: { takenAt: "desc" } }),
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.auditEvent.findMany({ orderBy: { at: "desc" }, take: 100 })
  ]);

  const visible = new Set(projects.filter(p => canSeeProject(user, p.id)).map(p => p.id));
  const inProject = <T extends { projectId: string }>(rows: T[]) => rows.filter(r => visible.has(r.projectId));
  const visibleSites = sites.filter(s => visible.has(s.projectId));
  const siteIds = new Set(visibleSites.map(s => s.id));

  const org = organization ?? { id: "org", name: "Site Journal", location: "" };
  const firstProject = projects.find(p => visible.has(p.id));
  const firstSite = visibleSites.find(s => s.projectId === firstProject?.id);
  const firstJournal = journals.find(j => j.projectId === firstProject?.id && j.siteId === firstSite?.id);

  return {
    organization: org,
    users: users.map(u => publicUser(u)),
    sessionUserId: user.id,
    projects: projects.filter(p => visible.has(p.id)),
    sites: visibleSites,
    zones: zones.filter(z => siteIds.has(z.siteId)),
    currentProjectId: firstProject?.id ?? "",
    currentSiteId: firstSite?.id ?? "",
    currentJournalId: firstJournal?.id ?? "",
    journals: inProject(journals).map(serializeJournal),
    activities: inProject(activities),
    labor: inProject(labor),
    equipment: inProject(equipment),
    materials: inProject(materials),
    safety: inProject(safety),
    quality: inProject(quality),
    visitors: inProject(visitors),
    instructions: inProject(instructions),
    issues: inProject(issues),
    photos: inProject(photos).map(serializePhoto),
    notifications: notifications.map(n => ({
      id: n.id, title: n.title, body: n.body, createdAt: n.createdAt, read: n.read,
      view: n.view as AppState["notifications"][number]["view"],
      recordId: n.recordId || undefined
    })),
    auditLogs: auditLogs.map(a => ({ id: a.id, at: a.at, actor: a.actor, action: a.action, entity: a.entity, detail: a.detail })),
    settings: settingsRow ? serializeSettings(settingsRow) : serializeSettings({
      journalDeadline: "18:00", approvalPolicy: "two-level", requirePhotos: true, requireWeather: true,
      requireActivity: true, workingDays: "[]", theme: "light", language: "en",
      notifyJournal: true, notifySafety: true, notifyApprovals: true
    })
  };
}

export async function loadAuthed(userId: string): Promise<AuthedUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { memberships: true }
  });
  if (!user || !user.active) return null;
  return { ...user, projectIds: user.memberships.map(m => m.projectId) };
}
