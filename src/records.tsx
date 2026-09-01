import { useMemo, useState, type ReactNode } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { Activity, EquipmentLog, Instruction, Issue, LaborRecord, MaterialRecord, Photo, QualityRecord, RecordKind, SafetyRecord, Visitor } from "./types";
import { journalEditable, canEditRole, uid, useStore } from "./store";
import { ConfirmBar, DataTable, EmptyState, Field, IconBtn, Modal, StatusBadge, BrandSelect } from "./ui";

export interface Ctx {
  projectId: string;
  siteId: string;
  journalId: string;
}

type AnyRec = Activity | LaborRecord | EquipmentLog | MaterialRecord | SafetyRecord | QualityRecord | Visitor | Instruction | Issue | Photo;

export interface FieldDef {
  name: string;
  label: string;
  type: "text" | "number" | "textarea" | "select" | "time" | "date" | "check";
  options?: string[];
  span?: "full";
}

export const WORK_PACKAGES = [
  "Substructure & Foundations",
  "Superstructure & Concrete",
  "Masonry & Brickwork",
  "Structural Steel",
  "Roofing & Waterproofing",
  "MEP - Electrical",
  "MEP - Plumbing & Drainage",
  "MEP - HVAC",
  "Plastering & Drywall",
  "Tiling & Floor Finishes",
  "Doors & Windows",
  "Painting & Decoration",
  "External Works & Paving",
  "Earthworks & Excavation",
  "Demolition & Site Clearance",
  "Preliminaries & Safety",
  "General / Other"
];

export const ISSUE_CATEGORIES = [
  "Weather", "Material shortage", "Late delivery", "Equipment breakdown", "Labor shortage",
  "Design information", "Client/consultant instruction", "Inspection/approval delay",
  "Access/site condition", "Utility/service interruption", "Safety stoppage", "Subcontractor performance", "Other"
];

export function blankRecord(kind: RecordKind, ctx: Ctx, actor: string): AnyRec {
  const base = { id: uid(kind.slice(0, 3)), ...ctx };
  switch (kind) {
    case "activities":
      return { ...base, name: "", workPackage: "Superstructure & Concrete", location: "", description: "", startTime: "08:00", endTime: "17:00", quantity: 0, unit: "m³", planned: 0, crew: "", owner: actor, status: "In progress", notes: "" };
    case "labor":
      return { ...base, company: "", trade: "", workers: 0, supervisors: 0, hours: 8, overtime: 0, shift: "Day", workArea: "", activity: "", notes: "" };
    case "equipment":
      return { ...base, name: "", assetId: "", owner: "", operator: "", location: "", operatingHours: 0, idleHours: 0, downtime: 0, downtimeReason: "", fuel: "", status: "In use", notes: "" };
    case "materials":
      return { ...base, name: "", specification: "", supplier: "", deliveryNote: "", vehicle: "", qtyDelivered: 0, qtyAccepted: 0, qtyRejected: 0, unit: "", rejectReason: "", storage: "", qtyUsed: 0, remaining: 0, notes: "" };
    case "safety":
      return { ...base, type: "Observation", title: "", location: "", risk: "Medium", people: "", action: "", owner: actor, dueDate: "", status: "Open", notes: "" };
    case "quality":
      return { ...base, type: "", reference: "", location: "", inspector: actor, result: "Pass", drawing: "", comments: "", ncr: "", action: "", status: "Open" };
    case "visitors":
      return { ...base, name: "", organization: "", purpose: "", host: actor, timeIn: "", timeOut: "", induction: true, ppe: true, accessArea: "", notes: "" };
    case "instructions":
      return { ...base, number: `RFI-${Date.now().toString().slice(-4)}`, kind: "RFI", subject: "", issuedBy: actor, receivedBy: "", location: "", priority: "Medium", dueDate: "", detail: "", response: "", status: "Open" };
    case "issues":
      return { ...base, number: `ISS-${Date.now().toString().slice(-4)}`, category: "Other", title: "", location: "", cause: "", responsible: "", lostHours: 0, impact: "", action: "", owner: actor, dueDate: "", status: "Open", notes: "" };
    case "photos":
      return { ...base, caption: "", category: "Progress", takenBy: actor, takenAt: new Date().toISOString(), location: "" };
  }
}

export const fieldsByKind: Record<RecordKind, FieldDef[]> = {
  activities: [
    { name: "name", label: "Activity / Task name", type: "text" },
    { name: "workPackage", label: "Work package", type: "select", options: WORK_PACKAGES },
    { name: "location", label: "Location / zone", type: "text" },
    { name: "owner", label: "Responsible person / lead", type: "text" },
    { name: "startTime", label: "Start time", type: "time" },
    { name: "endTime", label: "End time", type: "time" },
    { name: "quantity", label: "Output quantity", type: "number" },
    { name: "planned", label: "Planned target qty", type: "number" },
    { name: "unit", label: "Unit of measurement", type: "text" },
    { name: "crew", label: "Crew / Subcontractor", type: "text" },
    { name: "status", label: "Status", type: "select", options: ["Completed", "In progress", "Delayed", "On hold", "Not started"] },
    { name: "description", label: "Detailed task description", type: "textarea", span: "full" },
    { name: "notes", label: "Site remarks & delays", type: "textarea", span: "full" }
  ],
  labor: [
    { name: "company", label: "Company / contractor", type: "text" },
    { name: "trade", label: "Trade", type: "text" },
    { name: "workers", label: "Workers", type: "number" },
    { name: "supervisors", label: "Supervisors", type: "number" },
    { name: "hours", label: "Hours", type: "number" },
    { name: "overtime", label: "Overtime", type: "number" },
    { name: "shift", label: "Shift", type: "select", options: ["Day", "Night", "Other"] },
    { name: "workArea", label: "Work area", type: "text" },
    { name: "activity", label: "Activity performed", type: "text" },
    { name: "notes", label: "Notes", type: "textarea", span: "full" }
  ],
  equipment: [
    { name: "name", label: "Equipment", type: "text" },
    { name: "assetId", label: "Asset ID", type: "text" },
    { name: "owner", label: "Owner", type: "text" },
    { name: "operator", label: "Operator", type: "text" },
    { name: "location", label: "Location", type: "text" },
    { name: "status", label: "Status", type: "select", options: ["Available", "In use", "Idle", "Breakdown", "Maintenance"] },
    { name: "operatingHours", label: "Operating hours", type: "number" },
    { name: "idleHours", label: "Idle hours", type: "number" },
    { name: "downtime", label: "Downtime hours", type: "number" },
    { name: "downtimeReason", label: "Downtime reason", type: "text" },
    { name: "fuel", label: "Fuel / energy", type: "text" },
    { name: "notes", label: "Notes", type: "textarea", span: "full" }
  ],
  materials: [
    { name: "name", label: "Material", type: "text" },
    { name: "specification", label: "Specification / grade", type: "text" },
    { name: "supplier", label: "Supplier", type: "text" },
    { name: "deliveryNote", label: "Delivery note", type: "text" },
    { name: "vehicle", label: "Vehicle / reference", type: "text" },
    { name: "unit", label: "Unit", type: "text" },
    { name: "qtyDelivered", label: "Delivered", type: "number" },
    { name: "qtyAccepted", label: "Accepted", type: "number" },
    { name: "qtyRejected", label: "Rejected", type: "number" },
    { name: "qtyUsed", label: "Used", type: "number" },
    { name: "remaining", label: "Remaining", type: "number" },
    { name: "storage", label: "Storage location", type: "text" },
    { name: "rejectReason", label: "Rejection reason", type: "text" },
    { name: "notes", label: "Notes", type: "textarea", span: "full" }
  ],
  safety: [
    { name: "type", label: "Type", type: "select", options: ["Toolbox talk", "Observation", "Near miss", "Incident", "Unsafe condition", "PPE issue", "Emergency"] },
    { name: "title", label: "Title", type: "text" },
    { name: "location", label: "Location", type: "text" },
    { name: "risk", label: "Risk", type: "select", options: ["Low", "Medium", "High", "Critical"] },
    { name: "people", label: "People involved", type: "text" },
    { name: "owner", label: "Owner", type: "text" },
    { name: "dueDate", label: "Due date", type: "date" },
    { name: "status", label: "Status", type: "select", options: ["Open", "In progress", "Overdue", "Resolved", "Closed"] },
    { name: "action", label: "Corrective action", type: "textarea", span: "full" },
    { name: "notes", label: "Notes", type: "textarea", span: "full" }
  ],
  quality: [
    { name: "type", label: "Inspection / test", type: "text" },
    { name: "reference", label: "Reference", type: "text" },
    { name: "location", label: "Location", type: "text" },
    { name: "inspector", label: "Inspector", type: "text" },
    { name: "result", label: "Result", type: "select", options: ["Pass", "Conditional", "Fail"] },
    { name: "drawing", label: "Drawing / spec", type: "text" },
    { name: "ncr", label: "NCR / defect ref", type: "text" },
    { name: "status", label: "Status", type: "select", options: ["Open", "In progress", "Overdue", "Resolved", "Closed"] },
    { name: "comments", label: "Comments", type: "textarea", span: "full" },
    { name: "action", label: "Corrective action", type: "textarea", span: "full" }
  ],
  visitors: [
    { name: "name", label: "Visitor name", type: "text" },
    { name: "organization", label: "Organization", type: "text" },
    { name: "purpose", label: "Purpose", type: "text" },
    { name: "host", label: "Host", type: "text" },
    { name: "timeIn", label: "Time in", type: "time" },
    { name: "timeOut", label: "Time out", type: "time" },
    { name: "accessArea", label: "Access area", type: "text" },
    { name: "induction", label: "Induction completed", type: "check" },
    { name: "ppe", label: "PPE issued", type: "check" },
    { name: "notes", label: "Notes", type: "textarea", span: "full" }
  ],
  instructions: [
    { name: "number", label: "Number", type: "text" },
    { name: "kind", label: "Type", type: "select", options: ["Instruction", "RFI"] },
    { name: "subject", label: "Subject", type: "text" },
    { name: "issuedBy", label: "Issued by", type: "text" },
    { name: "receivedBy", label: "Received by", type: "text" },
    { name: "location", label: "Location", type: "text" },
    { name: "priority", label: "Priority", type: "select", options: ["Low", "Medium", "High"] },
    { name: "dueDate", label: "Response due", type: "date" },
    { name: "status", label: "Status", type: "select", options: ["Open", "Responded", "Closed"] },
    { name: "detail", label: "Detail", type: "textarea", span: "full" },
    { name: "response", label: "Response", type: "textarea", span: "full" }
  ],
  issues: [
    { name: "number", label: "Number", type: "text" },
    { name: "category", label: "Category", type: "select", options: ISSUE_CATEGORIES },
    { name: "title", label: "Title", type: "text" },
    { name: "location", label: "Location", type: "text" },
    { name: "cause", label: "Cause", type: "text" },
    { name: "responsible", label: "Responsible party", type: "text" },
    { name: "lostHours", label: "Lost hours", type: "number" },
    { name: "owner", label: "Owner", type: "text" },
    { name: "dueDate", label: "Due date", type: "date" },
    { name: "status", label: "Status", type: "select", options: ["Open", "In progress", "Overdue", "Resolved", "Closed"] },
    { name: "impact", label: "Impact", type: "textarea", span: "full" },
    { name: "action", label: "Action", type: "textarea", span: "full" },
    { name: "notes", label: "Notes", type: "textarea", span: "full" }
  ],
  photos: [
    { name: "caption", label: "Caption", type: "text" },
    { name: "category", label: "Category", type: "select", options: ["Progress", "Safety", "Quality", "Material", "Equipment", "Defect", "Delivery", "Inspection", "Site Condition", "Other"] },
    { name: "takenBy", label: "Taken by", type: "text" },
    { name: "location", label: "Location", type: "text" }
  ]
};

export const headersByKind: Record<RecordKind, string[]> = {
  activities: ["Activity", "Package", "Location", "Qty", "Owner", "Status", ""],
  labor: ["Trade", "Company", "Workers", "Hours", "OT", "Area", ""],
  equipment: ["Equipment", "Asset", "Operator", "Hours", "Status", "Notes", ""],
  materials: ["Material", "DN", "Delivered", "Used", "Rejected", "Storage", ""],
  safety: ["Type", "Title", "Location", "Risk", "Owner", "Status", ""],
  quality: ["Inspection", "Ref", "Result", "Inspector", "NCR", "Status", ""],
  visitors: ["Visitor", "Organization", "Purpose", "In / Out", "PPE", "Host", ""],
  instructions: ["No.", "Type", "Subject", "Priority", "Due", "Status", ""],
  issues: ["No.", "Title", "Category", "Lost hrs", "Owner", "Status", ""],
  photos: ["Caption", "Category", "Taken by", "Location", "Time", ""]
};

export function rowCells(kind: RecordKind, rec: AnyRec): ReactNode[] {
  switch (kind) {
    case "activities": {
      const a = rec as Activity;
      const pct = a.planned ? Math.round((a.quantity / a.planned) * 100) : 0;
      const variance = a.planned ? a.quantity - a.planned : 0;
      const varianceLabel = a.planned ? (variance >= 0 ? `+${variance}` : `${variance}`) : "";
      return [
        <div><strong>{a.name}</strong>{a.description && <div className="cell-sub">{a.description}</div>}</div>,
        <span className="pkg-chip">{a.workPackage || "General"}</span>,
        a.location || "—",
        <div>
          <b>{a.quantity} {a.unit}</b>
          {a.planned > 0 && (
            <span className={`var-pill ${variance >= 0 ? "var-good" : "var-lag"}`}>
              {pct}% ({varianceLabel})
            </span>
          )}
        </div>,
        a.owner || a.crew || "—",
        <StatusBadge status={a.status} />
      ];
    }
    case "labor": {
      const a = rec as LaborRecord;
      return [a.trade, a.company, `${a.workers} + ${a.supervisors} sup`, a.hours, a.overtime, a.workArea];
    }
    case "equipment": {
      const a = rec as EquipmentLog;
      return [a.name, a.assetId, a.operator, a.operatingHours, <StatusBadge status={a.status} />, a.downtimeReason || a.notes];
    }
    case "materials": {
      const a = rec as MaterialRecord;
      return [a.name, a.deliveryNote, `${a.qtyDelivered} ${a.unit}`, `${a.qtyUsed} ${a.unit}`, a.qtyRejected, a.storage];
    }
    case "safety": {
      const a = rec as SafetyRecord;
      return [a.type, a.title, a.location, <StatusBadge status={a.risk} />, a.owner, <StatusBadge status={a.status} />];
    }
    case "quality": {
      const a = rec as QualityRecord;
      return [a.type, a.reference, <StatusBadge status={a.result} />, a.inspector, a.ncr || "—", <StatusBadge status={a.status} />];
    }
    case "visitors": {
      const a = rec as Visitor;
      return [a.name, a.organization, a.purpose, `${a.timeIn || "—"} / ${a.timeOut || "—"}`, a.ppe ? "Yes" : "No", a.host];
    }
    case "instructions": {
      const a = rec as Instruction;
      return [a.number, a.kind, a.subject, a.priority, a.dueDate || "—", <StatusBadge status={a.status} />];
    }
    case "issues": {
      const a = rec as Issue;
      return [a.number, a.title, a.category, a.lostHours, a.owner, <StatusBadge status={a.status} />];
    }
    case "photos": {
      const a = rec as Photo;
      return [a.caption, a.category, a.takenBy, a.location, a.takenAt.slice(11, 16) || "—"];
    }
  }
}

function FieldInput({ field, value, onChange }: { field: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  if (field.type === "textarea") {
    return <textarea rows={3} value={String(value ?? "")} onChange={e => onChange(e.target.value)} />;
  }
  if (field.type === "select") {
    return (
      <BrandSelect
        value={String(value ?? "")}
        onChange={onChange}
        options={(field.options ?? []).map(opt => ({ value: opt, label: opt }))}
      />
    );
  }
  if (field.type === "check") {
    return (
      <input
        type="checkbox"
        checked={Boolean(value)}
        onChange={e => onChange(e.target.checked)}
        style={{ width: 20, height: 20 }}
      />
    );
  }
  if (field.type === "number") {
    return <input type="number" step="any" value={Number(value ?? 0)} onChange={e => onChange(Number(e.target.value))} />;
  }
  return <input type={field.type} value={String(value ?? "")} onChange={e => onChange(e.target.value)} />;
}

export function RecordForm({ kind, value, onChange }: { kind: RecordKind; value: AnyRec; onChange: (next: AnyRec) => void }) {
  return (
    <div className="field-row form-dynamic">
      {fieldsByKind[kind].map(field => (
        <Field key={field.name} label={field.label} className={field.span === "full" ? "span-2" : undefined}>
          <FieldInput
            field={field}
            value={(value as unknown as Record<string, unknown>)[field.name]}
            onChange={v => onChange({ ...value, [field.name]: v } as AnyRec)}
          />
        </Field>
      ))}
    </div>
  );
}

const requiredByKind: Record<RecordKind, { field: string; label: string }> = {
  activities: { field: "name", label: "Activity" },
  labor: { field: "trade", label: "Trade" },
  equipment: { field: "name", label: "Equipment" },
  materials: { field: "name", label: "Material" },
  safety: { field: "title", label: "Title" },
  quality: { field: "type", label: "Inspection / test" },
  visitors: { field: "name", label: "Visitor name" },
  instructions: { field: "subject", label: "Subject" },
  issues: { field: "title", label: "Title" },
  photos: { field: "caption", label: "Caption" }
};

function missingRequired(kind: RecordKind, rec: AnyRec) {
  const req = requiredByKind[kind];
  const value = String((rec as unknown as Record<string, unknown>)[req.field] ?? "").trim();
  return value ? null : `${req.label} is required.`;
}

export function CrudPanel({
  kind,
  title,
  records,
  locked,
  addLabel
}: {
  kind: RecordKind;
  title: string;
  records: AnyRec[];
  locked: boolean;
  addLabel?: string;
}) {
  const store = useStore();
  const [editing, setEditing] = useState<AnyRec | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AnyRec | null>(null);
  const [formError, setFormError] = useState("");
  const [query, setQuery] = useState("");
  const actor = store.user?.name ?? "Site user";
  const writable = canEditRole(store.user?.role ?? "Worker");
  const journalOpen = journalEditable(store.journal.status);
  const canAdd = writable && (journalOpen || !locked);
  const rowLocked = (journalId: string) => {
    if (!writable) return true;
    const parent = store.state.journals.find(item => item.id === journalId);
    return parent ? !journalEditable(parent.status) : locked;
  };
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return records;
    return records.filter(r => JSON.stringify(r).toLowerCase().includes(q));
  }, [records, query]);

  const openNew = async () => {
    if (!writable) return;
    const target = journalOpen ? store.journal : await store.ensureTodayJournal();
    if (locked && !journalEditable(target.status)) return;
    setFormError("");
    setEditing(blankRecord(kind, {
      projectId: store.project.id,
      siteId: store.site.id,
      journalId: target.id
    }, actor));
  };

  const save = async () => {
    if (!editing) return;
    const missing = missingRequired(kind, editing);
    if (missing) { setFormError(missing); return; }
    const exists = (store.state[kind] as AnyRec[]).some(r => r.id === editing.id);
    const err = exists
      ? await store.updateRecord(kind, editing.id, editing)
      : await store.addRecord(kind, editing as never);
    if (err) { setFormError(err); return; }
    setEditing(null);
    setFormError("");
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const err = await store.removeRecord(kind, pendingDelete.id);
    if (!err) setPendingDelete(null);
    else setFormError(err);
  };

  return (
    <div>
      <div className="form-head">
        <h2>{title}</h2>
        <div className="toolbar compact">
          <input className="filter-input" placeholder="Filter…" value={query} onChange={e => setQuery(e.target.value)} />
          <button className="secondary-btn" type="button" onClick={() => void openNew()} disabled={!canAdd}><Plus size={16} /> {addLabel ?? "Add record"}</button>
        </div>
      </div>
      <DataTable
        headers={headersByKind[kind]}
        rows={filtered.map(rec => [
          ...rowCells(kind, rec),
          <div className="row-actions" key="a">
            <IconBtn label="Edit record" disabled={rowLocked(rec.journalId)} onClick={() => { setFormError(""); setEditing(rec); }}><Pencil size={16} /></IconBtn>
            <IconBtn label="Delete record" tone="danger" disabled={rowLocked(rec.journalId)} onClick={() => { setFormError(""); setPendingDelete(rec); }}><Trash2 size={16} /></IconBtn>
          </div>
        ])}
        empty={<EmptyState title="No records yet" hint={!canAdd ? (writable ? "This journal is locked. Open today's draft or create an amendment." : "Your role is read-only.") : "Add the first record for this day."} action={canAdd ? <button className="secondary-btn" type="button" onClick={() => void openNew()}><Plus size={16} /> Add record</button> : undefined} />}
      />
      {editing && (
        <Modal
          title={records.some(r => r.id === editing.id) ? `Edit ${title}` : `Add ${title}`}
          onClose={() => { setEditing(null); setFormError(""); }}
          wide
          footer={<ConfirmBar onCancel={() => { setEditing(null); setFormError(""); }} onConfirm={save} confirmLabel="Save record" />}
        >
          <RecordForm kind={kind} value={editing} onChange={next => { setFormError(""); setEditing(next); }} />
          {formError && <p className="form-error">{formError}</p>}
        </Modal>
      )}
      {pendingDelete && (
        <Modal
          title={`Delete ${title}`}
          onClose={() => { setPendingDelete(null); setFormError(""); }}
          footer={<ConfirmBar onCancel={() => { setPendingDelete(null); setFormError(""); }} onConfirm={confirmDelete} confirmLabel="Delete" />}
        >
          <p>Delete this record? This cannot be undone.</p>
          {formError && <p className="form-error">{formError}</p>}
        </Modal>
      )}
    </div>
  );
}

export function RegisterPage({
  kind,
  title,
  description
}: {
  kind: RecordKind;
  title: string;
  description: string;
}) {
  const store = useStore();
  const [selectedPkg, setSelectedPkg] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const records = (store.state[kind] as AnyRec[]).filter(r => r.projectId === store.project.id);
  const draftReady = journalEditable(store.journal.status);

  // Activities specific summaries
  const activities = (kind === "activities" ? records as Activity[] : []);
  const totalCompleted = activities.filter(a => a.status === "Completed").length;
  const totalInProgress = activities.filter(a => a.status === "In progress").length;
  const totalDelayed = activities.filter(a => a.status === "Delayed").length;
  const totalPlannedQty = activities.reduce((sum, a) => sum + (a.planned || 0), 0);
  const totalActualQty = activities.reduce((sum, a) => sum + (a.quantity || 0), 0);
  const overallOutputPct = totalPlannedQty > 0 ? Math.round((totalActualQty / totalPlannedQty) * 100) : 0;

  const filteredRecords = useMemo(() => {
    if (kind !== "activities") return records;
    return (records as Activity[]).filter(a => {
      if (selectedPkg !== "all" && a.workPackage !== selectedPkg) return false;
      if (selectedStatus !== "all" && a.status !== selectedStatus) return false;
      return true;
    });
  }, [records, kind, selectedPkg, selectedStatus]);

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          <p>{description} Showing {filteredRecords.length} records for {store.project.name}. New rows attach to today's draft journal.</p>
        </div>
      </div>

      {kind === "activities" && (
        <>
          {/* Activities Progress Metrics */}
          <div className="proj-stats-row" style={{ marginBottom: 14 }}>
            <div className="proj-stat"><strong>{activities.length}</strong><span>Total Tasks</span></div>
            <div className="proj-stat"><strong>{totalCompleted}</strong><span>Completed</span></div>
            <div className="proj-stat"><strong>{totalInProgress}</strong><span>In Progress</span></div>
            <div className="proj-stat"><strong>{totalDelayed}</strong><span>Delayed / On Hold</span></div>
            <div className="proj-stat"><strong>{overallOutputPct}%</strong><span>Target Output Rate</span></div>
          </div>

          {/* Work Package & Status Filters */}
          <div className="filter-bar" style={{ marginBottom: 14 }}>
            <Field label="Work Package">
              <BrandSelect
                value={selectedPkg}
                onChange={setSelectedPkg}
                options={[{ value: "all", label: "All Work Packages" }, ...WORK_PACKAGES.map(wp => ({ value: wp, label: wp }))]}
              />
            </Field>
            <Field label="Task Status">
              <BrandSelect
                value={selectedStatus}
                onChange={setSelectedStatus}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "Completed", label: "Completed" },
                  { value: "In progress", label: "In progress" },
                  { value: "Delayed", label: "Delayed" },
                  { value: "On hold", label: "On hold" },
                  { value: "Not started", label: "Not started" }
                ]}
              />
            </Field>
          </div>
        </>
      )}

      <CrudPanel kind={kind} title={title} records={filteredRecords} locked={false} />
      {!draftReady && <p className="hint" style={{ marginTop: 12 }}>{store.journal.number} is {store.journal.status}. Adding a record will open today's draft journal automatically.</p>}
    </section>
  );
}
