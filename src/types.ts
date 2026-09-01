export type View =
  | "dashboard"
  | "projects"
  | "journal"
  | "history"
  | "activities"
  | "resources"
  | "materials"
  | "safety"
  | "quality"
  | "visitors"
  | "instructions"
  | "issues"
  | "evidence"
  | "approvals"
  | "reports"
  | "team"
  | "settings"
  | "audit"
  | "health"
  | "admins"
  | "security"
  | "workspace"
  | "support"
  | "activity";

export type JournalStatus = "Draft" | "Submitted" | "Returned" | "Approved" | "Locked" | "Amended" | "Voided";
export type Shift = "Day" | "Night" | "Other";
export type ActivityStatus = "Completed" | "In progress" | "Delayed";
export type EquipmentStatus = "Available" | "In use" | "Idle" | "Breakdown" | "Maintenance";
export type SafetyType = "Toolbox talk" | "Observation" | "Near miss" | "Incident" | "Unsafe condition" | "PPE issue" | "Emergency";
export type RiskLevel = "Low" | "Medium" | "High" | "Critical";
export type QualityResult = "Pass" | "Conditional" | "Fail";
export type IssueStatus = "Open" | "In progress" | "Overdue" | "Resolved" | "Closed";
export type InstructionStatus = "Open" | "Responded" | "Closed";
export type PhotoCategory = "Progress" | "Safety" | "Quality" | "Material" | "Equipment" | "Defect" | "Delivery" | "Inspection" | "Site Condition" | "Other";
export type ProjectStatus = "Active" | "On hold" | "Completed";
export type Theme = "light" | "dark";

export type RoleName =
  | "Super Admin"
  | "Organization Admin"
  | "Project Owner / Client"
  | "Project Manager"
  | "Site Engineer"
  | "Site Supervisor"
  | "Foreman"
  | "Quantity Surveyor"
  | "HSE Officer"
  | "Quality Engineer"
  | "Architect / Consultant"
  | "Contractor / Subcontractor"
  | "Worker"
  | "Auditor / Read-only";

export interface Organization {
  id: string;
  name: string;
  location: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: RoleName;
  title: string;
  phone: string;
  active: boolean;
  projectIds?: string[];
  mustChangePassword?: boolean;
  lastLoginAt?: string;
  failedLogins?: number;
  lockedUntil?: string;
}

export interface Project {
  id: string;
  name: string;
  code: string;
  client: string;
  contractor: string;
  consultant: string;
  location: string;
  contractNo: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  timezone: string;
  description: string;
  progress: number;
}

export interface Site {
  id: string;
  projectId: string;
  name: string;
  location: string;
}

export interface Zone {
  id: string;
  siteId: string;
  name: string;
}

export interface Weather {
  morning: string;
  afternoon: string;
  rain: string;
  temperature: string;
  wind: string;
  siteCondition: "Dry" | "Wet" | "Muddy";
  impact: string;
}

export interface Journal {
  id: string;
  number: string;
  projectId: string;
  siteId: string;
  date: string;
  shift: Shift;
  status: JournalStatus;
  preparedBy: string;
  supervisor: string;
  weather: Weather;
  summary: string;
  achievements: string;
  problems: string;
  safetySummary: string;
  qualitySummary: string;
  progressSummary: string;
  decisions: string;
  attention: string;
  reviewerComments: string;
  amendmentReason: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  reviewedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  version: number;
  reviewStage?: "none" | "engineer" | "manager";
  engineerApprovedBy?: string;
  engineerApprovedAt?: string;
}

export interface Activity {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  name: string;
  workPackage: string;
  location: string;
  description: string;
  startTime: string;
  endTime: string;
  quantity: number;
  unit: string;
  planned: number;
  crew: string;
  owner: string;
  status: ActivityStatus;
  notes: string;
}

export interface LaborRecord {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  company: string;
  trade: string;
  workers: number;
  supervisors: number;
  hours: number;
  overtime: number;
  shift: Shift;
  workArea: string;
  activity: string;
  notes: string;
}

export interface EquipmentLog {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  name: string;
  assetId: string;
  owner: string;
  operator: string;
  location: string;
  operatingHours: number;
  idleHours: number;
  downtime: number;
  downtimeReason: string;
  fuel: string;
  status: EquipmentStatus;
  notes: string;
}

export interface MaterialRecord {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  name: string;
  specification: string;
  supplier: string;
  deliveryNote: string;
  vehicle: string;
  qtyDelivered: number;
  qtyAccepted: number;
  qtyRejected: number;
  unit: string;
  rejectReason: string;
  storage: string;
  qtyUsed: number;
  remaining: number;
  notes: string;
}

export interface SafetyRecord {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  type: SafetyType;
  title: string;
  location: string;
  risk: RiskLevel;
  people: string;
  action: string;
  owner: string;
  dueDate: string;
  status: IssueStatus;
  notes: string;
}

export interface QualityRecord {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  type: string;
  reference: string;
  location: string;
  inspector: string;
  result: QualityResult;
  drawing: string;
  comments: string;
  ncr: string;
  action: string;
  status: IssueStatus;
}

export interface Visitor {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  name: string;
  organization: string;
  purpose: string;
  host: string;
  timeIn: string;
  timeOut: string;
  induction: boolean;
  ppe: boolean;
  accessArea: string;
  notes: string;
}

export interface Instruction {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  number: string;
  kind: "Instruction" | "RFI";
  subject: string;
  issuedBy: string;
  receivedBy: string;
  location: string;
  priority: "Low" | "Medium" | "High";
  dueDate: string;
  detail: string;
  response: string;
  status: InstructionStatus;
}

export interface Issue {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  number: string;
  category: string;
  title: string;
  location: string;
  cause: string;
  responsible: string;
  lostHours: number;
  impact: string;
  action: string;
  owner: string;
  dueDate: string;
  status: IssueStatus;
  notes: string;
}

export interface Photo {
  id: string;
  projectId: string;
  siteId: string;
  journalId: string;
  caption: string;
  category: PhotoCategory;
  takenBy: string;
  takenAt: string;
  location: string;
  dataUrl?: string;
  url?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  view: View;
  recordId?: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  detail: string;
}

export interface Settings {
  journalDeadline: string;
  approvalPolicy: "single" | "two-level";
  requirePhotos: boolean;
  requireWeather: boolean;
  requireActivity: boolean;
  workingDays: string[];
  theme: Theme;
  language: string;
  notifyJournal: boolean;
  notifySafety: boolean;
  notifyApprovals: boolean;
}

export interface AppState {
  organization: Organization;
  users: User[];
  sessionUserId: string | null;
  projects: Project[];
  sites: Site[];
  zones: Zone[];
  currentProjectId: string;
  currentSiteId: string;
  currentJournalId: string;
  journals: Journal[];
  activities: Activity[];
  labor: LaborRecord[];
  equipment: EquipmentLog[];
  materials: MaterialRecord[];
  safety: SafetyRecord[];
  quality: QualityRecord[];
  visitors: Visitor[];
  instructions: Instruction[];
  issues: Issue[];
  photos: Photo[];
  notifications: NotificationItem[];
  auditLogs: AuditEvent[];
  settings: Settings;
}

export type RecordKind =
  | "activities"
  | "labor"
  | "equipment"
  | "materials"
  | "safety"
  | "quality"
  | "visitors"
  | "instructions"
  | "issues"
  | "photos";
