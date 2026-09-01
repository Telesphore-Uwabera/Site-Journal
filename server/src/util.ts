import { createHash, randomBytes } from "node:crypto";
import type { RoleName } from "../../src/types";
import {
  canAccessView, canApproveRole, canAssignRole, canEditRole, canFinalApprove, canFirstReview,
  canManageProjects, canManageTeam, isSuperAdmin, journalEditable, roleNeedsProjectAllocation,
  seesAllProjects
} from "../../src/permissions";
import type { User } from "@prisma/client";

export function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali" }).format(new Date());
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newSessionToken() {
  return randomBytes(32).toString("hex");
}

export function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function emptyWeather() {
  return { morning: "Clear", afternoon: "Clear", rain: "None", temperature: "22°C", wind: "Light", siteCondition: "Dry", impact: "No impact" };
}

export type AuthedUser = User & { projectIds: string[] };

export function asRole(role: string): RoleName {
  return role as RoleName;
}

export function actorName(user: AuthedUser) {
  return user.name;
}

export function canSeeProject(user: AuthedUser, projectId: string) {
  if (seesAllProjects(asRole(user.role))) return true;
  return user.projectIds.includes(projectId);
}

export {
  canAccessView, canApproveRole, canAssignRole, canEditRole, canFinalApprove, canFirstReview,
  canManageProjects, canManageTeam, isSuperAdmin, journalEditable, roleNeedsProjectAllocation,
  seesAllProjects
};
