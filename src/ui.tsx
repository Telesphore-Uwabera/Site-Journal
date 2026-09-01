import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff } from "lucide-react";

export function IconBtn({
  label,
  onClick,
  tone = "neutral",
  disabled,
  children
}: {
  label: string;
  onClick: () => void;
  tone?: "neutral" | "danger" | "warn" | "success";
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      className={`icon-action ${tone}`}
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function PasswordInput({
  value,
  onChange,
  autoComplete,
  placeholder
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <span className="password-wrap">
      <input
        type={show ? "text" : "password"}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={e => onChange(e.target.value)}
      />
      <button
        className="password-toggle"
        type="button"
        aria-label={show ? "Hide password" : "Show password"}
        onClick={() => setShow(open => !open)}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </span>
  );
}

export function BrandMark({ size = 44 }: { size?: number }) {
  return <img className="brand-logo" src="/favicon.svg" alt="Site Journal" width={size} height={size} />;
}

export function StatusBadge({ status }: { status: string }) {
  const approved = ["Approved", "Completed", "Pass", "Active", "Closed", "Resolved", "Locked", "Synced"];
  const returned = ["Delayed", "Returned", "Open", "Overdue", "Fail", "Breakdown", "Critical", "Voided", "On hold"];
  const warn = ["Submitted", "In progress", "Conditional", "Idle", "Amended", "Pending"];
  const tone = approved.includes(status) ? "approved" : returned.includes(status) ? "returned" : warn.includes(status) ? "submitted" : "submitted";
  return <span className={`status ${tone}`}>{status}</span>;
}

export function BrandSelect({
  value,
  onChange,
  options,
  disabled,
  tone = "form",
  ariaLabel
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
  tone?: "form" | "sidebar";
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find(item => item.value === value);
  const [menu, setMenu] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);

  const place = () => {
    const el = wrapRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const below = Math.max(96, window.innerHeight - box.bottom - 8);
    setMenu({
      top: box.bottom + 6,
      left: box.left,
      width: Math.max(box.width, 180),
      maxHeight: Math.min(280, below)
    });
  };

  useEffect(() => {
    if (!open) return undefined;
    place();
    const onDoc = (event: MouseEvent) => {
      const node = event.target as Node;
      if (wrapRef.current?.contains(node)) return;
      if ((event.target as HTMLElement).closest?.(".brand-select-menu")) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`brand-select tone-${tone}`} ref={wrapRef}>
      <button
        type="button"
        className="brand-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onMouseDown={event => event.preventDefault()}
        onClick={event => {
          event.preventDefault();
          event.stopPropagation();
          if (disabled) return;
          if (!open) place();
          setOpen(current => !current);
        }}
      >
        <span>{selected?.label ?? "Select"}</span>
      </button>
      {open && menu && createPortal(
        <div className="brand-select-menu" id={listId} role="listbox" style={{ top: menu.top, left: menu.left, width: menu.width, maxHeight: menu.maxHeight }}>
          {options.map(item => (
            <button
              type="button"
              role="option"
              aria-selected={item.value === value}
              className={`brand-select-option ${item.value === value ? "active" : ""}`}
              key={item.value}
              onClick={() => { onChange(item.value); setOpen(false); }}
            >
              {item.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

export function Modal({
  title,
  children,
  onClose,
  footer,
  wide
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      <p>{hint}</p>
      {action}
    </div>
  );
}

export function Field({
  label,
  children,
  className
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className ? `field ${className}` : "field"}>
      <span>{label}</span>
      {children}
    </div>
  );
}

export function FormGrid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <div className={cols === 3 ? "field-row" : "resource-grid"}>{children}</div>;
}

export function ConfirmBar({
  onCancel,
  onConfirm,
  confirmLabel = "Save",
  disabled
}: {
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
  disabled?: boolean;
}) {
  return (
    <>
      <button className="secondary-btn" type="button" onClick={onCancel}>Cancel</button>
      <button className="primary-btn" type="button" onClick={onConfirm} disabled={disabled}>{confirmLabel}</button>
    </>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="toolbar">{children}</div>;
}

export function DataTable({
  headers,
  rows,
  empty
}: {
  headers: string[];
  rows: ReactNode[][];
  empty?: ReactNode;
}) {
  if (!rows.length) return <>{empty}</>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{headers.map((h, i) => <th key={i}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type ChartSlice = { label: string; value: number; color?: string };

const PALETTE = ["#19766f", "#f3b04d", "#132225", "#c65a21", "#3aa89d", "#b93232", "#a97911", "#5b7c8a", "#6b8f71", "#7a5ea8"];

export function colorize(slices: ChartSlice[]): Array<Required<ChartSlice>> {
  return slices
    .filter(item => item.value > 0)
    .map((item, i) => ({ label: item.label, value: item.value, color: item.color ?? PALETTE[i % PALETTE.length] }));
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function ChartLegend({ slices, total }: { slices: Array<Required<ChartSlice>>; total: number }) {
  return (
    <ul className="chart-legend">
      {slices.map(item => {
        const pct = total ? Math.round((item.value / total) * 100) : 0;
        return (
          <li key={item.label}>
            <i style={{ background: item.color }} />
            <b>{item.label}</b>
            <span>{item.value} &nbsp;<strong style={{ color: item.color }}>{pct}%</strong></span>
          </li>
        );
      })}
    </ul>
  );
}

export function PieChart({ title, slices }: { title: string; slices: ChartSlice[] }) {
  const data = colorize(slices);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const cx = 80;
  const cy = 80;
  const r = 64;
  const ir = 38;
  let angle = 0;
  const paths = data.map(item => {
    const start = angle;
    const sweep = total ? (item.value / total) * 360 : 0;
    angle += sweep;
    const end = start + sweep;
    if (sweep >= 359.99) {
      return { ...item, d: `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} L ${cx - 0.01} ${cy - ir} A ${ir} ${ir} 0 1 0 ${cx} ${cy - ir} Z` };
    }
    const p0 = polar(cx, cy, r, start);
    const p1 = polar(cx, cy, r, end);
    const i1 = polar(cx, cy, ir, end);
    const i0 = polar(cx, cy, ir, start);
    const large = sweep > 180 ? 1 : 0;
    return {
      ...item,
      d: `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y} L ${i1.x} ${i1.y} A ${ir} ${ir} 0 ${large} 0 ${i0.x} ${i0.y} Z`
    };
  });
  return (
    <figure className="chart-card">
      <figcaption>
        <strong>{title}</strong>
        <span>{total} total</span>
      </figcaption>
      {total === 0 ? <p className="hint">No data yet</p> : (
        <div className="chart-pie-wrap">
          <svg viewBox="0 0 160 160" role="img" aria-label={title}>
            {paths.map(item => <path key={item.label} d={item.d} fill={item.color} />)}
          </svg>
          <ChartLegend slices={data} total={total} />
        </div>
      )}
    </figure>
  );
}

export function BarChart({
  title,
  slices,
  horizontal
}: {
  title: string;
  slices: ChartSlice[];
  horizontal?: boolean;
}) {
  const data = colorize(slices);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(...data.map(item => item.value), 1);
  return (
    <figure className="chart-card">
      <figcaption>
        <strong>{title}</strong>
        <span>{total} total</span>
      </figcaption>
      {total === 0 ? <p className="hint">No data yet</p> : horizontal ? (
        <div className="bar-h-list">
          {data.map(item => {
            const pct = total ? Math.round((item.value / total) * 100) : 0;
            return (
              <div className="bar-h-row" key={item.label}>
                <span title={item.label}>{item.label}</span>
                <div className="bar-h-track"><i style={{ width: `${(item.value / max) * 100}%`, background: item.color }} /></div>
                <b>{item.value} <small style={{ color: item.color, fontWeight: 700 }}>{pct}%</small></b>
              </div>
            );
          })}
        </div>
      ) : (
        <svg className="bar-v-svg" viewBox="0 0 400 230" role="img" aria-label={title}>
          {data.map((item, i) => {
            const count = data.length;
            const bw = (400 - 24) / count;
            const bh = (item.value / max) * 150;
            const x = 12 + i * bw;
            const y = 168 - bh;
            const pct = total ? Math.round((item.value / total) * 100) : 0;
            const label = item.label.length > 10 ? `${item.label.slice(0, 9)}…` : item.label;
            return (
              <g key={item.label}>
                <rect x={x + 6} y={y} width={Math.max(10, bw - 12)} height={bh} rx="6" fill={item.color} />
                <text x={x + bw / 2} y={y - 14} textAnchor="middle" className="chart-val">{item.value}</text>
                <text x={x + bw / 2} y={y - 3} textAnchor="middle" className="chart-tick" style={{ fill: item.color, fontWeight: 700 }}>{pct}%</text>
                <text x={x + bw / 2} y={196} textAnchor="middle" className="chart-tick">{label}</text>
              </g>
            );
          })}
        </svg>
      )}
    </figure>
  );
}

export function useOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);
  return ref;
}

export function formFromEvent(event: FormEvent<HTMLFormElement>) {
  const data = new FormData(event.currentTarget);
  const result: Record<string, string> = {};
  data.forEach((value, key) => {
    result[key] = String(value);
  });
  return result;
}
