import { useCallback, useEffect, useMemo, useState } from "react";
import { Database, KeyRound, LogOut, Pencil, RefreshCw, ShieldAlert, Unlock, UserPlus, UserX } from "lucide-react";
import { api, messageOf } from "./api";
import type { Issue, Journal, User } from "./types";
import {
  formatDate, formatWhen, uid, useStore
} from "./store";
import {
  AuditLogPanel
} from "./workspace";
import { BrandMark, BrandSelect, DataTable, EmptyState, Field, FormGrid, Modal, PasswordInput, StatusBadge } from "./ui";

export type OperatorPage = "health" | "admins" | "security" | "workspace" | "support" | "activity";

type OpsSession = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  ip: string;
  createdAt: string;
  expiresAt: string;
  current: boolean;
};

type OpsSnapshot = {
  api: string;
  database: string;
  startedAt: string;
  uptimeSeconds?: number;
  dbBytes: number;
  dbUpdatedAt: string;
  uploadsBytes: number;
  uploadFiles: number;
  backup: { at: string; file: string; bytes: number } | null;
  activeSessions: OpsSession[];
  failedLogins24h: number;
  lockedAccounts: User[];
  orgAdmins: User[];
  errors: Array<{ at: string; message: string }>;
};

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUptime(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${Math.max(minutes, 0)}m`;
}

function accountLocked(user: User) {
  return Boolean(user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now());
}

function lastSeen(user: User) {
  return user.lastLoginAt ? formatWhen(user.lastLoginAt) : "Never";
}

function backupIsStale(ops: OpsSnapshot | null) {
  if (!ops?.backup?.at) return true;
  return Date.now() - new Date(ops.backup.at).getTime() > 7 * 24 * 60 * 60 * 1000;
}

function matchesPerson(user: User, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [user.name, user.email, user.role, user.phone, user.title].join(" ").toLowerCase().includes(q);
}

function validEmail(value: string) {
  return value.includes("@") && value.includes(".");
}

export function AdminPanel({ setToast, page }: { setToast: (msg: string) => void; page: OperatorPage }) {
  const [ops, setOps] = useState<OpsSnapshot | null>(null);
  const [opsError, setOpsError] = useState("");
  const [opsBusy, setOpsBusy] = useState(false);

  const loadOps = useCallback(async (silent = false) => {
    if (!silent) setOpsBusy(true);
    setOpsError("");
    try {
      setOps(await api<OpsSnapshot>("/api/admin/ops"));
    } catch (error) {
      setOpsError(messageOf(error, "Could not load operator status"));
    } finally {
      if (!silent) setOpsBusy(false);
    }
  }, []);

  useEffect(() => {
    if (page === "health" || page === "admins" || page === "security") void loadOps();
  }, [loadOps, page]);

  useEffect(() => {
    if (page !== "health") return undefined;
    const timer = window.setInterval(() => void loadOps(true), 30000);
    return () => window.clearInterval(timer);
  }, [loadOps, page]);

  return (
    <section className="stack-panels">
      {page === "health" && (
        <>
          <div className="ops-banner">
            <p>API, database, sessions and backups for this server. Site journals stay with field roles.</p>
            <button className="secondary-btn" type="button" disabled={opsBusy} onClick={() => void loadOps()}>
              <RefreshCw size={16} /> {opsBusy ? "Refreshing…" : "Refresh status"}
            </button>
          </div>
          <HealthTab ops={ops} error={opsError} setToast={setToast} onRefresh={loadOps} />
        </>
      )}
      {page === "admins" && <CompanyAdminsTab ops={ops} setToast={setToast} onRefresh={loadOps} />}
      {page === "security" && <SecurityTab ops={ops} setToast={setToast} onRefresh={loadOps} />}
      {page === "workspace" && <WorkspaceTab setToast={setToast} />}
      {page === "support" && <SupportTab />}
      {page === "activity" && (
        <AuditLogPanel title="Activity log" hint="Check every login, account change, journal workflow and project edit. Filter by actor, action, entity and date." />
      )}
    </section>
  );
}

function HealthTab({
  ops,
  error,
  setToast,
  onRefresh
}: {
  ops: OpsSnapshot | null;
  error: string;
  setToast: (msg: string) => void;
  onRefresh: (silent?: boolean) => Promise<void>;
}) {
  const store = useStore();
  const [backingUp, setBackingUp] = useState(false);
  const [busyId, setBusyId] = useState("");
  const dbOk = ops?.database === "ok";
  const staleBackup = backupIsStale(ops);
  const backupAt = ops?.backup?.at ? formatWhen(ops.backup.at) : "No backup yet";
  const locked = ops?.lockedAccounts ?? store.state.users.filter(accountLocked);

  const runBackup = async () => {
    setBackingUp(true);
    try {
      const backup = await api<{ file: string }>("/api/admin/backup", { method: "POST" });
      setToast(`Backup saved: ${backup.file}`);
      await onRefresh(true);
    } catch (err) {
      setToast(messageOf(err, "Backup failed"));
    } finally {
      setBackingUp(false);
    }
  };

  const endSession = async (session: OpsSession) => {
    setBusyId(session.id);
    const err = await store.revokeSession(session.id);
    setBusyId("");
    setToast(err ?? `Signed out ${session.name}`);
    if (!err) await onRefresh(true);
  };

  const unlock = async (user: User) => {
    setBusyId(user.id);
    const err = await store.unlockAccount(user.id);
    setBusyId("");
    setToast(err ?? `${user.name} unlocked`);
    if (!err) await onRefresh(true);
  };

  return (
    <>
      {error && <p className="form-error">{error}</p>}
      <div className="metric-grid">
        <article className={`metric ${store.online && ops?.api === "ok" ? "good" : "warn"}`}>
          <span>API</span>
          <strong>{ops?.api === "ok" && store.online ? "Online" : store.online ? "Check" : "Offline"}</strong>
          <em>{typeof ops?.uptimeSeconds === "number" ? `Up ${formatUptime(ops.uptimeSeconds)}` : store.saveState}</em>
        </article>
        <article className={`metric ${dbOk ? "good" : "danger"}`}>
          <span>Database</span>
          <strong>{ops?.database ?? "…"}</strong>
          <em>{ops?.dbUpdatedAt ? `Updated ${formatWhen(ops.dbUpdatedAt)}` : "Waiting for status"}</em>
        </article>
        <article className={`metric ${(ops?.failedLogins24h ?? 0) ? "warn" : "good"}`}>
          <span>Failed logins (24h)</span>
          <strong>{ops?.failedLogins24h ?? "—"}</strong>
          <em>Five failures lock an account for 15 minutes</em>
        </article>
        <article className={`metric ${locked.length ? "danger" : "good"}`}>
          <span>Locked accounts</span>
          <strong>{locked.length || "0"}</strong>
          <em>{locked.length ? "Unlock them below" : "No lockouts right now"}</em>
        </article>
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Storage & backup</h2>
            <p>SQLite database and photo files live on this server. Take a snapshot before a demo reset or an upgrade.</p>
          </div>
          <button className="primary-btn" type="button" disabled={backingUp} onClick={() => void runBackup()}>
            <Database size={16} /> {backingUp ? "Copying…" : "Backup now"}
          </button>
        </div>
        <div className="resource-snapshot">
          <article>
            <span>Database</span>
            <strong>{ops ? formatBytes(ops.dbBytes) : "—"}</strong>
            <em>{ops?.dbUpdatedAt ? `Updated ${formatWhen(ops.dbUpdatedAt)}` : "Not found"}</em>
          </article>
          <article>
            <span>Photo disk</span>
            <strong>{ops ? formatBytes(ops.uploadsBytes) : "—"}</strong>
            <em>{ops ? `${ops.uploadFiles} files in uploads` : "—"}</em>
          </article>
          <article className={staleBackup ? "warn-tile" : ""}>
            <span>Last backup</span>
            <strong>{backupAt}</strong>
            <em>{ops?.backup ? `${ops.backup.file} · ${formatBytes(ops.backup.bytes)}` : "No snapshot on disk yet"}</em>
          </article>
          <article>
            <span>Signed-in sessions</span>
            <strong>{ops?.activeSessions.length ?? "—"}</strong>
            <em>{store.saveState}</em>
          </article>
        </div>
        {staleBackup && (
          <p className="warn-copy">No backup in the last 7 days. Take a snapshot before you change the workspace or reset the demo.</p>
        )}
      </div>
      {locked.length > 0 && (
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Locked accounts</h2>
              <p>These people cannot sign in until the lock expires or you unlock them.</p>
            </div>
          </div>
          <DataTable
            headers={["Account", "Role", "Failed", "Until", ""]}
            rows={locked.map(user => [
              `${user.name} · ${user.email}`,
              user.role,
              String(user.failedLogins ?? 0),
              user.lockedUntil ? formatWhen(user.lockedUntil) : "—",
              <button
                key={user.id}
                className="secondary-btn compact-btn"
                type="button"
                disabled={busyId === user.id}
                onClick={() => void unlock(user)}
              >
                <Unlock size={14} /> Unlock
              </button>
            ])}
          />
        </div>
      )}
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Who is signed in</h2>
            <p>Active sessions on this server. End a session if a device was left open or stolen.</p>
          </div>
        </div>
        <DataTable
          headers={["Person", "Role", "Session started", "Last login", "IP", ""]}
          rows={(ops?.activeSessions ?? []).map(session => {
            const user = store.state.users.find(u => u.id === session.userId);
            return [
              `${session.name}${session.current ? " (you)" : ""}`,
              session.role,
              formatWhen(session.createdAt),
              user ? lastSeen(user) : "—",
              session.ip || "—",
              session.current ? (
                <span key={session.id} className="muted-chip">This browser</span>
              ) : (
                <button
                  key={session.id}
                  className="secondary-btn compact-btn"
                  type="button"
                  disabled={busyId === session.id}
                  onClick={() => void endSession(session)}
                >
                  <LogOut size={14} /> Sign out
                </button>
              )
            ];
          })}
          empty={<EmptyState title="No active sessions" hint="Sign-ins appear here while cookies are valid." />}
        />
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Recent server errors</h2>
            <p>In-memory list from this API process. It clears when the server restarts.</p>
          </div>
        </div>
        <DataTable
          headers={["When", "Message"]}
          rows={(ops?.errors ?? []).map(item => [formatWhen(item.at), item.message])}
          empty={<EmptyState title="No errors recorded" hint="Failed requests will show here for Super Admin." />}
        />
      </div>
    </>
  );
}

function CompanyAdminsTab({
  ops,
  setToast,
  onRefresh
}: {
  ops: OpsSnapshot | null;
  setToast: (msg: string) => void;
  onRefresh: (silent?: boolean) => Promise<void>;
}) {
  const store = useStore();
  const admins = store.state.users.filter(u => u.role === "Organization Admin");
  const activeAdmins = admins.filter(u => u.active).length;
  const signedIn = new Set((ops?.activeSessions ?? []).map(s => s.userId));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [formError, setFormError] = useState("");
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [confirmUser, setConfirmUser] = useState<User | null>(null);
  const [resetPass, setResetPass] = useState("");
  const [draft, setDraft] = useState({ name: "", email: "", phone: "", password: "" });
  const [editDraft, setEditDraft] = useState({ name: "", email: "", phone: "" });

  const afterChange = async (err: string | null, ok: string) => {
    setToast(err ?? ok);
    if (!err) await onRefresh(true);
    return !err;
  };

  const registerAdmin = async () => {
    setFormError("");
    if (!draft.name.trim()) {
      setFormError("Full name is required.");
      return;
    }
    if (!validEmail(draft.email.trim())) {
      setFormError("Enter a valid email address.");
      return;
    }
    if (draft.password.trim().length < 8) {
      setFormError("Temporary password must be at least 8 characters.");
      return;
    }
    setBusy("invite");
    const err = await store.inviteUser({
      id: uid("user"),
      name: draft.name.trim(),
      email: draft.email.trim(),
      password: draft.password,
      role: "Organization Admin",
      title: "Organization Admin",
      phone: draft.phone.trim(),
      active: true,
      mustChangePassword: true
    });
    setBusy("");
    if (err) {
      setFormError(err);
      return;
    }
    setToast(`${draft.name.trim()} invited as Organization Admin`);
    setOpen(false);
    setDraft({ name: "", email: "", phone: "", password: "" });
    await onRefresh(true);
  };

  const saveEdit = async () => {
    if (!editUser) return;
    setFormError("");
    if (!editDraft.name.trim()) {
      setFormError("Full name is required.");
      return;
    }
    if (!validEmail(editDraft.email.trim())) {
      setFormError("Enter a valid email address.");
      return;
    }
    setBusy("edit");
    const err = await store.updateUser(editUser.id, {
      name: editDraft.name.trim(),
      email: editDraft.email.trim(),
      phone: editDraft.phone.trim()
    });
    setBusy("");
    if (err) {
      setFormError(err);
      return;
    }
    setToast(`${editDraft.name.trim()} updated`);
    setEditUser(null);
    await onRefresh(true);
  };

  const saveReset = async () => {
    if (!resetUser) return;
    setFormError("");
    if (resetPass.trim().length < 8) {
      setFormError("Password must be at least 8 characters.");
      return;
    }
    setBusy("reset");
    const err = await store.resetPassword(resetUser.email, resetPass);
    setBusy("");
    if (err) {
      setFormError(err);
      return;
    }
    setToast(`Password updated for ${resetUser.name}`);
    setResetUser(null);
    setResetPass("");
    await onRefresh(true);
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <div>
          <h2>Organization Admins</h2>
          <p>Register the company admin, keep them able to sign in, and step in only when they are locked out or a password is lost.</p>
        </div>
        <button className="primary-btn" type="button" onClick={() => { setFormError(""); setOpen(true); }}>
          <UserPlus size={17} /> Invite Organization Admin
        </button>
      </div>
      <div className="admin-cards">
        {admins.map(user => {
          const locked = accountLocked(user);
          const lastAdmin = user.active && activeAdmins <= 1;
          return (
            <article key={user.id} className={`admin-card ${user.active ? "" : "inactive"}`}>
              <div className="admin-card-head">
                <div>
                  <strong>{user.name}</strong>
                  <span>{user.email}</span>
                </div>
                <div className="admin-flags">
                  {user.active ? <StatusBadge status="Active" /> : <span className="flag-chip danger">Deactivated</span>}
                  {locked && <span className="flag-chip danger">Locked</span>}
                  {user.mustChangePassword && <span className="flag-chip warn">Must change password</span>}
                  {signedIn.has(user.id) && <span className="muted-chip">Signed in</span>}
                </div>
              </div>
              <div className="admin-card-meta">
                <span>Last login {lastSeen(user)}</span>
                <span>{user.phone || "No phone"}</span>
                <span>{locked ? `Locked until ${formatWhen(user.lockedUntil!)}` : (user.failedLogins ? `${user.failedLogins} failed sign-ins` : "Clear")}</span>
              </div>
              <div className="row-actions">
                <button className="secondary-btn compact-btn" type="button" onClick={() => {
                  setFormError("");
                  setEditDraft({ name: user.name, email: user.email, phone: user.phone });
                  setEditUser(user);
                }}>
                  <Pencil size={14} /> Edit
                </button>
                <button className="secondary-btn compact-btn" type="button" onClick={() => { setFormError(""); setResetPass(""); setResetUser(user); }}>
                  <KeyRound size={14} /> Reset password
                </button>
                {locked && (
                  <button className="secondary-btn compact-btn" type="button" disabled={busy === user.id} onClick={async () => {
                    setBusy(user.id);
                    await afterChange(await store.unlockAccount(user.id), `${user.name} unlocked`);
                    setBusy("");
                  }}>
                    <Unlock size={14} /> Unlock
                  </button>
                )}
                <button className="secondary-btn compact-btn" type="button" disabled={busy === user.id} onClick={async () => {
                  setBusy(user.id);
                  await afterChange(await store.revokeSessions(user.id), `Sessions revoked for ${user.name}`);
                  setBusy("");
                }}>
                  <LogOut size={14} /> Sign out
                </button>
                <button className="secondary-btn compact-btn" type="button" disabled={busy === user.id} onClick={async () => {
                  setBusy(user.id);
                  await afterChange(await store.requirePasswordChange(user.id), `${user.name} must change password on next sign-in`);
                  setBusy("");
                }}>
                  <ShieldAlert size={14} /> Force password
                </button>
                <button
                  className="secondary-btn compact-btn"
                  type="button"
                  disabled={lastAdmin && user.active}
                  title={lastAdmin && user.active ? "Keep at least one active Organization Admin" : undefined}
                  onClick={() => setConfirmUser(user)}
                >
                  <UserX size={14} /> {user.active ? "Deactivate" : "Activate"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {!admins.length && (
        <EmptyState title="No Organization Admin yet" hint="Invite one so they can run projects, team and journals." />
      )}
      {open && (
        <Modal title="Invite Organization Admin" onClose={() => setOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" disabled={busy === "invite"} onClick={() => void registerAdmin()}>
              {busy === "invite" ? "Creating…" : "Create account"}
            </button>
          </>
        }>
          <FormGrid>
            <Field label="Full name"><input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Email"><input value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} /></Field>
            <Field label="Phone"><input value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} /></Field>
            <Field label="Temporary password"><PasswordInput value={draft.password} onChange={value => setDraft({ ...draft, password: value })} autoComplete="new-password" /></Field>
          </FormGrid>
          {formError && <p className="form-error">{formError}</p>}
          <p className="hint">They will be asked to set their own password on first sign-in. Super Admin does not fill journals for them.</p>
        </Modal>
      )}
      {editUser && (
        <Modal title={`Edit · ${editUser.name}`} onClose={() => setEditUser(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setEditUser(null)}>Cancel</button>
            <button className="primary-btn" type="button" disabled={busy === "edit"} onClick={() => void saveEdit()}>
              {busy === "edit" ? "Saving…" : "Save"}
            </button>
          </>
        }>
          <FormGrid>
            <Field label="Full name"><input value={editDraft.name} onChange={e => setEditDraft({ ...editDraft, name: e.target.value })} /></Field>
            <Field label="Email"><input value={editDraft.email} onChange={e => setEditDraft({ ...editDraft, email: e.target.value })} /></Field>
            <Field label="Phone"><input value={editDraft.phone} onChange={e => setEditDraft({ ...editDraft, phone: e.target.value })} /></Field>
          </FormGrid>
          {formError && <p className="form-error">{formError}</p>}
        </Modal>
      )}
      {resetUser && (
        <Modal title={`Reset password · ${resetUser.name}`} onClose={() => setResetUser(null)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setResetUser(null)}>Cancel</button>
            <button className="primary-btn" type="button" disabled={busy === "reset"} onClick={() => void saveReset()}>
              {busy === "reset" ? "Saving…" : "Save password"}
            </button>
          </>
        }>
          <p className="hint">{resetUser.email}. They must change this password at next sign-in.</p>
          <Field label="New password"><PasswordInput value={resetPass} onChange={setResetPass} autoComplete="new-password" /></Field>
          {formError && <p className="form-error">{formError}</p>}
        </Modal>
      )}
      {confirmUser && (
        <Modal
          title={confirmUser.active ? `Deactivate ${confirmUser.name}?` : `Activate ${confirmUser.name}?`}
          onClose={() => setConfirmUser(null)}
          footer={
            <>
              <button className="secondary-btn" type="button" onClick={() => setConfirmUser(null)}>Cancel</button>
              <button className="primary-btn" type="button" disabled={busy === "toggle"} onClick={async () => {
                setBusy("toggle");
                const ok = await afterChange(
                  await store.updateUser(confirmUser.id, { active: !confirmUser.active }),
                  confirmUser.active ? `${confirmUser.name} deactivated` : `${confirmUser.name} activated`
                );
                setBusy("");
                if (ok) setConfirmUser(null);
              }}>
                {confirmUser.active ? "Deactivate" : "Activate"}
              </button>
            </>
          }
        >
          <p className="hint">
            {confirmUser.active
              ? "They will not be able to sign in. Keep at least one active Organization Admin."
              : "They will be able to sign in again with their existing password."}
          </p>
        </Modal>
      )}
    </div>
  );
}

function SecurityTab({
  ops,
  setToast,
  onRefresh
}: {
  ops: OpsSnapshot | null;
  setToast: (msg: string) => void;
  onRefresh: (silent?: boolean) => Promise<void>;
}) {
  const store = useStore();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"admins" | "all">("admins");
  const [busyId, setBusyId] = useState("");
  const logins = store.state.auditLogs.filter(a => a.action === "Login" || a.action === "Failed login" || a.action === "Logout").slice(0, 30);
  const locked = store.state.users.filter(accountLocked);
  const people = useMemo(() => {
    return store.state.users.filter(user => {
      if (scope === "admins" && user.role !== "Super Admin" && user.role !== "Organization Admin") return false;
      return matchesPerson(user, query);
    });
  }, [query, scope, store.state.users]);

  const run = async (id: string, work: () => Promise<string | null>, ok: string) => {
    setBusyId(id);
    const err = await work();
    setBusyId("");
    setToast(err ?? ok);
    if (!err) await onRefresh(true);
  };

  return (
    <>
      <div className="grid-two">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Your password</h2>
              <p>Change the Super Admin password on this account. Other sessions stay signed in until you revoke them.</p>
            </div>
          </div>
          <ChangePasswordForm setToast={setToast} />
        </div>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Lockouts</h2>
              <p>Five failed sign-ins lock an account for 15 minutes. Unlock here if someone is stuck, including field accounts.</p>
            </div>
          </div>
          <DataTable
            headers={["Account", "Role", "Failed", "Until", ""]}
            rows={locked.map(user => [
              `${user.name} · ${user.email}`,
              user.role,
              String(user.failedLogins ?? 0),
              user.lockedUntil ? formatWhen(user.lockedUntil) : "—",
              <button
                key={user.id}
                className="secondary-btn compact-btn"
                type="button"
                disabled={busyId === user.id}
                onClick={() => void run(user.id, () => store.unlockAccount(user.id), `${user.name} unlocked`)}
              >
                <Unlock size={14} /> Unlock
              </button>
            ])}
            empty={<EmptyState title="No lockouts" hint="Accounts lock after five failed sign-ins." />}
          />
          <p className="hint">Failed logins in the last 24 hours: {ops?.failedLogins24h ?? 0}.</p>
        </div>
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Force password & revoke sessions</h2>
            <p>Use this when a device is lost or an account may be compromised. Company admins are the default list; open everyone if a field account is locked out.</p>
          </div>
        </div>
        <div className="filter-bar">
          <Field label="Search">
            <input className="filter-input" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, email or role" />
          </Field>
          <Field label="Show">
            <BrandSelect
              value={scope}
              onChange={value => setScope(value as "admins" | "all")}
              options={[
                { value: "admins", label: "Super Admin & company admins" },
                { value: "all", label: "Everyone" }
              ]}
            />
          </Field>
        </div>
        <DataTable
          headers={["Person", "Role", "Last login", "Flags", ""]}
          rows={people.map(user => [
            user.name,
            user.role,
            lastSeen(user),
            [
              !user.active ? "Deactivated" : "",
              accountLocked(user) ? "Locked" : "",
              user.mustChangePassword ? "Must change password" : "",
              user.failedLogins ? `${user.failedLogins} failed` : ""
            ].filter(Boolean).join(" · ") || "Clear",
            <span className="row-actions" key={user.id}>
              <button
                className="secondary-btn compact-btn"
                type="button"
                disabled={busyId === user.id}
                onClick={() => void run(user.id, () => store.requirePasswordChange(user.id), `${user.name} must change password on next sign-in`)}
              >
                <KeyRound size={14} /> Force password
              </button>
              <button
                className="secondary-btn compact-btn"
                type="button"
                disabled={busyId === user.id}
                onClick={() => void run(user.id, () => store.revokeSessions(user.id), `Sessions revoked for ${user.name}`)}
              >
                <ShieldAlert size={14} /> Revoke sessions
              </button>
            </span>
          ])}
          empty={<EmptyState title="No matching accounts" hint="Try a different search, or show everyone to include field roles." />}
        />
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Login history</h2>
            <p>Successful sign-ins, failed attempts and sign-outs from the activity log.</p>
          </div>
        </div>
        <DataTable
          headers={["When", "Actor", "Action", "Detail"]}
          rows={logins.map(a => [formatWhen(a.at), a.actor, a.action, a.detail])}
          empty={<EmptyState title="No login events yet" hint="Sign-ins are written to the activity log automatically." />}
        />
      </div>
    </>
  );
}

function ChangePasswordForm({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const [currentPassword, setCurrent] = useState("");
  const [nextPassword, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    if (nextPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (nextPassword !== confirm) {
      setError("New passwords do not match.");
      return;
    }
    setBusy(true);
    const err = await store.changePassword(currentPassword, nextPassword);
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    setCurrent("");
    setNext("");
    setConfirm("");
    setToast("Password updated");
  };

  return (
    <form className="password-form" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <Field label="Current password"><PasswordInput value={currentPassword} onChange={setCurrent} autoComplete="current-password" /></Field>
      <Field label="New password"><PasswordInput value={nextPassword} onChange={setNext} autoComplete="new-password" /></Field>
      <Field label="Confirm new password"><PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" /></Field>
      {error && <p className="form-error">{error}</p>}
      <button className="primary-btn" type="submit" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
    </form>
  );
}

function WorkspaceTab({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const s = store.state.settings;
  const days = s.workingDays ?? [];
  const [name, setName] = useState(store.state.organization.name);
  const [location, setLocation] = useState(store.state.organization.location);
  const [nameError, setNameError] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    setName(store.state.organization.name);
    setLocation(store.state.organization.location);
  }, [store.state.organization.name, store.state.organization.location]);

  const toggleDay = (day: string) => {
    const next = days.includes(day) ? days.filter(d => d !== day) : [...days, day];
    store.updateSettings({ workingDays: WEEKDAYS.filter(d => next.includes(d)) });
  };

  const saveCompany = () => {
    if (!name.trim()) {
      setNameError("Organization name is required.");
      return;
    }
    setNameError("");
    store.updateOrganization({ name: name.trim(), location: location.trim() });
    setToast("Company details saved");
  };

  return (
    <section className="grid-two">
      <div className="panel">
        <div className="panel-head"><h2>Company</h2></div>
        <Field label="Organization"><input value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label="Location"><input value={location} onChange={e => setLocation(e.target.value)} /></Field>
        {nameError && <p className="form-error">{nameError}</p>}
        <div className="toolbar">
          <button className="primary-btn" type="button" onClick={saveCompany}>Save company</button>
        </div>
        <p className="hint">This is a single-company install. Organization Admin runs the projects; you keep the workspace healthy.</p>
      </div>
      <div className="panel">
        <div className="panel-head"><h2>Journal policy</h2></div>
        <FormGrid>
          <Field label="Journal deadline">
            <input type="time" value={s.journalDeadline} onChange={e => store.updateSettings({ journalDeadline: e.target.value })} />
          </Field>
          <Field label="Approval policy">
            <BrandSelect
              value={s.approvalPolicy}
              onChange={value => store.updateSettings({ approvalPolicy: value as typeof s.approvalPolicy })}
              options={[{ value: "single", label: "Single reviewer" }, { value: "two-level", label: "Two-level review" }]}
            />
          </Field>
        </FormGrid>
        <label className="check-row"><input type="checkbox" checked={s.requireWeather} onChange={e => store.updateSettings({ requireWeather: e.target.checked })} /> Require weather before submit</label>
        <label className="check-row"><input type="checkbox" checked={s.requireActivity} onChange={e => store.updateSettings({ requireActivity: e.target.checked })} /> Require at least one activity</label>
        <label className="check-row"><input type="checkbox" checked={s.requirePhotos} onChange={e => store.updateSettings({ requirePhotos: e.target.checked })} /> Require evidence photo</label>
      </div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Working days</h2>
            <p>Days that count as expected journal days on site.</p>
          </div>
        </div>
        <div className="day-pills">
          {WEEKDAYS.map(day => (
            <label key={day} className={`day-pill ${days.includes(day) ? "on" : ""}`}>
              <input type="checkbox" checked={days.includes(day)} onChange={() => toggleDay(day)} />
              {day.slice(0, 3)}
            </label>
          ))}
        </div>
      </div>
      <div className="panel">
        <div className="panel-head"><h2>Demo workspace</h2></div>
        <p className="hint">Reset restores the Kigali demo project and demo accounts. Take a backup first if you have real records on this server.</p>
        <div className="toolbar">
          <button className="secondary-btn" type="button" onClick={() => setResetOpen(true)}>Reset demo data</button>
        </div>
      </div>
      {resetOpen && (
        <Modal title="Reset demo data?" onClose={() => setResetOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setResetOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" disabled={resetBusy} onClick={async () => {
              setResetBusy(true);
              const err = await store.resetDemo();
              setResetBusy(false);
              setToast(err ?? "Demo data restored");
              if (!err) setResetOpen(false);
            }}>{resetBusy ? "Resetting…" : "Reset demo"}</button>
          </>
        }>
          <p className="hint">This replaces journals, people and projects with the demo set. It cannot be undone except from a backup you already took.</p>
        </Modal>
      )}
    </section>
  );
}

function SupportTab() {
  const store = useStore();
  const [projectId, setProjectId] = useState(
    store.state.projects.find(p => p.status === "Active")?.id ?? store.state.projects[0]?.id ?? ""
  );
  const [query, setQuery] = useState("");
  const [inspectJournal, setInspectJournal] = useState<Journal | null>(null);
  const [inspectIssue, setInspectIssue] = useState<Issue | null>(null);
  const project = store.state.projects.find(p => p.id === projectId) ?? store.state.projects[0];
  const q = query.trim().toLowerCase();
  const journals = store.state.journals
    .filter(j => j.projectId === project?.id)
    .filter(j => !q || [j.number, j.preparedBy, j.status, j.summary, j.problems].join(" ").toLowerCase().includes(q))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  const issues = store.state.issues
    .filter(i => i.projectId === project?.id)
    .filter(i => !q || [i.number, i.title, i.status, i.category, i.owner].join(" ").toLowerCase().includes(q));
  const sites = store.state.sites.filter(s => s.projectId === project?.id);

  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Read-only support inspect</h2>
            <p>Open a project’s journals and issues to help a company admin. Super Admin cannot edit, submit or approve from here.</p>
          </div>
        </div>
        {!store.state.projects.length && (
          <EmptyState title="No projects yet" hint="Organization Admin creates projects. There is nothing to inspect until they do." />
        )}
        <div className="support-projects">
          {store.state.projects.map(p => {
            const pending = store.state.journals.filter(j => j.projectId === p.id && (j.status === "Submitted" || j.status === "Amended")).length;
            const openIssues = store.state.issues.filter(i => i.projectId === p.id && (i.status === "Open" || i.status === "Overdue" || i.status === "In progress")).length;
            const safetyOpen = store.state.safety.filter(s => s.projectId === p.id && (s.status === "Open" || s.status === "Overdue" || s.status === "In progress")).length;
            const qualityFail = store.state.quality.filter(r => r.projectId === p.id && (r.result === "Fail" || r.status === "Open" || r.status === "Overdue")).length;
            return (
              <button
                key={p.id}
                type="button"
                className={`support-card ${project?.id === p.id ? "active" : ""}`}
                onClick={() => { setProjectId(p.id); setInspectJournal(null); setInspectIssue(null); }}
              >
                <strong>{p.name}</strong>
                <span>{p.code} · {p.status}</span>
                <em>{store.state.journals.filter(j => j.projectId === p.id).length} journals · {pending} in review · {openIssues} open issues</em>
                <em>{safetyOpen} open HSE · {qualityFail} quality flags</em>
              </button>
            );
          })}
        </div>
      </div>
      {project && (
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>{project.name}</h2>
              <p>{sites.map(s => s.name).join(" · ") || "No sites"} · {project.location || "No location"}</p>
            </div>
          </div>
          <div className="filter-bar">
            <Field label="Search this project">
              <input className="filter-input" value={query} onChange={e => setQuery(e.target.value)} placeholder="Journal number, person, issue title…" />
            </Field>
          </div>
        </div>
      )}
      {project && (
        <div className="grid-two">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Journals · {project.code}</h2>
                <p>{journals.length} matching {q ? "results" : "records"}</p>
              </div>
            </div>
            <DataTable
              headers={["Number", "Date", "Site", "Status", "Prepared by"]}
              rows={journals.map(j => [
                <button className="link-btn" type="button" key={j.id} onClick={() => { setInspectIssue(null); setInspectJournal(j); }}>{j.number}</button>,
                formatDate(j.date),
                store.state.sites.find(s => s.id === j.siteId)?.name ?? "—",
                <StatusBadge key={`${j.id}-st`} status={j.status} />,
                j.preparedBy
              ])}
              empty={<EmptyState title="No journals" hint={q ? "Nothing matches that search." : "Field roles create daily journals on this project."} />}
            />
          </div>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Issues</h2>
                <p>Delays and problems recorded against this project.</p>
              </div>
            </div>
            <DataTable
              headers={["Number", "Title", "Status", "Lost hours"]}
              rows={issues.map(i => [
                <button className="link-btn" type="button" key={i.id} onClick={() => { setInspectJournal(null); setInspectIssue(i); }}>{i.number}</button>,
                i.title,
                <StatusBadge key={`${i.id}-st`} status={i.status} />,
                String(i.lostHours)
              ])}
              empty={<EmptyState title="No issues" hint={q ? "Nothing matches that search." : "Open issues from the field will appear here."} />}
            />
          </div>
        </div>
      )}
      {inspectJournal && <JournalInspect journal={inspectJournal} onClose={() => setInspectJournal(null)} />}
      {inspectIssue && <IssueInspect issue={inspectIssue} onClose={() => setInspectIssue(null)} />}
    </>
  );
}

function JournalInspect({ journal, onClose }: { journal: Journal; onClose: () => void }) {
  const store = useStore();
  const acts = store.state.activities.filter(a => a.journalId === journal.id);
  const photos = store.state.photos.filter(p => p.journalId === journal.id);
  const issues = store.state.issues.filter(i => i.journalId === journal.id);
  const safety = store.state.safety.filter(s => s.journalId === journal.id);
  const quality = store.state.quality.filter(q => q.journalId === journal.id);
  return (
    <Modal title={`Inspect ${journal.number}`} onClose={onClose} wide footer={
      <button className="secondary-btn" type="button" onClick={onClose}>Close</button>
    }>
      <p className="hint">Read-only. Super Admin cannot edit or approve this journal.</p>
      <div className="inspect-meta">
        <span><b>Date</b> {formatDate(journal.date)} · {journal.shift}</span>
        <span><b>Status</b> {journal.status} · version {journal.version}</span>
        <span><b>Prepared by</b> {journal.preparedBy}</span>
        <span><b>Supervisor</b> {journal.supervisor || "—"}</span>
        <span><b>Weather</b> {journal.weather.morning} / {journal.weather.afternoon} · {journal.weather.impact}</span>
        <span><b>Registers</b> {acts.length} activities · {photos.length} photos · {issues.length} issues · {safety.length} HSE · {quality.length} quality</span>
        <span><b>Review</b> {journal.reviewStage && journal.reviewStage !== "none" ? journal.reviewStage : "Not in review"}{journal.approvedBy ? ` · approved by ${journal.approvedBy}` : ""}</span>
      </div>
      <Field label="Summary"><p className="inspect-body">{journal.summary || "No summary written."}</p></Field>
      <Field label="Progress"><p className="inspect-body">{journal.progressSummary || "None recorded."}</p></Field>
      <Field label="Problems"><p className="inspect-body">{journal.problems || "None recorded."}</p></Field>
      <Field label="Safety"><p className="inspect-body">{journal.safetySummary || "None recorded."}</p></Field>
      <Field label="Quality"><p className="inspect-body">{journal.qualitySummary || "None recorded."}</p></Field>
      <Field label="Attention"><p className="inspect-body">{journal.attention || "None."}</p></Field>
      <Field label="Reviewer comments"><p className="inspect-body">{journal.reviewerComments || "None."}</p></Field>
    </Modal>
  );
}

function IssueInspect({ issue, onClose }: { issue: Issue; onClose: () => void }) {
  return (
    <Modal title={`Inspect ${issue.number}`} onClose={onClose} footer={
      <button className="secondary-btn" type="button" onClick={onClose}>Close</button>
    }>
      <p className="hint">Read-only support view.</p>
      <div className="inspect-meta">
        <span><b>Title</b> {issue.title}</span>
        <span><b>Category</b> {issue.category} · {issue.status}</span>
        <span><b>Location</b> {issue.location || "—"}</span>
        <span><b>Lost hours</b> {issue.lostHours}</span>
        <span><b>Owner</b> {issue.owner || "—"}</span>
        <span><b>Responsible</b> {issue.responsible || "—"}</span>
        <span><b>Due</b> {issue.dueDate ? formatDate(issue.dueDate) : "—"}</span>
      </div>
      <Field label="Cause"><p className="inspect-body">{issue.cause || "—"}</p></Field>
      <Field label="Impact"><p className="inspect-body">{issue.impact || "—"}</p></Field>
      <Field label="Action"><p className="inspect-body">{issue.action || "—"}</p></Field>
      <Field label="Notes"><p className="inspect-body">{issue.notes || "—"}</p></Field>
    </Modal>
  );
}

export function ForcePasswordScreen() {
  const store = useStore();
  const [currentPassword, setCurrent] = useState("");
  const [nextPassword, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    if (nextPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (nextPassword !== confirm) {
      setError("New passwords do not match.");
      return;
    }
    setBusy(true);
    const err = await store.changePassword(currentPassword, nextPassword);
    setBusy(false);
    setError(err ?? "");
  };

  return (
    <main className="auth-screen password-gate">
      <section className="auth-visual">
        <div className="brand auth-brand"><BrandMark /><div><strong>Site Journal</strong><span>Set a password only you know.</span></div></div>
        <div className="auth-copy">
          <p className="eyebrow">Security</p>
          <h1>Change your password before you continue.</h1>
          <p>An administrator issued a temporary password, or this account requires a new one. The rest of the workspace stays locked until you finish.</p>
        </div>
      </section>
      <section className="auth-panel">
        <form onSubmit={e => { e.preventDefault(); void submit(); }}>
          <h2>New password</h2>
          <p>Signed in as {store.user?.email}. Choose a password of at least 8 characters.</p>
          <label>Current password<PasswordInput value={currentPassword} onChange={setCurrent} autoComplete="current-password" /></label>
          <label>New password<PasswordInput value={nextPassword} onChange={setNext} autoComplete="new-password" /></label>
          <label>Confirm new password<PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" /></label>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-btn wide-btn" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save and continue"}
          </button>
          <button className="link-btn" type="button" onClick={() => void store.logout()}>Sign out instead</button>
        </form>
      </section>
    </main>
  );
}
