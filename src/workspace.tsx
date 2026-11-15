import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowRight, BarChart3, Building2, CalendarDays, Camera, CheckCircle2, ClipboardCheck,
  Eye, FileDown, FileText, HardHat, History, KeyRound, LayoutDashboard, ListChecks, LockKeyhole, Mail,
  MapPinned, PackageCheck, Pencil, Plus, RotateCcw, ShieldCheck, Trash2, TrendingUp, UserCheck, UserCog,
  UserPlus, UserX, UsersRound
} from "lucide-react";
import type { Project, RoleName, Site, User } from "./types";
import { canApproveRole, canAssignRole, canEditRole, canManageProjects, canManageTeam, assignableRoles, compressImage, downloadText, downloadXlsx, formatDate, formatWhen, isAssignedToProject, isSuperAdmin, journalEditable, projectAssignmentLabel, roleCatalog, roleNeedsProjectAllocation, toCsv, uid, useStore } from "./store";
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

  const metrics = getMetrics();
  const totalLostHours = openIssues.reduce((s, i) => s + i.lostHours, 0);
  const todaySafety  = state.safety.filter(s => s.journalId === journal.id);
  const todayQuality = state.quality.filter(s => s.journalId === journal.id);
  const todayMaterials = state.materials.filter(m => m.journalId === journal.id);
  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <section className="dash-wrapper">

      {/* ── Header: greeting + project context ───────────────────── */}
      <div className="dash-header">
        <div className="dash-header-left">
          <p className="dash-greeting">{greeting}, {store.user?.name.split(" ")[0]}</p>
          <h2 className="dash-project-name">{project.name}</h2>
          <div className="dash-context-pills">
            <span className="dash-pill accent"><Building2 size={11} /> {store.site.name}</span>
            <span className="dash-pill">{project.client}</span>
            <span className="dash-pill">{journal.shift} shift</span>
            <span className="dash-pill">{journal.weather.afternoon || "Fine weather"}</span>
            <span className={`dash-pill ${journal.status === "Approved" ? "pill-good" : journal.status === "Draft" ? "pill-warn" : "pill-info"}`}>
              Journal: {journal.status}
            </span>
          </div>
        </div>
        <div className="dash-header-right">
          <div className="dash-date-box">
            <span className="dash-date-day">{new Date().toLocaleDateString("en-GB", { weekday: "long" })}</span>
            <strong className="dash-date-num">{new Date().getDate()}</strong>
            <span className="dash-date-month">{new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
          </div>
        </div>
      </div>

      {/* ── KPI Metric Cards ──────────────────────────────────────── */}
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

      {/* ── Main 3-col grid ───────────────────────────────────────── */}
      <div className="dash-main-grid">

        {/* ── Col 1 + 2: Today's journal strip ─── */}
        <section className="panel dash-today">
          <div className="panel-head">
            <div>
              <h2>Today's journal</h2>
              <p>{formatDate(journal.date)} · {journal.shift} shift</p>
            </div>
            <div className="dash-today-actions">
              <StatusBadge status={journal.status} />
              {onNavigate && (
                <button className="primary-btn compact-btn" type="button" onClick={() => onNavigate("journal")}>
                  Open journal
                </button>
              )}
            </div>
          </div>

          {/* Summary row */}
          {journal.summary ? (
            <p className="dash-summary-text">{journal.summary}</p>
          ) : (
            <p className="dash-summary-empty">No summary yet — open the journal to record today's work.</p>
          )}

          {/* 4 stat tiles */}
          <div className="dash-stat-tiles">
            <div className="dash-stat-tile">
              <HardHat size={18} className="tile-icon" />
              <strong>{laborToday}</strong>
              <span>Workers on site</span>
            </div>
            <div className="dash-stat-tile">
              <CalendarDays size={18} className="tile-icon" />
              <strong>{todayActs.length}</strong>
              <span>Activities logged</span>
            </div>
            <div className="dash-stat-tile">
              <Camera size={18} className="tile-icon" />
              <strong>{photosToday}</strong>
              <span>Photos captured</span>
            </div>
            <div className="dash-stat-tile">
              <TrendingUp size={18} className="tile-icon" />
              <strong>{progress}%</strong>
              <span>Planned qty done</span>
            </div>
          </div>

          {/* Today's records feed */}
          {(todaySafety.length > 0 || todayQuality.length > 0 || todayMaterials.length > 0 || openIssues.length > 0) && (
            <div className="dash-feed">
              {todaySafety.slice(0, 2).map(s => (
                <div className="dash-feed-row" key={s.id}>
                  <span className={`feed-tag feed-${s.risk === "High" || s.risk === "Critical" ? "danger" : "warn"}`}>
                    <ShieldCheck size={11} /> HSE
                  </span>
                  <span className="feed-text">{s.title}</span>
                  <span className="feed-meta">{s.risk}</span>
                </div>
              ))}
              {todayQuality.slice(0, 2).map(q => (
                <div className="dash-feed-row" key={q.id}>
                  <span className={`feed-tag feed-${q.result === "Pass" ? "good" : "danger"}`}>
                    <CheckCircle2 size={11} /> QA
                  </span>
                  <span className="feed-text">{q.type || q.reference}</span>
                  <span className="feed-meta">{q.result}</span>
                </div>
              ))}
              {todayMaterials.slice(0, 2).map(m => (
                <div className="dash-feed-row" key={m.id}>
                  <span className="feed-tag feed-info">
                    <PackageCheck size={11} /> Delivery
                  </span>
                  <span className="feed-text">{m.name}</span>
                  <span className="feed-meta">{m.qtyDelivered} {m.unit}</span>
                </div>
              ))}
              {openIssues.slice(0, 2).map(i => (
                <div className="dash-feed-row" key={i.id}>
                  <span className="feed-tag feed-danger">
                    <AlertTriangle size={11} /> Issue
                  </span>
                  <span className="feed-text">{i.title}</span>
                  <span className="feed-meta">{i.lostHours}h lost</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── Col 3: Sidebar panels ─────────────── */}
        <div className="dash-sidebar">

          {/* Project progress */}
          <section className="panel dash-progress-panel">
            <div className="panel-head">
              <h2>Project progress</h2>
              <strong className="dash-pct">{project.progress}%</strong>
            </div>
            <div className="dash-progress-bar-wrap">
              <div className="dash-progress-track">
                <div className="dash-progress-fill" style={{ width: `${project.progress}%` }} />
              </div>
            </div>
            <div className="dash-progress-meta">
              <span>{project.startDate || "—"}</span>
              <span>{project.endDate || "Ongoing"}</span>
            </div>
          </section>

          {/* Quick actions */}
          {onNavigate && (
            <section className="panel dash-actions-panel">
              <p className="dash-actions-label">Quick actions</p>
              <div className="dash-actions-grid">
                {null}
              </div>
            </section>
          )}

          {/* Workspace signals */}
          <section className="panel dash-signals-panel">
            <p className="dash-actions-label">Workspace at a glance</p>
            <div className="dash-signals-list">
              <button type="button" className="dash-signal-row" onClick={() => onNavigate?.("approvals")}>
                <span className={`signal-dot ${pendingApprovals > 0 ? "dot-warn" : "dot-good"}`} />
                <span className="signal-label">Journals in review</span>
                <strong className="signal-val">{pendingApprovals}</strong>
              </button>
              <button type="button" className="dash-signal-row" onClick={() => onNavigate?.("issues")}>
                <span className={`signal-dot ${openIssues.length > 0 ? "dot-danger" : "dot-good"}`} />
                <span className="signal-label">Open issues & delays</span>
                <strong className="signal-val">{openIssues.length}</strong>
              </button>
              <button type="button" className="dash-signal-row" onClick={() => onNavigate?.("quality")}>
                <span className={`signal-dot ${ncrs.length > 0 ? "dot-danger" : "dot-good"}`} />
                <span className="signal-label">Open NCRs</span>
                <strong className="signal-val">{ncrs.length}</strong>
              </button>
              <button type="button" className="dash-signal-row" onClick={() => onNavigate?.("instructions")}>
                <span className={`signal-dot ${openRFIs.length > 0 ? "dot-warn" : "dot-good"}`} />
                <span className="signal-label">Open RFIs</span>
                <strong className="signal-val">{openRFIs.length}</strong>
              </button>
              <button type="button" className="dash-signal-row" onClick={() => onNavigate?.("issues")}>
                <span className="signal-dot dot-info" />
                <span className="signal-label">Total lost hours</span>
                <strong className="signal-val">{totalLostHours}h</strong>
              </button>
              <button type="button" className="dash-signal-row" onClick={() => onNavigate?.("team")}>
                <span className="signal-dot dot-good" />
                <span className="signal-label">Active team members</span>
                <strong className="signal-val">{state.users.filter(u => u.active).length}</strong>
              </button>
            </div>
          </section>

        </div>
      </div>

      {/* ── Quick actions rendered properly ──────────────────────── */}
      {onNavigate && (
        <div className="panel dash-quick-panel">
          <p className="dash-actions-label">Quick actions</p>
          <div className="dash-quick-buttons">
            {(() => {
              const actions: Array<{ view: string; label: string; icon: any; badge?: number }> = [];
              if (role === "Project Manager" || role === "Organization Admin") {
                actions.push(
                  { view: "approvals", label: "Approvals", icon: LockKeyhole, badge: pendingApprovals },
                  { view: "issues", label: "Issues & Delays", icon: AlertTriangle, badge: openIssues.length },
                  { view: "instructions", label: "RFIs", icon: FileText, badge: openRFIs.length },
                  { view: "reports", label: "Reports", icon: BarChart3 },
                  { view: "projects", label: "Projects", icon: Building2 },
                  { view: "team", label: "Team", icon: UsersRound }
                );
              } else if (role === "Site Engineer") {
                actions.push(
                  { view: "approvals", label: "Approvals", icon: LockKeyhole, badge: pendingApprovals },
                  { view: "quality", label: "Quality", icon: CheckCircle2, badge: ncrs.length },
                  { view: "instructions", label: "RFIs", icon: FileText, badge: openRFIs.length },
                  { view: "activities", label: "Activities", icon: CalendarDays },
                  { view: "materials", label: "Materials", icon: PackageCheck }
                );
              } else if (role === "Site Supervisor") {
                actions.push(
                  { view: "journal", label: "Journal", icon: ClipboardCheck },
                  { view: "activities", label: "Activities", icon: CalendarDays },
                  { view: "resources", label: "Labor & Plant", icon: HardHat },
                  { view: "safety", label: "Safety", icon: ShieldCheck, badge: highRisk.length },
                  { view: "evidence", label: "Evidence", icon: Camera }
                );
              } else if (role === "HSE Officer") {
                actions.push(
                  { view: "safety", label: "Safety Register", icon: ShieldCheck, badge: highRisk.length },
                  { view: "visitors", label: "Visitors", icon: MapPinned },
                  { view: "issues", label: "Safety Delays", icon: AlertTriangle },
                  { view: "evidence", label: "Photos", icon: Camera },
                  { view: "reports", label: "HSE Reports", icon: BarChart3 }
                );
              } else if (role === "Quality Engineer") {
                actions.push(
                  { view: "quality", label: "Quality", icon: CheckCircle2, badge: ncrs.length },
                  { view: "materials", label: "Material QC", icon: PackageCheck },
                  { view: "issues", label: "NCR Issues", icon: AlertTriangle },
                  { view: "evidence", label: "Photos", icon: Camera },
                  { view: "reports", label: "QA Reports", icon: BarChart3 }
                );
              } else if (role === "Project Owner / Client") {
                actions.push(
                  { view: "approvals", label: "Approvals", icon: LockKeyhole, badge: pendingApprovals },
                  { view: "projects", label: "Projects", icon: Building2 },
                  { view: "reports", label: "Reports", icon: BarChart3 },
                  { view: "history", label: "Journal Diary", icon: History },
                  { view: "evidence", label: "Evidence", icon: Camera }
                );
              } else {
                actions.push(
                  { view: "journal", label: "Journal", icon: ClipboardCheck },
                  { view: "activities", label: "Activities", icon: CalendarDays },
                  { view: "safety", label: "Safety", icon: ShieldCheck },
                  { view: "reports", label: "Reports", icon: BarChart3 }
                );
              }
              return actions.map(act => {
                const Icon = act.icon;
                return (
                  <button key={act.view} type="button" className="dash-quick-btn" onClick={() => onNavigate(act.view)}>
                    <Icon size={15} />
                    <span>{act.label}</span>
                    {typeof act.badge === "number" && act.badge > 0 && (
                      <i className="dash-quick-badge">{act.badge}</i>
                    )}
                  </button>
                );
              });
            })()}
          </div>
        </div>
      )}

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
  const [mobileTab, setMobileTab] = useState<'list' | 'detail' | 'sites'>('list');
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

      {/* ── Mobile tab switcher ─────────────────────────── */}
      <div className="projects-mobile-tabs">
        <button className={`projects-mobile-tab${mobileTab === 'list' ? ' active' : ''}`} onClick={() => setMobileTab('list')}>Projects</button>
        <button className={`projects-mobile-tab${mobileTab === 'detail' ? ' active' : ''}`} onClick={() => setMobileTab('detail')}>Detail</button>
        <button className={`projects-mobile-tab${mobileTab === 'sites' ? ' active' : ''}`} onClick={() => setMobileTab('sites')}>Sites</button>
      </div>

      {/* ── Left: Project list ─────────────────────────── */}
      <aside className="projects-aside" data-mobile-tab="list" style={mobileTab !== 'list' ? { display: 'none' } : undefined}>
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
      <div className="projects-detail panel" data-mobile-tab="detail" style={mobileTab !== 'detail' ? { display: 'none' } : undefined}>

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
      <aside className="projects-sites panel" data-mobile-tab="sites" style={mobileTab !== 'sites' ? { display: 'none' } : undefined}>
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
        headers={["Journal", "Date", "Site", "Author", "Status", "Stage", ""]}
        rows={queue.map(j => {
          const stageLabel =
            !j.reviewStage || j.reviewStage === 'none' || j.reviewStage === 'manager' ? 'Awaiting Manager'
            : j.reviewStage === 'engineer' ? 'Awaiting Engineer'
            : j.reviewStage === 'final' ? 'Final Review'
            : 'Awaiting Manager';
          const stageTone =
            stageLabel === 'Awaiting Manager' ? 'warn'
            : stageLabel === 'Awaiting Engineer' ? 'info'
            : 'submitted';
          return [
            j.number,
            formatDate(j.date),
            store.state.sites.find(s => s.id === j.siteId)?.name ?? "—",
            j.preparedBy,
            <StatusBadge status={j.status} />,
            <span className={`approval-stage-badge stage-${stageTone}`} key={`stage-${j.id}`}>{stageLabel}</span>,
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
          ];
        })}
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
  const [siteFilter, setSiteFilter]       = useState("all");
  const [statusFilter, setStatusFilter]   = useState("all");
  const [shiftFilter, setShiftFilter]     = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo]     = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const statsRef = useRef<HTMLDivElement>(null);

  // Reset site filter when project changes
  const handleProjectChange = (v: string) => { setProjectFilter(v); setSiteFilter("all"); };

  const clearFilters = () => {
    setProjectFilter(platform ? "all" : pid);
    setSiteFilter("all");
    setStatusFilter("all");
    setShiftFilter("all");
    setFrom("");
    setTo("");
  };

  const hasFilters = (platform ? projectFilter !== "all" : false)
    || siteFilter !== "all" || statusFilter !== "all" || shiftFilter !== "all" || !!from || !!to;

  // Sites available for the selected project filter
  const siteOptions = state.sites.filter(s =>
    projectFilter === "all" ? true : s.projectId === projectFilter
  );

  const stats = useMemo(() => {
    const projectOk = (projectId: string) => {
      if (!platform) return projectId === pid;
      return projectFilter === "all" || projectId === projectFilter;
    };
    const siteOk   = (siteId: string)    => siteFilter   === "all" || siteId   === siteFilter;
    const journals = state.journals.filter(j =>
      projectOk(j.projectId) &&
      siteOk(j.siteId) &&
      inDateRange(j.date, from, to) &&
      (statusFilter === "all" || j.status === statusFilter) &&
      (shiftFilter  === "all" || j.shift  === shiftFilter)
    );
    const journalIds = new Set(journals.map(j => j.id));
    const dated = (journalId: string) => journalIds.has(journalId);
    const issues    = state.issues.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const safety    = state.safety.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const quality   = state.quality.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const labor     = state.labor.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const equipment = state.equipment.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const materials = state.materials.filter(r => projectOk(r.projectId) && dated(r.journalId));
    const activities= state.activities.filter(r => projectOk(r.projectId) && dated(r.journalId));

    const statusColor: Record<string, string> = {
      Draft: "#5b7c8a", Submitted: "#236094", Returned: "#c65a21", Amended: "#a97911",
      Approved: "#19704f", Locked: "#132225", Voided: "#b93232",
      Active: "#19766f", "On hold": "#a97911", Completed: "#132225",
      Low: "#19766f", Medium: "#f3b04d", High: "#c65a21", Critical: "#b93232",
      Pass: "#19766f", Conditional: "#f3b04d", Fail: "#b93232"
    };
    const paint = (rows: ChartSlice[]) => rows.map(row => ({ ...row, color: statusColor[row.label] ?? row.color }));
    const journalOrder = ["Draft","Submitted","Returned","Amended","Approved","Locked","Voided"];

    const totalWorkers    = labor.reduce((s, r) => s + r.workers, 0);
    const totalHours      = labor.reduce((s, r) => s + r.hours + r.overtime, 0);
    const totalLostHours  = issues.reduce((s, r) => s + r.lostHours, 0);
    const openIssues      = issues.filter(i => ["Open","Overdue","In progress"].includes(i.status)).length;
    const pending         = journals.filter(j => ["Submitted","Amended"].includes(j.status)).length;
    const approvedJournals= journals.filter(j => j.status === "Approved" || j.status === "Locked").length;
    const approvalRate    = journals.length ? Math.round((approvedJournals / journals.length) * 100) : 0;
    const deliveryRate    = materials.length
      ? Math.round((materials.reduce((s,r) => s + r.qtyAccepted, 0) / Math.max(1, materials.reduce((s,r) => s + r.qtyDelivered, 0))) * 100)
      : 0;
    const equipUtil       = equipment.length
      ? Math.round((equipment.reduce((s,r) => s + r.operatingHours, 0) / Math.max(1, equipment.reduce((s,r) => s + r.operatingHours + r.idleHours, 0))) * 100)
      : 0;

    return {
      journals, issues, safety, quality, labor, equipment, materials, activities,
      totalWorkers, totalHours: Math.round(totalHours), totalLostHours: Math.round(totalLostHours * 10) / 10,
      openIssues, pending, approvalRate, deliveryRate, equipUtil,
      users: tally(state.users, u => u.role),
      accounts: [
        { label: "Active",      value: state.users.filter(u => u.active).length,  color: "#19766f" },
        { label: "Deactivated", value: state.users.filter(u => !u.active).length, color: "#b93232" }
      ],
      projects:    paint(tally(state.projects, p => p.status)),
      journalBars: paint(journalOrder.map(label => ({ label, value: journals.filter(j => j.status === label).length }))),
      issueBars:   tally(issues, i => i.category).slice(0, 8),
      lostHours:   sumBy(issues, i => i.category, i => i.lostHours).slice(0, 8),
      safetyPie:   paint(tally(safety, s => s.risk)),
      qualityPie:  paint(tally(quality, q => q.result)),
      laborBars:   sumBy(labor, l => l.trade || l.company || "Unspecified", l => l.workers).slice(0, 8),
      activityBars:tally(activities, a => a.status).slice(0, 6),
      materialBars:sumBy(materials, m => m.name.slice(0,20), m => m.qtyDelivered).slice(0, 8)
    };
  }, [platform, pid, state, projectFilter, siteFilter, statusFilter, shiftFilter, from, to]);

  // ── PDF export ──────────────────────────────────────────────
  const exportPdf = async () => {
    if (!statsRef.current) return;
    setPdfBusy(true);
    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import("jspdf"),
        import("html2canvas")
      ]);
      const canvas = await html2canvas(statsRef.current, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const ratio = canvas.width / canvas.height;
      const imgW = pageW - 20;
      const imgH = imgW / ratio;
      const projectName = platform ? "All Projects" : store.project.name;
      pdf.setFontSize(14);
      pdf.text(`Site Journal — Statistics Report`, 10, 12);
      pdf.setFontSize(10);
      pdf.text(`${projectName} · Generated ${new Date().toLocaleDateString("en-GB")}`, 10, 18);
      let y = 22;
      let remaining = imgH;
      while (remaining > 0) {
        const sliceH = Math.min(remaining, pageH - y - 10);
        const sy = (imgH - remaining) / imgH * canvas.height;
        const sh = sliceH / imgH * canvas.height;
        const sliceCanvas = document.createElement("canvas");
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sh;
        const ctx = sliceCanvas.getContext("2d")!;
        ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);
        pdf.addImage(sliceCanvas.toDataURL("image/png"), "PNG", 10, y, imgW, sliceH);
        remaining -= sliceH;
        if (remaining > 0) { pdf.addPage(); y = 10; }
      }
      pdf.save(`site-journal-stats-${new Date().toISOString().slice(0,10)}.pdf`);
      setToast("PDF downloaded");
    } catch {
      setToast("PDF export failed");
    } finally {
      setPdfBusy(false);
    }
  };

  // ── Excel exports ────────────────────────────────────────────
  const xlsxReports: Array<[string, string, () => Promise<void>]> = [
    ["Full project report", "All data in one workbook", async () => {
      await downloadXlsx(`site-journal-full-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Journals":   stats.journals.map(j => ({ Number: j.number, Date: j.date, Status: j.status, "Prepared by": j.preparedBy, "Approved by": j.approvedBy || "—", Shift: j.shift })),
        "Labor":      stats.labor.map(r => { const j = state.journals.find(x => x.id === r.journalId); return { Date: j?.date ?? "", Trade: r.trade, Company: r.company, Workers: r.workers, Hours: r.hours, Overtime: r.overtime, Area: r.workArea }; }),
        "Equipment":  stats.equipment.map(r => ({ Name: r.name, Asset: r.assetId, Status: r.status, "Operating hrs": r.operatingHours, "Idle hrs": r.idleHours, "Downtime hrs": r.downtime, Reason: r.downtimeReason })),
        "Materials":  stats.materials.map(r => ({ Material: r.name, DN: r.deliveryNote, Supplier: r.supplier, Delivered: r.qtyDelivered, Accepted: r.qtyAccepted, Rejected: r.qtyRejected, Used: r.qtyUsed, Unit: r.unit })),
        "Safety":     stats.safety.map(r => ({ Type: r.type, Title: r.title, Risk: r.risk, Location: r.location, Status: r.status, Owner: r.owner, "Due date": r.dueDate })),
        "Quality":    stats.quality.map(r => ({ Type: r.type, Reference: r.reference, Result: r.result, Inspector: r.inspector, NCR: r.ncr, Status: r.status })),
        "Issues":     stats.issues.map(r => ({ "No.": r.number, Title: r.title, Category: r.category, "Lost hrs": r.lostHours, Owner: r.owner, Status: r.status, "Due date": r.dueDate })),
        "Activities": stats.activities.map(r => ({ Name: r.name, "Work package": r.workPackage, Location: r.location, Qty: r.quantity, Unit: r.unit, Planned: r.planned, Status: r.status })),
      });
    }],
    ["Journals", "Workflow status and approvals", async () => {
      await downloadXlsx(`journals-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Journals": stats.journals.map(j => ({ Number: j.number, Date: j.date, Status: j.status, "Prepared by": j.preparedBy, "Approved by": j.approvedBy || "—", Shift: j.shift, Summary: j.summary }))
      });
    }],
    ["Labor", "Workforce hours by trade", async () => {
      await downloadXlsx(`labor-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Labor": stats.labor.map(r => { const j = state.journals.find(x => x.id === r.journalId); return { Date: j?.date ?? "", Trade: r.trade, Company: r.company, Workers: r.workers, Supervisors: r.supervisors, Hours: r.hours, Overtime: r.overtime, Shift: r.shift, Area: r.workArea }; })
      });
    }],
    ["Equipment", "Plant hours and downtime", async () => {
      await downloadXlsx(`equipment-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Equipment": stats.equipment.map(r => ({ Name: r.name, Asset: r.assetId, Operator: r.operator, Status: r.status, "Operating hrs": r.operatingHours, "Idle hrs": r.idleHours, "Downtime hrs": r.downtime, Reason: r.downtimeReason, Fuel: r.fuel }))
      });
    }],
    ["Materials", "Deliveries, rejections and usage", async () => {
      await downloadXlsx(`materials-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Materials": stats.materials.map(r => ({ Material: r.name, Spec: r.specification, DN: r.deliveryNote, Supplier: r.supplier, Vehicle: r.vehicle, Delivered: r.qtyDelivered, Accepted: r.qtyAccepted, Rejected: r.qtyRejected, Unit: r.unit, "Reject reason": r.rejectReason, Used: r.qtyUsed, Remaining: r.remaining }))
      });
    }],
    ["Safety register", "Toolbox talks, observations and incidents", async () => {
      await downloadXlsx(`safety-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Safety": stats.safety.map(r => ({ Type: r.type, Title: r.title, Risk: r.risk, Location: r.location, People: r.people, Action: r.action, Owner: r.owner, "Due date": r.dueDate, Status: r.status }))
      });
    }],
    ["Quality / NCR", "Inspections and defects", async () => {
      await downloadXlsx(`quality-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Quality": stats.quality.map(r => ({ Type: r.type, Reference: r.reference, Location: r.location, Inspector: r.inspector, Result: r.result, Drawing: r.drawing, Comments: r.comments, NCR: r.ncr, Action: r.action, Status: r.status }))
      });
    }],
    ["Issues & delays", "Lost hours and actions", async () => {
      await downloadXlsx(`issues-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Issues": stats.issues.map(r => ({ "No.": r.number, Category: r.category, Title: r.title, Location: r.location, Cause: r.cause, Responsible: r.responsible, "Lost hrs": r.lostHours, Impact: r.impact, Action: r.action, Owner: r.owner, "Due date": r.dueDate, Status: r.status }))
      });
    }],
    ["Users directory", "Accounts, roles and status", async () => {
      await downloadXlsx(`users-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Users": state.users.map(u => ({ Name: u.name, Email: u.email, Role: u.role, Phone: u.phone, Status: u.active ? "Active" : "Deactivated" }))
      });
    }],
    ["Audit trail", "Immutable activity history", async () => {
      await downloadXlsx(`audit-${new Date().toISOString().slice(0,10)}.xlsx`, {
        "Audit": state.auditLogs.map(r => ({ When: r.at, Actor: r.actor, Action: r.action, Entity: r.entity, Detail: r.detail }))
      });
    }],
  ];

  const openIssues = stats.openIssues;
  const pending    = stats.pending;

  return (
    <section className="stack-panels">

      {/* ── KPI metrics ───────────────────────────────── */}
      <div className="metric-grid">
        <article className="metric good">
          <span>{platform ? "Workspace users" : "Journals"}</span>
          <strong>{platform ? state.users.length : stats.journals.length}</strong>
          <em>{platform ? `${state.users.filter(u => u.active).length} active` : `${stats.approvalRate}% approval rate`}</em>
        </article>
        <article className="metric">
          <span>Workers on site</span>
          <strong>{stats.totalWorkers.toLocaleString()}</strong>
          <em>{stats.totalHours.toLocaleString()} total hours</em>
        </article>
        <article className={`metric ${pending ? "warn" : "good"}`}>
          <span>Awaiting review</span>
          <strong>{pending}</strong>
          <em>{stats.journals.length} journals total</em>
        </article>
        <article className={`metric ${openIssues ? "danger" : "good"}`}>
          <span>Open issues</span>
          <strong>{openIssues}</strong>
          <em>{stats.totalLostHours}h lost</em>
        </article>
        <article className={`metric ${stats.deliveryRate < 90 ? "warn" : "good"}`}>
          <span>Material acceptance</span>
          <strong>{stats.deliveryRate}%</strong>
          <em>{stats.materials.length} deliveries</em>
        </article>
        <article className={`metric ${stats.equipUtil < 60 ? "warn" : "good"}`}>
          <span>Equipment utilisation</span>
          <strong>{stats.equipUtil}%</strong>
          <em>{stats.equipment.length} plant records</em>
        </article>
        <article className="metric good">
          <span>Safety records</span>
          <strong>{stats.safety.length}</strong>
          <em>{stats.safety.filter(s => s.risk === "High" || s.risk === "Critical").length} high/critical risk</em>
        </article>
        <article className="metric good">
          <span>Quality checks</span>
          <strong>{stats.quality.length}</strong>
          <em>{stats.quality.filter(q => q.result === "Pass").length} passed</em>
        </article>
      </div>

      {/* ── Charts ────────────────────────────────────── */}
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Statistics</h2>
            <p>{platform ? "Workspace-wide charts. Filter by project and date range." : `Live charts for ${store.project.name}.`}</p>
          </div>
          <button className="secondary-btn" type="button" onClick={exportPdf} disabled={pdfBusy}>
            <FileDown size={16} /> {pdfBusy ? "Generating PDF…" : "Download PDF"}
          </button>
        </div>
        <div className="filter-bar">
          {platform && (
            <Field label="Project">
              <BrandSelect
                value={projectFilter}
                onChange={handleProjectChange}
                options={[{ value: "all", label: "All projects" }, ...state.projects.map(p => ({ value: p.id, label: p.name }))]}
              />
            </Field>
          )}
          <Field label="Site">
            <BrandSelect
              value={siteFilter}
              onChange={setSiteFilter}
              options={[{ value: "all", label: "All sites" }, ...siteOptions.map(s => ({ value: s.id, label: s.name }))]}
            />
          </Field>
          <Field label="Journal status">
            <BrandSelect
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "all", label: "All statuses" },
                { value: "Draft", label: "Draft" },
                { value: "Submitted", label: "Submitted" },
                { value: "Returned", label: "Returned" },
                { value: "Amended", label: "Amended" },
                { value: "Approved", label: "Approved" },
                { value: "Locked", label: "Locked" },
                { value: "Voided", label: "Voided" }
              ]}
            />
          </Field>
          <Field label="Shift">
            <BrandSelect
              value={shiftFilter}
              onChange={setShiftFilter}
              options={[
                { value: "all", label: "All shifts" },
                { value: "Day", label: "Day" },
                { value: "Night", label: "Night" }
              ]}
            />
          </Field>
          <Field label="From"><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field>
          <Field label="To"><input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field>
          {hasFilters && (
            <Field label=" ">
              <button className="secondary-btn" type="button" onClick={clearFilters} title="Clear all filters">
                <RotateCcw size={14} /> Clear
              </button>
            </Field>
          )}
        </div>
        <div ref={statsRef}>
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
          <div className="chart-grid" style={{ marginTop: 14 }}>
            <BarChart title="Crew on site by trade" slices={stats.laborBars} horizontal />
            <BarChart title="Activity status" slices={stats.activityBars} horizontal />
          </div>
          <div className="chart-grid single-chart">
            <BarChart title="Top materials by qty delivered" slices={stats.materialBars} horizontal />
          </div>
        </div>
      </div>

      {/* ── Excel exports ─────────────────────────────── */}
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Excel &amp; CSV Exports</h2>
            <p>Download data as Excel workbooks (.xlsx). All exports respect the date filter above.</p>
          </div>
        </div>
        <div className="report-grid">
          {xlsxReports.map(([name, hint, run]) => (
            <article className="report-card" key={name}>
              <div>
                <strong>{name}</strong>
                <p>{hint}</p>
              </div>
              <button className="secondary-btn" type="button" onClick={async () => {
                try { await run(); setToast(`${name} downloaded`); }
                catch { setToast("Export failed"); }
              }}>
                <FileDown size={16} /> Excel
              </button>
            </article>
          ))}
          {/* Daily journal print-to-PDF (non-platform only) */}
          {!platform && (
            <article className="report-card">
              <div>
                <strong>Daily site journal</strong>
                <p>Print the current journal as a PDF-ready report</p>
              </div>
              <button className="secondary-btn" type="button" onClick={() => window.print()}>
                <FileText size={16} /> Print / PDF
              </button>
            </article>
          )}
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

