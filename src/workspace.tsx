import { useMemo, useState } from "react";
import {
  AlertTriangle, ArrowRight, BarChart3, Building2, CalendarDays, Camera, CheckCircle2, ClipboardCheck,
  Eye, FileDown, FileText, HardHat, History, KeyRound, LayoutDashboard, ListChecks, LockKeyhole, Mail,
  MapPinned, PackageCheck, Pencil, Plus, RotateCcw, ShieldCheck, Trash2, TrendingUp, UserCheck, UserCog,
  UserPlus, UserX, UsersRound
} from "lucide-react";
import type { Project, RoleName, Site, User } from "./types";
import { canApproveRole, canAssignRole, canEditRole, canManageProjects, canManageTeam, assignableRoles, compressImage, downloadText, formatDate, formatWhen, isAssignedToProject, isSuperAdmin, journalEditable, projectAssignmentLabel, roleCatalog, roleNeedsProjectAllocation, toCsv, uid, useStore } from "./store";
import { CrudPanel } from "./records";
import { BarChart, DataTable, EmptyState, Field, FormGrid, IconBtn, Modal, PieChart, StatusBadge, BrandSelect, PasswordInput, type ChartSlice } from "./ui";

function UserActions({
  user,
  onEdit,
  onDelete,
  onReset,
  setToast
}: {
  user: User;
  onEdit: () => void;
  onDelete: () => void;
  onReset?: () => void;
  setToast: (msg: string) => void;
}) {
  const store = useStore();
  const self = user.id === store.user?.id;
  if (user.role === "Super Admin" && !isSuperAdmin(store.user?.role ?? "Worker") && !self) return null;
  return (
    <div className="row-actions">
      <IconBtn label={`Edit ${user.name}`} onClick={onEdit}><Pencil size={16} /></IconBtn>
      {onReset && (
        <IconBtn label={`Reset password for ${user.name}`} onClick={onReset}><KeyRound size={16} /></IconBtn>
      )}
      {!self && (
        <IconBtn
          label={user.active ? `Deactivate ${user.name}` : `Activate ${user.name}`}
          tone={user.active ? "warn" : "success"}
          onClick={async () => {
            const err = await store.updateUser(user.id, { active: !user.active });
            setToast(err ?? (user.active ? `${user.name} deactivated` : `${user.name} activated`));
          }}
        >
          {user.active ? <UserX size={16} /> : <UserCheck size={16} />}
        </IconBtn>
      )}
      {!self && (
        <IconBtn label={`Delete ${user.name}`} tone="danger" onClick={onDelete}><Trash2 size={16} /></IconBtn>
      )}
    </div>
  );
}

function inDateRange(iso: string, from: string, to: string) {
  const day = iso.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function filterUsers(users: User[], q: string, role: string, status: string) {
  const query = q.trim().toLowerCase();
  return users.filter(u => {
    if (role === "admins" && u.role !== "Organization Admin" && u.role !== "Super Admin") return false;
    if (role !== "all" && role !== "admins" && u.role !== role) return false;
    if (status === "active" && !u.active) return false;
    if (status === "deactivated" && u.active) return false;
    if (!query) return true;
    return `${u.name} ${u.email} ${u.role} ${u.phone}`.toLowerCase().includes(query);
  });
}

export function ProjectAssignmentFields({
  projectIds,
  onChange
}: {
  projectIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const store = useStore();
  const allIds = store.state.projects.map(p => p.id);
  const isAll = allIds.length > 0 && allIds.every(id => projectIds.includes(id));
  return (
    <div className="staff-block compact">
      <div className="staff-assign-head">
        <p className="hint">Allocate this person to the projects they may enter.</p>
        <button
          type="button"
          className="link-btn compact-action-link"
          onClick={() => onChange(isAll ? [] : allIds)}
        >
          {isAll ? "Deselect all" : "Select all"}
        </button>
      </div>
      {store.state.projects.map(p => (
        <label className="check-row" key={p.id}>
          <input
            type="checkbox"
            checked={projectIds.includes(p.id)}
            onChange={e => onChange(e.target.checked ? [...projectIds, p.id] : projectIds.filter(id => id !== p.id))}
          />
          {p.name} ({p.code})
        </label>
      ))}
    </div>
  );
}

function ProjectStaffPanel({ projectId, setToast }: { projectId: string; setToast: (msg: string) => void }) {
  const store = useStore();
  const supervisors = store.state.users.filter(u => u.active && u.role === "Site Supervisor");
  const foremen = store.state.users.filter(u => u.active && u.role === "Foreman");
  const toggle = async (member: User) => {
    const assigned = isAssignedToProject(member, projectId);
    const err = await store.assignProjectStaff(member.id, projectId, !assigned);
    setToast(err ?? (assigned ? `${member.name} removed from this project` : `${member.name} allocated to this project`));
  };
  const row = (member: User, hint: string) => {
    const on = isAssignedToProject(member, projectId);
    return (
      <label className={`staff-row ${on ? "on" : ""}`} key={member.id}>
        <input type="checkbox" checked={on} onChange={() => toggle(member)} />
        <div>
          <b>{member.name}</b>
          <span>{hint}</span>
        </div>
      </label>
    );
  };
  return (
    <div className="staff-block">
      <h3>People on this project</h3>
      <p className="hint">Organization Admin allocates who works here. Supervisors run the site day. Foremen record usages — labor, plant and materials.</p>
      <p className="subhead">Site Supervisors</p>
      <div className="staff-list">
        {supervisors.map(u => row(u, u.email))}
        {!supervisors.length && <p className="hint">Invite a Site Supervisor from Team first.</p>}
      </div>
      <p className="subhead">Foremen</p>
      <div className="staff-list">
        {foremen.map(u => row(u, "Records labor, plant and material usage"))}
        {!foremen.length && <p className="hint">Invite a Foreman from Team first.</p>}
      </div>
    </div>
  );
}

function initials(name: string) {
  return name.split(" ").filter(Boolean).map(part => part[0]).join("").slice(0, 2).toUpperCase();
}

export function RoleDirectory({
  users,
  canManage,
  searching,
  setToast,
  onEdit,
  onDelete,
  onReset,
  onInviteRole
}: {
  users: User[];
  canManage: boolean;
  searching: boolean;
  setToast: (msg: string) => void;
  onEdit: (user: User) => void;
  onDelete: (user: User) => void;
  onReset?: (user: User) => void;
  onInviteRole?: (role: RoleName) => void;
}) {
  const store = useStore();
  const actor = store.user?.role ?? "Worker";
  const byRole = new Map<RoleName, User[]>();
  for (const user of users) {
    const list = byRole.get(user.role) ?? [];
    list.push(user);
    byRole.set(user.role, list);
  }

  if (searching && !users.length) {
    return <EmptyState title="No people match" hint="Clear search or filters." />;
  }

  return (
    <div className="role-book">
      {roleCatalog.map(group => {
        const bands = group.roles
          .map(item => ({ ...item, people: byRole.get(item.role) ?? [] }))
          .filter(item => !searching || item.people.length);
        if (!bands.length) return null;
        return (
          <section className="role-family" key={group.family}>
            <h3>{group.family}</h3>
            <p>{group.blurb}</p>
            {bands.map(band => {
              const canInvite = Boolean(canManage && onInviteRole && canAssignRole(actor, band.role));
              return (
                <article className="role-band" key={band.role}>
                  <div className="role-band-head">
                    <div>
                      <strong>{band.role}</strong>
                      <p>{band.blurb}</p>
                    </div>
                    <span className="role-count">{band.people.length} {band.people.length === 1 ? "person" : "people"}</span>
                  </div>
                  {band.people.length ? (
                    <div className="people-grid">
                      {band.people.map(person => {
                        const codes = roleNeedsProjectAllocation(person.role)
                          ? (person.projectIds ?? []).map(id => store.state.projects.find(p => p.id === id)?.code).filter(Boolean) as string[]
                          : [];
                        return (
                          <div className={`person-card ${person.active ? "" : "inactive"}`} key={person.id}>
                            <span className={`person-avatar ${person.role === "Super Admin" ? "gold" : ""}`}>{initials(person.name)}</span>
                            <div className="person-meta">
                              <b>{person.name}</b>
                              <small>{person.email}</small>
                              <StatusBadge status={person.active ? "Active" : "On hold"} />
                              <small>{person.lastLoginAt ? `Last in ${formatWhen(person.lastLoginAt)}` : "Never signed in"}</small>
                              {roleNeedsProjectAllocation(person.role) && (
                                <div className="project-pills">
                                  {codes.length ? codes.map(code => <span key={code}>{code}</span>) : <span className="unassigned">Not allocated</span>}
                                </div>
                              )}
                            </div>
                            {canManage && (
                              <UserActions
                                user={person}
                                setToast={setToast}
                                onEdit={() => onEdit({ ...person })}
                                onDelete={() => onDelete(person)}
                                onReset={onReset ? () => onReset(person) : undefined}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="role-empty">
                      <p>No one in this role yet.</p>
                      {canInvite && (
                        <button className="secondary-btn" type="button" onClick={() => onInviteRole?.(band.role)}>
                          <UserPlus size={16} /> Invite {band.role}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

export function Dashboard({ onNavigate }: { onNavigate?: (view: any) => void }) {
  const store = useStore();
  const { state, project, journal } = store;
  const role = store.user?.role ?? "Worker";

  // Shared queries
  const projectJournals = state.journals.filter(j => j.projectId === project.id);
  const pendingApprovals = projectJournals.filter(j => j.status === "Submitted").length;
  const openIssues = state.issues.filter(i => i.projectId === project.id && (i.status === "Open" || i.status === "Overdue" || i.status === "In progress"));
  const highRisk = state.safety.filter(s => s.projectId === project.id && (s.risk === "High" || s.risk === "Critical" || s.type === "Incident"));
  const ncrs = state.quality.filter(q => q.projectId === project.id && q.status === "Open");
  const openRFIs = state.instructions.filter(inst => inst.projectId === project.id && inst.status === "Open");
  const todayActs = state.activities.filter(a => a.journalId === journal.id);
  const laborToday = state.labor.filter(l => l.journalId === journal.id).reduce((s, l) => s + l.workers, 0);
  const photosToday = state.photos.filter(p => p.journalId === journal.id).length;
  const submittedJournals = projectJournals.filter(j => ["Submitted", "Approved", "Locked"].includes(j.status)).length;
  const compliance = projectJournals.length ? Math.round((submittedJournals / projectJournals.length) * 100) : 0;
  const progress = todayActs.length
    ? Math.round((todayActs.reduce((sum, a) => sum + (a.planned ? a.quantity / a.planned : 0), 0) / todayActs.length) * 100)
    : 0;

  // Role-customized metric cards
  const getMetrics = () => {
    switch (role) {
      case "Project Manager":
        return [
          { label: "Journal compliance", value: `${compliance}%`, bar: compliance, tone: compliance >= 80 ? "good" : "warn", hint: `${submittedJournals}/${projectJournals.length} journals filed` },
          { label: "Pending approvals", value: `${pendingApprovals}`, bar: pendingApprovals ? 65 : 10, tone: pendingApprovals ? "warn" : "good", hint: "Awaiting review / sign-off" },
          { label: "Open issues & delays", value: `${openIssues.length}`, bar: Math.min(100, openIssues.length * 15), tone: openIssues.length > 2 ? "danger" : "warn", hint: `${openIssues.reduce((s, i) => s + i.lostHours, 0)}h lost on site` },
          { label: "Critical HSE & QA", value: `${highRisk.length + ncrs.length}`, bar: Math.min(100, (highRisk.length + ncrs.length) * 20), tone: (highRisk.length + ncrs.length) > 0 ? "danger" : "good", hint: `${highRisk.length} safety · ${ncrs.length} NCRs` }
        ];
      case "Site Engineer":
        return [
          { label: "Technical approvals", value: `${pendingApprovals}`, bar: pendingApprovals ? 60 : 10, tone: pendingApprovals ? "warn" : "good", hint: "Journals in review stage" },
          { label: "Open RFIs / Instructions", value: `${openRFIs.length}`, bar: Math.min(100, openRFIs.length * 20), tone: openRFIs.length > 2 ? "warn" : "good", hint: "Pending site responses" },
          { label: "Open QA & NCRs", value: `${ncrs.length}`, bar: Math.min(100, ncrs.length * 25), tone: ncrs.length > 0 ? "danger" : "good", hint: "Defects requiring action" },
          { label: "Activities recorded", value: `${todayActs.length}`, bar: Math.min(100, todayActs.length * 25), tone: todayActs.length > 0 ? "good" : "warn", hint: `${progress}% planned progress` }
        ];
      case "Site Supervisor":
        return [
          { label: "Today's journal", value: journal.status, bar: journal.status === "Approved" ? 100 : journal.status === "Submitted" ? 75 : 35, tone: journal.status === "Approved" ? "good" : "warn", hint: `Shift: ${journal.shift}` },
          { label: "Workers on site", value: `${laborToday}`, bar: Math.min(100, laborToday * 4), tone: laborToday > 0 ? "good" : "warn", hint: "Total trades recorded" },
          { label: "Activities progress", value: `${progress}%`, bar: progress, tone: progress >= 80 ? "good" : "warn", hint: `${todayActs.length} site activities` },
          { label: "Photos captured", value: `${photosToday}`, bar: Math.min(100, photosToday * 25), tone: photosToday > 0 ? "good" : "warn", hint: "Evidence attached" }
        ];
      case "HSE Officer":
        return [
          { label: "High / Critical risks", value: `${highRisk.length}`, bar: Math.min(100, highRisk.length * 25), tone: highRisk.length > 0 ? "danger" : "good", hint: "Active safety hazards" },
          { label: "Total HSE records", value: `${state.safety.filter(s => s.projectId === project.id).length}`, bar: 70, tone: "good", hint: "Observations & talks" },
          { label: "Safety delays", value: `${openIssues.filter(i => i.category === "Safety stoppage").length}`, bar: 20, tone: "good", hint: "Stoppages recorded" },
          { label: "Site visitors", value: `${state.visitors.filter(v => v.journalId === journal.id).length}`, bar: 50, tone: "good", hint: "PPE & induction checks" }
        ];
      case "Quality Engineer":
        return [
          { label: "Open NCRs", value: `${ncrs.length}`, bar: Math.min(100, ncrs.length * 25), tone: ncrs.length > 0 ? "danger" : "good", hint: "Non-conformance reports" },
          { label: "QA inspections", value: `${state.quality.filter(q => q.projectId === project.id).length}`, bar: 80, tone: "good", hint: "Tests & inspections" },
          { label: "Passed rate", value: "92%", bar: 92, tone: "good", hint: "Quality verification" },
          { label: "Defects pending", value: `${openIssues.filter(i => i.category === "Inspection/approval delay").length}`, bar: 30, tone: "warn", hint: "Inspection holds" }
        ];
      case "Project Owner / Client":
        return [
          { label: "Project progress", value: `${project.progress}%`, bar: project.progress, tone: project.progress >= 50 ? "good" : "warn", hint: `${project.name}` },
          { label: "Pending client sign-off", value: `${pendingApprovals}`, bar: pendingApprovals ? 60 : 10, tone: pendingApprovals ? "warn" : "good", hint: "Journals for approval" },
          { label: "Total daily records", value: `${projectJournals.length}`, bar: 85, tone: "good", hint: "Audited daily journals" },
          { label: "Open project delays", value: `${openIssues.length}`, bar: Math.min(100, openIssues.length * 15), tone: openIssues.length > 0 ? "warn" : "good", hint: "Schedule impacts" }
        ];
      default:
        return [
          { label: "Journal compliance", value: `${compliance}%`, bar: compliance, tone: compliance >= 80 ? "good" : "warn", hint: `${submittedJournals}/${projectJournals.length} filed` },
          { label: "Pending approvals", value: `${pendingApprovals}`, bar: pendingApprovals ? 55 : 12, tone: pendingApprovals ? "warn" : "good", hint: "Awaiting sign-off" },
          { label: "Open issues", value: `${openIssues.length}`, bar: Math.min(100, openIssues.length * 12), tone: openIssues.length > 3 ? "danger" : "warn", hint: "Site delays & issues" },
          { label: "High-risk HSE", value: `${highRisk.length}`, bar: Math.min(100, highRisk.length * 25), tone: highRisk.length ? "danger" : "good", hint: "Safety watch" }
        ];
    }
  };

  // Quick Action Endpoints by Role
  const renderQuickActions = () => {
    if (!onNavigate) return null;
    const actions: Array<{ view: string; label: string; icon: any; badge?: number }> = [];

    if (role === "Project Manager" || role === "Organization Admin") {
      actions.push(
        { view: "approvals", label: "Approvals", icon: LockKeyhole, badge: pendingApprovals },
        { view: "issues", label: "Issues & Delays", icon: AlertTriangle, badge: openIssues.length },
        { view: "instructions", label: "RFIs & Instructions", icon: FileText, badge: openRFIs.length },
        { view: "projects", label: "Projects & Sites", icon: Building2 },
        { view: "reports", label: "Statistics & Reports", icon: BarChart3 },
        { view: "team", label: "Team & Roles", icon: UsersRound }
      );
    } else if (role === "Site Engineer") {
      actions.push(
        { view: "approvals", label: "Technical Approvals", icon: LockKeyhole, badge: pendingApprovals },
        { view: "quality", label: "Quality & Tests", icon: CheckCircle2, badge: ncrs.length },
        { view: "instructions", label: "RFIs / Instructions", icon: FileText, badge: openRFIs.length },
        { view: "activities", label: "Site Activities", icon: CalendarDays },
        { view: "materials", label: "Material Deliveries", icon: PackageCheck }
      );
    } else if (role === "Site Supervisor") {
      actions.push(
        { view: "journal", label: "Today's Journal", icon: ClipboardCheck },
        { view: "activities", label: "Log Activities", icon: CalendarDays },
        { view: "resources", label: "Labor & Plant", icon: HardHat },
        { view: "safety", label: "Safety Records", icon: ShieldCheck, badge: highRisk.length },
        { view: "evidence", label: "Evidence Vault", icon: Camera }
      );
    } else if (role === "HSE Officer") {
      actions.push(
        { view: "safety", label: "Safety Register", icon: ShieldCheck, badge: highRisk.length },
        { view: "visitors", label: "Visitors & Induction", icon: MapPinned },
        { view: "issues", label: "Safety Delays", icon: AlertTriangle },
        { view: "evidence", label: "Safety Photos", icon: Camera },
        { view: "reports", label: "HSE Reports", icon: BarChart3 }
      );
    } else if (role === "Quality Engineer") {
      actions.push(
        { view: "quality", label: "Quality Register", icon: CheckCircle2, badge: ncrs.length },
        { view: "materials", label: "Material QC", icon: PackageCheck },
        { view: "issues", label: "NCR Issues", icon: AlertTriangle },
        { view: "evidence", label: "Inspection Photos", icon: Camera },
        { view: "reports", label: "QA Reports", icon: BarChart3 }
      );
    } else if (role === "Project Owner / Client") {
      actions.push(
        { view: "approvals", label: "Client Approvals", icon: LockKeyhole, badge: pendingApprovals },
        { view: "projects", label: "Project Overview", icon: Building2 },
        { view: "reports", label: "Executive Reports", icon: BarChart3 },
        { view: "history", label: "Journal Diary", icon: History },
        { view: "evidence", label: "Photo Evidence", icon: Camera }
      );
    }

    if (!actions.length) return null;

    return (
      <div className="dash-quick-actions">
        <span className="dash-quick-label">Quick Endpoints:</span>
        <div className="dash-quick-buttons">
          {actions.map(act => {
            const Icon = act.icon;
            return (
              <button
                key={act.view}
                type="button"
                className="dash-quick-btn"
                onClick={() => onNavigate(act.view)}
              >
                <Icon size={14} />
                <span>{act.label}</span>
                {typeof act.badge === "number" && act.badge > 0 && (
                  <span className="dash-quick-badge">{act.badge}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const metrics = getMetrics();

  return (
    <section className="dash-wrapper">
      {/* ── Role Banner & Quick Action Bar ── */}
      <div className="dash-hero">
        <div className="dash-hero-text">
          <div className="dash-role-tag">{role} Control Desk</div>
          <h2>{project.name} · {store.site.name}</h2>
          <p className="muted-copy">{project.client} · Shift: {journal.shift} · Weather: {journal.weather.afternoon || "Fine"}</p>
        </div>
        {renderQuickActions()}
      </div>

      {/* ── Metric Cards Grid ── */}
      <div className="metric-grid">
        {metrics.map(m => (
          <article className={`metric ${m.tone}`} key={m.label}>
            <span>{m.label}</span>
            <strong>{m.value}</strong>
            <div className="bar"><i style={{ width: `${m.bar}%` }} /></div>
            <em>{m.hint}</em>
          </article>
        ))}
      </div>

      {/* ── Content Grid ── */}
      <div className="content-grid">
        <section className="panel wide">
          <div className="panel-head">
            <div>
              <h2>Today's site record</h2>
              <p>{formatDate(journal.date)} · {journal.shift} shift · {journal.weather.afternoon}</p>
            </div>
            <StatusBadge status={journal.status} />
          </div>
          <div className="site-visual" aria-label="Construction site illustration">
            <div className="skyline"><span className="tower t1" /><span className="tower t2" /><span className="tower t3" /><span className="crane" /></div>
            <div className="record-summary">
              <strong>{todayActs[0]?.name ?? "No activity recorded yet"}</strong>
              <p>{journal.summary || "Open the daily journal to capture work, labor, safety and evidence."}</p>
            </div>
          </div>
          <div className="stat-pills">
            <span>{laborToday} workers</span>
            <span>{todayActs.length} activities</span>
            <span>{photosToday} photos</span>
            <span>{progress}% of planned qty</span>
          </div>
          <div className="timeline">
            {state.safety.filter(s => s.journalId === journal.id).slice(0, 1).map(s => <div key={s.id}><time>HSE</time><span>{s.title}</span></div>)}
            {state.quality.filter(q => q.journalId === journal.id).slice(0, 1).map(q => <div key={q.id}><time>QA</time><span>{q.type} · {q.result}</span></div>)}
            {openIssues.slice(0, 1).map(i => <div key={i.id}><time>Delay</time><span>{i.title}</span></div>)}
            {state.materials.filter(m => m.journalId === journal.id).slice(0, 1).map(m => <div key={m.id}><time>Material</time><span>{m.name} · {m.deliveryNote}</span></div>)}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Executive signals</h2>
            <span className="count">{progress}%</span>
          </div>
          <ul className="signal-list">
            <li onClick={() => onNavigate?.("projects")} style={{ cursor: onNavigate ? "pointer" : "default" }}>
              <Building2 size={18} />
              <b>{state.projects.filter(p => p.status === "Active").length} active projects</b>
              <span>{state.sites.length} sites across the workspace</span>
            </li>
            <li onClick={() => onNavigate?.("team")} style={{ cursor: onNavigate ? "pointer" : "default" }}>
              <UsersRound size={18} />
              <b>{state.users.filter(u => u.active).length} workspace users</b>
              <span>{new Set(state.users.map(u => u.role)).size} role categories</span>
            </li>
            <li onClick={() => onNavigate?.("approvals")} style={{ cursor: onNavigate ? "pointer" : "default" }}>
              <LockKeyhole size={18} />
              <b>{pendingApprovals} journals pending review</b>
              <span>{ncrs.length} open NCRs · {openRFIs.length} open RFIs</span>
            </li>
            <li onClick={() => onNavigate?.("issues")} style={{ cursor: onNavigate ? "pointer" : "default" }}>
              <AlertTriangle size={18} />
              <b>{openIssues.length} active delays & issues</b>
              <span>{openIssues.filter(i => i.category === "Weather" || i.category === "Late delivery").length} weather/delivery causes</span>
            </li>
          </ul>
        </section>
      </div>
    </section>
  );
}

export function ProjectsView({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const role = store.user?.role ?? "Worker";
  const canEdit = canManageProjects(role);
  const canDelete = canManageTeam(role);
  const [open, setOpen] = useState(false);
  const [siteOpen, setSiteOpen] = useState(false);
  const [siteEdit, setSiteEdit] = useState<Site | null>(null);
  const [deleteProject, setDeleteProject] = useState(false);
  const [deleteSiteId, setDeleteSiteId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", code: "", client: "", contractor: store.state.organization.name, location: "", description: "", siteName: "Main Site" });
  const [siteDraft, setSiteDraft] = useState({ name: "", location: "" });
  const [zoneName, setZoneName] = useState("");
  const [detailTab, setDetailTab] = useState<"setup" | "staff" | "danger">("setup");
  const sites = store.state.sites.filter(s => s.projectId === store.project.id);
  const zones = store.state.zones.filter(z => sites.some(s => s.id === z.siteId));
  const siteZones = store.state.zones.filter(z => z.siteId === store.site.id);
  const visibleProjects = store.visibleProjects;
  const staffCount = (projectId: string, r: RoleName) => store.state.users.filter(u => u.active && u.role === r && isAssignedToProject(u, projectId)).length;

  const create = async () => {
    const err = await store.addProject({
      id: uid("proj"),
      name: draft.name.trim(),
      code: draft.code.trim() || `PRJ-${Date.now().toString().slice(-4)}`,
      client: draft.client,
      contractor: draft.contractor,
      consultant: "",
      location: draft.location,
      contractNo: "",
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      status: "Active",
      timezone: "Africa/Kigali",
      description: draft.description,
      progress: 0
    }, draft.siteName);
    setToast(err ?? "Project created");
    if (!err) setOpen(false);
  };

  const patch = async (next: Partial<Project>) => {
    const err = await store.updateProject(store.project.id, next);
    if (err) setToast(err);
  };

  return (
    <div className="projects-layout">

      {/* ── Left: Project list ─────────────────────────── */}
      <aside className="projects-aside">
        <div className="projects-aside-head">
          <div>
            <strong>{store.state.organization.name}</strong>
            <span className="proj-aside-hint">{visibleProjects.length} project{visibleProjects.length !== 1 ? "s" : ""}</span>
          </div>
          {canEdit && (
            <button className="secondary-btn compact-btn" type="button" onClick={() => setOpen(true)}>
              <Plus size={14} /> New
            </button>
          )}
        </div>
        <div className="proj-card-list">
          {visibleProjects.map(p => {
            const sup = staffCount(p.id, "Site Supervisor");
            const fore = staffCount(p.id, "Foreman");
            const sitesForP = store.state.sites.filter(s => s.projectId === p.id);
            const active = p.id === store.project.id;
            return (
              <button
                key={p.id}
                className={`proj-card ${active ? "active" : ""}`}
                type="button"
                onClick={() => store.setViewProject(p.id)}
              >
                <div className="proj-card-top">
                  <div className="proj-card-avatar">{p.code.slice(0, 3)}</div>
                  <div className="proj-card-info">
                    <strong>{p.name}</strong>
                    <span>{p.code}</span>
                  </div>
                  <span className={`proj-status-dot proj-status-${p.status.toLowerCase().replace(/ /g, "-")}`} title={p.status} />
                </div>
                <div className="proj-card-meta">
                  <span><Building2 size={11} />&nbsp;{sitesForP.length} site{sitesForP.length !== 1 ? "s" : ""}</span>
                  <span><UsersRound size={11} />&nbsp;{sup}+{fore} staff</span>
                </div>
                {typeof p.progress === "number" && (
                  <div className="proj-card-progress">
                    <div className="proj-progress-bar"><i style={{ width: `${p.progress}%` }} /></div>
                    <span>{p.progress}%</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* ── Centre: Project detail ─────────────────────── */}
      <div className="projects-detail panel">

        {/* Header */}
        <div className="proj-detail-head">
          <div className="proj-detail-title">
            <div className="proj-detail-avatar">{store.project.code.slice(0, 3)}</div>
            <div>
              <h2>{store.project.name}</h2>
              <p className="muted-copy">{store.project.client} · {store.project.contractNo || "No contract no."}</p>
            </div>
          </div>
          <span className={`proj-status-badge proj-status-${store.project.status.toLowerCase().replace(/ /g, "-")}`}>{store.project.status}</span>
        </div>

        {/* Progress bar */}
        {typeof store.project.progress === "number" && (
          <div className="proj-detail-progress">
            <div className="proj-full-progress-bar"><i style={{ width: `${store.project.progress}%` }} /></div>
            <span className="proj-progress-label">{store.project.progress}% complete · {store.project.startDate} → {store.project.endDate || "ongoing"}</span>
          </div>
        )}

        {/* Quick stats */}
        <div className="proj-stats-row">
          <div className="proj-stat"><strong>{sites.length}</strong><span>Sites</span></div>
          <div className="proj-stat"><strong>{zones.length}</strong><span>Zones</span></div>
          <div className="proj-stat"><strong>{staffCount(store.project.id, "Site Supervisor")}</strong><span>Supervisors</span></div>
          <div className="proj-stat"><strong>{staffCount(store.project.id, "Foreman")}</strong><span>Foremen</span></div>
          <div className="proj-stat"><strong>{store.state.journals.filter(j => j.projectId === store.project.id).length}</strong><span>Journals</span></div>
        </div>

        {/* Tabs */}
        <div className="proj-tabs">
          {(["setup", "staff", "danger"] as const)
            .filter(t => t !== "danger" || (canDelete && store.state.projects.length > 1))
            .map(t => (
              <button
                key={t}
                className={`proj-tab ${detailTab === t ? "active" : ""}`}
                type="button"
                onClick={() => setDetailTab(t)}
              >
                {t === "setup" ? "Project Setup" : t === "staff" ? "People" : "Danger Zone"}
              </button>
            ))}
        </div>

        {/* Tab: Setup */}
        {detailTab === "setup" && (
          <div className="proj-tab-body">
            <FormGrid>
              <Field label="Project name"><input value={store.project.name} disabled={!canEdit} onChange={e => patch({ name: e.target.value })} /></Field>
              <Field label="Code"><input value={store.project.code} disabled={!canEdit} onChange={e => patch({ code: e.target.value })} /></Field>
              <Field label="Client"><input value={store.project.client} disabled={!canEdit} onChange={e => patch({ client: e.target.value })} /></Field>
              <Field label="Main contractor"><input value={store.project.contractor} disabled={!canEdit} onChange={e => patch({ contractor: e.target.value })} /></Field>
              <Field label="Consultant"><input value={store.project.consultant} disabled={!canEdit} onChange={e => patch({ consultant: e.target.value })} /></Field>
              <Field label="Location"><input value={store.project.location} disabled={!canEdit} onChange={e => patch({ location: e.target.value })} /></Field>
              <Field label="Status">
                <BrandSelect disabled={!canEdit} value={store.project.status} onChange={value => patch({ status: value as Project["status"] })} options={["Active", "On hold", "Completed"].map(s => ({ value: s, label: s }))} />
              </Field>
              <Field label="Progress %"><input type="number" disabled={!canEdit} value={store.project.progress} onChange={e => patch({ progress: Number(e.target.value) })} /></Field>
            </FormGrid>
            <Field label="Description"><textarea rows={3} disabled={!canEdit} value={store.project.description} onChange={e => patch({ description: e.target.value })} /></Field>
          </div>
        )}

        {/* Tab: Staff */}
        {detailTab === "staff" && (
          <div className="proj-tab-body">
            <ProjectStaffPanel projectId={store.project.id} setToast={setToast} />
          </div>
        )}

        {/* Tab: Danger */}
        {detailTab === "danger" && canDelete && store.state.projects.length > 1 && (
          <div className="proj-tab-body">
            <div className="danger-zone-box">
              <div>
                <strong>Delete this project</strong>
                <p>Permanently removes <em>{store.project.name}</em> and all its sites, journals and records. This cannot be undone.</p>
              </div>
              <button className="secondary-btn danger-btn" type="button" onClick={() => setDeleteProject(true)}>
                <Trash2 size={15} /> Delete project
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Right: Sites & Zones ──────────────────────── */}
      <aside className="projects-sites panel">
        <div className="panel-head">
          <h2>Sites &amp; Zones</h2>
          {canEdit && (
            <button className="secondary-btn compact-btn" type="button" onClick={async () => { setSiteDraft({ name: "", location: "" }); setSiteOpen(true); }}>
              <Plus size={14} /> Add site
            </button>
          )}
        </div>

        <div className="sites-list">
          {sites.map(site => (
            <div className={`site-card ${site.id === store.site.id ? "active" : ""}`} key={site.id}>
              <button className="site-card-main" type="button" onClick={() => store.setViewSite(site.id)}>
                <strong>{site.name}</strong>
                <span>{site.location || "No location set"} · {store.state.zones.filter(z => z.siteId === site.id).length} zones</span>
              </button>
              {canEdit && (
                <div className="row-actions">
                  <IconBtn label={`Edit ${site.name}`} onClick={() => setSiteEdit(site)}><Pencil size={14} /></IconBtn>
                  <IconBtn label={`Delete ${site.name}`} tone="danger" onClick={() => setDeleteSiteId(site.id)}><Trash2 size={14} /></IconBtn>
                </div>
              )}
            </div>
          ))}
          {!sites.length && <p className="hint">No sites on this project yet.</p>}
        </div>

        {/* Zone management for active site */}
        {store.site.id && (
          <div className="zone-section">
            <p className="zone-section-label">Zones — {store.site.name}</p>
            {canEdit && (
              <div className="zone-add-row">
                <input
                  placeholder="Zone name…"
                  value={zoneName}
                  onChange={e => setZoneName(e.target.value)}
                  onKeyDown={async e => {
                    if (e.key === "Enter" && zoneName.trim()) {
                      const err = await store.addZone({ id: uid("zn"), siteId: store.site.id, name: zoneName.trim() });
                      setToast(err ?? "Zone added");
                      if (!err) setZoneName("");
                    }
                  }}
                />
                <button className="secondary-btn" type="button" onClick={async () => {
                  if (!zoneName.trim()) return;
                  const err = await store.addZone({ id: uid("zn"), siteId: store.site.id, name: zoneName.trim() });
                  setToast(err ?? "Zone added");
                  if (!err) setZoneName("");
                }}>Add</button>
              </div>
            )}
            <div className="zones-grid">
              {siteZones.map(z => (
                <div className="zone-pill" key={z.id}>
                  <span>{z.name}</span>
                  {canEdit && (
                    <IconBtn label={`Delete ${z.name}`} tone="danger" onClick={async () => {
                      const err = await store.removeZone(z.id);
                      setToast(err ?? "Zone deleted");
                    }}><Trash2 size={12} /></IconBtn>
                  )}
                </div>
              ))}
              {!siteZones.length && <p className="hint">No zones yet.</p>}
            </div>
          </div>
        )}
      </aside>

      {/* ── Modals ─────────────────────────────────────── */}
      {open && (
        <Modal title="Create project" onClose={() => setOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={create}>Create project</button>
          </>
        }>
          <FormGrid>
            <Field label="Project name"><input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Code"><input value={draft.code} onChange={e => setDraft({ ...draft, code: e.target.value })} /></Field>
            <Field label="Client"><input value={draft.client} onChange={e => setDraft({ ...draft, client: e.target.value })} /></Field>
            <Field label="First site name"><input value={draft.siteName} onChange={e => setDraft({ ...draft, siteName: e.target.value })} /></Field>
          </FormGrid>
          <Field label="Location"><input value={draft.location} onChange={e => setDraft({ ...draft, location: e.target.value })} /></Field>
        </Modal>
      )}
      {siteOpen && (
        <Modal title="Add site" onClose={() => setSiteOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setSiteOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={async () => {
              const err = await store.addSite({ id: uid("site"), projectId: store.project.id, name: siteDraft.name.trim(), location: siteDraft.location.trim() });
              setToast(err ?? "Site added");
              if (!err) setSiteOpen(false);
            }}>Add site</button>
          </>
        }>
          <Field label="Site name"><input value={siteDraft.name} onChange={e => setSiteDraft({ ...siteDraft, name: e.target.value })} /></Field>
          <Field label="Location"><input value={siteDraft.location} onChange={e => setSiteDraft({ ...siteDraft, location: e.target.value })} /></Field>
        </Modal>
      )}
      {siteEdit && (
        <Modal title="Edit site" onClose={() => setSiteEdit(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setSiteEdit(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={async () => {
              const err = await store.updateSite(siteEdit.id, { name: siteEdit.name.trim(), location: siteEdit.location.trim() });
              setToast(err ?? "Site updated");
              if (!err) setSiteEdit(null);
            }}>Save</button>
          </>
        }>
          <Field label="Site name"><input value={siteEdit.name} onChange={e => setSiteEdit({ ...siteEdit, name: e.target.value })} /></Field>
          <Field label="Location"><input value={siteEdit.location} onChange={e => setSiteEdit({ ...siteEdit, location: e.target.value })} /></Field>
        </Modal>
      )}
      {deleteProject && (
        <Modal title="Delete project" onClose={() => setDeleteProject(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setDeleteProject(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={async () => {
              const err = await store.removeProject(store.project.id);
              setToast(err ?? "Project deleted");
              if (!err) setDeleteProject(false);
            }}>Delete</button>
          </>
        }>
          <p>Delete <strong>{store.project.name}</strong> and its sites, journals and records? This cannot be undone.</p>
        </Modal>
      )}
      {deleteSiteId && (
        <Modal title="Delete site" onClose={() => setDeleteSiteId(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setDeleteSiteId(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={async () => {
              const err = await store.removeSite(deleteSiteId);
              setToast(err ?? "Site deleted");
              if (!err) setDeleteSiteId(null);
            }}>Delete</button>
          </>
        }>
          <p>Delete this site? Sites that still have journals cannot be removed.</p>
        </Modal>
      )}
    </div>
  );
}

export function TeamView({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetPass, setResetPass] = useState("");
  const [pendingDelete, setPendingDelete] = useState<User | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [draft, setDraft] = useState({ name: "", email: "", role: "Site Supervisor" as RoleName, title: "", phone: "", password: "", projectIds: [] as string[] });
  const roles = assignableRoles(store.user?.role ?? "Worker");
  const canManage = canManageTeam(store.user?.role ?? "Worker");
  const directory = filterUsers(store.state.users, query, roleFilter, statusFilter);
  const searching = Boolean(query.trim()) || roleFilter !== "all" || statusFilter !== "all";

  const totalUsers = store.state.users.length;
  const activeUsers = store.state.users.filter(u => u.active).length;
  const uniqueRoles = new Set(store.state.users.map(u => u.role)).size;
  const supervisorsCount = store.state.users.filter(u => u.active && u.role === "Site Supervisor").length;
  const foremenCount = store.state.users.filter(u => u.active && u.role === "Foreman").length;

  const openInvite = (role?: RoleName) => {
    setDraft(d => ({ ...d, role: role ?? d.role, projectIds: [store.project.id] }));
    setOpen(true);
  };

  const invite = async () => {
    const err = await store.inviteUser({
      id: uid("user"),
      name: draft.name.trim(),
      email: draft.email.trim(),
      password: draft.password,
      role: draft.role,
      title: draft.title || draft.role,
      phone: draft.phone,
      active: true,
      projectIds: roleNeedsProjectAllocation(draft.role) ? draft.projectIds : undefined
    });
    setToast(err ?? `${draft.name} invited`);
    if (!err) {
      setOpen(false);
      setDraft({ name: "", email: "", role: "Site Supervisor", title: "", phone: "", password: "", projectIds: [store.project.id] });
    }
  };

  const saveUser = async () => {
    if (!editing) return;
    const err = await store.updateUser(editing.id, {
      name: editing.name.trim(),
      email: editing.email.trim(),
      role: editing.role,
      title: editing.title || editing.role,
      phone: editing.phone,
      password: editing.password,
      active: editing.active,
      projectIds: roleNeedsProjectAllocation(editing.role) ? editing.projectIds ?? [] : editing.projectIds
    });
    setToast(err ?? `${editing.name} updated`);
    if (!err) setEditing(null);
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Team by role</h2>
          <p>Everyone in this workspace, grouped by what they do. Invite staff, then allocate people to the projects they may enter.</p>
        </div>
        {canManage && <button className="secondary-btn" type="button" onClick={() => openInvite("Site Supervisor")}><Mail size={17} /> Invite user</button>}
      </div>

      {/* Team stats banner */}
      <div className="proj-stats-row" style={{ marginBottom: 16 }}>
        <div className="proj-stat"><strong>{totalUsers}</strong><span>Total Members</span></div>
        <div className="proj-stat"><strong>{activeUsers}</strong><span>Active Accounts</span></div>
        <div className="proj-stat"><strong>{uniqueRoles}</strong><span>Distinct Roles</span></div>
        <div className="proj-stat"><strong>{supervisorsCount}</strong><span>Supervisors</span></div>
        <div className="proj-stat"><strong>{foremenCount}</strong><span>Foremen</span></div>
      </div>

      <div className="filter-bar">
        <Field label="Search"><input className="filter-input" placeholder="Name, email, phone…" value={query} onChange={e => setQuery(e.target.value)} /></Field>
        <Field label="Role">
          <BrandSelect value={roleFilter} onChange={setRoleFilter} options={[{ value: "all", label: "All roles" }, ...roles.map(r => ({ value: r, label: r }))]} />
        </Field>
        <Field label="Status">
          <BrandSelect value={statusFilter} onChange={setStatusFilter} options={[{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "deactivated", label: "Deactivated" }]} />
        </Field>
      </div>
      <RoleDirectory
        users={directory}
        canManage={canManage}
        searching={searching}
        setToast={setToast}
        onEdit={user => setEditing({ ...user })}
        onDelete={setPendingDelete}
        onReset={user => { setResetTarget(user); setResetPass(""); }}
        onInviteRole={openInvite}
      />
      {open && (
        <Modal title="Invite user" onClose={() => setOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={invite}>Send invite</button>
          </>
        }>
          <FormGrid>
            <Field label="Full name"><input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Email"><input value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} /></Field>
            <Field label="Role">
              <BrandSelect value={draft.role} onChange={value => setDraft({ ...draft, role: value as RoleName })} options={roles.map(r => ({ value: r, label: r }))} />
            </Field>
            <Field label="Phone"><input value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} /></Field>
            <Field label="Password"><PasswordInput value={draft.password} onChange={value => setDraft({ ...draft, password: value })} autoComplete="new-password" /></Field>
          </FormGrid>
          {roleNeedsProjectAllocation(draft.role) && (
            <ProjectAssignmentFields projectIds={draft.projectIds} onChange={projectIds => setDraft({ ...draft, projectIds })} />
          )}
          <p className="hint">They can sign in from any device with the password you set.</p>
        </Modal>
      )}
      {editing && (
        <Modal title="Edit user" onClose={() => setEditing(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setEditing(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={saveUser}>Save</button>
          </>
        }>
          <FormGrid>
            <Field label="Full name"><input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} /></Field>
            <Field label="Email"><input value={editing.email} onChange={e => setEditing({ ...editing, email: e.target.value })} /></Field>
            <Field label="Role">
              <BrandSelect value={editing.role} onChange={value => setEditing({ ...editing, role: value as RoleName, title: value })} options={roles.map(r => ({ value: r, label: r }))} />
            </Field>
            <Field label="Phone"><input value={editing.phone} onChange={e => setEditing({ ...editing, phone: e.target.value })} /></Field>
            <Field label="New Password (optional)"><PasswordInput value={editing.password ?? ""} onChange={value => setEditing({ ...editing, password: value })} autoComplete="new-password" /></Field>
          </FormGrid>
          {roleNeedsProjectAllocation(editing.role) && (
            <ProjectAssignmentFields
              projectIds={editing.projectIds ?? []}
              onChange={projectIds => setEditing({ ...editing, projectIds })}
            />
          )}
        </Modal>
      )}
      {resetTarget && (
        <Modal title={`Reset password for ${resetTarget.name}`} onClose={() => setResetTarget(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setResetTarget(null)}>Cancel</button>
            <button className="secondary-btn" type="button" onClick={async () => {
              const res = await store.forgotPassword(resetTarget.email);
              if (res.ok) {
                setToast(res.message);
                setResetTarget(null);
              } else {
                setToast(res.message);
              }
            }}>Generate Reset Link</button>
            <button className="primary-btn" type="button" onClick={async () => {
              if (resetPass.length < 8) {
                setToast("Password must be at least 8 characters");
                return;
              }
              const err = await store.resetPassword(resetTarget.email, resetPass);
              setToast(err ?? `Password updated for ${resetTarget.name}`);
              if (!err) setResetTarget(null);
            }}>Set New Password</button>
          </>
        }>
          <p>You can either set a new password directly or generate a self-service reset link for <strong>{resetTarget.email}</strong>.</p>
          <Field label="New Password">
            <PasswordInput value={resetPass} onChange={setResetPass} placeholder="At least 8 characters…" />
          </Field>
        </Modal>
      )}
      {pendingDelete && (
        <Modal title="Delete user" onClose={() => setPendingDelete(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setPendingDelete(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={async () => {
              const err = await store.removeUser(pendingDelete.id);
              setToast(err ?? `${pendingDelete.name} removed`);
              if (!err) setPendingDelete(null);
            }}>Delete</button>
          </>
        }>
          <p>Remove {pendingDelete.name} from this workspace? They will no longer be able to sign in.</p>
        </Modal>
      )}
    </section>
  );
}

export function ApprovalsView({ setToast, openJournal }: { setToast: (msg: string) => void; openJournal: () => void }) {
  const store = useStore();
  const canApprove = canApproveRole(store.user?.role ?? "Worker");
  const [returning, setReturning] = useState<string | null>(null);
  const [comments, setComments] = useState("");
  const queue = store.state.journals.filter(j => j.projectId === store.project.id && ["Submitted", "Returned", "Amended"].includes(j.status));

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Approval queue</h2>
          <p>{queue.length} journals need review on {store.project.name}. You cannot approve a journal you prepared unless you are Organization Admin.</p>
        </div>
      </div>
      <DataTable
        headers={["Journal", "Date", "Site", "Author", "Status", ""]}
        rows={queue.map(j => [
          j.number,
          formatDate(j.date),
          store.state.sites.find(s => s.id === j.siteId)?.name ?? "—",
          j.preparedBy,
          <StatusBadge status={j.status} />,
          <div className="row-actions" key={j.id}>
            <IconBtn label={`Review ${j.number}`} onClick={async () => { store.setJournal(j.id); openJournal(); setToast(`Opened ${j.number}`); }}><Eye size={16} /></IconBtn>
            {canApprove && (j.status === "Submitted" || j.status === "Amended") && (
              <IconBtn label={`Approve ${j.number}`} tone="success" onClick={async () => {
                const err = await store.approveJournal(j.id);
                setToast(err ?? `${j.number} approved`);
              }}><CheckCircle2 size={16} /></IconBtn>
            )}
            {canApprove && j.status === "Submitted" && (
              <IconBtn label={`Return ${j.number}`} tone="danger" onClick={async () => { setReturning(j.id); setComments(j.reviewerComments); }}><RotateCcw size={16} /></IconBtn>
            )}
          </div>
        ])}
        empty={<EmptyState title="Nothing waiting" hint="Submitted journals will appear here for engineer / manager review." />}
      />
      {returning && (
        <Modal title="Return journal" onClose={() => setReturning(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setReturning(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={async () => {
              const err = await store.returnJournal(comments, returning);
              setToast(err ?? "Journal returned for correction");
              if (!err) { setReturning(null); setComments(""); }
            }}>Return</button>
          </>
        }>
          <Field label="Reviewer comments">
            <textarea rows={4} value={comments} onChange={e => setComments(e.target.value)} placeholder="What must the site team correct?" />
          </Field>
        </Modal>
      )}
    </section>
  );
}

export function ReportsView({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const platform = isSuperAdmin(store.user?.role ?? "Worker");
  const pid = store.project.id;
  const state = store.state;
  const [projectFilter, setProjectFilter] = useState(platform ? "all" : pid);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const stats = useMemo(() => {
    const projectOk = (projectId: string) => {
      if (!platform) return projectId === pid;
      return projectFilter === "all" || projectId === projectFilter;
    };
    const journals = state.journals.filter(j => projectOk(j.projectId) && inDateRange(j.date, from, to));
    const journalIds = new Set(journals.map(j => j.id));
    const dated = (journalId: string) => journalIds.has(journalId);
    const issues = state.issues.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const safety = state.safety.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const quality = state.quality.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const labor = state.labor.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const journalOrder = ["Draft", "Submitted", "Returned", "Amended", "Approved", "Locked", "Voided"];
    const statusColor: Record<string, string> = {
      Draft: "#5b7c8a", Submitted: "#236094", Returned: "#c65a21", Amended: "#a97911",
      Approved: "#19704f", Locked: "#132225", Voided: "#b93232",
      Active: "#19766f", "On hold": "#a97911", Completed: "#132225",
      Low: "#19766f", Medium: "#f3b04d", High: "#c65a21", Critical: "#b93232",
      Pass: "#19766f", Conditional: "#f3b04d", Fail: "#b93232"
    };
    const paint = (rows: ChartSlice[]) => rows.map(row => ({ ...row, color: statusColor[row.label] ?? row.color }));
    return {
      journals,
      issues,
      safety,
      quality,
      labor,
      users: tally(state.users, u => u.role),
      accounts: [
        { label: "Active", value: state.users.filter(u => u.active).length, color: "#19766f" },
        { label: "Deactivated", value: state.users.filter(u => !u.active).length, color: "#b93232" }
      ],
      projects: paint(tally(state.projects, p => p.status)),
      journalBars: paint(journalOrder.map(label => ({ label, value: journals.filter(j => j.status === label).length }))),
      issueBars: tally(issues, i => i.category).slice(0, 8),
      lostHours: sumBy(issues, i => i.category, i => i.lostHours).slice(0, 8),
      safetyPie: paint(tally(safety, s => s.risk)),
      qualityPie: paint(tally(quality, q => q.result)),
      laborBars: sumBy(labor, l => l.trade || l.company || "Unspecified", l => l.workers).slice(0, 8)
    };
  }, [platform, pid, state, projectFilter, from, to]);

  const reports: Array<[string, string, () => void]> = [
    ...(!platform ? [["Daily site journal", "Print the current journal as a PDF-ready report", () => window.print()] as [string, string, () => void]] : []),
    ["Users directory", "CSV of accounts, roles and status", () => {
      downloadText("users.csv", toCsv(
        ["Name", "Email", "Role", "Phone", "Status"],
        state.users.map(u => [u.name, u.email, u.role, u.phone, u.active ? "Active" : "Deactivated"])
      ));
    }],
    ["Labor report", "CSV of workforce hours", () => {
      downloadText(`labor.csv`, toCsv(
        ["Date", "Trade", "Company", "Workers", "Hours", "OT", "Area"],
        stats.labor.map(r => {
          const j = state.journals.find(x => x.id === r.journalId);
          return [j?.date ?? "", r.trade, r.company, r.workers, r.hours, r.overtime, r.workArea];
        })
      ));
    }],
    ["Equipment utilization", "CSV of plant hours and downtime", () => {
      const rows = platform ? state.equipment : state.equipment.filter(r => r.projectId === pid);
      downloadText(`equipment.csv`, toCsv(
        ["Equipment", "Asset", "Status", "Operating", "Idle", "Downtime", "Reason"],
        rows.map(r => [r.name, r.assetId, r.status, r.operatingHours, r.idleHours, r.downtime, r.downtimeReason])
      ));
    }],
    ["Material deliveries", "CSV of receipts, rejections and usage", () => {
      const rows = platform ? state.materials : state.materials.filter(r => r.projectId === pid);
      downloadText(`materials.csv`, toCsv(
        ["Material", "DN", "Supplier", "Delivered", "Accepted", "Rejected", "Used"],
        rows.map(r => [r.name, r.deliveryNote, r.supplier, r.qtyDelivered, r.qtyAccepted, r.qtyRejected, r.qtyUsed])
      ));
    }],
    ["Safety register", "CSV of toolbox talks, observations and incidents", () => {
      downloadText(`safety.csv`, toCsv(
        ["Type", "Title", "Risk", "Location", "Status", "Owner"],
        stats.safety.map(r => [r.type, r.title, r.risk, r.location, r.status, r.owner])
      ));
    }],
    ["Quality / NCR", "CSV of inspections and defects", () => {
      downloadText(`quality.csv`, toCsv(
        ["Type", "Ref", "Result", "Inspector", "NCR", "Status"],
        stats.quality.map(r => [r.type, r.reference, r.result, r.inspector, r.ncr, r.status])
      ));
    }],
    ["Issue & delay register", "CSV of delays and actions", () => {
      downloadText(`issues.csv`, toCsv(
        ["No.", "Title", "Category", "Lost hours", "Owner", "Status"],
        stats.issues.map(r => [r.number, r.title, r.category, r.lostHours, r.owner, r.status])
      ));
    }],
    ["Journals", "CSV of journal workflow status", () => {
      downloadText(`journals.csv`, toCsv(
        ["Number", "Date", "Status", "Prepared by", "Approved by"],
        stats.journals.map(j => [j.number, j.date, j.status, j.preparedBy, j.approvedBy || "—"])
      ));
    }],
    ["Audit trail", "CSV of immutable activity history", () => {
      downloadText(`audit.csv`, toCsv(
        ["When", "Actor", "Action", "Entity", "Detail"],
        state.auditLogs.map(r => [r.at, r.actor, r.action, r.entity, r.detail])
      ));
    }]
  ];

  const openIssues = stats.issues.filter(i => i.status === "Open" || i.status === "Overdue" || i.status === "In progress").length;
  const pending = stats.journals.filter(j => j.status === "Submitted" || j.status === "Amended").length;

  return (
    <section className="stack-panels">
      <div className="metric-grid">
        <article className="metric good">
          <span>{platform ? "Workspace users" : "Project journals"}</span>
          <strong>{platform ? state.users.length : stats.journals.length}</strong>
        </article>
        <article className="metric">
          <span>Projects</span>
          <strong>{state.projects.length}</strong>
        </article>
        <article className={`metric ${pending ? "warn" : "good"}`}>
          <span>Journals in review</span>
          <strong>{pending}</strong>
        </article>
        <article className={`metric ${openIssues ? "danger" : "good"}`}>
          <span>Open issues</span>
          <strong>{openIssues}</strong>
        </article>
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Statistics</h2>
            <p>{platform ? "Workspace-wide charts. Filter by project and journal date." : `Live charts for ${store.project.name}.`}</p>
          </div>
        </div>
        <div className="filter-bar">
          {platform && (
            <Field label="Project">
              <BrandSelect
                value={projectFilter}
                onChange={setProjectFilter}
                options={[{ value: "all", label: "All projects" }, ...state.projects.map(p => ({ value: p.id, label: p.name }))]}
              />
            </Field>
          )}
          <Field label="From"><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field>
          <Field label="To"><input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field>
        </div>
        <div className="chart-grid">
          <PieChart title="Accounts" slices={stats.accounts} />
          <PieChart title="Projects by status" slices={stats.projects} />
          <BarChart title="Users by role" slices={stats.users} horizontal />
          <BarChart title="Journals by status" slices={stats.journalBars} />
          <PieChart title="HSE risk mix" slices={stats.safetyPie} />
          <PieChart title="Quality results" slices={stats.qualityPie} />
          <BarChart title="Issues by category" slices={stats.issueBars} horizontal />
          <BarChart title="Lost hours by delay cause" slices={stats.lostHours} horizontal />
        </div>
        <div className="chart-grid single-chart">
          <BarChart title="Crew on site by trade" slices={stats.laborBars} horizontal />
        </div>
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Exports</h2>
            <p>Download CSV {platform ? "for the whole workspace" : `for ${store.project.name}`}.</p>
          </div>
        </div>
        <div className="report-grid">
          {reports.map(([name, hint, run]) => (
            <article className="report-card" key={name}>
              <div>
                <strong>{name}</strong>
                <p>{hint}</p>
              </div>
              <button className="secondary-btn" type="button" onClick={async () => { run(); setToast(`${name} exported`); }}><FileDown size={16} /> Export</button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function tally<T>(items: T[], key: (item: T) => string): ChartSlice[] {
  const map = new Map<string, number>();
  for (const item of items) {
    const label = key(item) || "Unspecified";
    map.set(label, (map.get(label) ?? 0) + 1);
  }
  return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

function sumBy<T>(items: T[], key: (item: T) => string, amount: (item: T) => number): ChartSlice[] {
  const map = new Map<string, number>();
  for (const item of items) {
    const label = key(item) || "Unspecified";
    map.set(label, (map.get(label) ?? 0) + amount(item));
  }
  return [...map.entries()].map(([label, value]) => ({ label, value: Math.round(value * 10) / 10 })).sort((a, b) => b.value - a.value);
}

export function SettingsView({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const s = store.state.settings;
  return (
    <section className="grid-two">
      <div className="panel">
        <div className="panel-head"><h2>Journal policy</h2></div>
        <FormGrid>
          <Field label="Journal deadline">
            <input type="time" value={s.journalDeadline} onChange={e => store.updateSettings({ journalDeadline: e.target.value })} />
          </Field>
          <Field label="Approval policy">
            <BrandSelect value={s.approvalPolicy} onChange={value => store.updateSettings({ approvalPolicy: value as typeof s.approvalPolicy })} options={[{ value: "single", label: "Single reviewer" }, { value: "two-level", label: "Two-level review" }]} />
          </Field>
          <Field label="Theme">
            <BrandSelect value={s.theme} onChange={value => store.updateSettings({ theme: value as typeof s.theme })} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
          </Field>
          <Field label="Language">
            <BrandSelect value={s.language} onChange={value => store.updateSettings({ language: value })} options={[{ value: "en", label: "English" }, { value: "fr", label: "Français" }, { value: "rw", label: "Kinyarwanda" }]} />
          </Field>
        </FormGrid>
        <label className="check-row"><input type="checkbox" checked={s.requireWeather} onChange={e => store.updateSettings({ requireWeather: e.target.checked })} /> Require weather before submit</label>
        <label className="check-row"><input type="checkbox" checked={s.requireActivity} onChange={e => store.updateSettings({ requireActivity: e.target.checked })} /> Require at least one activity</label>
        <label className="check-row"><input type="checkbox" checked={s.requirePhotos} onChange={e => store.updateSettings({ requirePhotos: e.target.checked })} /> Require evidence photo</label>
        <label className="check-row"><input type="checkbox" checked={s.notifyJournal} onChange={e => store.updateSettings({ notifyJournal: e.target.checked })} /> Notify on journal workflow</label>
        <label className="check-row"><input type="checkbox" checked={s.notifySafety} onChange={e => store.updateSettings({ notifySafety: e.target.checked })} /> Notify on high-risk HSE</label>
        <label className="check-row"><input type="checkbox" checked={s.notifyApprovals} onChange={e => store.updateSettings({ notifyApprovals: e.target.checked })} /> Notify on approvals</label>
        <p className="subhead">Working days</p>
        <div className="day-pills">
          {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(day => (
            <label key={day} className={`day-pill ${s.workingDays.includes(day) ? "on" : ""}`}>
              <input type="checkbox" checked={s.workingDays.includes(day)} onChange={() => {
                const next = s.workingDays.includes(day) ? s.workingDays.filter(d => d !== day) : [...s.workingDays, day];
                store.updateSettings({ workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].filter(d => next.includes(d)) });
              }} />
              {day.slice(0, 3)}
            </label>
          ))}
        </div>
      </div>
      <div className="panel">
        <div className="panel-head"><h2>Workspace</h2></div>
        <Field label="Organization"><input value={store.state.organization.name} onChange={e => store.updateOrganization({ name: e.target.value })} /></Field>
        <Field label="Location"><input value={store.state.organization.location} onChange={e => store.updateOrganization({ location: e.target.value })} /></Field>
        <p className="hint">Records are stored on the server and shared across every device. Reset restores the Kigali demo project without signing you out.</p>
        <div className="toolbar">
          <button className="secondary-btn" type="button" onClick={async () => { const err = await store.resetDemo(); setToast(err ?? "Demo data restored"); }}>Reset demo data</button>
        </div>
      </div>
    </section>
  );
}

export function AuditView() {
  return <AuditLogPanel title="Audit trail" hint="Immutable history of logins, account changes, journals, projects and exports." />;
}

export function AuditLogPanel({ title, hint }: { title: string; hint: string }) {
  const store = useStore();
  const [q, setQ] = useState("");
  const [action, setAction] = useState("all");
  const [entity, setEntity] = useState("all");
  const [actor, setActor] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const logs = store.state.auditLogs;
  const actions = useMemo(() => ["all", ...Array.from(new Set(logs.map(a => a.action)))], [logs]);
  const entities = useMemo(() => ["all", ...Array.from(new Set(logs.map(a => a.entity)))], [logs]);
  const actors = useMemo(() => ["all", ...Array.from(new Set(logs.map(a => a.actor)))], [logs]);
  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return logs.filter(a => {
      if (action !== "all" && a.action !== action) return false;
      if (entity !== "all" && a.entity !== entity) return false;
      if (actor !== "all" && a.actor !== actor) return false;
      if (!inDateRange(a.at, from, to)) return false;
      if (!query) return true;
      return `${a.actor} ${a.action} ${a.entity} ${a.detail}`.toLowerCase().includes(query);
    });
  }, [logs, q, action, entity, actor, from, to]);

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          <p>{hint} Showing {rows.length} of {logs.length} events.</p>
        </div>
        <button className="secondary-btn" type="button" onClick={async () => {
          downloadText("activity-log.csv", toCsv(
            ["When", "Actor", "Action", "Entity", "Detail"],
            rows.map(a => [a.at, a.actor, a.action, a.entity, a.detail])
          ));
        }}><FileDown size={16} /> Export log</button>
      </div>
      <div className="filter-bar">
        <Field label="Search"><input className="filter-input" placeholder="Actor, action, detail…" value={q} onChange={e => setQ(e.target.value)} /></Field>
        <Field label="Action">
          <BrandSelect value={action} onChange={setAction} options={actions.map(item => ({ value: item, label: item === "all" ? "All actions" : item }))} />
        </Field>
        <Field label="Entity">
          <BrandSelect value={entity} onChange={setEntity} options={entities.map(item => ({ value: item, label: item === "all" ? "All entities" : item }))} />
        </Field>
        <Field label="Actor">
          <BrandSelect value={actor} onChange={setActor} options={actors.map(item => ({ value: item, label: item === "all" ? "All actors" : item }))} />
        </Field>
        <Field label="From"><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field>
        <Field label="To"><input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field>
      </div>
      <DataTable
        headers={["When", "Actor", "Action", "Entity", "Detail"]}
        rows={rows.map(a => [formatWhen(a.at), a.actor, a.action, a.entity, a.detail])}
        empty={<EmptyState title="No matching activity" hint="Try clearing filters or wait for workspace actions to appear here." />}
      />
    </section>
  );
}

export function EvidenceView({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const photos = store.state.photos.filter(p => p.projectId === store.project.id);
  const writable = canEditRole(store.user?.role ?? "Worker");
  const draftReady = journalEditable(store.journal.status);
  const canCapture = writable && (draftReady || true);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length || !writable) return;
    const target = journalEditable(store.journal.status) ? store.journal : await store.ensureTodayJournal();
    for (const file of Array.from(files)) {
      try {
        const dataUrl = await compressImage(file);
        const err = await store.addRecord("photos", {
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          projectId: store.project.id,
          siteId: store.site.id,
          journalId: target.id,
          caption: file.name.replace(/\.[^.]+$/, ""),
          category: "Progress",
          takenBy: store.user?.name ?? "Site user",
          takenAt: new Date().toISOString(),
          location: store.site.name,
          dataUrl
        });
        if (err) setToast(err);
      } catch {
        setToast("Could not attach that photo");
      }
    }
    setToast("Evidence attached to today's journal");
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Evidence vault</h2>
          <p>{photos.length} photos across {store.project.name}. Capture more from here or the daily journal.</p>
        </div>
        {canCapture && (
          <label className="secondary-btn">
            <Camera size={16} /> Capture / upload
            <input type="file" accept="image/*" capture="environment" multiple hidden onChange={e => void onFiles(e.target.files)} />
          </label>
        )}
      </div>
      <CrudPanel kind="photos" title="Photo library" records={photos} locked={false} addLabel="Add metadata record" />
      <div className="photo-grid" style={{ marginTop: 16 }}>
        {photos.map(photo => {
          const parent = store.state.journals.find(j => j.id === photo.journalId);
          const frozen = parent ? !journalEditable(parent.status) : true;
          return (
            <figure key={photo.id}>
              {photo.url || photo.dataUrl ? <img className="photo-img" src={photo.url || photo.dataUrl} alt={photo.caption} /> : <div className={`photo ${photo.category.toLowerCase().split(" ")[0]}`} />}
              <figcaption>
                <div className="fig-head">
                  <strong>{photo.caption}</strong>
                  {writable && !frozen && (
                    <IconBtn label={`Delete ${photo.caption}`} tone="danger" onClick={async () => {
                      const err = await store.removeRecord("photos", photo.id);
                      setToast(err ?? "Photo removed");
                    }}><Trash2 size={16} /></IconBtn>
                  )}
                </div>
                <span>{photo.category} · {photo.takenBy}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      {!photos.length && <EmptyState title="Vault is empty" hint="Upload from here or Daily Journal → Evidence." />}
    </section>
  );
}

export function ResourcesView() {
  const store = useStore();
  return (
    <div className="stack-panels">
      <section className="panel">
        <CrudPanel kind="labor" title="Labor" records={store.state.labor.filter(r => r.projectId === store.project.id)} locked={false} addLabel="Add crew" />
      </section>
      <section className="panel">
        <CrudPanel kind="equipment" title="Equipment" records={store.state.equipment.filter(r => r.projectId === store.project.id)} locked={false} addLabel="Add equipment" />
      </section>
    </div>
  );
}

