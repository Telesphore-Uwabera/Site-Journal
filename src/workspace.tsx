import { useMemo, useState } from "react";
import {
  AlertTriangle, BarChart3, Building2, Camera, FileDown, Mail, MapPinned, Pencil, ShieldCheck, Trash2, UserPlus, UsersRound
} from "lucide-react";
import type { Project, RoleName, Site, User } from "./types";
import { canApproveRole, canEditRole, canManageProjects, canManageTeam, assignableRoles, compressImage, downloadText, formatDate, formatWhen, journalEditable, toCsv, uid, useStore } from "./store";
import { CrudPanel } from "./records";
import { DataTable, EmptyState, Field, FormGrid, Modal, StatusBadge, BrandSelect, PasswordInput } from "./ui";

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
          <div><h2>{store.state.organization.name}</h2><p>Switch project, edit setup, or add a site and zone.</p></div>
          {canEdit && <button className="secondary-btn" type="button" onClick={() => setOpen(true)}>New project</button>}
        </div>
        <div className="project-switch">
          {store.state.projects.map(p => (
            <button className={`project-chip ${p.id === store.project.id ? "active" : ""}`} type="button" key={p.id} onClick={() => store.setViewProject(p.id)}>
              <strong>{p.name}</strong>
              <span>{p.code} · {p.status}</span>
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
        {canDelete && store.state.projects.length > 1 && (
          <div className="toolbar">
            <button className="secondary-btn danger-btn" type="button" onClick={() => setDeleteProject(true)}><Trash2 size={16} /> Delete project</button>
          </div>
        )}
      </div>
      <div className="panel">
        <div className="panel-head">
          <h2>Sites & zones</h2>
          {canEdit && <button className="secondary-btn" type="button" onClick={() => { setSiteDraft({ name: "", location: "" }); setSiteOpen(true); }}>Add site</button>}
        </div>
        {sites.map(site => (
          <div className={`site-row ${site.id === store.site.id ? "active" : ""}`} key={site.id}>
            <button className="site-row-main" type="button" onClick={() => store.setViewSite(site.id)}>
              <b>{site.name}</b>
              <span>{site.location || "No location"} · {store.state.zones.filter(z => z.siteId === site.id).length} zones</span>
            </button>
            {canEdit && (
              <div className="row-actions">
                <button className="link-btn" type="button" onClick={() => setSiteEdit(site)}><Pencil size={14} /> Edit</button>
                <button className="link-btn danger-link" type="button" onClick={() => setDeleteSiteId(site.id)}><Trash2 size={14} /> Delete</button>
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
                <button className="zone-remove" type="button" aria-label={`Delete ${z.name}`} onClick={() => {
                  const err = store.removeZone(z.id);
                  setToast(err ?? "Zone deleted");
                }}>×</button>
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
  const [draft, setDraft] = useState({ name: "", email: "", role: "Site Supervisor" as RoleName, title: "", phone: "", password: "" });
  const roles = assignableRoles(store.user?.role ?? "Worker");
  const grouped = roles.map(role => ({ role, users: store.state.users.filter(u => u.role === role) }));
  const canManage = canManageTeam(store.user?.role ?? "Worker");

  const invite = () => {
    const err = store.inviteUser({
      id: uid("user"),
      name: draft.name.trim(),
      email: draft.email.trim(),
      password: draft.password,
      role: draft.role,
      title: draft.title || draft.role,
      phone: draft.phone,
      active: true
    });
    setToast(err ?? `${draft.name} invited`);
    if (!err) {
      setOpen(false);
      setDraft({ name: "", email: "", role: "Site Supervisor", title: "", phone: "", password: "" });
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
      active: editing.active
    });
    setToast(err ?? `${editing.name} updated`);
    if (!err) setEditing(null);
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Users, roles & permissions</h2>
          <p>{store.state.users.length} users. Invite, edit, deactivate or remove people on this device.</p>
        </div>
        {canManage && <button className="secondary-btn" type="button" onClick={() => setOpen(true)}><Mail size={17} /> Invite user</button>}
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
      <DataTable
        headers={["Name", "Email", "Role", "Phone", "Status", ""]}
        rows={store.state.users.map(u => [
          u.name, u.email, u.role, u.phone || "—", <StatusBadge status={u.active ? "Active" : "On hold"} />,
          canManage ? (
            <div className="row-actions" key={u.id}>
              <button className="link-btn" type="button" onClick={() => setEditing({ ...u })}>Edit</button>
              {u.id !== store.user?.id && (
                <button className="link-btn" type="button" onClick={() => {
                  const err = store.updateUser(u.id, { active: !u.active });
                  setToast(err ?? (u.active ? `${u.name} deactivated` : `${u.name} activated`));
                }}>
                  {u.active ? "Deactivate" : "Activate"}
                </button>
              )}
              {u.id !== store.user?.id && (
                <button className="link-btn danger-link" type="button" onClick={() => setPendingDelete(u)}>Delete</button>
              )}
            </div>
          ) : "—"
        ])}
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
            <button className="link-btn" type="button" onClick={() => { store.setJournal(j.id); openJournal(); setToast(`Opened ${j.number}`); }}>Review</button>
            {canApprove && (j.status === "Submitted" || j.status === "Amended") && (
              <button className="link-btn" type="button" onClick={() => {
                const err = store.approveJournal(j.id);
                setToast(err ?? `${j.number} approved`);
              }}>Approve</button>
            )}
            {canApprove && j.status === "Submitted" && (
              <button className="link-btn danger-link" type="button" onClick={() => { setReturning(j.id); setComments(j.reviewerComments); }}>Return</button>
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
  const pid = store.project.id;
  const reports = [
    ["Daily site journal", "Print the current journal as a PDF-ready report", () => window.print()],
    ["Labor report", "CSV of workforce hours for this project", () => {
      downloadText(`labor-${store.project.code}.csv`, toCsv(
        ["Date", "Trade", "Company", "Workers", "Hours", "OT", "Area"],
        store.state.labor.filter(r => r.projectId === pid).map(r => {
          const j = store.state.journals.find(x => x.id === r.journalId);
          return [j?.date ?? "", r.trade, r.company, r.workers, r.hours, r.overtime, r.workArea];
        })
      ));
    }],
    ["Equipment utilization", "CSV of plant hours and downtime", () => {
      downloadText(`equipment-${store.project.code}.csv`, toCsv(
        ["Equipment", "Asset", "Status", "Operating", "Idle", "Downtime", "Reason"],
        store.state.equipment.filter(r => r.projectId === pid).map(r => [r.name, r.assetId, r.status, r.operatingHours, r.idleHours, r.downtime, r.downtimeReason])
      ));
    }],
    ["Material deliveries", "CSV of receipts, rejections and usage", () => {
      downloadText(`materials-${store.project.code}.csv`, toCsv(
        ["Material", "DN", "Supplier", "Delivered", "Accepted", "Rejected", "Used"],
        store.state.materials.filter(r => r.projectId === pid).map(r => [r.name, r.deliveryNote, r.supplier, r.qtyDelivered, r.qtyAccepted, r.qtyRejected, r.qtyUsed])
      ));
    }],
    ["Safety register", "CSV of toolbox talks, observations and incidents", () => {
      downloadText(`safety-${store.project.code}.csv`, toCsv(
        ["Type", "Title", "Risk", "Location", "Status", "Owner"],
        store.state.safety.filter(r => r.projectId === pid).map(r => [r.type, r.title, r.risk, r.location, r.status, r.owner])
      ));
    }],
    ["Quality / NCR", "CSV of inspections and defects", () => {
      downloadText(`quality-${store.project.code}.csv`, toCsv(
        ["Type", "Ref", "Result", "Inspector", "NCR", "Status"],
        store.state.quality.filter(r => r.projectId === pid).map(r => [r.type, r.reference, r.result, r.inspector, r.ncr, r.status])
      ));
    }],
    ["Issue & delay register", "CSV of delays and actions", () => {
      downloadText(`issues-${store.project.code}.csv`, toCsv(
        ["No.", "Title", "Category", "Lost hours", "Owner", "Status"],
        store.state.issues.filter(r => r.projectId === pid).map(r => [r.number, r.title, r.category, r.lostHours, r.owner, r.status])
      ));
    }],
    ["Visitor log", "CSV of site access", () => {
      downloadText(`visitors-${store.project.code}.csv`, toCsv(
        ["Name", "Organization", "Purpose", "In", "Out", "Host"],
        store.state.visitors.filter(r => r.projectId === pid).map(r => [r.name, r.organization, r.purpose, r.timeIn, r.timeOut, r.host])
      ));
    }],
    ["Instruction / RFI register", "CSV of instructions and RFIs", () => {
      downloadText(`instructions-${store.project.code}.csv`, toCsv(
        ["No.", "Type", "Subject", "Priority", "Due", "Status"],
        store.state.instructions.filter(r => r.projectId === pid).map(r => [r.number, r.kind, r.subject, r.priority, r.dueDate, r.status])
      ));
    }],
    ["Audit trail", "CSV of immutable activity history", () => {
      downloadText(`audit-${store.project.code}.csv`, toCsv(
        ["When", "Actor", "Action", "Entity", "Detail"],
        store.state.auditLogs.map(r => [r.at, r.actor, r.action, r.entity, r.detail])
      ));
    }]
  ] as const;

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Reports</h2>
          <p>Generated from live structured records for {store.project.name}. Print uses the current daily journal.</p>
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
    </section>
  );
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
  const store = useStore();
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return store.state.auditLogs.filter(a => !query || `${a.actor} ${a.action} ${a.entity} ${a.detail}`.toLowerCase().includes(query));
  }, [q, store.state.auditLogs]);
  return (
    <section className="panel">
      <div className="panel-head">
        <div><h2>Audit trail</h2><p>Immutable history of creates, edits, submissions, approvals and exports.</p></div>
        <input className="filter-input" placeholder="Filter audit…" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <DataTable
        headers={["When", "Actor", "Action", "Entity", "Detail"]}
        rows={rows.map(a => [formatWhen(a.at), a.actor, a.action, a.entity, a.detail])}
        empty={<EmptyState title="No audit events" hint="Actions in the workspace appear here automatically." />}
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
                <strong>{photo.caption}</strong>
                <span>{photo.category} · {photo.takenBy}</span>
                {writable && !frozen && (
                  <button className="link-btn danger-link" type="button" onClick={() => {
                    const err = store.removeRecord("photos", photo.id);
                    setToast(err ?? "Photo removed");
                  }}>Remove</button>
                )}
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
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [pendingDelete, setPendingDelete] = useState<User | null>(null);
  const [draft, setDraft] = useState({ name: "", email: "", role: "Organization Admin" as RoleName, phone: "", password: "" });
  const roles = assignableRoles("Super Admin");
  const admins = store.state.users.filter(u => u.role === "Organization Admin" || u.role === "Super Admin");

  const registerAdmin = () => {
    const err = store.inviteUser({
      id: uid("user"),
      name: draft.name.trim(),
      email: draft.email.trim(),
      password: draft.password,
      role: draft.role,
      title: draft.role,
      phone: draft.phone,
      active: true
    });
    setToast(err ?? `${draft.name} registered`);
    if (!err) {
      setOpen(false);
      setDraft({ name: "", email: "", role: "Organization Admin", phone: "", password: "" });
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
      active: editing.active
    });
    setToast(err ?? `${editing.name} updated`);
    if (!err) setEditing(null);
  };

  return (
    <section className="stack-panels">
      <div className="metric-grid">
        <article className="metric good">
          <span>Workspace users</span>
          <strong>{store.state.users.length}</strong>
        </article>
        <article className="metric">
          <span>Organization admins</span>
          <strong>{store.state.users.filter(u => u.role === "Organization Admin" && u.active).length}</strong>
        </article>
        <article className="metric">
          <span>Projects</span>
          <strong>{store.state.projects.length}</strong>
        </article>
        <article className={`metric ${store.online ? "good" : "warn"}`}>
          <span>{store.online ? "Online" : "Offline"}</span>
          <strong>{store.saveState}</strong>
        </article>
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Developer admin panel</h2>
            <p>Super Admin controls every account on this device and registers Organization Admins. End users do not see this screen.</p>
          </div>
          <button className="primary-btn" type="button" onClick={() => setOpen(true)}><UserPlus size={17} /> Register admin</button>
        </div>
        <DataTable
          headers={["Name", "Email", "Role", "Status", ""]}
          rows={admins.map(u => [
            u.name, u.email, u.role, <StatusBadge status={u.active ? "Active" : "On hold"} />,
            <div className="row-actions" key={u.id}>
              <button className="link-btn" type="button" onClick={() => setEditing({ ...u })}>Edit</button>
              {u.id !== store.user?.id && (
                <button className="link-btn" type="button" onClick={() => {
                  const err = store.updateUser(u.id, { active: !u.active });
                  setToast(err ?? (u.active ? `${u.name} deactivated` : `${u.name} activated`));
                }}>{u.active ? "Deactivate" : "Activate"}</button>
              )}
              {u.id !== store.user?.id && (
                <button className="link-btn danger-link" type="button" onClick={() => setPendingDelete(u)}>Delete</button>
              )}
            </div>
          ])}
        />
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>All users</h2>
            <p>{store.state.users.length} accounts. Reset demo restores sample project data without signing you out.</p>
          </div>
          <button className="secondary-btn" type="button" onClick={() => { store.resetDemo(); setToast("Demo data restored"); }}>Reset demo data</button>
        </div>
        <DataTable
          headers={["Name", "Email", "Role", "Phone", "Status", ""]}
          rows={store.state.users.map(u => [
            u.name, u.email, u.role, u.phone || "—", <StatusBadge status={u.active ? "Active" : "On hold"} />,
            <div className="row-actions" key={u.id}>
              <button className="link-btn" type="button" onClick={() => setEditing({ ...u })}>Edit</button>
              {u.id !== store.user?.id && (
                <button className="link-btn danger-link" type="button" onClick={() => setPendingDelete(u)}>Delete</button>
              )}
            </div>
          ])}
        />
      </div>
      {open && (
        <Modal title="Register admin" onClose={() => setOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={registerAdmin}>Create account</button>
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
          <p className="hint">Organization Admins can then invite site staff. Super Admin is reserved for the developer.</p>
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
          <p>Remove {pendingDelete.name} from this workspace?</p>
        </Modal>
      )}
    </section>
  );
}
