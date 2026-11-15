import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, ArrowLeft, BarChart3, Bell, Building2, CalendarDays, Camera, CheckCircle2, ClipboardCheck,
  Eye, FileText, HardHat, HeartPulse, History, KeyRound, LayoutDashboard, ListChecks, LockKeyhole,
  LogOut, Mail, MapPinned, Menu, PackageCheck, Phone, Search, Settings, ShieldCheck, UserCog, UsersRound, Wifi, WifiOff, X
} from "lucide-react";
import type { RoleName, View } from "./types";
import { StoreProvider, canAccessView, homeView, isSuperAdmin, roleNeedsProjectAllocation, useStore, viewsForRole } from "./store";
import { roleToSlug } from "./permissions";
import { AdminPanel, ForcePasswordScreen, type OperatorPage } from "./admin";
import { RegisterPage } from "./records";
import { JournalWorkspace } from "./journal";
import {
  ApprovalsView, AuditView, Dashboard, EvidenceView, ProjectsView, ReportsView,
  ResourcesView, SettingsView, TeamView
} from "./workspace";
import { Modal, BrandMark, BrandSelect, PasswordInput, useOutside } from "./ui";

const operatorViews: OperatorPage[] = ["health", "admins", "security", "workspace", "support", "activity"];

const navGroups: Array<{ label: string; items: Array<{ id: View; label: string; icon: typeof LayoutDashboard }> }> = [
  {
    label: "Operator",
    items: [
      { id: "health", label: "Health", icon: HeartPulse },
      { id: "admins", label: "Company admins", icon: UserCog },
      { id: "security", label: "Security", icon: LockKeyhole },
      { id: "workspace", label: "Workspace", icon: Settings },
      { id: "support", label: "Support inspect", icon: Eye },
      { id: "activity", label: "Activity", icon: ListChecks }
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
  const [mode, setMode] = useState<"login" | "forgot" | "reset">(() => {
    if (typeof window !== "undefined" && window.location.hash.includes("reset-password")) return "reset";
    return "login";
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState(() => {
    if (typeof window !== "undefined") {
      const match = window.location.href.match(/token=([a-zA-Z0-9_-]+)/);
      return match ? match[1] : "";
    }
    return "";
  });
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [generatedLink, setGeneratedLink] = useState("");
  const [busy, setBusy] = useState(false);

  const submitLogin = async () => {
    setError("");
    setSuccess("");
    setBusy(true);
    const err = await store.login(email, password);
    setBusy(false);
    setError(err ?? "");
  };

  const submitForgot = async () => {
    setError("");
    setSuccess("");
    setGeneratedLink("");
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    setBusy(true);
    const res = await store.forgotPassword(email.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
    } else {
      setSuccess(res.message);
      if (res.token) {
        setResetToken(res.token);
        setGeneratedLink(res.resetLink || `/#reset-password?token=${res.token}`);
      }
    }
  };

  const submitReset = async () => {
    setError("");
    setSuccess("");
    if (!resetToken.trim()) {
      setError("Reset token is required.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const err = await store.resetPasswordWithToken(resetToken.trim(), newPassword);
    setBusy(false);
    if (err) {
      setError(err);
    } else {
      setSuccess("Your password has been successfully reset! You can now sign in.");
      setPassword(newPassword);
      setTimeout(() => {
        setMode("login");
        setError("");
      }, 1800);
    }
  };

  return (
    <main className="auth-screen">
      <section className="auth-visual">
        <div className="brand auth-brand">
          <BrandMark />
          <div>
            <strong>Site Journal</strong>
            <span>Record work. Prove progress. Control approvals.</span>
          </div>
        </div>
        <div className="auth-copy">
          <p className="eyebrow">Digital construction diary</p>
          <h1>One auditable record for every project day.</h1>
          <div className="auth-grid">
            <span><ShieldCheck size={17} />Roles, workflow and audit</span>
            <span><Camera size={17} />Timestamped evidence</span>
            <span><Wifi size={17} />Shared server record</span>
            <span><FileText size={17} />PDF / CSV reports</span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        {mode === "login" && (
          <form onSubmit={e => { e.preventDefault(); void submitLogin(); }}>
            <h2>Welcome back</h2>
            <p>Sign in with your workspace account.</p>
            <label>Email<input value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" /></label>
            <label>Password<PasswordInput value={password} onChange={setPassword} autoComplete="current-password" /></label>
            {error && <p className="form-error">{error}</p>}
            {success && <p className="form-success">{success}</p>}
            <button className="primary-btn wide-btn" type="submit" disabled={busy}>
              <LockKeyhole size={18} /> {busy ? "Signing in\u2026" : "Login to workspace"}
            </button>
            <div className="auth-options-row">
              <button
                type="button"
                className="link-btn auth-forgot-link"
                onClick={() => { setMode("forgot"); setError(""); setSuccess(""); }}
              >
                Forgot your password?
              </button>
            </div>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={e => { e.preventDefault(); void submitForgot(); }}>
            <button
              type="button"
              className="link-btn back-btn"
              onClick={() => { setMode("login"); setError(""); setSuccess(""); }}
            >
              <ArrowLeft size={16} /> Back to sign in
            </button>
            <h2>Reset your password</h2>
            <p>Enter your account email. We will send you a secure link to reset your password yourself without waiting for an administrator.</p>
            <label>Account Email<input type="email" placeholder="name@company.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
            {error && <p className="form-error">{error}</p>}
            {success && (
              <div className="auth-success-box">
                <CheckCircle2 size={20} className="success-icon" />
                <div>
                  <strong>{success}</strong>
                  {generatedLink && (
                    <div className="auth-reset-callout">
                      <p>Direct reset link ready:</p>
                      <button
                        type="button"
                        className="primary-btn compact-btn"
                        onClick={() => { setMode("reset"); setError(""); }}
                      >
                        <KeyRound size={14} /> Open Password Reset Form
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
            {!success && (
              <button className="primary-btn wide-btn" type="submit" disabled={busy}>
                <Mail size={18} /> {busy ? "Generating reset link\u2026" : "Send password reset link"}
              </button>
            )}
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={e => { e.preventDefault(); void submitReset(); }}>
            <button
              type="button"
              className="link-btn back-btn"
              onClick={() => { setMode("login"); setError(""); setSuccess(""); }}
            >
              <ArrowLeft size={16} /> Back to sign in
            </button>
            <h2>Set new password</h2>
            <p>Choose a secure new password of at least 8 characters for your workspace account.</p>
            <label>Reset Token / Code<input placeholder="Paste token if not prefilled" value={resetToken} onChange={e => setResetToken(e.target.value)} /></label>
            <label>New Password<PasswordInput value={newPassword} onChange={setNewPassword} autoComplete="new-password" /></label>
            <label>Confirm Password<PasswordInput value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" /></label>
            {error && <p className="form-error">{error}</p>}
            {success && <p className="form-success">{success}</p>}
            <button className="primary-btn wide-btn" type="submit" disabled={busy}>
              <KeyRound size={18} /> {busy ? "Updating password\u2026" : "Save new password & sign in"}
            </button>
          </form>
        )}
      </section>

      <footer className="auth-footer">
        <div className="auth-footer-inner">
          <div className="auth-footer-contact">
            <a href="mailto:info@teletechrwanda.com" className="auth-footer-link">
              <Mail size={14} /> info@teletechrwanda.com
            </a>
            <span className="auth-footer-divider">|</span>
            <a href="tel:+250785043355" className="auth-footer-link">
              <Phone size={14} /> +250 785 043 355
            </a>
            <span className="auth-footer-divider">|</span>
            <a href="https://wa.me/250785043355" className="auth-footer-link auth-footer-wa" target="_blank" rel="noopener noreferrer">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
              WhatsApp
            </a>
          </div>
          <div className="auth-footer-right">
            <a href="#privacy" className="auth-footer-legal-link">Privacy Policy</a>
            <span className="auth-footer-sep">·</span>
            <a href="#terms" className="auth-footer-legal-link">Terms &amp; Conditions</a>
            <span className="auth-footer-sep">·</span>
            <a href="#cookies" className="auth-footer-legal-link">Cookie Policy</a>
            <span className="auth-footer-sep auth-footer-sep--wide">|</span>
            <span className="auth-footer-copy">&copy; {new Date().getFullYear()} TeleTech Solutions Ltd</span>
          </div>
        </div>
      </footer>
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
          {canAccessView(role, "health") && (
            <button className="menu-row" type="button" onClick={() => { onNavigate("health"); setOpen(false); }}>
              <HeartPulse size={16} /> Health
            </button>
          )}
          {canAccessView(role, "security") && (
            <button className="menu-row" type="button" onClick={() => { onNavigate("security"); setOpen(false); }}>
              <LockKeyhole size={16} /> Security
            </button>
          )}
          {canAccessView(role, "workspace") && (
            <button className="menu-row" type="button" onClick={() => { onNavigate("workspace"); setOpen(false); }}>
              <Settings size={16} /> Workspace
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
          <button className="menu-row" type="button" onClick={() => { void store.logout(); setOpen(false); }}>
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
  const roleSlug = roleToSlug(role);
  const groups = allowedNav(role);

  // ── Role-based & Hash URL routing (e.g. /project-manager/#dashboard, /site-supervisor/#journal, /role/#dashboard) ──
  const parseCurrentView = (): View => {
    const hash = window.location.hash.replace("#", "") as View;
    const allowed = navGroups.flatMap(g => g.items).map(i => i.id);
    if (hash && allowed.includes(hash) && canAccessView(role, hash)) return hash;
    return homeView(role);
  };

  const [view, setView] = useState<View>(parseCurrentView);
  const [toast, setToast] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  // Sync role & view → full URL path and hash
  useEffect(() => {
    const targetPath = `/${roleSlug}/#${view}`;
    const currentFull = (window.location.pathname + window.location.hash).replace(/\/+/g, "/");
    if (currentFull !== targetPath) {
      window.history.pushState(null, "", targetPath);
    }
  }, [view, roleSlug]);

  // Sync URL changes (back/forward or hash change) → view
  useEffect(() => {
    const onPop = () => setView(parseCurrentView());
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPop);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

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
        if (!isSuperAdmin(role)) setSearchOpen(true);
      }
      if (e.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [role]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 761px)");
    const close = () => { if (mq.matches) setNavOpen(false); };
    close();
    mq.addEventListener("change", close);
    return () => mq.removeEventListener("change", close);
  }, []);

  useEffect(() => {
    const label = nav.find(n => n.id === view)?.label ?? "Dashboard";
    document.title = `${label} \u2014 Site Journal`;
  }, [view]);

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
      void store.submitJournal().then(err => setToast(err ?? "Journal submitted for review"));
      return;
    }
    void store.ensureTodayJournal().then(() => {
      setView("journal");
      setToast("Today's journal opened");
    }).catch(() => setToast("Could not open today's journal"));
  };

  return (
    <div className={`app-shell ${navOpen ? "nav-open" : ""}`}>
      <aside className="sidebar" aria-label="Primary navigation">

        {/* ── Brand ─────────────────────────────── */}
        <div className="sidebar-brand">
          <div className="brand">
            <BrandMark />
            <div>
              <strong>Site Journal</strong>
              <span>{store.state.organization.name}</span>
            </div>
          </div>
          <button className="icon-btn sidebar-close" type="button" onClick={() => setNavOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>

        {/* ── Role badge ─────────────────────────── */}
        <div className="sidebar-role-badge">
          <em>{role}</em>
        </div>

        {/* ── Context selectors ─────────────────── */}
        {!isSuperAdmin(role) && store.visibleProjects.length > 0 && (
          <div className="sidebar-context">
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
          </div>
        )}

        {/* ── Navigation ────────────────────────── */}
        <nav className="nav-list">
          {groups.map(group => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map(item => {
                const Icon = item.icon;
                return (
                  <button className={`nav-item ${view === item.id ? "active" : ""}`} key={item.id} onClick={() => go(item.id)} type="button" aria-current={view === item.id ? "page" : undefined}>
                    <Icon size={17} /><span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* ── Sync status (Super Admin only) ──── */}
        {isSuperAdmin(role) && (
          <div className={`sync-panel ${store.online ? "online" : "offline"}`} role="status">
            {store.online ? <Wifi size={16} /> : <WifiOff size={16} />}
            <div>
              <strong>{store.online ? "Online" : "Offline"}</strong>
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
              <p className="eyebrow">
                {isSuperAdmin(role)
                  ? store.state.organization.name
                  : <span className="breadcrumb"><span>{store.state.organization.name}</span><span className="bc-sep">›</span><span>{store.project.name}</span><span className="bc-sep">›</span><span>{store.site.name}</span></span>
                }
              </p>
              <h1>{title}</h1>
            </div>
          </div>
          <div className="top-actions">
            {!isSuperAdmin(role) && (
            <button className="search-box" type="button" aria-label="Search records" onClick={() => setSearchOpen(true)}>
              <Search size={18} />
              <span>Search records</span>
              <kbd>Ctrl K</kbd>
            </button>
            )}
            <div className="top-tools">
              {!isSuperAdmin(role) && <NotifyMenu onNavigate={go} />}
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
        {operatorViews.includes(view as OperatorPage) && <AdminPanel setToast={setToast} page={view as OperatorPage} />}
        {view === "dashboard" && <Dashboard onNavigate={go} />}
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
        {!isSuperAdmin(role) && <PrintReport />}
      </main>
      {navOpen && <button className="nav-scrim" type="button" aria-label="Close menu" onClick={() => setNavOpen(false)} />}
      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} onNavigate={go} />}
      <div className={`toast ${toast ? "show" : ""}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}

function Root() {
  const store = useStore();
  if (!store.ready) {
    return (
      <div className="app-loading">
        <BrandMark />
        <p>Loading workspace\u2026</p>
      </div>
    );
  }
  if (!store.user) return <AuthScreen />;
  if (store.user.mustChangePassword) return <ForcePasswordScreen />;
  return <Shell />;
}

export function App() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  );
}
