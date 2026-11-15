import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError, messageOf } from "./api";
import type {
  Activity, AppState, EquipmentLog, Instruction, Issue, Journal,
  LaborRecord, MaterialRecord, Photo, Project, QualityRecord, RecordKind,
  SafetyRecord, Settings, Site, User, View, Visitor, Zone
} from "./types";

export {
  assignableRoles, canAccessView, canApproveRole, canAssignRole, canEditRole, canFinalApprove,
  canFirstReview, canManageProjects, canManageTeam, homeView, isAssignedToProject, isSuperAdmin,
  journalEditable, projectAssignmentLabel, projectsForUser, roleCatalog, roleNeedsProjectAllocation,
  userProjectIds, viewsForRole, workspaceRoles
} from "./permissions";

import { journalEditable, projectsForUser, roleNeedsProjectAllocation, userProjectIds } from "./permissions";

export function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali" }).format(new Date());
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
    createdAt: nowIso(),
    updatedAt: nowIso(),
    reviewStage: "none"
  };
}

function emptyState(): AppState {
  return {
    organization: { id: "", name: "Site Journal", location: "" },
    users: [],
    sessionUserId: null,
    projects: [],
    sites: [],
    zones: [],
    currentProjectId: "",
    currentSiteId: "",
    currentJournalId: "",
    journals: [],
    activities: [],
    labor: [],
    equipment: [],
    materials: [],
    safety: [],
    quality: [],
    visitors: [],
    instructions: [],
    issues: [],
    photos: [],
    notifications: [],
    auditLogs: [],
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

function keepView(prev: AppState, next: AppState): AppState {
  const projectId = next.projects.some(p => p.id === prev.currentProjectId) ? prev.currentProjectId : next.currentProjectId;
  const siteId = next.sites.some(s => s.id === prev.currentSiteId && s.projectId === projectId)
    ? prev.currentSiteId
    : (next.sites.find(s => s.projectId === projectId)?.id ?? next.currentSiteId);
  const journalId = next.journals.some(j => j.id === prev.currentJournalId && j.projectId === projectId && j.siteId === siteId)
    ? prev.currentJournalId
    : (next.journals.find(j => j.projectId === projectId && j.siteId === siteId)?.id ?? next.currentJournalId);
  return { ...next, currentProjectId: projectId, currentSiteId: siteId, currentJournalId: journalId };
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
  ready: boolean;
  state: AppState;
  user: User | null;
  project: Project;
  site: Site;
  journal: Journal;
  visibleProjects: Project[];
  online: boolean;
  saveState: string;
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  setViewProject: (projectId: string) => void;
  setViewSite: (siteId: string) => void;
  setJournal: (journalId: string) => void;
  ensureTodayJournal: () => Promise<Journal>;
  updateJournal: (patch: Partial<Journal>) => void;
  submitJournal: () => Promise<string | null>;
  returnJournal: (comments: string, journalId?: string) => Promise<string | null>;
  approveJournal: (journalId?: string) => Promise<string | null>;
  lockJournal: () => Promise<string | null>;
  amendJournal: (reason: string) => Promise<string | null>;
  voidJournal: (reason: string) => Promise<string | null>;
  addRecord: <K extends RecordKind>(kind: K, record: KindMap[K]) => Promise<string | null>;
  updateRecord: <K extends RecordKind>(kind: K, id: string, patch: Partial<KindMap[K]>) => Promise<string | null>;
  removeRecord: <K extends RecordKind>(kind: K, id: string) => Promise<string | null>;
  addProject: (project: Project, siteName: string) => Promise<string | null>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<string | null>;
  removeProject: (id: string) => Promise<string | null>;
  addSite: (site: Site) => Promise<string | null>;
  updateSite: (id: string, patch: Partial<Site>) => Promise<string | null>;
  removeSite: (id: string) => Promise<string | null>;
  addZone: (zone: Zone) => Promise<string | null>;
  updateZone: (id: string, patch: Partial<Zone>) => Promise<string | null>;
  removeZone: (id: string) => Promise<string | null>;
  inviteUser: (user: User) => Promise<string | null>;
  updateUser: (id: string, patch: Partial<User>) => Promise<string | null>;
  assignProjectStaff: (userId: string, projectId: string, assigned: boolean) => Promise<string | null>;
  removeUser: (id: string) => Promise<string | null>;
  resetPassword: (email: string, nextPassword: string) => Promise<string | null>;
  forgotPassword: (email: string) => Promise<{ ok: boolean; message: string; token?: string; resetLink?: string }>;
  resetPasswordWithToken: (token: string, nextPassword: string) => Promise<string | null>;
  updateSettings: (patch: Partial<Settings>) => void;
  updateOrganization: (patch: Partial<AppState["organization"]>) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  resetDemo: () => Promise<string | null>;
  changePassword: (currentPassword: string, nextPassword: string) => Promise<string | null>;
  unlockAccount: (id: string) => Promise<string | null>;
  requirePasswordChange: (id: string) => Promise<string | null>;
  revokeSessions: (id: string) => Promise<string | null>;
  revokeSession: (sessionId: string) => Promise<string | null>;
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
  const [state, setState] = useState<AppState>(emptyState);
  const [ready, setReady] = useState(false);
  const [saveState, setSaveLabel] = useState("Saved on server");
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const journalTimer = useRef<number | undefined>(undefined);
  const settingsTimer = useRef<number | undefined>(undefined);
  const orgTimer = useRef<number | undefined>(undefined);
  const stateRef = useRef(state);
  stateRef.current = state;

  const applyWorkspace = (workspace: AppState) => {
    setState(prev => keepView(prev, workspace));
  };

  const refresh = async () => {
    const workspace = await api<AppState>("/api/workspace");
    applyWorkspace(workspace);
    return workspace;
  };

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
    let cancelled = false;
    void (async () => {
      try {
        const data = await api<{ workspace: AppState }>("/api/auth/me");
        if (!cancelled) applyWorkspace(data.workspace);
      } catch {
        if (!cancelled) setState(emptyState());
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const user = state.users.find(u => u.id === state.sessionUserId) ?? null;

  const POLL_MS = 3 * 60 * 1000; // 3 minutes
  useEffect(() => {
    if (!user) return;
    const id = setInterval(async () => {
      if (!navigator.onLine) return;
      try {
        const data = await api<{ workspace: AppState }>("/api/workspace");
        setState(prev => keepView(prev, data.workspace));
      } catch { /* silent — network failure should not interrupt the user */ }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [user?.id]);

  const apiStore = useMemo<StoreApi>(() => {
    const visibleProjects = projectsForUser(user, state?.projects ?? []);
    const unassigned = Boolean(user && roleNeedsProjectAllocation(user.role) && !visibleProjects.length);
    const fallbackProject: Project = { id: "unassigned", name: "No project allocated", code: "", client: "", contractor: "", consultant: "", location: "", contractNo: "", startDate: "", endDate: "", status: "On hold", timezone: "Africa/Kigali", description: "", progress: 0 };
    const project = unassigned
      ? fallbackProject
      : (visibleProjects.find(p => p.id === state.currentProjectId) ?? visibleProjects[0] ?? state.projects[0] ?? fallbackProject);
    const site = unassigned
      ? { id: "unassigned", projectId: "unassigned", name: "Not allocated", location: "" }
      : (state.sites.find(s => s.id === state.currentSiteId && s.projectId === project?.id)
        ?? state.sites.find(s => s.projectId === project?.id)
        ?? state.sites[0] ?? { id: "", projectId: "", name: "", location: "" });
    const journal = unassigned || !project
      ? createJournal("unassigned", "unassigned", todayIso(), user?.name ?? "System", 0)
      : (state.journals.find(j => j.id === state.currentJournalId && j.projectId === project.id && j.siteId === site.id)
        ?? state.journals.find(j => j.projectId === project.id && j.siteId === site.id)
        ?? createJournal(project.id, site.id, todayIso(), user?.name ?? "System", 1));

    const run = async (work: () => Promise<void>, fallback: string) => {
      try {
        await work();
        setSaveLabel("Saved on server");
        return null;
      } catch (error) {
        setSaveLabel("Save failed");
        return messageOf(error, fallback);
      }
    };

    return {
      ready,
      state,
      user,
      project,
      site,
      journal,
      visibleProjects,
      online,
      saveState,
      async login(email, password) {
        try {
          const data = await api<{ workspace: AppState }>("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password })
          });
          applyWorkspace(data.workspace);
          setSaveLabel("Saved on server");
          return null;
        } catch (error) {
          return messageOf(error, "Incorrect email or password.");
        }
      },
      async logout() {
        try {
          await api("/api/auth/logout", { method: "POST" });
        } catch {
          /* still clear local session */
        }
        setState(emptyState());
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
      async ensureTodayJournal() {
        const existing = state.journals.find(j => j.projectId === project.id && j.siteId === site.id && j.date === todayIso());
        if (existing) {
          setState(prev => ({ ...prev, currentJournalId: existing.id }));
          return existing;
        }
        try {
          const created = await api<Journal>("/api/journals/today", {
            method: "POST",
            body: JSON.stringify({ projectId: project.id, siteId: site.id })
          });
          setState(prev => ({
            ...prev,
            journals: prev.journals.some(j => j.id === created.id) ? prev.journals.map(j => j.id === created.id ? created : j) : [created, ...prev.journals],
            currentJournalId: created.id
          }));
          return created;
        } catch (error) {
          throw new Error(messageOf(error, "Could not open today's journal"));
        }
      },
      updateJournal(patch) {
        const current = stateRef.current.journals.find(j => j.id === journal.id) ?? journal;
        const commentOnly = Object.keys(patch).every(key => key === "reviewerComments");
        if (!journalEditable(current.status) && !commentOnly) return;
        setState(prev => ({
          ...prev,
          journals: prev.journals.map(j => j.id === current.id ? { ...j, ...patch, updatedAt: nowIso() } : j)
        }));
        window.clearTimeout(journalTimer.current);
        journalTimer.current = window.setTimeout(() => {
          void (async () => {
            setSaveLabel("Saving…");
            try {
              const updated = await api<Journal>(`/api/journals/${current.id}`, { method: "PATCH", body: JSON.stringify(patch) });
              setState(prev => ({ ...prev, journals: prev.journals.map(j => j.id === updated.id ? updated : j) }));
              setSaveLabel("Saved on server");
            } catch (error) {
              if (error instanceof ApiError && error.status === 409 && error.existingId) {
                setState(prev => ({ ...prev, currentJournalId: error.existingId as string }));
                setSaveLabel("Opened existing journal for that date");
                return;
              }
              setSaveLabel(messageOf(error, "Save failed"));
            }
          })();
        }, 400);
      },
      submitJournal: () => run(async () => {
        const updated = await api<Journal>(`/api/journals/${journal.id}/submit`, { method: "POST" });
        setState(prev => ({ ...prev, journals: prev.journals.map(j => j.id === updated.id ? updated : j) }));
        await refresh();
      }, "Could not submit journal"),
      returnJournal: (comments, journalId) => run(async () => {
        const id = journalId ?? journal.id;
        const updated = await api<Journal>(`/api/journals/${id}/return`, { method: "POST", body: JSON.stringify({ comments }) });
        setState(prev => ({ ...prev, journals: prev.journals.map(j => j.id === updated.id ? updated : j) }));
        await refresh();
      }, "Could not return journal"),
      approveJournal: journalId => run(async () => {
        const id = journalId ?? journal.id;
        const updated = await api<Journal>(`/api/journals/${id}/approve`, { method: "POST" });
        setState(prev => ({ ...prev, journals: prev.journals.map(j => j.id === updated.id ? updated : j) }));
        await refresh();
      }, "Could not approve journal"),
      lockJournal: () => run(async () => {
        const updated = await api<Journal>(`/api/journals/${journal.id}/lock`, { method: "POST" });
        setState(prev => ({ ...prev, journals: prev.journals.map(j => j.id === updated.id ? updated : j) }));
      }, "Could not lock journal"),
      amendJournal: reason => run(async () => {
        const updated = await api<Journal>(`/api/journals/${journal.id}/amend`, { method: "POST", body: JSON.stringify({ reason }) });
        setState(prev => ({ ...prev, journals: prev.journals.map(j => j.id === updated.id ? updated : j) }));
        await refresh();
      }, "Could not amend journal"),
      voidJournal: reason => run(async () => {
        const updated = await api<Journal>(`/api/journals/${journal.id}/void`, { method: "POST", body: JSON.stringify({ reason }) });
        setState(prev => ({ ...prev, journals: prev.journals.map(j => j.id === updated.id ? updated : j) }));
      }, "Could not void journal"),
      async addRecord(kind, record) {
        try {
          if (kind === "photos" && (record as Photo).dataUrl) {
            const photo = record as Photo;
            const blob = await (await fetch(photo.dataUrl!)).blob();
            const form = new FormData();
            form.append("file", blob, `${photo.caption || "photo"}.jpg`);
            form.append("journalId", photo.journalId);
            form.append("caption", photo.caption);
            form.append("category", photo.category);
            form.append("takenBy", photo.takenBy);
            form.append("location", photo.location);
            const created = await api<Photo>("/api/photos", { method: "POST", body: form });
            setState(prev => ({ ...prev, photos: [created, ...prev.photos] }));
            return null;
          }
          const created = await api<KindMap[typeof kind]>(`/api/records/${kind}`, { method: "POST", body: JSON.stringify(record) });
          const key = kindKey[kind];
          setState(prev => ({ ...prev, [key]: [created, ...(prev[key] as never[])] }));
          setSaveLabel("Saved on server");
          return null;
        } catch (error) {
          return messageOf(error, "Could not add record");
        }
      },
      async updateRecord(kind, id, patch) {
        try {
          const updated = await api<KindMap[typeof kind]>(`/api/records/${kind}/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
          const key = kindKey[kind];
          setState(prev => ({
            ...prev,
            [key]: (prev[key] as Array<{ id: string }>).map(item => item.id === id ? updated : item)
          }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not update record");
        }
      },
      async removeRecord(kind, id) {
        try {
          await api(`/api/records/${kind}/${id}`, { method: "DELETE" });
          const key = kindKey[kind];
          setState(prev => ({ ...prev, [key]: (prev[key] as { id: string }[]).filter(item => item.id !== id) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not delete record");
        }
      },
      async addProject(projectRec, siteName) {
        try {
          const data = await api<{ project: Project; site: Site; journal: Journal }>("/api/projects", {
            method: "POST",
            body: JSON.stringify({ ...projectRec, siteName })
          });
          setState(prev => ({
            ...prev,
            projects: [data.project, ...prev.projects],
            sites: [...prev.sites, data.site],
            journals: [data.journal, ...prev.journals],
            currentProjectId: data.project.id,
            currentSiteId: data.site.id,
            currentJournalId: data.journal.id
          }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not create project");
        }
      },
      async updateProject(id, patch) {
        try {
          const updated = await api<Project>(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
          setState(prev => ({ ...prev, projects: prev.projects.map(p => p.id === id ? updated : p) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not update project");
        }
      },
      async removeProject(id) {
        try {
          await api(`/api/projects/${id}`, { method: "DELETE" });
          await refresh();
          return null;
        } catch (error) {
          return messageOf(error, "Could not delete project");
        }
      },
      async addSite(siteRec) {
        try {
          const data = await api<{ site: Site; journal: Journal }>("/api/sites", { method: "POST", body: JSON.stringify(siteRec) });
          setState(prev => ({
            ...prev,
            sites: [...prev.sites, data.site],
            journals: [data.journal, ...prev.journals],
            currentSiteId: data.site.id,
            currentJournalId: data.journal.id
          }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not add site");
        }
      },
      async updateSite(id, patch) {
        try {
          const updated = await api<Site>(`/api/sites/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
          setState(prev => ({ ...prev, sites: prev.sites.map(s => s.id === id ? updated : s) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not update site");
        }
      },
      async removeSite(id) {
        try {
          await api(`/api/sites/${id}`, { method: "DELETE" });
          await refresh();
          return null;
        } catch (error) {
          return messageOf(error, "Could not delete site");
        }
      },
      async addZone(zone) {
        try {
          const created = await api<Zone>("/api/zones", { method: "POST", body: JSON.stringify(zone) });
          setState(prev => ({ ...prev, zones: [...prev.zones, created] }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not add zone");
        }
      },
      async updateZone(id, patch) {
        try {
          const updated = await api<Zone>(`/api/zones/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
          setState(prev => ({ ...prev, zones: prev.zones.map(z => z.id === id ? updated : z) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not update zone");
        }
      },
      async removeZone(id) {
        try {
          await api(`/api/zones/${id}`, { method: "DELETE" });
          setState(prev => ({ ...prev, zones: prev.zones.filter(z => z.id !== id) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not delete zone");
        }
      },
      async inviteUser(member) {
        try {
          const created = await api<User>("/api/users", { method: "POST", body: JSON.stringify(member) });
          setState(prev => ({ ...prev, users: [...prev.users, created] }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not invite user");
        }
      },
      async updateUser(id, patch) {
        try {
          const updated = await api<User>(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
          setState(prev => ({ ...prev, users: prev.users.map(u => u.id === id ? updated : u) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not update user");
        }
      },
      async assignProjectStaff(userId, projectId, assigned) {
        try {
          const updated = await api<User>(`/api/users/${userId}/assign`, {
            method: "POST",
            body: JSON.stringify({ projectId, assigned })
          });
          setState(prev => ({ ...prev, users: prev.users.map(u => u.id === userId ? updated : u) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not update allocation");
        }
      },
      async removeUser(id) {
        try {
          await api(`/api/users/${id}`, { method: "DELETE" });
          setState(prev => ({ ...prev, users: prev.users.filter(u => u.id !== id) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not remove user");
        }
      },
      async resetPassword(email, nextPassword) {
        const target = state.users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
        if (!target) return "No account found for that email.";
        try {
          const updated = await api<User>(`/api/users/${target.id}`, {
            method: "PATCH",
            body: JSON.stringify({ password: nextPassword })
          });
          setState(prev => ({ ...prev, users: prev.users.map(u => u.id === target.id ? updated : u) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not reset password");
        }
      },
      async forgotPassword(email: string) {
        try {
          const res = await api<{ ok: boolean; message: string; token?: string; resetLink?: string }>("/api/auth/forgot-password", {
            method: "POST",
            body: JSON.stringify({ email })
          });
          return res;
        } catch (error) {
          return { ok: false, message: messageOf(error, "Could not request password reset") };
        }
      },
      async resetPasswordWithToken(token: string, nextPassword: string) {
        try {
          await api<{ ok: boolean; message: string }>("/api/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ token, nextPassword })
          });
          return null;
        } catch (error) {
          return messageOf(error, "Could not reset password");
        }
      },
      updateSettings(patch) {
        setState(prev => ({ ...prev, settings: { ...prev.settings, ...patch } }));
        window.clearTimeout(settingsTimer.current);
        settingsTimer.current = window.setTimeout(() => {
          void (async () => {
            setSaveLabel("Saving…");
            try {
              const settings = await api<Settings>("/api/settings", { method: "PATCH", body: JSON.stringify(patch) });
              setState(prev => ({ ...prev, settings }));
              setSaveLabel("Saved on server");
            } catch (error) {
              setSaveLabel(messageOf(error, "Save failed"));
            }
          })();
        }, 300);
      },
      updateOrganization(patch) {
        if (patch.name !== undefined && !String(patch.name).trim()) {
          setSaveLabel("Organization name is required");
          return;
        }
        setState(prev => ({ ...prev, organization: { ...prev.organization, ...patch } }));
        window.clearTimeout(orgTimer.current);
        orgTimer.current = window.setTimeout(() => {
          void api("/api/organization", { method: "PATCH", body: JSON.stringify(patch) })
            .then(() => setSaveLabel("Saved on server"))
            .catch(error => setSaveLabel(messageOf(error, "Save failed")));
        }, 300);
      },
      markRead(id) {
        setState(prev => ({ ...prev, notifications: prev.notifications.map(n => n.id === id ? { ...n, read: true } : n) }));
        void api("/api/notifications/read", { method: "POST", body: JSON.stringify({ id }) });
      },
      markAllRead() {
        setState(prev => ({ ...prev, notifications: prev.notifications.map(n => ({ ...n, read: true })) }));
        void api("/api/notifications/read", { method: "POST", body: JSON.stringify({}) });
      },
      async resetDemo() {
        try {
          const workspace = await api<AppState>("/api/admin/reset-demo", { method: "POST" });
          applyWorkspace(workspace);
          return null;
        } catch (error) {
          return messageOf(error, "Could not reset demo data");
        }
      },
      async changePassword(currentPassword, nextPassword) {
        try {
          const data = await api<{ user: User }>("/api/auth/password", {
            method: "POST",
            body: JSON.stringify({ currentPassword, nextPassword })
          });
          setState(prev => ({
            ...prev,
            users: prev.users.map(u => u.id === data.user.id ? { ...u, ...data.user } : u)
          }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not change password");
        }
      },
      async unlockAccount(id) {
        try {
          const updated = await api<User>(`/api/admin/users/${id}/unlock`, { method: "POST" });
          setState(prev => ({ ...prev, users: prev.users.map(u => u.id === id ? { ...u, ...updated } : u) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not unlock account");
        }
      },
      async requirePasswordChange(id) {
        try {
          const updated = await api<User>(`/api/admin/users/${id}/force-password`, { method: "POST" });
          setState(prev => ({ ...prev, users: prev.users.map(u => u.id === id ? { ...u, ...updated } : u) }));
          return null;
        } catch (error) {
          return messageOf(error, "Could not require a password change");
        }
      },
      async revokeSessions(id) {
        try {
          await api(`/api/admin/users/${id}/revoke-sessions`, { method: "POST" });
          return null;
        } catch (error) {
          return messageOf(error, "Could not revoke sessions");
        }
      },
      async revokeSession(sessionId) {
        try {
          await api(`/api/admin/sessions/${sessionId}/revoke`, { method: "POST" });
          return null;
        } catch (error) {
          return messageOf(error, "Could not end that session");
        }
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
  }, [state, user, online, saveState, ready]);

  return <StoreContext.Provider value={apiStore}>{children}</StoreContext.Provider>;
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

export async function downloadXlsx(filename: string, sheets: Record<string, Array<Record<string, string | number | boolean>>>) {
  const ExcelJS = (await import('exceljs')).default ?? await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Site Journal';
  wb.created = new Date();
  for (const [name, rows] of Object.entries(sheets)) {
    if (!rows.length) continue;
    const ws = wb.addWorksheet(name.slice(0, 31));
    const headers = Object.keys(rows[0]);
    ws.columns = headers.map(h => ({ header: h, key: h, width: Math.max(h.length + 2, 12) }));
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF132225' } };
    ws.getRow(1).height = 20;
    for (const row of rows) ws.addRow(row);
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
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
