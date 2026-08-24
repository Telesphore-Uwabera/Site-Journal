import { useMemo, useState } from "react";
import {
  AlertTriangle, BarChart3, Building2, Camera, CheckCircle2, Eye, FileDown, KeyRound, Mail, MapPinned, Pencil,
  Plus, RotateCcw, ShieldCheck, Trash2, UserCheck, UserPlus, UserX, UsersRound
} from "lucide-react";
import type { AuditEvent, Project, RoleName, Site, User } from "./types";
import { canApproveRole, canEditRole, canManageProjects, canManageTeam, assignableRoles, compressImage, downloadText, formatDate, formatWhen, isAssignedToProject, isSuperAdmin, journalEditable, projectAssignmentLabel, roleNeedsProjectAllocation, toCsv, uid, useStore } from "./store";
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
          onClick={() => {
            const err = store.updateUser(user.id, { active: !user.active });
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

function lastLoginMap(logs: AuditEvent[]) {
  const map = new Map<string, string>();
  for (const event of logs) {
    if (event.action === "Login" && event.entity === "Session" && !map.has(event.actor)) map.set(event.actor, event.at);
  }
  return map;
}

function inDateRange(iso: string, from: string, to: string) {
  const day = iso.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

function filterUsers(users: User[], q: string, role: string, status: string) {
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

function ProjectAssignmentFields({
  projectIds,
  onChange
}: {
  projectIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const store = useStore();
  return (
    <div className="staff-block compact">
      <p className="hint">Allocate this person to the projects they may enter. Supervisors run the daily journal. Foremen record labor, plant and material usage.</p>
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
  const toggle = (member: User) => {
    const assigned = isAssignedToProject(member, projectId);
    const err = store.assignProjectStaff(member.id, projectId, !assigned);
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

export function Dashboard() {
  const store = useStore();
  const { state, project, journal } = store;
  const projectJournals = state.journals.filter(j => j.projectId === project.id);
  const pending = projectJournals.filter(j => j.status === "Submitted").length;
  const openIssues = state.issues.filter(i => i.projectId === project.id && (i.status === "Open" || i.status === "Overdue" || i.status === "In progress"));
  const highRisk = state.safety.filter(s => s.projectId === project.id && (s.risk === "High" || s.risk === "Critical" || s.type === "Incident"));
  const ncrs = state.quality.filter(q => q.projectId === project.id && q.status === "Open");
  const todayActs = state.activities.filter(a => a.journalId === journal.id);
  const progress = todayActs.length
    ? Math.round((todayActs.reduce((sum, a) => sum + (a.planned ? a.quantity / a.planned : 0), 0) / todayActs.length) * 100)
    : 0;
  const submitted = projectJournals.filter(j => ["Submitted", "Approved", "Locked"].includes(j.status)).length;
  const compliance = projectJournals.length ? Math.round((submitted / projectJournals.length) * 100) : 0;
  const laborToday = state.labor.filter(l => l.journalId === journal.id).reduce((s, l) => s + l.workers, 0);

  const metrics = [
    ["Journal compliance", `${compliance}%`, compliance, compliance >= 80 ? "good" : "warn"],
    ["Pending approvals", `${pending}`, pending ? 55 : 12, pending ? "warn" : "good"],
    ["Open issues", `${openIssues.length}`, Math.min(100, openIssues.length * 12), openIssues.length > 3 ? "danger" : "warn"],
    ["High-risk HSE", `${highRisk.length}`, Math.min(100, highRisk.length * 25), highRisk.length ? "danger" : "good"]
  ] as const;

  return (
    <section>
      <div className="metric-grid">
        {metrics.map(([label, value, bar, tone]) => (
          <article className={`metric ${tone}`} key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <div className="bar"><i style={{ width: `${bar}%` }} /></div>
          </article>
        ))}
      </div>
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
            <span>{state.photos.filter(p => p.journalId === journal.id).length} photos</span>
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
          <div className="panel-head"><h2>Executive signals</h2><span className="count">{progress}%</span></div>
          <ul className="signal-list">
            <li><Building2 size={18} /><b>{state.projects.filter(p => p.status === "Active").length} active projects</b><span>{state.sites.length} sites across the workspace</span></li>
            <li><UsersRound size={18} /><b>{state.users.filter(u => u.active).length} workspace users</b><span>{new Set(state.users.map(u => u.role)).size} role categories</span></li>
            <li><AlertTriangle size={18} /><b>{openIssues.length} open issues</b><span>{ncrs.length} open NCRs · {pending} journals in review</span></li>
            <li><BarChart3 size={18} /><b>Delay watch</b><span>{openIssues.filter(i => i.category === "Weather" || i.category === "Late delivery").length} weather/delivery causes</span></li>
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
  const sites = store.state.sites.filter(s => s.projectId === store.project.id);
  const zones = store.state.zones.filter(z => sites.some(s => s.id === z.siteId));
  const siteZones = store.state.zones.filter(z => z.siteId === store.site.id);
  const visibleProjects = store.visibleProjects;
  const staffCount = (projectId: string, role: RoleName) => store.state.users.filter(u => u.active && u.role === role && isAssignedToProject(u, projectId)).length;

  const create = () => {
    const err = store.addProject({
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

  const patch = (next: Partial<Project>) => {
    const err = store.updateProject(store.project.id, next);
    if (err) setToast(err);
  };

  return (
    <section className="grid-two">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>{store.state.organization.name}</h2>
            <p>{canDelete
              ? "Projects under your control. Allocate a Site Supervisor to run the journal and a Foreman to record labor, plant and material usage."
              : "Switch project, edit setup, or add a site and zone."}</p>
          </div>
          {canEdit && <button className="secondary-btn" type="button" onClick={() => setOpen(true)}><Plus size={16} /> New project</button>}
        </div>
        <div className="project-switch">
          {visibleProjects.map(p => (
            <button className={`project-chip ${p.id === store.project.id ? "active" : ""}`} type="button" key={p.id} onClick={() => store.setViewProject(p.id)}>
              <strong>{p.name}</strong>
              <span>{p.code} · {p.status} · {staffCount(p.id, "Site Supervisor")} supervisors · {staffCount(p.id, "Foreman")} foremen</span>
            </button>
          ))}
        </div>
        <div className="setup-list">
          <div><Building2 size={18} /><b>{store.project.name}</b><span>{store.project.client} · {store.project.contractNo || "No contract no."}</span></div>
          <div><MapPinned size={18} /><b>{sites.length} sites · {zones.length} zones</b><span>{store.project.location || "Location not set"}</span></div>
          <div><ShieldCheck size={18} /><b>{store.project.timezone}</b><span>{store.project.startDate} → {store.project.endDate || "open"}</span></div>
        </div>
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
        {canDelete && <ProjectStaffPanel projectId={store.project.id} setToast={setToast} />}
        {canDelete && store.state.projects.length > 1 && (
          <div className="toolbar">
            <button className="secondary-btn danger-btn" type="button" onClick={() => setDeleteProject(true)}><Trash2 size={16} /> Delete project</button>
          </div>
        )}
      </div>
      <div className="panel">
        <div className="panel-head">
          <h2>Sites & zones</h2>
          {canEdit && <button className="secondary-btn" type="button" onClick={() => { setSiteDraft({ name: "", location: "" }); setSiteOpen(true); }}><Plus size={16} /> Add site</button>}
        </div>
        {sites.map(site => (
          <div className={`site-row ${site.id === store.site.id ? "active" : ""}`} key={site.id}>
            <button className="site-row-main" type="button" onClick={() => store.setViewSite(site.id)}>
              <b>{site.name}</b>
              <span>{site.location || "No location"} · {store.state.zones.filter(z => z.siteId === site.id).length} zones</span>
            </button>
            {canEdit && (
              <div className="row-actions">
                <IconBtn label={`Edit ${site.name}`} onClick={() => setSiteEdit(site)}><Pencil size={16} /></IconBtn>
                <IconBtn label={`Delete ${site.name}`} tone="danger" onClick={() => setDeleteSiteId(site.id)}><Trash2 size={16} /></IconBtn>
              </div>
            )}
          </div>
        ))}
        {canEdit && (
          <div className="toolbar">
            <input placeholder="New zone name" value={zoneName} onChange={e => setZoneName(e.target.value)} />
            <button className="secondary-btn" type="button" onClick={() => {
              const err = store.addZone({ id: uid("zn"), siteId: store.site.id, name: zoneName.trim() });
              setToast(err ?? "Zone added");
              if (!err) setZoneName("");
            }}>Add zone</button>
          </div>
        )}
        <div className="template-grid">
          {siteZones.map(z => (
            <span className="zone-chip" key={z.id}>
              {z.name}
              {canEdit && (
                <IconBtn label={`Delete ${z.name}`} tone="danger" onClick={() => {
                  const err = store.removeZone(z.id);
                  setToast(err ?? "Zone deleted");
                }}><Trash2 size={14} /></IconBtn>
              )}
            </span>
          ))}
          {!siteZones.length && <span>No zones yet</span>}
        </div>
      </div>
      {open && (
        <Modal title="Create project" onClose={() => setOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={create}>Create</button>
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
            <button className="primary-btn" type="button" onClick={() => {
              const err = store.addSite({ id: uid("site"), projectId: store.project.id, name: siteDraft.name.trim(), location: siteDraft.location.trim() });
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
            <button className="primary-btn" type="button" onClick={() => {
              const err = store.updateSite(siteEdit.id, { name: siteEdit.name.trim(), location: siteEdit.location.trim() });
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
            <button className="primary-btn" type="button" onClick={() => {
              const err = store.removeProject(store.project.id);
              setToast(err ?? "Project deleted");
              if (!err) setDeleteProject(false);
            }}>Delete</button>
          </>
        }>
          <p>Delete {store.project.name} and its sites, journals and records? This cannot be undone.</p>
        </Modal>
      )}
      {deleteSiteId && (
        <Modal title="Delete site" onClose={() => setDeleteSiteId(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setDeleteSiteId(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={() => {
              const err = store.removeSite(deleteSiteId);
              setToast(err ?? "Site deleted");
              if (!err) setDeleteSiteId(null);
            }}>Delete</button>
          </>
        }>
          <p>Delete this site? Sites that still have journals cannot be removed.</p>
        </Modal>
      )}
    </section>
  );
}

export function TeamView({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [pendingDelete, setPendingDelete] = useState<User | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [draft, setDraft] = useState({ name: "", email: "", role: "Site Supervisor" as RoleName, title: "", phone: "", password: "", projectIds: [] as string[] });
  const roles = assignableRoles(store.user?.role ?? "Worker");
  const grouped = roles.map(role => ({ role, users: store.state.users.filter(u => u.role === role) }));
  const canManage = canManageTeam(store.user?.role ?? "Worker");
  const directory = filterUsers(store.state.users, query, roleFilter, statusFilter);

  const invite = () => {
    const err = store.inviteUser({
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

  const saveUser = () => {
    if (!editing) return;
    const err = store.updateUser(editing.id, {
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
          <h2>Users, roles & permissions</h2>
          <p>{store.state.users.length} users. Invite staff, then allocate supervisors and foremen to projects.</p>
        </div>
        {canManage && <button className="secondary-btn" type="button" onClick={() => { setDraft(d => ({ ...d, projectIds: [store.project.id] })); setOpen(true); }}><Mail size={17} /> Invite user</button>}
      </div>
      <div className="role-grid">
        {grouped.map(g => (
          <article className="role-card" key={g.role}>
            <strong>{g.role}</strong>
            <span>{g.users.length} users</span>
            <p>{g.users.map(u => u.name).join(", ") || "No one assigned"}</p>
          </article>
        ))}
      </div>
      <h3 className="subhead">Directory</h3>
      <div className="filter-bar">
        <Field label="Search"><input className="filter-input" placeholder="Name, email, phone…" value={query} onChange={e => setQuery(e.target.value)} /></Field>
        <Field label="Role">
          <BrandSelect value={roleFilter} onChange={setRoleFilter} options={[{ value: "all", label: "All roles" }, ...roles.map(r => ({ value: r, label: r }))]} />
        </Field>
        <Field label="Status">
          <BrandSelect value={statusFilter} onChange={setStatusFilter} options={[{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "deactivated", label: "Deactivated" }]} />
        </Field>
      </div>
      <DataTable
        headers={["Name", "Email", "Role", "Projects", "Phone", "Status", ""]}
        rows={directory.map(u => [
          u.name, u.email, u.role, projectAssignmentLabel(u, store.state.projects), u.phone || "—", <StatusBadge status={u.active ? "Active" : "On hold"} />,
          canManage ? (
            <UserActions key={u.id} user={u} setToast={setToast} onEdit={() => setEditing({ ...u })} onDelete={() => setPendingDelete(u)} />
          ) : "—"
        ])}
        empty={<EmptyState title="No users match" hint="Clear search or filters." />}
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
          <p className="hint">They can sign in on this device with the password you set.</p>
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
            <Field label="Password"><PasswordInput value={editing.password} onChange={value => setEditing({ ...editing, password: value })} autoComplete="new-password" /></Field>
          </FormGrid>
          {roleNeedsProjectAllocation(editing.role) && (
            <ProjectAssignmentFields
              projectIds={editing.projectIds ?? []}
              onChange={projectIds => setEditing({ ...editing, projectIds })}
            />
          )}
        </Modal>
      )}
      {pendingDelete && (
        <Modal title="Delete user" onClose={() => setPendingDelete(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setPendingDelete(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={() => {
              const err = store.removeUser(pendingDelete.id);
              setToast(err ?? `${pendingDelete.name} removed`);
              if (!err) setPendingDelete(null);
            }}>Delete</button>
          </>
        }>
          <p>Remove {pendingDelete.name} from this workspace? They will no longer be able to sign in on this device.</p>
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
            <IconBtn label={`Review ${j.number}`} onClick={() => { store.setJournal(j.id); openJournal(); setToast(`Opened ${j.number}`); }}><Eye size={16} /></IconBtn>
            {canApprove && (j.status === "Submitted" || j.status === "Amended") && (
              <IconBtn label={`Approve ${j.number}`} tone="success" onClick={() => {
                const err = store.approveJournal(j.id);
                setToast(err ?? `${j.number} approved`);
              }}><CheckCircle2 size={16} /></IconBtn>
            )}
            {canApprove && j.status === "Submitted" && (
              <IconBtn label={`Return ${j.number}`} tone="danger" onClick={() => { setReturning(j.id); setComments(j.reviewerComments); }}><RotateCcw size={16} /></IconBtn>
            )}
          </div>
        ])}
        empty={<EmptyState title="Nothing waiting" hint="Submitted journals will appear here for engineer / manager review." />}
      />
      {returning && (
        <Modal title="Return journal" onClose={() => setReturning(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setReturning(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={() => {
              const err = store.returnJournal(comments, returning);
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
              <button className="secondary-btn" type="button" onClick={() => { run(); setToast(`${name} exported`); }}><FileDown size={16} /> Export</button>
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
      </div>
      <div className="panel">
        <div className="panel-head"><h2>Workspace</h2></div>
        <Field label="Organization"><input value={store.state.organization.name} onChange={e => store.updateOrganization({ name: e.target.value })} /></Field>
        <Field label="Location"><input value={store.state.organization.location} onChange={e => store.updateOrganization({ location: e.target.value })} /></Field>
        <p className="hint">Data is stored in this browser (offline-first). Reset restores the Kigali demo project without signing you out.</p>
        <div className="toolbar">
          <button className="secondary-btn" type="button" onClick={() => { store.resetDemo(); setToast("Demo data restored"); }}>Reset demo data</button>
        </div>
      </div>
    </section>
  );
}

export function AuditView() {
  return <AuditLogPanel title="Audit trail" hint="Immutable history of logins, account changes, journals, projects and exports." />;
}

function AuditLogPanel({ title, hint }: { title: string; hint: string }) {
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
        <button className="secondary-btn" type="button" onClick={() => {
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
    const target = journalEditable(store.journal.status) ? store.journal : store.ensureTodayJournal();
    for (const file of Array.from(files)) {
      try {
        const dataUrl = await compressImage(file);
        const err = store.addRecord("photos", {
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
              {photo.dataUrl ? <img className="photo-img" src={photo.dataUrl} alt={photo.caption} /> : <div className={`photo ${photo.category.toLowerCase().split(" ")[0]}`} />}
              <figcaption>
                <div className="fig-head">
                  <strong>{photo.caption}</strong>
                  {writable && !frozen && (
                    <IconBtn label={`Delete ${photo.caption}`} tone="danger" onClick={() => {
                      const err = store.removeRecord("photos", photo.id);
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

export function AdminPanel({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const [tab, setTab] = useState<"overview" | "accounts" | "activity">("accounts");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [pendingDelete, setPendingDelete] = useState<User | null>(null);
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [resetPass, setResetPass] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [draft, setDraft] = useState({ name: "", email: "", role: "Organization Admin" as RoleName, phone: "", password: "", projectIds: [] as string[] });
  const roles = assignableRoles("Super Admin");
  const logins = lastLoginMap(store.state.auditLogs);
  const filtered = filterUsers(store.state.users, query, roleFilter, statusFilter);
  const state = store.state;
  const highRisk = state.safety.filter(s => s.risk === "High" || s.risk === "Critical" || s.type === "Incident").length;
  const openNcr = state.quality.filter(q => q.status === "Open").length;
  const openIssues = state.issues.filter(i => i.status === "Open" || i.status === "Overdue" || i.status === "In progress").length;
  const pendingJournals = state.journals.filter(j => j.status === "Submitted" || j.status === "Amended").length;
  const laborHours = state.labor.reduce((sum, r) => sum + r.hours + r.overtime, 0);
  const recentLogins = state.auditLogs.filter(a => a.action === "Login").slice(0, 6);

  const registerAccount = () => {
    const err = store.inviteUser({
      id: uid("user"),
      name: draft.name.trim(),
      email: draft.email.trim(),
      password: draft.password,
      role: draft.role,
      title: draft.role,
      phone: draft.phone,
      active: true,
      projectIds: roleNeedsProjectAllocation(draft.role) ? draft.projectIds : undefined
    });
    setToast(err ?? `${draft.name} registered`);
    if (!err) {
      setOpen(false);
      setDraft({ name: "", email: "", role: "Organization Admin", phone: "", password: "", projectIds: [] });
    }
  };

  const saveUser = () => {
    if (!editing) return;
    const err = store.updateUser(editing.id, {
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
    <section className="stack-panels">
      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        <button className={`admin-tab ${tab === "overview" ? "active" : ""}`} type="button" onClick={() => setTab("overview")}>System overview</button>
        <button className={`admin-tab ${tab === "accounts" ? "active" : ""}`} type="button" onClick={() => setTab("accounts")}>Accounts</button>
        <button className={`admin-tab ${tab === "activity" ? "active" : ""}`} type="button" onClick={() => setTab("activity")}>Activity log</button>
      </div>
      {tab === "overview" && (
        <>
          <div className="metric-grid">
            <article className="metric good"><span>Workspace users</span><strong>{state.users.length}</strong></article>
            <article className="metric"><span>Active accounts</span><strong>{state.users.filter(u => u.active).length}</strong></article>
            <article className="metric"><span>Projects / sites</span><strong>{state.projects.length} / {state.sites.length}</strong></article>
            <article className={`metric ${store.online ? "good" : "warn"}`}><span>{store.online ? "Online" : "Offline"}</span><strong>{store.saveState}</strong></article>
          </div>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>System resources</h2>
                <p>Live counts across journals, field registers, evidence and plant — Super Admin can inspect the whole workspace from here.</p>
              </div>
            </div>
            <div className="resource-snapshot">
              <article><span>Journals</span><strong>{state.journals.length}</strong><em>{pendingJournals} in review</em></article>
              <article><span>Open issues</span><strong>{openIssues}</strong><em>{state.issues.length} total</em></article>
              <article><span>High-risk HSE</span><strong>{highRisk}</strong><em>{state.safety.length} safety records</em></article>
              <article><span>Open NCRs</span><strong>{openNcr}</strong><em>{state.quality.length} inspections</em></article>
              <article><span>Labor hours</span><strong>{laborHours}</strong><em>{state.labor.length} crew logs</em></article>
              <article><span>Equipment</span><strong>{state.equipment.length}</strong><em>{state.equipment.filter(e => e.status === "Breakdown").length} breakdowns</em></article>
              <article><span>Materials</span><strong>{state.materials.length}</strong><em>{state.materials.reduce((s, m) => s + m.qtyDelivered, 0)} delivered qty</em></article>
              <article><span>Photos</span><strong>{state.photos.length}</strong><em>{state.visitors.length} visitors</em></article>
              <article><span>RFIs / instructions</span><strong>{state.instructions.length}</strong><em>{state.zones.length} zones</em></article>
            </div>
          </div>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Recent sign-ins</h2>
                <p>Taken from the activity log so you can see who is using the system.</p>
              </div>
            </div>
            <DataTable
              headers={["When", "User", "Detail"]}
              rows={recentLogins.map(a => [formatWhen(a.at), a.actor, a.detail])}
              empty={<EmptyState title="No sign-ins yet" hint="Logins appear here automatically." />}
            />
          </div>
        </>
      )}
      {tab === "accounts" && (
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Account management</h2>
              <p>{filtered.length} of {state.users.length} accounts. Create any role, reset passwords, deactivate or remove users.</p>
            </div>
            <div className="toolbar compact">
              <button className="secondary-btn" type="button" onClick={() => {
                downloadText("accounts.csv", toCsv(
                  ["Name", "Email", "Role", "Phone", "Status", "Last login"],
                  filtered.map(u => [u.name, u.email, u.role, u.phone, u.active ? "Active" : "Deactivated", logins.get(u.name) ?? ""])
                ));
              }}><FileDown size={16} /> Export</button>
              <button className="primary-btn" type="button" onClick={() => { setDraft(d => ({ ...d, projectIds: [store.project.id] })); setOpen(true); }}><UserPlus size={17} /> Create account</button>
            </div>
          </div>
          <div className="filter-bar">
            <Field label="Search"><input className="filter-input" placeholder="Name, email, phone…" value={query} onChange={e => setQuery(e.target.value)} /></Field>
            <Field label="Role">
              <BrandSelect
                value={roleFilter}
                onChange={setRoleFilter}
                options={[{ value: "all", label: "All roles" }, { value: "admins", label: "Admins only" }, ...roles.map(r => ({ value: r, label: r }))]}
              />
            </Field>
            <Field label="Status">
              <BrandSelect
                value={statusFilter}
                onChange={setStatusFilter}
                options={[{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "deactivated", label: "Deactivated" }]}
              />
            </Field>
          </div>
          <DataTable
            headers={["Name", "Email", "Role", "Projects", "Phone", "Status", "Last login", ""]}
            rows={filtered.map(u => [
              u.name,
              u.email,
              u.role,
              projectAssignmentLabel(u, store.state.projects),
              u.phone || "—",
              <StatusBadge status={u.active ? "Active" : "On hold"} />,
              logins.get(u.name) ? formatWhen(logins.get(u.name) as string) : "Never",
              <UserActions
                key={u.id}
                user={u}
                setToast={setToast}
                onEdit={() => setEditing({ ...u })}
                onDelete={() => setPendingDelete(u)}
                onReset={() => { setResetUser(u); setResetPass(""); }}
              />
            ])}
            empty={<EmptyState title="No accounts match" hint="Clear search or role/status filters." />}
          />
        </div>
      )}
      {tab === "activity" && (
        <AuditLogPanel title="Activity log" hint="Check every login, account change, journal workflow and project edit. Filter by actor, action, entity and date." />
      )}
      {open && (
        <Modal title="Create account" onClose={() => setOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={registerAccount}>Create account</button>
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
          <p className="hint">Super Admin can create Organization Admins and every site role. They sign in on this device with the password you set.</p>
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
            <Field label="Password"><PasswordInput value={editing.password} onChange={value => setEditing({ ...editing, password: value })} autoComplete="new-password" /></Field>
          </FormGrid>
          {roleNeedsProjectAllocation(editing.role) && (
            <ProjectAssignmentFields
              projectIds={editing.projectIds ?? []}
              onChange={projectIds => setEditing({ ...editing, projectIds })}
            />
          )}
        </Modal>
      )}
      {resetUser && (
        <Modal title={`Reset password · ${resetUser.name}`} onClose={() => setResetUser(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setResetUser(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={() => {
              const err = store.resetPassword(resetUser.email, resetPass);
              setToast(err ?? `Password updated for ${resetUser.name}`);
              if (!err) { setResetUser(null); setResetPass(""); }
            }}>Save password</button>
          </>
        }>
          <p className="hint">{resetUser.email}{resetUser.active ? "" : " · this account is deactivated, but Super Admin can still set a new password."}</p>
          <Field label="New password"><PasswordInput value={resetPass} onChange={setResetPass} autoComplete="new-password" /></Field>
        </Modal>
      )}
      {pendingDelete && (
        <Modal title="Delete user" onClose={() => setPendingDelete(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setPendingDelete(null)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={() => {
              const err = store.removeUser(pendingDelete.id);
              setToast(err ?? `${pendingDelete.name} removed`);
              if (!err) setPendingDelete(null);
            }}>Delete</button>
          </>
        }>
          <p>Remove {pendingDelete.name} from this workspace? They will no longer be able to sign in on this device.</p>
        </Modal>
      )}
    </section>
  );
}
