import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, BarChart3, Bell, Building2, CalendarDays, Camera, CheckCircle2, ClipboardCheck,
  FileText, HardHat, History, LayoutDashboard, ListChecks, LockKeyhole,
  LogOut, MapPinned, Menu, PackageCheck, Search, Settings, ShieldCheck, UsersRound, Wifi, WifiOff, X
} from "lucide-react";
import type { RoleName, View } from "./types";
import { StoreProvider, canAccessView, homeView, isSuperAdmin, roleNeedsProjectAllocation, useStore, viewsForRole } from "./store";
import { RegisterPage } from "./records";
import { JournalWorkspace } from "./journal";
import {
  AdminPanel, ApprovalsView, AuditView, Dashboard, EvidenceView, ProjectsView, ReportsView,
  ResourcesView, SettingsView, TeamView
} from "./workspace";
import { Modal, BrandMark, BrandSelect, PasswordInput, useOutside } from "./ui";

const navGroups: Array<{ label: string; items: Array<{ id: View; label: string; icon: typeof LayoutDashboard }> }> = [
  {
    label: "Developer",
    items: [
      { id: "admin", label: "Admin Panel", icon: ShieldCheck }
    ]
  },
  {
    label: "Overview",
    items: [
      { id: "dashboard", label: "Command Center", icon: LayoutDashboard },
      { id: "projects", label: "Projects & Sites", icon: Building2 }
    ]
  },
  {
    label: "Daily record",
    items: [
      { id: "journal", label: "Daily Journal", icon: ClipboardCheck },
      { id: "history", label: "Journal History", icon: History }
    ]
  },
  {
    label: "Site registers",
    items: [
      { id: "activities", label: "Activities", icon: CalendarDays },
      { id: "resources", label: "Labor & Equipment", icon: HardHat },
      { id: "materials", label: "Materials", icon: PackageCheck },
      { id: "safety", label: "HSE Safety", icon: ShieldCheck },
      { id: "quality", label: "Quality Control", icon: CheckCircle2 },
      { id: "visitors", label: "Visitors", icon: MapPinned },
      { id: "instructions", label: "Instructions / RFIs", icon: FileText },
      { id: "issues", label: "Issues & Delays", icon: AlertTriangle },
      { id: "evidence", label: "Evidence Vault", icon: Camera }
    ]
  },
  {
    label: "Governance",
    items: [
      { id: "approvals", label: "Approvals", icon: LockKeyhole },
      { id: "reports", label: "Statistics", icon: BarChart3 },
      { id: "team", label: "Team & Roles", icon: UsersRound },
      { id: "settings", label: "Settings", icon: Settings },
      { id: "audit", label: "Audit Trail", icon: ListChecks }
    ]
  }
];

const nav = navGroups.flatMap(group => group.items);

function AuthScreen() {
  const store = useStore();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const submit = () => {
    setError("");
    if (mode === "login") {
      const err = store.login(email, password);
      setError(err ?? "");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    const err = store.resetPassword(email, password);
    if (err) {
      setError(err);
      return;
    }
    setNotice("Password updated. Sign in with your new password.");
    setMode("login");
    setPassword("");
    setConfirm("");
  };

  return (
    <main className="auth-screen">
      <section className="auth-visual">
        <div className="brand auth-brand"><BrandMark /><div><strong>Site Journal</strong><span>Record work. Prove progress. Control approvals.</span></div></div>
        <div className="auth-copy">
          <p className="eyebrow">Digital construction diary</p>
          <h1>One auditable record for every project day.</h1>
          <div className="auth-grid">
            <span><ShieldCheck size={17} />Roles, workflow and audit</span>
            <span><Camera size={17} />Timestamped evidence</span>
            <span><Wifi size={17} />Offline-first drafts</span>
            <span><FileText size={17} />PDF / CSV reports</span>
          </div>
        </div>
      </section>
      <section className="auth-panel">
        {mode === "login" ? (
          <form onSubmit={e => { e.preventDefault(); submit(); }}>
            <h2>Welcome back</h2>
            <p>Sign in with your workspace account.</p>
            {notice && <p className="form-success">{notice}</p>}
            <label>Email<input value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" /></label>
            <label>Password<PasswordInput value={password} onChange={setPassword} autoComplete="current-password" /></label>
            {error && <p className="form-error">{error}</p>}
            <button className="primary-btn wide-btn" type="submit">
              <LockKeyhole size={18} /> Login to workspace
            </button>
            <button className="link-btn auth-forgot" type="button" onClick={() => { setMode("forgot"); setError(""); setNotice(""); setPassword(""); setConfirm(""); }}>Forgot password?</button>
          </form>
        ) : (
          <form onSubmit={e => { e.preventDefault(); submit(); }}>
            <h2>Reset password</h2>
            <p>If this email is registered on this device, you can set a new password here.</p>
            <label>Email<input value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" /></label>
            <label>New password<PasswordInput value={password} onChange={setPassword} autoComplete="new-password" /></label>
            <label>Confirm password<PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" /></label>
            {error && <p className="form-error">{error}</p>}
            <button className="primary-btn wide-btn" type="submit">
              <LockKeyhole size={18} /> Save new password
            </button>
            <button className="link-btn auth-forgot" type="button" onClick={() => { setMode("login"); setError(""); setPassword(""); setConfirm(""); }}>Back to login</button>
          </form>
        )}
      </section>
    </main>
  );
}

function allowedNav(role: RoleName) {
  const allowed = viewsForRole(role);
  return navGroups
    .map(group => ({ ...group, items: group.items.filter(item => allowed.includes(item.id)) }))
    .filter(group => group.items.length > 0);
}

function SearchOverlay({ onClose, onNavigate }: { onClose: () => void; onNavigate: (view: View, id?: string) => void }) {
  const store = useStore();
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const allowed = viewsForRole(store.user?.role ?? "Worker");
    return store.search(q).filter(hit => allowed.includes(hit.view));
  }, [q, store]);
  return (
    <Modal title="Search project records" onClose={onClose} wide>
      <input autoFocus className="search-input" placeholder="Try “concrete”, “NCR”, “rain delay”, journal number…" value={q} onChange={e => setQ(e.target.value)} />
      <ul className="search-hits">
        {hits.map(hit => (
          <li key={hit.id}>
            <button type="button" onClick={() => { if (hit.view === "journal") store.setJournal(hit.id); onNavigate(hit.view, hit.id); onClose(); }}>
              <strong>{hit.title}</strong>
              <span>{hit.subtitle}</span>
            </button>
          </li>
        ))}
      </ul>
      {q.length >= 2 && !hits.length && <p className="hint">No matches in this workspace.</p>}
    </Modal>
  );
}

function NotifyMenu({ onNavigate }: { onNavigate: (view: View) => void }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const ref = useOutside(() => setOpen(false));
  const unread = store.state.notifications.filter(n => !n.read).length;
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="icon-btn" type="button" aria-label="Notifications" onClick={() => setOpen(v => !v)}>
        <Bell size={18} />
        {unread > 0 && <i className="badge">{unread}</i>}
      </button>
      {open && (
        <div className="dropdown notify-drop">
          <div className="dropdown-head">
            <strong>Notifications</strong>
            <button className="link-btn" type="button" onClick={store.markAllRead}>Mark all read</button>
          </div>
          {store.state.notifications.slice(0, 8).map(n => (
            <button className={`notify-item ${n.read ? "" : "unread"}`} type="button" key={n.id} onClick={() => {
              store.markRead(n.id);
              onNavigate(canAccessView(store.user?.role ?? "Worker", n.view) ? n.view : homeView(store.user?.role ?? "Worker"));
              setOpen(false);
            }}>
              <b>{n.title}</b>
              <span>{n.body}</span>
            </button>
          ))}
          {!store.state.notifications.length && <p className="hint">No alerts yet.</p>}
        </div>
      )}
    </div>
  );
}

function UserMenu({ onNavigate }: { onNavigate: (view: View) => void }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const ref = useOutside(() => setOpen(false));
  const role = store.user?.role ?? "Worker";
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="user-chip" type="button" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(v => !v)}>
        <span>{store.user?.name.split(" ").map(p => p[0]).join("").slice(0, 2)}</span>
        <em>{store.user?.name}<small>{store.user?.role}</small></em>
      </button>
      {open && (
        <div className="dropdown" role="menu">
          <div className="dropdown-head user-drop-head">
            <strong>{store.user?.name}</strong>
            <span>{store.user?.email}</span>
          </div>
          {canAccessView(role, "admin") && (
            <button className="menu-row" type="button" onClick={() => { onNavigate("admin"); setOpen(false); }}>
              <ShieldCheck size={16} /> Admin Panel
            </button>
          )}
          {canAccessView(role, "settings") && (
            <button className="menu-row" type="button" onClick={() => { onNavigate("settings"); setOpen(false); }}>
              <Settings size={16} /> Settings
            </button>
          )}
          {canAccessView(role, "team") && (
            <button className="menu-row" type="button" onClick={() => { onNavigate("team"); setOpen(false); }}>
              <UsersRound size={16} /> Team & roles
            </button>
          )}
          <button className="menu-row" type="button" onClick={() => { store.logout(); setOpen(false); }}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function PrintReport() {
  const store = useStore();
  const j = store.journal;
  const acts = store.state.activities.filter(a => a.journalId === j.id);
  const labor = store.state.labor.filter(a => a.journalId === j.id);
  const issues = store.state.issues.filter(a => a.journalId === j.id);
  return (
    <section className="print-only" aria-hidden="true">
      <h1>Daily Site Journal {j.number}</h1>
      <p>{store.project.name} · {store.site.name} · {formatPrint(j.date)} · {j.shift} · {j.status}</p>
      <p>Prepared by {j.preparedBy}. Approved by {j.approvedBy || "—"}. Generated {new Date().toLocaleString("en-GB")}.</p>
      <h2>Summary</h2>
      <p>{j.summary}</p>
      <p>Weather: {j.weather.morning} / {j.weather.afternoon}. Impact: {j.weather.impact}</p>
      <h2>Activities</h2>
      <ul>{acts.map(a => <li key={a.id}>{a.name} — {a.quantity} {a.unit} at {a.location} ({a.status})</li>)}</ul>
      <h2>Labor</h2>
      <ul>{labor.map(a => <li key={a.id}>{a.trade}: {a.workers} workers, {a.hours}h ({a.company})</li>)}</ul>
      <h2>Issues</h2>
      <ul>{issues.map(a => <li key={a.id}>{a.number} {a.title} — {a.lostHours}h {a.status}</li>)}</ul>
      <h2>Sign-off</h2>
      <p>Reviewer comments: {j.reviewerComments || "None"}</p>
    </section>
  );
}

function formatPrint(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
}

function Shell() {
  const store = useStore();
  const role = store.user?.role ?? "Worker";
  const groups = allowedNav(role);
  const [view, setView] = useState<View>(() => homeView(role));
  const [toast, setToast] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (!canAccessView(role, view)) setView(homeView(role));
  }, [role, view]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 761px)");
    const close = () => { if (mq.matches) setNavOpen(false); };
    close();
    mq.addEventListener("change", close);
    return () => mq.removeEventListener("change", close);
  }, []);

  const title = nav.find(item => item.id === view)?.label ?? "Site Journal";
  const go = (next: View) => {
    if (!canAccessView(role, next)) {
      setView(homeView(role));
      setNavOpen(false);
      return;
    }
    setView(next);
    setNavOpen(false);
  };
  const unassigned = roleNeedsProjectAllocation(role) && store.visibleProjects.length === 0;
  const canJournal = canAccessView(role, "journal") && !unassigned;

  const primaryAction = () => {
    if (view === "journal") {
      const err = store.submitJournal();
      setToast(err ?? "Journal submitted for review");
      return;
    }
    store.ensureTodayJournal();
    setView("journal");
    setToast("Today's journal opened");
  };

  return (
    <div className={`app-shell ${navOpen ? "nav-open" : ""}`}>
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="sidebar-top">
          <div className="brand">
            <BrandMark />
            <div><strong>Site Journal</strong><span>{store.state.organization.name}</span><em className="side-role">{role}</em></div>
            <button className="icon-btn sidebar-close" type="button" onClick={() => setNavOpen(false)} aria-label="Close menu"><X size={18} /></button>
          </div>
          {!isSuperAdmin(role) && store.visibleProjects.length > 0 && (
          <>
          <div className="side-select">
            <span>Project</span>
            <BrandSelect
              tone="sidebar"
              ariaLabel="Project"
              value={store.project.id}
              onChange={store.setViewProject}
              options={store.visibleProjects.map(p => ({ value: p.id, label: p.name }))}
            />
          </div>
          <div className="side-select">
            <span>Site</span>
            <BrandSelect
              tone="sidebar"
              ariaLabel="Site"
              value={store.site.id}
              onChange={store.setViewSite}
              options={store.state.sites.filter(s => s.projectId === store.project.id).map(s => ({ value: s.id, label: s.name }))}
            />
          </div>
          </>
          )}
        </div>
        <nav className="nav-list">
          {groups.map(group => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map(item => {
                const Icon = item.icon;
                return (
                  <button className={`nav-item ${view === item.id ? "active" : ""}`} key={item.id} onClick={() => go(item.id)} type="button">
                    <Icon size={18} /><span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        {isSuperAdmin(role) && (
        <div className={`sync-panel ${store.online ? "online" : "offline"}`} role="status">
          {store.online ? <Wifi size={18} /> : <WifiOff size={18} />}
          <div>
            <strong>{store.online ? "Online" : "Offline field capture"}</strong>
            <span>{store.saveState}</span>
          </div>
          <i className="sync-dot" aria-hidden="true" />
        </div>
        )}
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn menu-btn" type="button" aria-label="Open menu" onClick={() => setNavOpen(true)}><Menu size={18} /></button>
            <div>
              <p className="eyebrow">{store.project.name} / {store.site.name}</p>
              <h1>{title}</h1>
            </div>
          </div>
          <div className="top-actions">
            <button className="search-box" type="button" aria-label="Search records" onClick={() => setSearchOpen(true)}>
              <Search size={18} />
              <span>Search records</span>
              <kbd>Ctrl K</kbd>
            </button>
            <div className="top-tools">
              <NotifyMenu onNavigate={go} />
              <UserMenu onNavigate={go} />
            </div>
            {canJournal && (
            <button className="primary-btn" type="button" onClick={primaryAction}>
              <ClipboardCheck size={18} />
              {view === "journal"
                ? (store.journal.status === "Draft" || store.journal.status === "Returned" || store.journal.status === "Amended" ? "Submit for review" : store.journal.status)
                : "Today's journal"}
            </button>
            )}
          </div>
        </header>
        {unassigned ? (
          <section className="panel">
            <h2>No project allocated</h2>
            <p>Your Organization Admin assigns Site Supervisors and Foremen to projects. You will see journals and usage records after you are allocated.</p>
          </section>
        ) : (
          <>
        {view === "admin" && <AdminPanel setToast={setToast} />}
        {view === "dashboard" && <Dashboard />}
        {view === "projects" && <ProjectsView setToast={setToast} />}
        {view === "journal" && <JournalWorkspace mode="journal" setToast={setToast} openJournal={() => go("journal")} />}
        {view === "history" && <JournalWorkspace mode="history" setToast={setToast} openJournal={() => go("journal")} />}
        {view === "activities" && <RegisterPage kind="activities" title="Activities" description="Quantities, locations and daily progress." />}
        {view === "resources" && <ResourcesView />}
        {view === "materials" && <RegisterPage kind="materials" title="Materials" description="Deliveries, usage, rejections and storage." />}
        {view === "safety" && <RegisterPage kind="safety" title="HSE safety" description="Toolbox talks, observations, incidents and actions." />}
        {view === "quality" && <RegisterPage kind="quality" title="Quality control" description="Inspections, tests, defects and NCRs." />}
        {view === "visitors" && <RegisterPage kind="visitors" title="Visitors" description="Site access, induction and PPE." />}
        {view === "instructions" && <RegisterPage kind="instructions" title="Instructions & RFIs" description="Site instructions, questions and responses." />}
        {view === "issues" && <RegisterPage kind="issues" title="Issues & delays" description="Cause, impact, owner and resolution." />}
        {view === "evidence" && <EvidenceView setToast={setToast} />}
        {view === "approvals" && <ApprovalsView setToast={setToast} openJournal={() => go("journal")} />}
        {view === "reports" && <ReportsView setToast={setToast} />}
        {view === "team" && <TeamView setToast={setToast} />}
        {view === "settings" && <SettingsView setToast={setToast} />}
        {view === "audit" && <AuditView />}
          </>
        )}
        <PrintReport />
      </main>
      {navOpen && <button className="nav-scrim" type="button" aria-label="Close menu" onClick={() => setNavOpen(false)} />}
      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} onNavigate={go} />}
      <div className={`toast ${toast ? "show" : ""}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}

function Root() {
  const store = useStore();
  if (!store.user) return <AuthScreen />;
  return <Shell />;
}

export function App() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  );
}
