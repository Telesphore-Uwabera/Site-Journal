import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { prisma } from "./db";
import { DATA_DIR, UPLOAD_DIR, resetAndSeed, seedIfEmpty } from "./seed";
import { API_STARTED_AT, createBackup, DB_FILE, fileSize, lastBackup, recordError, recentErrors, uploadStats } from "./ops";
import { uploadToCloudinary, deleteFromCloudinary } from "./cloudinary";
import {
  asRole, canApproveRole, canAssignRole, canEditRole, canFinalApprove, canFirstReview,
  canManageProjects, canManageTeam, canSeeProject, emptyWeather, hashToken, isSuperAdmin,
  journalEditable, newSessionToken, nowIso, parseJson, roleNeedsProjectAllocation,
  seesAllProjects, todayIso, uid, type AuthedUser
} from "./util";
import { loadAuthed, loadWorkspace, publicUser, serializeJournal, serializePhoto, serializeSettings } from "./workspace";
import type { RecordKind, RoleName, View } from "../../src/types";

const ROOT = path.join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const COOKIE = "sj_session";
const SESSION_DAYS = 14;
const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60 * 1000;

function clientIp(req: Request) {
  return String(req.ip || req.socket.remoteAddress || "").replace("::ffff:", "");
}

function isLocked(user: { lockedUntil?: string | null }) {
  return Boolean(user.lockedUntil && user.lockedUntil > nowIso());
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthedUser;
    }
  }
}

function fail(res: Response, status: number, error: string) {
  return res.status(status).json({ error });
}

function cookieOpts() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: "/"
  };
}

async function audit(actor: string, action: string, entity: string, detail: string, before = "", after = "") {
  await prisma.auditEvent.create({
    data: { id: uid("au"), at: nowIso(), actor, action, entity, detail, before, after }
  });
}

async function notify(userIds: string[], title: string, body: string, view: View, recordId = "") {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (!unique.length) return;
  await prisma.notification.createMany({
    data: unique.map(userId => ({
      id: uid("nt"), userId, title, body, createdAt: nowIso(), read: false, view, recordId
    }))
  });
}

async function settings() {
  return prisma.settings.findUnique({ where: { id: "default" } });
}

async function usersWhoCanAccessProject(projectId: string) {
  const users = await prisma.user.findMany({ where: { active: true }, include: { memberships: true } });
  return users.filter(u => {
    const role = asRole(u.role);
    if (seesAllProjects(role)) return true;
    return u.memberships.some(m => m.projectId === projectId);
  });
}

async function notifyApprovers(projectId: string, title: string, body: string, view: View, recordId: string) {
  const s = await settings();
  if (!s?.notifyJournal && view === "approvals") return;
  if (!s?.notifyApprovals && (title.toLowerCase().includes("approved") || title.toLowerCase().includes("returned"))) return;
  const people = await usersWhoCanAccessProject(projectId);
  const ids = people.filter(u => canApproveRole(asRole(u.role))).map(u => u.id);
  await notify(ids, title, body, view, recordId);
}

function recordLabel(record: Record<string, unknown>) {
  return String(record.name || record.title || record.caption || record.number || record.trade || record.subject || record.id || "record");
}

const KIND_MODELS = {
  activities: () => prisma.activity,
  labor: () => prisma.laborRecord,
  equipment: () => prisma.equipmentLog,
  materials: () => prisma.materialRecord,
  safety: () => prisma.safetyRecord,
  quality: () => prisma.qualityRecord,
  visitors: () => prisma.visitor,
  instructions: () => prisma.instruction,
  issues: () => prisma.issue,
  photos: () => prisma.photo
} as const;

function isKind(value: string): value is RecordKind {
  return value in KIND_MODELS;
}

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (!token) return fail(res, 401, "Sign in required.");
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!session || session.expiresAt < new Date()) {
    if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return fail(res, 401, "Session expired. Sign in again.");
  }
  const user = await loadAuthed(session.userId);
  if (!user) return fail(res, 401, "Account is not available.");
  req.user = user;
  next();
}

async function snapshotJournal(journalId: string, actor: string, reason = "") {
  const journal = await prisma.journal.findUnique({ where: { id: journalId } });
  if (!journal) return;
  const payload = JSON.stringify({
    journal,
    activities: await prisma.activity.findMany({ where: { journalId } }),
    labor: await prisma.laborRecord.findMany({ where: { journalId } }),
    equipment: await prisma.equipmentLog.findMany({ where: { journalId } }),
    materials: await prisma.materialRecord.findMany({ where: { journalId } }),
    safety: await prisma.safetyRecord.findMany({ where: { journalId } }),
    quality: await prisma.qualityRecord.findMany({ where: { journalId } }),
    visitors: await prisma.visitor.findMany({ where: { journalId } }),
    instructions: await prisma.instruction.findMany({ where: { journalId } }),
    issues: await prisma.issue.findMany({ where: { journalId } }),
    photos: await prisma.photo.findMany({ where: { journalId } })
  });
  await prisma.journalSnapshot.create({
    data: {
      id: uid("snap"), journalId, version: journal.version, status: journal.status,
      payload, reason, actor, createdAt: nowIso()
    }
  });
}

async function createJournal(projectId: string, siteId: string, date: string, userName: string) {
  const count = await prisma.journal.count({ where: { date } });
  return prisma.journal.create({
    data: {
      id: uid("jnl"),
      number: `SJ-${date.replaceAll("-", "")}-${String(count + 1).padStart(3, "0")}`,
      projectId, siteId, date, shift: "Day", status: "Draft", reviewStage: "none",
      preparedBy: userName, supervisor: userName, weather: JSON.stringify(emptyWeather()),
      createdAt: nowIso(), updatedAt: nowIso(), version: 1
    }
  });
}

async function checkDeadlines() {
  const s = await settings();
  if (!s?.notifyJournal) return;
  const days = parseJson<string[]>(s.workingDays, []);
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Africa/Kigali" }).format(new Date());
  if (days.length && !days.includes(weekday)) return;
  const hm = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Kigali" }).format(new Date());
  if (hm < s.journalDeadline) return;
  const today = todayIso();
  const drafts = await prisma.journal.findMany({ where: { date: today, status: "Draft" } });
  for (const journal of drafts) {
    const already = await prisma.notification.findFirst({
      where: { recordId: journal.id, title: "Journal incomplete" }
    });
    if (already && already.createdAt.slice(0, 10) === nowIso().slice(0, 10)) continue;
    const people = await usersWhoCanAccessProject(journal.projectId);
    const ids = people.filter(u => canEditRole(asRole(u.role))).map(u => u.id);
    await notify(ids, "Journal incomplete", `${journal.number} is still a draft after the ${s.journalDeadline} deadline.`, "journal", journal.id);
  }
}

export async function createApp() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  const app = express();
  app.set("trust proxy", 1);
  const allowedOrigins = (process.env.ALLOWED_ORIGIN ?? "")
    .split(",")
    .map(o => o.trim())
    .filter(Boolean);
  app.use(cors({
    origin: (origin, cb) => {
      // allow non-browser requests (curl, Render health checks, same-origin)
      if (!origin) return cb(null, true);
      // dev: no ALLOWED_ORIGIN set — allow everything
      if (!allowedOrigins.length) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS: origin '${origin}' not allowed`));
    },
    credentials: true
  }));
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));

  const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
  const workspaceLimit = rateLimit({ windowMs: 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => cb(null, file.mimetype.startsWith("image/"))
  });

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  app.post("/api/auth/login", loginLimit, async (req, res) => {
    try {
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");
      const user = await prisma.user.findUnique({ where: { email }, include: { memberships: true } });
      if (!user || !user.active) {
        await audit("Unknown", "Failed login", "Session", email ? `Attempt for ${email}` : "Attempt with empty email");
        return fail(res, 401, "Incorrect email or password.");
      }
      if (isLocked(user)) {
        await audit(user.name, "Failed login", "Session", `${user.email} locked`);
        return fail(res, 423, "This account is locked after too many failed sign-ins. Ask Super Admin to unlock it, or try again later.");
      }
      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        const failedLogins = user.failedLogins + 1;
        const lockedUntil = failedLogins >= LOCK_AFTER ? new Date(Date.now() + LOCK_MS).toISOString() : "";
        await prisma.user.update({ where: { id: user.id }, data: { failedLogins, lockedUntil } });
        await audit(user.name, "Failed login", "Session", `${user.email} (${failedLogins} failed)`);
        if (lockedUntil) return fail(res, 423, "This account is locked after too many failed sign-ins. Ask Super Admin to unlock it.");
        return fail(res, 401, "Incorrect email or password.");
      }
      const token = newSessionToken();
      const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
      await prisma.session.create({
        data: { id: uid("ses"), userId: user.id, tokenHash: hashToken(token), expiresAt, ip: clientIp(req) }
      });
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: 0, lockedUntil: "", lastLoginAt: nowIso() }
      });
      await audit(user.name, "Login", "Session", `${user.email} signed in`);
      res.cookie(COOKIE, token, cookieOpts());
      const fresh = await prisma.user.findUnique({ where: { id: user.id }, include: { memberships: true } });
      const authed = { ...fresh!, projectIds: fresh!.memberships.map(m => m.projectId) };
      const workspace = await loadWorkspace(authed);
      res.json({ user: publicUser(fresh!), workspace });
    } catch (error) {
      recordError(error instanceof Error ? error.message : "Login failed");
      console.error("Login failed", error);
      return fail(res, 500, "Could not sign in. Try again.");
    }
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    if (!email || !email.includes("@")) return fail(res, 400, "Please enter a valid email address.");
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active) {
      return res.json({ ok: true, message: "If an account exists with this email, password reset instructions have been generated." });
    }
    const token = uid("rst") + "-" + Math.random().toString(36).slice(2, 10);
    const hashed = hashToken(token);
    await prisma.passwordResetToken.create({
      data: { id: uid("prt"), userId: user.id, tokenHash: hashed, expiresAt: new Date(Date.now() + 3600_000), used: false }
    });
    await audit(user.name, "Requested", "PasswordReset", `Password reset requested for ${user.email}`);
    res.json({
      ok: true,
      message: `Password reset link generated for ${user.email}.`,
      token,
      resetLink: `/#reset-password?token=${token}`
    });
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    const token = String(req.body?.token ?? "").trim();
    const nextPassword = String(req.body?.nextPassword ?? "").trim();
    if (!token) return fail(res, 400, "Reset token is required.");
    if (nextPassword.length < 8) return fail(res, 400, "Password must be at least 8 characters.");
    const hashed = hashToken(token);
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashed } });
    if (!record || record.used || record.expiresAt < new Date()) {
      return fail(res, 400, "Reset token has expired or is invalid. Please request a new one.");
    }
    const user = await prisma.user.findUnique({ where: { id: record.userId } });
    if (!user || !user.active) return fail(res, 404, "User account not found.");
    const passwordHash = await bcrypt.hash(nextPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false, failedLogins: 0, lockedUntil: "" }
    });
    await prisma.passwordResetToken.update({ where: { tokenHash: hashed }, data: { used: true } });
    await audit(user.name, "Reset", "PasswordReset", `Password was successfully self-reset for ${user.email}`);
    res.json({ ok: true, message: "Your password has been reset successfully. You can now sign in." });
  });

  app.post("/api/auth/password", requireAuth, async (req, res) => {
    const currentPassword = String(req.body?.currentPassword ?? "");
    const nextPassword = String(req.body?.nextPassword ?? "").trim();
    if (nextPassword.length < 8) return fail(res, 400, "Password must be at least 8 characters.");
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) return fail(res, 404, "User not found.");
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) return fail(res, 400, "Current password is incorrect.");
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(nextPassword, 12), mustChangePassword: false, failedLogins: 0, lockedUntil: "" }
    });
    await audit(user.name, "Updated", "User", "Password changed");
    const full = await prisma.user.findUnique({ where: { id: user.id }, include: { memberships: true } });
    res.json({ user: publicUser(full!) });
  });

  app.post("/api/auth/logout", requireAuth, async (req, res) => {
    const token = req.cookies?.[COOKIE];
    if (token) await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
    await audit(req.user!.name, "Logout", "Session", "Signed out");
    res.clearCookie(COOKIE, { path: "/" });
    res.json({ ok: true });
  });

  app.get("/api/auth/me", requireAuth, async (req, res) => {
    const workspace = await loadWorkspace(req.user!);
    res.json({ user: publicUser(req.user!), workspace });
  });

  app.get("/api/workspace", requireAuth, workspaceLimit, async (req, res) => {
    res.json(await loadWorkspace(req.user!));
  });

  app.patch("/api/organization", requireAuth, async (req, res) => {
    if (!canManageTeam(asRole(req.user!.role))) return fail(res, 403, "Your role cannot edit the organisation.");
    const org = await prisma.organization.findFirst();
    if (!org) return fail(res, 404, "Organisation not found.");
    const name = req.body?.name !== undefined ? String(req.body.name).trim() : org.name;
    const location = req.body?.location !== undefined ? String(req.body.location).trim() : org.location;
    if (!name) return fail(res, 400, "Organization name is required.");
    const updated = await prisma.organization.update({ where: { id: org.id }, data: { name, location } });
    await audit(req.user!.name, "Updated", "Organization", Object.keys(req.body ?? {}).join(", "));
    res.json(updated);
  });

  app.patch("/api/settings", requireAuth, async (req, res) => {
    if (!canManageTeam(asRole(req.user!.role)) && !isSuperAdmin(asRole(req.user!.role))) {
      return fail(res, 403, "Your role cannot change settings.");
    }
    const current = await settings();
    if (!current) return fail(res, 404, "Settings not found.");
    const data: Record<string, unknown> = {};
    const keys = ["journalDeadline", "approvalPolicy", "theme", "language"] as const;
    for (const key of keys) if (req.body?.[key] !== undefined) data[key] = String(req.body[key]);
    for (const key of ["requirePhotos", "requireWeather", "requireActivity", "notifyJournal", "notifySafety", "notifyApprovals"] as const) {
      if (req.body?.[key] !== undefined) data[key] = Boolean(req.body[key]);
    }
    if (req.body?.workingDays) data.workingDays = JSON.stringify(req.body.workingDays);
    const updated = await prisma.settings.update({ where: { id: "default" }, data });
    await audit(req.user!.name, "Updated", "Settings", Object.keys(data).join(", "));
    res.json(serializeSettings(updated));
  });

  app.post("/api/journals/today", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canEditRole(asRole(user.role))) return fail(res, 403, "Your role cannot create journals.");
    const projectId = String(req.body?.projectId ?? "");
    const siteId = String(req.body?.siteId ?? "");
    if (!canSeeProject(user, projectId)) return fail(res, 403, "You are not allocated to this project.");
    const site = await prisma.site.findUnique({ where: { id: siteId } });
    if (!site || site.projectId !== projectId) return fail(res, 400, "Site not found.");
    const date = todayIso();
    const existing = await prisma.journal.findFirst({ where: { projectId, siteId, date } });
    if (existing) return res.json(serializeJournal(existing));
    const created = await createJournal(projectId, siteId, date, user.name);
    await audit(user.name, "Created", "Journal", `${created.number} opened for ${created.date}`);
    await notify([user.id], "Today's journal opened", `${created.number} created as draft.`, "journal", created.id);
    res.json(serializeJournal(created));
  });

  app.patch("/api/journals/:id", requireAuth, async (req, res) => {
    const user = req.user!;
    const journal = await prisma.journal.findUnique({ where: { id: req.params.id } });
    if (!journal) return fail(res, 404, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    const patch = req.body ?? {};
    const commentOnly = Object.keys(patch).every(key => key === "reviewerComments");
    if (!journalEditable(journal.status) && !commentOnly) return fail(res, 400, "This journal cannot be edited.");
    if (!commentOnly && !canEditRole(asRole(user.role)) && !canApproveRole(asRole(user.role))) {
      return fail(res, 403, "Your role cannot edit journals.");
    }
    if (patch.date && patch.date !== journal.date) {
      const existing = await prisma.journal.findFirst({
        where: { projectId: journal.projectId, siteId: journal.siteId, date: String(patch.date), NOT: { id: journal.id } }
      });
      if (existing) return res.status(409).json({ error: "A journal already exists for that date.", existingId: existing.id, journal: serializeJournal(existing) });
    }
    const allowed = ["date", "shift", "preparedBy", "supervisor", "summary", "achievements", "problems", "safetySummary", "qualitySummary", "progressSummary", "decisions", "attention", "reviewerComments"];
    const data: Record<string, unknown> = { updatedAt: nowIso() };
    for (const key of allowed) if (patch[key] !== undefined) data[key] = String(patch[key]);
    if (patch.weather) data.weather = JSON.stringify({ ...emptyWeather(), ...patch.weather });
    if (patch.date && patch.date !== journal.date) {
      const count = await prisma.journal.count({ where: { date: String(patch.date) } });
      data.number = `SJ-${String(patch.date).replaceAll("-", "")}-${String(count + 1).padStart(3, "0")}`;
    }
    const updated = await prisma.journal.update({ where: { id: journal.id }, data });
    res.json(serializeJournal(updated));
  });

  app.post("/api/journals/:id/submit", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canEditRole(asRole(user.role))) return fail(res, 403, "Your role cannot submit journals.");
    const journal = await prisma.journal.findUnique({ where: { id: req.params.id } });
    if (!journal) return fail(res, 404, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (!journalEditable(journal.status)) return fail(res, 400, "This journal cannot be submitted in its current status.");
    const s = await settings();
    const weather = parseJson(journal.weather, emptyWeather());
    if (s?.requireWeather && !weather.morning) return fail(res, 400, "Record weather before submitting.");
    if (s?.requireActivity) {
      const count = await prisma.activity.count({ where: { journalId: journal.id } });
      if (!count) return fail(res, 400, "Add at least one activity before submitting.");
    }
    if (!journal.summary.trim()) return fail(res, 400, "Write a daily summary before submitting.");
    if (s?.requirePhotos) {
      const photos = await prisma.photo.count({ where: { journalId: journal.id } });
      if (!photos) return fail(res, 400, "Attach at least one evidence photo before submitting.");
    }
    const twoLevel = s?.approvalPolicy === "two-level";
    const updated = await prisma.journal.update({
      where: { id: journal.id },
      data: {
        status: "Submitted",
        reviewStage: twoLevel ? "engineer" : "manager",
        submittedAt: nowIso(),
        updatedAt: nowIso()
      }
    });
    await audit(user.name, "Submitted", "Journal", `${journal.number} submitted for review`);
    if (s?.notifyJournal) await notifyApprovers(journal.projectId, "Journal submitted", `${journal.number} is awaiting review.`, "approvals", journal.id);
    res.json(serializeJournal(updated));
  });

  app.post("/api/journals/:id/return", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canApproveRole(asRole(user.role))) return fail(res, 403, "Your role cannot return journals.");
    const comments = String(req.body?.comments ?? "").trim();
    if (!comments) return fail(res, 400, "Add reviewer comments before returning.");
    const journal = await prisma.journal.findUnique({ where: { id: req.params.id } });
    if (!journal) return fail(res, 404, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (journal.status !== "Submitted") return fail(res, 400, "Only submitted journals can be returned.");
    const updated = await prisma.journal.update({
      where: { id: journal.id },
      data: { status: "Returned", reviewStage: "none", reviewerComments: comments, reviewedAt: nowIso(), updatedAt: nowIso() }
    });
    await audit(user.name, "Returned", "Journal", `${journal.number} returned for correction`);
    const author = await prisma.user.findFirst({ where: { name: journal.preparedBy } });
    const s = await settings();
    if (s?.notifyApprovals && author) await notify([author.id], "Journal returned", `${journal.number} needs correction.`, "journal", journal.id);
    res.json(serializeJournal(updated));
  });

  app.post("/api/journals/:id/approve", requireAuth, async (req, res) => {
    const user = req.user!;
    const role = asRole(user.role);
    if (!canApproveRole(role)) return fail(res, 403, "Your role cannot approve journals.");
    const journal = await prisma.journal.findUnique({ where: { id: req.params.id } });
    if (!journal) return fail(res, 404, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (journal.status !== "Submitted" && journal.status !== "Amended") return fail(res, 400, "Only submitted journals can be approved.");
    if (journal.preparedBy === user.name && role !== "Organization Admin") return fail(res, 400, "You cannot approve your own journal.");
    const s = await settings();
    const twoLevel = s?.approvalPolicy === "two-level";
    const stage = journal.reviewStage || (twoLevel ? "engineer" : "manager");

    if (twoLevel && stage === "engineer") {
      if (!canFirstReview(role)) return fail(res, 403, "First review is for the Site Engineer or Project Manager.");
      if (role === "Site Engineer") {
        const updated = await prisma.journal.update({
          where: { id: journal.id },
          data: {
            reviewStage: "manager",
            engineerApprovedBy: user.name,
            engineerApprovedAt: nowIso(),
            reviewedAt: nowIso(),
            updatedAt: nowIso()
          }
        });
        await audit(user.name, "Reviewed", "Journal", `${journal.number} passed first review`);
        if (s?.notifyApprovals) await notifyApprovers(journal.projectId, "Awaiting final approval", `${journal.number} needs Project Manager sign-off.`, "approvals", journal.id);
        return res.json(serializeJournal(updated));
      }
    }

    if (twoLevel && stage === "manager" && !canFinalApprove(role)) {
      return fail(res, 403, "Final approval is for the Project Manager, client or architect.");
    }
    if (twoLevel && stage === "engineer" && role === "Site Engineer") {
      /* already handled */
    }
    if (!twoLevel || stage === "manager" || canFinalApprove(role)) {
      await snapshotJournal(journal.id, user.name, "Approved version");
      const updated = await prisma.journal.update({
        where: { id: journal.id },
        data: {
          status: "Approved",
          reviewStage: "none",
          approvedAt: nowIso(),
          approvedBy: user.name,
          reviewedAt: nowIso(),
          updatedAt: nowIso(),
          engineerApprovedBy: journal.engineerApprovedBy || (role === "Site Engineer" ? user.name : journal.engineerApprovedBy),
          engineerApprovedAt: journal.engineerApprovedAt || nowIso()
        }
      });
      await audit(user.name, "Approved", "Journal", `${journal.number} approved`);
      const author = await prisma.user.findFirst({ where: { name: journal.preparedBy } });
      if (s?.notifyApprovals && author) await notify([author.id], "Journal approved", `${journal.number} is now an official record.`, "journal", journal.id);
      return res.json(serializeJournal(updated));
    }
    return fail(res, 400, "This journal cannot be approved yet.");
  });

  app.post("/api/journals/:id/lock", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canApproveRole(asRole(user.role))) return fail(res, 403, "Your role cannot lock journals.");
    const journal = await prisma.journal.findUnique({ where: { id: req.params.id } });
    if (!journal) return fail(res, 404, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (journal.status !== "Approved") return fail(res, 400, "Approve the journal before locking.");
    const updated = await prisma.journal.update({
      where: { id: journal.id },
      data: { status: "Locked", updatedAt: nowIso() }
    });
    await audit(user.name, "Locked", "Journal", `${journal.number} frozen as historical record`);
    res.json(serializeJournal(updated));
  });

  app.post("/api/journals/:id/amend", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canEditRole(asRole(user.role))) return fail(res, 403, "Your role cannot amend journals.");
    const reason = String(req.body?.reason ?? "").trim();
    if (!reason) return fail(res, 400, "Provide an amendment reason.");
    const journal = await prisma.journal.findUnique({ where: { id: req.params.id } });
    if (!journal) return fail(res, 404, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (journal.status !== "Approved" && journal.status !== "Locked") return fail(res, 400, "Only approved or locked journals can be amended.");
    await snapshotJournal(journal.id, user.name, reason);
    const s = await settings();
    const updated = await prisma.journal.update({
      where: { id: journal.id },
      data: {
        status: "Amended",
        amendmentReason: reason,
        version: journal.version + 1,
        reviewStage: s?.approvalPolicy === "two-level" ? "engineer" : "manager",
        updatedAt: nowIso()
      }
    });
    await audit(user.name, "Amended", "Journal", `${journal.number} opened for controlled amendment`);
    if (s?.notifyJournal) await notifyApprovers(journal.projectId, "Amendment opened", `${journal.number} v${journal.version + 1} requires re-review.`, "approvals", journal.id);
    res.json(serializeJournal(updated));
  });

  app.post("/api/journals/:id/void", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageTeam(asRole(user.role))) return fail(res, 403, "Your role cannot void journals.");
    const reason = String(req.body?.reason ?? "").trim();
    if (!reason) return fail(res, 400, "Provide a void reason.");
    const journal = await prisma.journal.findUnique({ where: { id: req.params.id } });
    if (!journal) return fail(res, 404, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    await snapshotJournal(journal.id, user.name, reason);
    const updated = await prisma.journal.update({
      where: { id: journal.id },
      data: { status: "Voided", amendmentReason: reason, reviewStage: "none", updatedAt: nowIso() }
    });
    await audit(user.name, "Voided", "Journal", `${journal.number} voided: ${reason}`);
    res.json(serializeJournal(updated));
  });

  app.post("/api/records/:kind", requireAuth, async (req, res) => {
    const kind = req.params.kind;
    if (!isKind(kind)) return fail(res, 404, "Unknown record type.");
    const user = req.user!;
    if (!canEditRole(asRole(user.role))) return fail(res, 403, "Your role cannot add records.");
    const record = req.body ?? {};
    const journal = await prisma.journal.findUnique({ where: { id: String(record.journalId ?? "") } });
    if (!journal) return fail(res, 400, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (!journalEditable(journal.status)) return fail(res, 400, "This journal is locked. Open today's draft or create an amendment.");
    const id = String(record.id || uid(kind.slice(0, 3)));
    const data = { ...record, id, projectId: journal.projectId, siteId: journal.siteId, journalId: journal.id };
    delete (data as { url?: string }).url;
    delete (data as { dataUrl?: string }).dataUrl;
    const created = await (KIND_MODELS[kind]() as { create: (args: { data: object }) => Promise<object> }).create({ data });
    await prisma.journal.update({ where: { id: journal.id }, data: { updatedAt: nowIso() } });
    await audit(user.name, "Created", kind, recordLabel(record));
    const s = await settings();
    if (kind === "safety" && s?.notifySafety) {
      const risk = String(record.risk ?? "");
      const type = String(record.type ?? "");
      if (["High", "Critical"].includes(risk) || type === "Incident" || type === "Emergency") {
        const people = await usersWhoCanAccessProject(journal.projectId);
        const ids = people.filter(u => ["Organization Admin", "Project Manager", "HSE Officer"].includes(u.role)).map(u => u.id);
        await notify(ids, "High-risk HSE record", `${record.title || type} recorded on ${journal.number}.`, "safety", id);
      }
    }
    res.json(kind === "photos" ? serializePhoto(created as Parameters<typeof serializePhoto>[0]) : created);
  });

  app.patch("/api/records/:kind/:id", requireAuth, async (req, res) => {
    const kind = req.params.kind;
    if (!isKind(kind)) return fail(res, 404, "Unknown record type.");
    const user = req.user!;
    if (!canEditRole(asRole(user.role))) return fail(res, 403, "Your role cannot edit records.");
    const rec = await (KIND_MODELS[kind]() as { findUnique: (args: { where: { id: string } }) => Promise<{ journalId: string } | null> }).findUnique({ where: { id: req.params.id } });
    if (!rec) return fail(res, 404, "Record not found.");
    const journal = await prisma.journal.findUnique({ where: { id: rec.journalId } });
    if (journal && !canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (journal && !journalEditable(journal.status)) return fail(res, 400, "Approved records cannot be edited. Create an amendment instead.");
    const patch = { ...req.body };
    delete patch.id;
    delete patch.url;
    delete patch.dataUrl;
    for (const key of ['id', 'projectId', 'siteId', 'journalId', '_id']) delete patch[key];
    const updated = await (KIND_MODELS[kind]() as { update: (args: { where: { id: string }; data: object }) => Promise<object> }).update({
      where: { id: req.params.id },
      data: patch
    });
    await audit(user.name, "Updated", kind, recordLabel({ ...rec, ...patch }));
    res.json(kind === "photos" ? serializePhoto(updated as Parameters<typeof serializePhoto>[0]) : updated);
  });

  app.delete("/api/records/:kind/:id", requireAuth, async (req, res) => {
    const kind = req.params.kind;
    if (!isKind(kind)) return fail(res, 404, "Unknown record type.");
    const user = req.user!;
    if (!canEditRole(asRole(user.role))) return fail(res, 403, "Your role cannot delete records.");
    const rec = await (KIND_MODELS[kind]() as { findUnique: (args: { where: { id: string } }) => Promise<{ journalId: string; fileName?: string } | null> }).findUnique({ where: { id: req.params.id } });
    if (!rec) return fail(res, 404, "Record not found.");
    const journal = await prisma.journal.findUnique({ where: { id: rec.journalId } });
    if (journal && !canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (journal && !journalEditable(journal.status)) return fail(res, 400, "Approved records cannot be deleted. Create an amendment instead.");
    await (KIND_MODELS[kind]() as { delete: (args: { where: { id: string } }) => Promise<object> }).delete({ where: { id: req.params.id } });
    if (kind === "photos" && rec.fileName) {
      // fileName stores the Cloudinary public_id — delete from cloud
      await deleteFromCloudinary(rec.fileName);
    }
    await audit(user.name, "Deleted", kind, req.params.id);
    res.json({ ok: true });
  });

  app.post("/api/photos", requireAuth, upload.single("file"), async (req, res) => {
    const user = req.user!;
    if (!canEditRole(asRole(user.role))) return fail(res, 403, "Your role cannot add records.");
    const journalId = String(req.body?.journalId ?? "");
    const journal = await prisma.journal.findUnique({ where: { id: journalId } });
    if (!journal) return fail(res, 400, "Journal not found.");
    if (!canSeeProject(user, journal.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (!journalEditable(journal.status)) return fail(res, 400, "This journal is locked. Open today's draft or create an amendment.");
    const id = uid("ph");

    // Upload to Cloudinary — store public_id in fileName field
    let fileName = "";
    if (req.file?.buffer) {
      try {
        const result = await uploadToCloudinary(req.file.buffer, req.file.mimetype, id);
        fileName = result.publicId;
      } catch (err) {
        recordError(err instanceof Error ? err.message : "Cloudinary upload failed");
        return fail(res, 500, "Photo upload failed. Please try again.");
      }
    }

    const photo = await prisma.photo.create({
      data: {
        id,
        projectId: journal.projectId,
        siteId: journal.siteId,
        journalId: journal.id,
        caption: String(req.body?.caption ?? "Site photo"),
        category: String(req.body?.category ?? "Progress"),
        takenBy: String(req.body?.takenBy ?? user.name),
        takenAt: nowIso(),
        location: String(req.body?.location ?? ""),
        fileName  // Cloudinary public_id
      }
    });
    await audit(user.name, "Uploaded", "Evidence", photo.caption);
    res.json(serializePhoto(photo));
  });

  app.get("/api/files/:id", requireAuth, async (req, res) => {
    const photo = await prisma.photo.findUnique({ where: { id: req.params.id } });
    if (!photo?.fileName) return fail(res, 404, "File not found.");
    if (!canSeeProject(req.user!, photo.projectId)) return fail(res, 403, "You are not allocated to this project.");
    // fileName now holds a Cloudinary public_id — redirect to the CDN URL
    const { cloudinaryUrl } = await import("./cloudinary");
    const url = cloudinaryUrl(photo.fileName);
    if (!url) return fail(res, 404, "File not found.");
    res.redirect(302, url);
  });

  app.post("/api/projects", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageProjects(asRole(user.role))) return fail(res, 403, "Your role cannot create projects.");
    const body = req.body ?? {};
    if (!String(body.name ?? "").trim()) return fail(res, 400, "Project name is required.");
    const id = String(body.id || uid("proj"));
    const project = await prisma.project.create({
      data: {
        id,
        name: String(body.name).trim(),
        code: String(body.code || "PRJ-NEW"),
        client: String(body.client ?? ""),
        contractor: String(body.contractor ?? ""),
        consultant: String(body.consultant ?? ""),
        location: String(body.location ?? ""),
        contractNo: String(body.contractNo ?? ""),
        startDate: String(body.startDate ?? todayIso()),
        endDate: String(body.endDate ?? ""),
        status: String(body.status ?? "Active"),
        timezone: String(body.timezone ?? "Africa/Kigali"),
        description: String(body.description ?? ""),
        progress: Number(body.progress ?? 0)
      }
    });
    const site = await prisma.site.create({
      data: { id: uid("site"), projectId: project.id, name: String(body.siteName || "Main Site"), location: project.location }
    });
    const journal = await createJournal(project.id, site.id, todayIso(), user.name);
    if (roleNeedsProjectAllocation(asRole(user.role))) {
      await prisma.projectMember.create({ data: { userId: user.id, projectId: project.id } }).catch(() => undefined);
    }
    await audit(user.name, "Created", "Project", project.name);
    res.json({ project, site, journal: serializeJournal(journal) });
  });

  app.patch("/api/projects/:id", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageProjects(asRole(user.role))) return fail(res, 403, "Your role cannot edit projects.");
    if (!canSeeProject(user, req.params.id)) return fail(res, 403, "You are not allocated to this project.");
    if (req.body?.name !== undefined && !String(req.body.name).trim()) return fail(res, 400, "Project name is required.");
    const allowed = ["name", "code", "client", "contractor", "consultant", "location", "contractNo", "startDate", "endDate", "status", "timezone", "description", "progress"] as const;
    const data: Record<string, unknown> = {};
    for (const key of allowed) if (req.body?.[key] !== undefined) data[key] = req.body[key];
    const updated = await prisma.project.update({ where: { id: req.params.id }, data });
    await audit(user.name, "Updated", "Project", Object.keys(data).join(", "));
    res.json(updated);
  });

  app.delete("/api/projects/:id", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageTeam(asRole(user.role)) || isSuperAdmin(asRole(user.role))) {
      return fail(res, 403, "Your role cannot delete projects.");
    }
    const remaining = await prisma.project.count();
    if (remaining <= 1) return fail(res, 400, "Keep at least one project in the workspace.");
    await prisma.journal.deleteMany({ where: { projectId: req.params.id } });
    const removed = await prisma.project.delete({ where: { id: req.params.id } });
    await audit(user.name, "Deleted", "Project", removed.name);
    res.json({ ok: true });
  });

  app.post("/api/sites", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageProjects(asRole(user.role))) return fail(res, 403, "Your role cannot add sites.");
    const projectId = String(req.body?.projectId ?? "");
    if (!canSeeProject(user, projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (!String(req.body?.name ?? "").trim()) return fail(res, 400, "Site name is required.");
    const site = await prisma.site.create({
      data: {
        id: String(req.body.id || uid("site")),
        projectId,
        name: String(req.body.name).trim(),
        location: String(req.body.location ?? "")
      }
    });
    const journal = await createJournal(projectId, site.id, todayIso(), user.name);
    await audit(user.name, "Created", "Site", site.name);
    res.json({ site, journal: serializeJournal(journal) });
  });

  app.patch("/api/sites/:id", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageProjects(asRole(user.role))) return fail(res, 403, "Your role cannot edit sites.");
    const site = await prisma.site.findUnique({ where: { id: req.params.id } });
    if (!site) return fail(res, 404, "Site not found.");
    if (!canSeeProject(user, site.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (req.body?.name !== undefined && !String(req.body.name).trim()) return fail(res, 400, "Site name is required.");
    const updated = await prisma.site.update({ where: { id: site.id }, data: { name: req.body.name, location: req.body.location } });
    await audit(user.name, "Updated", "Site", updated.name);
    res.json(updated);
  });

  app.delete("/api/sites/:id", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageProjects(asRole(user.role))) return fail(res, 403, "Your role cannot delete sites.");
    const site = await prisma.site.findUnique({ where: { id: req.params.id } });
    if (!site) return fail(res, 404, "Site not found.");
    if (!canSeeProject(user, site.projectId)) return fail(res, 403, "You are not allocated to this project.");
    const siblings = await prisma.site.count({ where: { projectId: site.projectId } });
    if (siblings <= 1) return fail(res, 400, "Keep at least one site on this project.");
    const journals = await prisma.journal.count({ where: { siteId: site.id } });
    if (journals) return fail(res, 400, "This site still has journals. Void or move them before deleting.");
    await prisma.site.delete({ where: { id: site.id } });
    await audit(user.name, "Deleted", "Site", site.name);
    res.json({ ok: true });
  });

  app.post("/api/zones", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageProjects(asRole(user.role))) return fail(res, 403, "Your role cannot add zones.");
    const site = await prisma.site.findUnique({ where: { id: String(req.body?.siteId ?? "") } });
    if (!site) return fail(res, 400, "Site not found.");
    if (!canSeeProject(user, site.projectId)) return fail(res, 403, "You are not allocated to this project.");
    if (!String(req.body?.name ?? "").trim()) return fail(res, 400, "Zone name is required.");
    const zone = await prisma.zone.create({
      data: { id: String(req.body.id || uid("zn")), siteId: site.id, name: String(req.body.name).trim() }
    });
    await audit(user.name, "Created", "Zone", zone.name);
    res.json(zone);
  });

  app.patch("/api/zones/:id", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageProjects(asRole(user.role))) return fail(res, 403, "Your role cannot edit zones.");
    const zone = await prisma.zone.findUnique({ where: { id: req.params.id }, include: { site: true } });
    if (!zone) return fail(res, 404, "Zone not found.");
    if (!canSeeProject(user, zone.site.projectId)) return fail(res, 403, "You are not allocated to this project.");
    const updated = await prisma.zone.update({ where: { id: zone.id }, data: { name: String(req.body?.name ?? zone.name).trim() } });
    res.json(updated);
  });

  app.delete("/api/zones/:id", requireAuth, async (req, res) => {
    const user = req.user!;
    if (!canManageProjects(asRole(user.role))) return fail(res, 403, "Your role cannot delete zones.");
    const zone = await prisma.zone.findUnique({ where: { id: req.params.id }, include: { site: true } });
    if (!zone) return fail(res, 404, "Zone not found.");
    if (!canSeeProject(user, zone.site.projectId)) return fail(res, 403, "You are not allocated to this project.");
    await prisma.zone.delete({ where: { id: zone.id } });
    await audit(user.name, "Deleted", "Zone", zone.name);
    res.json({ ok: true });
  });

  app.post("/api/users", requireAuth, async (req, res) => {
    const actor = req.user!;
    if (!canManageTeam(asRole(actor.role))) return fail(res, 403, "Your role cannot invite users.");
    const body = req.body ?? {};
    const role = String(body.role ?? "") as RoleName;
    if (!canAssignRole(asRole(actor.role), role)) return fail(res, 403, "Your role cannot assign that permission.");
    if (!String(body.name ?? "").trim()) return fail(res, 400, "Full name is required.");
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email.includes("@")) return fail(res, 400, "Enter a valid email address.");
    if (String(body.password ?? "").trim().length < 8) return fail(res, 400, "Password must be at least 8 characters.");
    if (await prisma.user.findUnique({ where: { email } })) return fail(res, 400, "A user with that email already exists.");
    const projectIds: string[] = Array.isArray(body.projectIds) ? body.projectIds : [];
    const user = await prisma.user.create({
      data: {
        id: String(body.id || uid("user")),
        name: String(body.name).trim(),
        email,
        passwordHash: await bcrypt.hash(String(body.password), 12),
        role,
        title: String(body.title || role),
        phone: String(body.phone ?? ""),
        active: true,
        mustChangePassword: body.mustChangePassword !== false
      }
    });
    if (roleNeedsProjectAllocation(role)) {
      const ids = projectIds.length ? projectIds : [];
      if (ids.length) await prisma.projectMember.createMany({ data: ids.map(projectId => ({ userId: user.id, projectId })), skipDuplicates: true });
    }
    await audit(actor.name, "Invited", "User", `${user.name} as ${user.role}`);
    const full = await prisma.user.findUnique({ where: { id: user.id }, include: { memberships: true } });
    res.json(publicUser(full!));
  });

  app.patch("/api/users/:id", requireAuth, async (req, res) => {
    const actor = req.user!;
    if (!canManageTeam(asRole(actor.role)) && req.params.id !== actor.id) return fail(res, 403, "Your role cannot edit users.");
    const target = await prisma.user.findUnique({ where: { id: req.params.id }, include: { memberships: true } });
    if (!target) return fail(res, 404, "User not found.");
    if (target.role === "Super Admin" && !isSuperAdmin(asRole(actor.role)) && target.id !== actor.id) {
      return fail(res, 403, "Only Super Admin can change that account.");
    }
    if (isSuperAdmin(asRole(actor.role)) && target.id !== actor.id && target.role !== "Organization Admin") {
      return fail(res, 403, "Super Admin only manages Organization Admins.");
    }
    const patch = req.body ?? {};
    if (isSuperAdmin(asRole(actor.role)) && patch.role && patch.role !== target.role) {
      return fail(res, 403, "Invite a new Organization Admin instead of changing roles.");
    }
    if (patch.role && !canAssignRole(asRole(actor.role), patch.role as RoleName) && target.id !== actor.id) {
      return fail(res, 403, "Your role cannot assign that permission.");
    }
    if (patch.email) {
      const email = String(patch.email).trim().toLowerCase();
      if (!email.includes("@")) return fail(res, 400, "Enter a valid email address.");
      const clash = await prisma.user.findFirst({ where: { email, NOT: { id: target.id } } });
      if (clash) return fail(res, 400, "A user with that email already exists.");
      patch.email = email;
    }
    if (patch.active === false && target.role === "Super Admin") {
      const other = await prisma.user.count({ where: { role: "Super Admin", active: true, NOT: { id: target.id } } });
      if (!other) return fail(res, 400, "Keep at least one Super Admin.");
    }
    if (patch.active === false && target.role === "Organization Admin") {
      const other = await prisma.user.count({ where: { role: "Organization Admin", active: true, NOT: { id: target.id } } });
      if (!other) return fail(res, 400, "Keep at least one active Organization Admin.");
    }
    if (target.id === actor.id && patch.active === false) return fail(res, 400, "You cannot deactivate your own account.");
    const data: Record<string, unknown> = {};
    for (const key of ["name", "email", "role", "title", "phone"] as const) {
      if (patch[key] !== undefined) data[key] = String(patch[key]);
    }
    if (patch.active !== undefined) data.active = Boolean(patch.active);
    if (patch.password && String(patch.password).trim()) {
      if (String(patch.password).trim().length < 8) return fail(res, 400, "Password must be at least 8 characters.");
      data.passwordHash = await bcrypt.hash(String(patch.password).trim(), 12);
      data.failedLogins = 0;
      data.lockedUntil = "";
      if (target.id !== actor.id) data.mustChangePassword = true;
    }
    if (patch.mustChangePassword !== undefined) data.mustChangePassword = Boolean(patch.mustChangePassword);
    await prisma.user.update({ where: { id: target.id }, data });
    if (!isSuperAdmin(asRole(actor.role)) && Array.isArray(patch.projectIds) && roleNeedsProjectAllocation(asRole(String(data.role ?? target.role)))) {
      await prisma.projectMember.deleteMany({ where: { userId: target.id } });
      if (patch.projectIds.length) {
        await prisma.projectMember.createMany({
          data: patch.projectIds.map((projectId: string) => ({ userId: target.id, projectId })),
          skipDuplicates: true
        });
      }
    }
    await audit(actor.name, "Updated", "User", `${target.name} ${Object.keys(patch).join(", ")}`);
    const full = await prisma.user.findUnique({ where: { id: target.id }, include: { memberships: true } });
    res.json(publicUser(full!));
  });

  app.post("/api/users/:id/assign", requireAuth, async (req, res) => {
    const actor = req.user!;
    if (isSuperAdmin(asRole(actor.role))) return fail(res, 403, "Organization Admin allocates people to projects.");
    if (!canManageTeam(asRole(actor.role))) return fail(res, 403, "Your role cannot allocate people to projects.");
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return fail(res, 404, "User not found.");
    if (!roleNeedsProjectAllocation(asRole(target.role))) return fail(res, 400, "This role already sees all projects.");
    const projectId = String(req.body?.projectId ?? "");
    const assigned = Boolean(req.body?.assigned);
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return fail(res, 404, "Project not found.");
    if (assigned) await prisma.projectMember.create({ data: { userId: target.id, projectId } }).catch(() => undefined);
    else await prisma.projectMember.deleteMany({ where: { userId: target.id, projectId } });
    await audit(actor.name, assigned ? "Assigned" : "Unassigned", "User", `${target.name} ${assigned ? "allocated to" : "removed from"} ${project.name}`);
    const full = await prisma.user.findUnique({ where: { id: target.id }, include: { memberships: true } });
    res.json(publicUser(full!));
  });

  app.delete("/api/users/:id", requireAuth, async (req, res) => {
    const actor = req.user!;
    if (!canManageTeam(asRole(actor.role))) return fail(res, 403, "Your role cannot remove users.");
    if (req.params.id === actor.id) return fail(res, 400, "You cannot delete your own account.");
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return fail(res, 404, "User not found.");
    if (isSuperAdmin(asRole(actor.role)) && target.role !== "Organization Admin") {
      return fail(res, 403, "Super Admin only removes Organization Admins.");
    }
    if (target.role === "Super Admin" && !isSuperAdmin(asRole(actor.role))) return fail(res, 403, "Only Super Admin can remove that account.");
    if (target.role === "Super Admin") {
      const other = await prisma.user.count({ where: { role: "Super Admin", active: true, NOT: { id: target.id } } });
      if (!other) return fail(res, 400, "Keep at least one Super Admin.");
    }
    if (target.role === "Organization Admin") {
      const other = await prisma.user.count({ where: { role: "Organization Admin", active: true, NOT: { id: target.id } } });
      if (!other) return fail(res, 400, "Keep at least one Organization Admin.");
    }
    await prisma.user.delete({ where: { id: target.id } });
    await audit(actor.name, "Deleted", "User", `${target.name} <${target.email}>`);
    res.json({ ok: true });
  });

  app.post("/api/notifications/read", requireAuth, async (req, res) => {
    const id = req.body?.id ? String(req.body.id) : "";
    if (id) await prisma.notification.updateMany({ where: { id, userId: req.user!.id }, data: { read: true } });
    else await prisma.notification.updateMany({ where: { userId: req.user!.id }, data: { read: true } });
    res.json({ ok: true });
  });

  app.post("/api/admin/reset-demo", requireAuth, async (req, res) => {
    if (!isSuperAdmin(asRole(req.user!.role))) return fail(res, 403, "Only Super Admin can reset demo data.");
    await resetAndSeed();
    await audit(req.user!.name, "Reset", "Workspace", "Demo data restored");
    const user = await loadAuthed(req.user!.id);
    if (!user) return fail(res, 401, "Session user missing after reset. Sign in again.");
    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await prisma.session.create({
      data: { id: uid("ses"), userId: user.id, tokenHash: hashToken(token), expiresAt, ip: clientIp(req) }
    });
    res.cookie(COOKIE, token, cookieOpts());
    res.json(await loadWorkspace(user));
  });

  app.get("/api/admin/ops", requireAuth, async (req, res) => {
    if (!isSuperAdmin(asRole(req.user!.role))) return fail(res, 403, "Only Super Admin can open operator tools.");
    let database = "ok";
    try {
      await prisma.user.findFirst();
    } catch (error) {
      database = error instanceof Error ? error.message : "unreachable";
    }
    const now = new Date();
    const sessions = await prisma.session.findMany({
      where: { expiresAt: { gt: now } },
      include: { user: true },
      orderBy: { createdAt: "desc" }
    });
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const failedLogins24h = await prisma.auditEvent.count({
      where: { action: "Failed login", at: { gte: since } }
    });
    const users = await prisma.user.findMany({ include: { memberships: true }, orderBy: { name: "asc" } });
    const uploads = uploadStats();
    const backup = lastBackup();
    const dbStat = fs.existsSync(DB_FILE) ? fs.statSync(DB_FILE) : null;
    res.json({
      api: "ok",
      database,
      startedAt: API_STARTED_AT,
      uptimeSeconds: Math.floor(process.uptime()),
      dbBytes: fileSize(DB_FILE),
      dbUpdatedAt: dbStat ? dbStat.mtime.toISOString() : "",
      uploadsBytes: uploads.bytes,
      uploadFiles: uploads.files,
      backup,
      activeSessions: sessions.map(s => ({
        id: s.id,
        userId: s.userId,
        name: s.user.name,
        email: s.user.email,
        role: s.user.role,
        ip: s.ip,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        current: hashToken(String(req.cookies?.[COOKIE] ?? "")) === s.tokenHash
      })),
      failedLogins24h,
      lockedAccounts: users.filter(u => isLocked(u)).map(u => publicUser(u)),
      orgAdmins: users.filter(u => u.role === "Organization Admin").map(u => publicUser(u)),
      errors: recentErrors()
    });
  });

  app.post("/api/admin/backup", requireAuth, async (req, res) => {
    if (!isSuperAdmin(asRole(req.user!.role))) return fail(res, 403, "Only Super Admin can run backups.");
    try {
      const backup = createBackup();
      await audit(req.user!.name, "Backup", "Workspace", backup.file);
      res.json(backup);
    } catch (error) {
      recordError(error instanceof Error ? error.message : "Backup failed");
      return fail(res, 500, error instanceof Error ? error.message : "Backup failed");
    }
  });

  app.post("/api/admin/sessions/:id/revoke", requireAuth, async (req, res) => {
    if (!isSuperAdmin(asRole(req.user!.role))) return fail(res, 403, "Only Super Admin can end sessions.");
    const session = await prisma.session.findUnique({ where: { id: req.params.id }, include: { user: true } });
    if (!session) return fail(res, 404, "Session not found.");
    const currentHash = hashToken(String(req.cookies?.[COOKIE] ?? ""));
    if (session.tokenHash === currentHash) return fail(res, 400, "Sign out of this browser from the user menu.");
    await prisma.session.delete({ where: { id: session.id } });
    await audit(req.user!.name, "Revoked", "Session", `Ended a session for ${session.user.email}`);
    res.json({ ok: true });
  });

  app.post("/api/admin/users/:id/revoke-sessions", requireAuth, async (req, res) => {
    if (!isSuperAdmin(asRole(req.user!.role))) return fail(res, 403, "Only Super Admin can revoke sessions.");
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return fail(res, 404, "User not found.");
    const currentHash = hashToken(String(req.cookies?.[COOKIE] ?? ""));
    if (target.id === req.user!.id) {
      await prisma.session.deleteMany({ where: { userId: target.id, NOT: { tokenHash: currentHash } } });
    } else {
      await prisma.session.deleteMany({ where: { userId: target.id } });
    }
    await audit(req.user!.name, "Revoked", "Session", `Sessions cleared for ${target.email}`);
    res.json({ ok: true });
  });

  app.post("/api/admin/users/:id/unlock", requireAuth, async (req, res) => {
    if (!isSuperAdmin(asRole(req.user!.role))) return fail(res, 403, "Only Super Admin can unlock accounts.");
    const target = await prisma.user.findUnique({ where: { id: req.params.id }, include: { memberships: true } });
    if (!target) return fail(res, 404, "User not found.");
    const updated = await prisma.user.update({
      where: { id: target.id },
      data: { failedLogins: 0, lockedUntil: "" },
      include: { memberships: true }
    });
    await audit(req.user!.name, "Unlocked", "User", target.email);
    res.json(publicUser(updated));
  });

  app.post("/api/admin/users/:id/force-password", requireAuth, async (req, res) => {
    if (!isSuperAdmin(asRole(req.user!.role))) return fail(res, 403, "Only Super Admin can force a password change.");
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return fail(res, 404, "User not found.");
    const currentHash = hashToken(String(req.cookies?.[COOKIE] ?? ""));
    await prisma.user.update({ where: { id: target.id }, data: { mustChangePassword: true } });
    if (target.id === req.user!.id) {
      await prisma.session.deleteMany({ where: { userId: target.id, NOT: { tokenHash: currentHash } } });
    } else {
      await prisma.session.deleteMany({ where: { userId: target.id } });
    }
    await audit(req.user!.name, "Updated", "User", `Password change required for ${target.email}`);
    const full = await prisma.user.findUnique({ where: { id: target.id }, include: { memberships: true } });
    res.json(publicUser(full!));
  });

  const dist = path.join(ROOT, "dist");
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    recordError(err.message || "Server error");
    fail(res, 500, err.message || "Server error");
  });

  return app;
}

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || "0.0.0.0";

async function main() {
  await seedIfEmpty();
  const app = await createApp();
  app.listen(PORT, HOST, () => {
    console.log(`Site Journal API on http://${HOST === "0.0.0.0" ? "127.0.0.1" : HOST}:${PORT}`);
    void checkDeadlines();
    setInterval(() => void checkDeadlines(), 5 * 60 * 1000);
  });
}

void main();
