import { useState } from "react";
import {
  Camera, CheckCircle2, ClipboardCheck, FileDown, LockKeyhole, ShieldCheck, Trash2
} from "lucide-react";
import { compressImage, formatDate, formatWhen, journalEditable, journalRecords, canApproveRole, canEditRole, canManageTeam, useStore, viewsForRole } from "./store";
import type { Journal, Photo } from "./types";
import { CrudPanel } from "./records";
import { EmptyState, Field, FormGrid, IconBtn, Modal, StatusBadge, BrandSelect } from "./ui";

type JournalSection =
  | "summary"
  | "activities"
  | "labor"
  | "equipment"
  | "materials"
  | "safety"
  | "quality"
  | "visitors"
  | "issues"
  | "evidence"
  | "signoff";

const steps: Array<[JournalSection, string]> = [
  ["summary", "Summary"],
  ["activities", "Activities"],
  ["labor", "Labor"],
  ["equipment", "Equipment"],
  ["materials", "Materials"],
  ["safety", "Safety"],
  ["quality", "Quality"],
  ["visitors", "Visitors & RFIs"],
  ["issues", "Issues"],
  ["evidence", "Evidence"],
  ["signoff", "Sign-off"]
];

const sectionViews: Record<JournalSection, Array<"journal" | "activities" | "resources" | "materials" | "safety" | "quality" | "visitors" | "instructions" | "issues" | "evidence">> = {
  summary: ["journal"],
  activities: ["activities"],
  labor: ["resources"],
  equipment: ["resources"],
  materials: ["materials"],
  safety: ["safety"],
  quality: ["quality"],
  visitors: ["visitors", "instructions"],
  issues: ["issues"],
  evidence: ["evidence"],
  signoff: ["journal"]
};

export function JournalWorkspace({
  mode,
  setToast,
  openJournal
}: {
  mode: "journal" | "history";
  setToast: (msg: string) => void;
  openJournal: () => void;
}) {
  if (mode === "history") return <JournalHistory setToast={setToast} openJournal={openJournal} />;
  return <JournalEditor setToast={setToast} />;
}

function JournalHistory({ setToast, openJournal }: { setToast: (msg: string) => void; openJournal: () => void }) {
  const store = useStore();
  const [status, setStatus] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const rows = store.state.journals
    .filter(j => j.projectId === store.project.id)
    .filter(j => status === "All" || j.status === status)
    .filter(j => !dateFrom || j.date >= dateFrom)
    .filter(j => !dateTo || j.date <= dateTo)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Journal history</h2>
          <p>{rows.length} entries for {store.project.name}. Open any day to continue the record.</p>
        </div>
        <button className="primary-btn" type="button" onClick={() => { void store.ensureTodayJournal().then(() => { openJournal(); setToast("Today's journal is ready"); }); }}>Open today's journal</button>
      </div>
      <div className="toolbar">
        <Field label="Status">
          <BrandSelect value={status} onChange={setStatus} options={["All", "Draft", "Submitted", "Returned", "Approved", "Locked", "Amended", "Voided"].map(s => ({ value: s, label: s }))} />
        </Field>
        <label>From<input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} /></label>
        <label>To<input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} /></label>
      </div>
      <div className="journal-card-grid">
        {rows.map(j => {
          const site = store.state.sites.find(s => s.id === j.siteId);
          const acts = store.state.activities.filter(a => a.journalId === j.id).length;
          const photos = store.state.photos.filter(p => p.journalId === j.id).length;
          return (
            <button className="journal-card" type="button" key={j.id} onClick={() => { store.setJournal(j.id); openJournal(); }}>
              <div className="journal-card-top">
                <strong>{j.number}</strong>
                <StatusBadge status={j.status} />
              </div>
              <p>{formatDate(j.date)} · {j.shift} · {site?.name}</p>
              <p className="muted-copy">{j.summary || "No summary yet."}</p>
              <span>{acts} activities · {photos} photos · v{j.version}</span>
            </button>
          );
        })}
      </div>
      {!rows.length && <EmptyState title="No journals match" hint="Adjust filters or open today's journal." />}
    </section>
  );
}

function completeness(journal: Journal, counts: Record<string, number>, settings: { requirePhotos: boolean; requireActivity: boolean }, allowed: string[]) {
  const checks: Array<readonly [string, boolean]> = [
    ["Summary", Boolean(journal.summary.trim())],
    ["Weather", Boolean(journal.weather.morning && journal.weather.impact)],
    ["Activities", counts.activities > 0 || !settings.requireActivity],
    ["Labor", counts.labor > 0]
  ];
  if (allowed.includes("safety")) checks.push(["Safety", counts.safety > 0]);
  if (allowed.includes("evidence")) checks.push(["Evidence", counts.photos > 0 || !settings.requirePhotos]);
  const done = checks.filter(c => c[1]).length;
  return { checks, done, total: checks.length, pct: Math.round((done / checks.length) * 100) };
}

function JournalEditor({ setToast }: { setToast: (msg: string) => void }) {
  const store = useStore();
  const [section, setSection] = useState<JournalSection>("summary");
  const [amendOpen, setAmendOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState("");
  const j = store.journal;
  const locked = !journalEditable(j.status);
  const counts = {
    activities: journalRecords(store.state, "activities", j.id).length,
    labor: journalRecords(store.state, "labor", j.id).length,
    equipment: journalRecords(store.state, "equipment", j.id).length,
    materials: journalRecords(store.state, "materials", j.id).length,
    safety: journalRecords(store.state, "safety", j.id).length,
    quality: journalRecords(store.state, "quality", j.id).length,
    visitors: journalRecords(store.state, "visitors", j.id).length,
    instructions: journalRecords(store.state, "instructions", j.id).length,
    issues: journalRecords(store.state, "issues", j.id).length,
    photos: journalRecords(store.state, "photos", j.id).length
  };
  const complete = completeness(j, counts, store.state.settings, viewsForRole(store.user?.role ?? "Worker"));
  const roleSteps = steps.filter(([id]) => {
    const allowed = viewsForRole(store.user?.role ?? "Worker");
    return sectionViews[id].some(view => allowed.includes(view));
  });
  const activeSection = roleSteps.some(([id]) => id === section) ? section : (roleSteps[0]?.[0] ?? "summary");

  const run = (fn: () => Promise<string | null>, ok: string) => {
    void fn().then(err => setToast(err ?? ok));
  };

  return (
    <section className="journal-layout">
      <aside className="stepper" aria-label="Journal sections">
        {roleSteps.map(([id, label]) => {
          const count = id === "summary" || id === "signoff" ? null
            : id === "activities" ? counts.activities
            : id === "labor" ? counts.labor
            : id === "equipment" ? counts.equipment
            : id === "materials" ? counts.materials
            : id === "safety" ? counts.safety
            : id === "quality" ? counts.quality
            : id === "visitors" ? counts.visitors + counts.instructions
            : id === "issues" ? counts.issues
            : id === "evidence" ? counts.photos
            : null;
          return (
            <button className={`step ${activeSection === id ? "active" : ""}`} key={id} onClick={() => setSection(id)} type="button">
              {label}
              {count !== null && (
                <span className={`step-count ${count > 0 ? "step-count-active" : "step-count-empty"}`}>{count}</span>
              )}
            </button>
          );
        })}
      </aside>
      <div className="journal-form">
        <div className="journal-meta">
          <div>
            <p className="eyebrow">{j.number} · v{j.version}</p>
            <h2>{formatDate(j.date)}</h2>
            <p>{store.project.name} · {store.site.name} · {store.saveState}</p>
          </div>
          <div className="journal-meta-actions">
            <StatusBadge status={j.status} />
            <label className="inline-date">Date
              <input type="date" value={j.date} disabled={locked} onChange={e => store.updateJournal({ date: e.target.value })} />
            </label>
          </div>
        </div>
        <div className="complete-bar"><i style={{ width: `${complete.pct}%` }} /><span>{complete.pct}% ready to submit</span></div>

        {activeSection === "summary" && <SummarySection locked={locked} />}
        {activeSection === "activities" && <CrudPanel kind="activities" title="Work activities" records={journalRecords(store.state, "activities", j.id)} locked={locked} addLabel="Add activity" />}
        {activeSection === "labor" && <CrudPanel kind="labor" title="Labor / workforce" records={journalRecords(store.state, "labor", j.id)} locked={locked} addLabel="Add crew" />}
        {activeSection === "equipment" && <CrudPanel kind="equipment" title="Equipment & plant" records={journalRecords(store.state, "equipment", j.id)} locked={locked} addLabel="Add equipment" />}
        {activeSection === "materials" && <CrudPanel kind="materials" title="Materials & deliveries" records={journalRecords(store.state, "materials", j.id)} locked={locked} addLabel="Add delivery" />}
        {activeSection === "safety" && <CrudPanel kind="safety" title="HSE / safety" records={journalRecords(store.state, "safety", j.id)} locked={locked} addLabel="Add safety record" />}
        {activeSection === "quality" && <CrudPanel kind="quality" title="Quality control" records={journalRecords(store.state, "quality", j.id)} locked={locked} addLabel="Add inspection" />}
        {activeSection === "visitors" && (
          <div className="stack-panels">
            <CrudPanel kind="visitors" title="Visitors & access" records={journalRecords(store.state, "visitors", j.id)} locked={locked} addLabel="Add visitor" />
            <CrudPanel kind="instructions" title="Instructions & RFIs" records={journalRecords(store.state, "instructions", j.id)} locked={locked} addLabel="Add instruction" />
          </div>
        )}
        {activeSection === "issues" && <CrudPanel kind="issues" title="Issues & delays" records={journalRecords(store.state, "issues", j.id)} locked={locked} addLabel="Add issue" />}
        {activeSection === "evidence" && <EvidenceSection locked={locked} setToast={setToast} />}
        {activeSection === "signoff" && (
          <SignoffSection
            complete={complete}
            onSubmit={() => run(store.submitJournal, "Journal submitted for review")}
            onReturn={() => run(() => store.returnJournal(j.reviewerComments), "Journal returned for correction")}
            onApprove={() => run(store.approveJournal, "Journal approved")}
            onLock={() => run(store.lockJournal, "Journal locked")}
            onAmend={() => setAmendOpen(true)}
            onVoid={() => setVoidOpen(true)}
            onPrint={() => window.print()}
          />
        )}
      </div>

      {amendOpen && (
        <Modal title="Create amendment" onClose={() => setAmendOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setAmendOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={() => { run(() => store.amendJournal(reason), "Amendment opened"); setAmendOpen(false); setReason(""); }}>Open amendment</button>
          </>
        }>
          <Field label="Reason for amendment">
            <textarea rows={4} value={reason} onChange={e => setReason(e.target.value)} placeholder="What must change and why?" />
          </Field>
        </Modal>
      )}
      {voidOpen && (
        <Modal title="Void journal" onClose={() => setVoidOpen(false)} footer={
          <>
            <button className="secondary-btn" type="button" onClick={() => setVoidOpen(false)}>Cancel</button>
            <button className="primary-btn" type="button" onClick={() => { run(() => store.voidJournal(reason), "Journal voided"); setVoidOpen(false); setReason(""); }}>Void record</button>
          </>
        }>
          <Field label="Reason">
            <textarea rows={4} value={reason} onChange={e => setReason(e.target.value)} />
          </Field>
        </Modal>
      )}
    </section>
  );
}

function SummarySection({ locked }: { locked: boolean }) {
  const store = useStore();
  const j = store.journal;
  const set = (patch: Partial<typeof j>) => store.updateJournal(patch);
  const setWeather = (patch: Partial<typeof j.weather>) => set({ weather: { ...j.weather, ...patch } });
  return (
    <div>
      <div className="form-head"><h2>Daily summary</h2><span className="autosave">{store.saveState}</span></div>
      <FormGrid cols={3}>
        <Field label="Project"><input readOnly value={store.project.name} /></Field>
        <Field label="Site"><input readOnly value={store.site.name} /></Field>
        <Field label="Shift">
          <BrandSelect disabled={locked} value={j.shift} onChange={value => set({ shift: value as Journal["shift"] })} options={["Day", "Night", "Other"].map(s => ({ value: s, label: s }))} />
        </Field>
      </FormGrid>
      <FormGrid cols={3}>
        <Field label="Prepared by"><input value={j.preparedBy} disabled={locked} onChange={e => set({ preparedBy: e.target.value })} /></Field>
        <Field label="Supervisor on duty"><input value={j.supervisor} disabled={locked} onChange={e => set({ supervisor: e.target.value })} /></Field>
        <Field label="Status"><input readOnly value={j.status} /></Field>
      </FormGrid>
      <Field label="Executive summary">
        <textarea rows={5} value={j.summary} disabled={locked} onChange={e => set({ summary: e.target.value })} />
      </Field>
      <FormGrid>
        <Field label="Key achievements"><textarea rows={3} value={j.achievements} disabled={locked} onChange={e => set({ achievements: e.target.value })} /></Field>
        <Field label="Key problems"><textarea rows={3} value={j.problems} disabled={locked} onChange={e => set({ problems: e.target.value })} /></Field>
        <Field label="Safety summary"><textarea rows={3} value={j.safetySummary} disabled={locked} onChange={e => set({ safetySummary: e.target.value })} /></Field>
        <Field label="Quality summary"><textarea rows={3} value={j.qualitySummary} disabled={locked} onChange={e => set({ qualitySummary: e.target.value })} /></Field>
        <Field label="Progress summary"><textarea rows={3} value={j.progressSummary} disabled={locked} onChange={e => set({ progressSummary: e.target.value })} /></Field>
        <Field label="Decisions"><textarea rows={3} value={j.decisions} disabled={locked} onChange={e => set({ decisions: e.target.value })} /></Field>
      </FormGrid>
      <Field label="Items requiring management attention">
        <textarea rows={3} value={j.attention} disabled={locked} onChange={e => set({ attention: e.target.value })} />
      </Field>
      <h3 className="subhead">Weather & site conditions</h3>
      <FormGrid cols={3}>
        <Field label="Morning">
          <BrandSelect disabled={locked} value={j.weather.morning} onChange={value => setWeather({ morning: value })} options={["", "Clear", "Partly cloudy", "Overcast", "Light rain", "Heavy rain", "Thunderstorm", "Foggy", "Windy"].map(s => ({ value: s, label: s || "Select…" }))} />
        </Field>
        <Field label="Afternoon">
          <BrandSelect disabled={locked} value={j.weather.afternoon} onChange={value => setWeather({ afternoon: value })} options={["", "Clear", "Partly cloudy", "Overcast", "Light rain", "Heavy rain", "Thunderstorm", "Foggy", "Windy"].map(s => ({ value: s, label: s || "Select…" }))} />
        </Field>
        <Field label="Rain"><input value={j.weather.rain} disabled={locked} onChange={e => setWeather({ rain: e.target.value })} /></Field>
        <Field label="Temperature"><input value={j.weather.temperature} disabled={locked} onChange={e => setWeather({ temperature: e.target.value })} /></Field>
        <Field label="Wind">
          <BrandSelect disabled={locked} value={j.weather.wind} onChange={value => setWeather({ wind: value })} options={["", "Calm", "Light breeze", "Moderate wind", "Strong wind", "Very strong wind"].map(s => ({ value: s, label: s || "Select…" }))} />
        </Field>
        <Field label="Site condition">
          <BrandSelect disabled={locked} value={j.weather.siteCondition} onChange={value => setWeather({ siteCondition: value as typeof j.weather.siteCondition })} options={["Dry", "Wet", "Muddy"].map(s => ({ value: s, label: s }))} />
        </Field>
      </FormGrid>
      <Field label="Weather impact on work">
        <textarea rows={3} value={j.weather.impact} disabled={locked} onChange={e => setWeather({ impact: e.target.value })} />
      </Field>
    </div>
  );
}

function EvidenceSection({ locked, setToast }: { locked: boolean; setToast: (msg: string) => void }) {
  const store = useStore();
  const photos = journalRecords(store.state, "photos", store.journal.id) as Photo[];
  const onFiles = async (files: FileList | null) => {
    if (!files?.length || locked) return;
    for (const file of Array.from(files)) {
      try {
        const dataUrl = await compressImage(file);
        const err = await store.addRecord("photos", {
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          projectId: store.project.id,
          siteId: store.site.id,
          journalId: store.journal.id,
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
    <div>
      <div className="form-head">
        <h2>Photos & documents</h2>
        <label className={`secondary-btn ${locked ? "disabled-label" : ""}`}>
          <Camera size={16} /> Capture / upload
          <input type="file" accept="image/*" capture="environment" multiple hidden disabled={locked} onChange={e => void onFiles(e.target.files)} />
        </label>
      </div>
      <div className="photo-grid">
        {photos.map(photo => (
          <figure key={photo.id}>
            {photo.url || photo.dataUrl ? <img className="photo-img" src={photo.url || photo.dataUrl} alt={photo.caption} /> : <div className={`photo ${photo.category.toLowerCase().split(" ")[0]}`} />}
            <figcaption>
              <div className="fig-head">
                <strong>{photo.caption}</strong>
                {!locked && (
                  <IconBtn label={`Delete ${photo.caption}`} tone="danger" onClick={() => {
                    void store.removeRecord("photos", photo.id).then(err => { if (err) setToast(err); });
                  }}><Trash2 size={16} /></IconBtn>
                )}
              </div>
              <span>{photo.category} · {photo.takenBy}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      {!photos.length && <EmptyState title="No evidence yet" hint="Capture from the camera or upload site photos so the record is defensible." />}
    </div>
  );
}

function SignoffSection({
  complete,
  onSubmit,
  onReturn,
  onApprove,
  onLock,
  onAmend,
  onVoid,
  onPrint
}: {
  complete: { checks: ReadonlyArray<readonly [string, boolean]>; done: number; total: number; pct: number };
  onSubmit: () => void;
  onReturn: () => void;
  onApprove: () => void;
  onLock: () => void;
  onAmend: () => void;
  onVoid: () => void;
  onPrint: () => void;
}) {
  const store = useStore();
  const j = store.journal;
  const role = store.user?.role ?? "Worker";
  const canApprove = canApproveRole(role);
  const canSubmit = canEditRole(role);
  const canVoid = canManageTeam(role);

  return (
    <div>
      <h2>Review & sign-off</h2>
      <div className="approval-chain">
        <div><CheckCircle2 size={18} /><strong>Prepared</strong><p>{j.preparedBy}{j.createdAt ? ` · ${formatWhen(j.createdAt)}` : ""}</p></div>
        <div><ClipboardCheck size={18} /><strong>Submitted</strong><p>{j.submittedAt ? formatWhen(j.submittedAt) : "Not submitted"}</p></div>
        <div><ShieldCheck size={18} /><strong>Approved</strong><p>{j.approvedBy ? `${j.approvedBy} · ${formatWhen(j.approvedAt ?? "")}` : "Pending official lock"}</p></div>
      </div>
      <div className="checklist">
        {complete.checks.map(([label, ok]) => (
          <span className={ok ? "ok" : "miss"} key={label}>{ok ? "✓" : "○"} {label}</span>
        ))}
      </div>
      <Field label="Reviewer comments">
        <textarea rows={4} value={j.reviewerComments} onChange={e => store.updateJournal({ reviewerComments: e.target.value })} placeholder="Return comments or approval notes" />
      </Field>
      {j.amendmentReason && <p className="hint">Amendment reason: {j.amendmentReason}</p>}
      <div className="toolbar wrap">
        {canSubmit && <button className="primary-btn" type="button" onClick={onSubmit} disabled={!journalEditable(j.status)}>Submit for review</button>}
        {canApprove && <button className="secondary-btn" type="button" onClick={onApprove} disabled={j.status !== "Submitted" && j.status !== "Amended"}>Approve</button>}
        {canApprove && <button className="secondary-btn" type="button" onClick={onReturn} disabled={j.status !== "Submitted"}>Return</button>}
        {canApprove && <button className="secondary-btn" type="button" onClick={onLock} disabled={j.status !== "Approved"}><LockKeyhole size={16} /> Lock</button>}
        {canSubmit && <button className="secondary-btn" type="button" onClick={onAmend} disabled={j.status !== "Approved" && j.status !== "Locked"}>Amend</button>}
        {canVoid && <button className="secondary-btn" type="button" onClick={onVoid} disabled={j.status === "Voided"}>Void</button>}
        <button className="secondary-btn" type="button" onClick={onPrint}><FileDown size={16} /> Print / PDF</button>
      </div>
    </div>
  );
}

