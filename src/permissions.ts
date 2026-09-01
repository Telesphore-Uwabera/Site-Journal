import type { Project, RoleName, User, View } from "./types";

export function canEditRole(role: RoleName) {
  return !["Super Admin", "Auditor / Read-only", "Worker", "Project Owner / Client"].includes(role);
}

export function isSuperAdmin(role: RoleName) {
  return role === "Super Admin";
}

export function canApproveRole(role: RoleName) {
  return ["Organization Admin", "Project Manager", "Site Engineer", "Project Owner / Client", "Architect / Consultant"].includes(role);
}

export function canFirstReview(role: RoleName) {
  return ["Organization Admin", "Project Manager", "Site Engineer"].includes(role);
}

export function canFinalApprove(role: RoleName) {
  return ["Organization Admin", "Project Manager", "Project Owner / Client", "Architect / Consultant"].includes(role);
}

export function canManageTeam(role: RoleName) {
  return ["Super Admin", "Organization Admin", "Project Manager"].includes(role);
}

export function canManageProjects(role: RoleName) {
  return ["Organization Admin", "Project Manager", "Site Engineer"].includes(role);
}

export function seesAllProjects(role: RoleName) {
  return role === "Super Admin" || role === "Organization Admin";
}

export function roleNeedsProjectAllocation(role: RoleName) {
  return !seesAllProjects(role);
}

export function userProjectIds(user: User | null | undefined, projects: Project[]) {
  if (!user) return projects.map(p => p.id);
  if (seesAllProjects(user.role)) return projects.map(p => p.id);
  return (user.projectIds ?? []).filter(id => projects.some(p => p.id === id));
}

export function projectsForUser(user: User | null | undefined, projects: Project[]) {
  const allowed = new Set(userProjectIds(user, projects));
  return projects.filter(p => allowed.has(p.id));
}

export function isAssignedToProject(user: User, projectId: string) {
  if (seesAllProjects(user.role)) return true;
  return (user.projectIds ?? []).includes(projectId);
}

export function projectAssignmentLabel(user: User, projects: Project[]) {
  if (seesAllProjects(user.role)) return "All projects";
  const names = (user.projectIds ?? []).map(id => projects.find(p => p.id === id)?.code).filter(Boolean);
  return names.length ? names.join(", ") : "Unassigned";
}

export const workspaceRoles: RoleName[] = [
  "Organization Admin", "Project Owner / Client", "Project Manager", "Site Engineer", "Site Supervisor",
  "Foreman", "Quantity Surveyor", "HSE Officer", "Quality Engineer", "Architect / Consultant",
  "Contractor / Subcontractor", "Worker", "Auditor / Read-only"
];

export const roleCatalog: Array<{
  family: string;
  blurb: string;
  roles: Array<{ role: RoleName; blurb: string }>;
}> = [
  {
    family: "Platform",
    blurb: "Looks after the system. Not a site job.",
    roles: [
      { role: "Super Admin", blurb: "Creates company admins and keeps the workspace healthy." }
    ]
  },
  {
    family: "Company",
    blurb: "Runs the organisation: projects, people and who works where.",
    roles: [
      { role: "Organization Admin", blurb: "Sees every company project. Invites staff and allocates people to projects." }
    ]
  },
  {
    family: "Delivery",
    blurb: "Plans the job and reviews the record.",
    roles: [
      { role: "Project Owner / Client", blurb: "Watches progress and can approve journals. Does not write field records." },
      { role: "Project Manager", blurb: "Runs delivery, the team and approvals." },
      { role: "Site Engineer", blurb: "Keeps the technical record and does first-line approval." }
    ]
  },
  {
    family: "On site",
    blurb: "Captures the working day on allocated projects.",
    roles: [
      { role: "Site Supervisor", blurb: "Runs the daily journal on the projects they are given." },
      { role: "Foreman", blurb: "Records labor, plant and material usage." },
      { role: "Worker", blurb: "Sees today’s journal and safety notices." }
    ]
  },
  {
    family: "Specialists",
    blurb: "Own one discipline across the job.",
    roles: [
      { role: "Quantity Surveyor", blurb: "Quantities, materials and cost evidence." },
      { role: "HSE Officer", blurb: "Toolbox talks, observations and incidents." },
      { role: "Quality Engineer", blurb: "Inspections, tests and NCRs." }
    ]
  },
  {
    family: "Partners",
    blurb: "External companies working on the job.",
    roles: [
      { role: "Architect / Consultant", blurb: "Reviews quality and RFIs, and can approve." },
      { role: "Contractor / Subcontractor", blurb: "Reports package work, labor and materials." }
    ]
  },
  {
    family: "Oversight",
    blurb: "Looks without changing the record.",
    roles: [
      { role: "Auditor / Read-only", blurb: "Reads history, reports and the audit trail." }
    ]
  }
];

export function assignableRoles(actor: RoleName): RoleName[] {
  if (isSuperAdmin(actor)) return ["Organization Admin"];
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
  "Super Admin": ["health", "admins", "security", "workspace", "support", "activity"],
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
  if (role === "Super Admin") return "health";
  const views = viewsForRole(role);
  return views.includes("dashboard") ? "dashboard" : views[0];
}

export function journalEditable(status: string) {
  return status === "Draft" || status === "Returned" || status === "Amended";
}

export function roleToSlug(role: RoleName): string {
  switch (role) {
    case "Super Admin": return "super-admin";
    case "Organization Admin": return "admin";
    case "Project Manager": return "project-manager";
    case "Site Engineer": return "site-engineer";
    case "Site Supervisor": return "site-supervisor";
    case "Foreman": return "foreman";
    case "Quantity Surveyor": return "quantity-surveyor";
    case "HSE Officer": return "hse-officer";
    case "Quality Engineer": return "quality-engineer";
    case "Architect / Consultant": return "consultant";
    case "Contractor / Subcontractor": return "subcontractor";
    case "Worker": return "worker";
    case "Auditor / Read-only": return "auditor";
    case "Project Owner / Client": return "client";
    default: return "role";
  }
}
