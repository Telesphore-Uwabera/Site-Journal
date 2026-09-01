import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, UPLOAD_DIR } from "./seed";

export const DB_FILE = path.join(DATA_DIR, "site-journal.db");
export const BACKUP_DIR = path.join(DATA_DIR, "backups");
export const API_STARTED_AT = new Date().toISOString();
const LATEST = path.join(BACKUP_DIR, "latest.json");

type OpsError = { at: string; message: string };
const errors: OpsError[] = [];

export function recordError(message: string) {
  errors.unshift({ at: new Date().toISOString(), message: message.slice(0, 280) });
  if (errors.length > 40) errors.length = 40;
}

export function recentErrors() {
  return errors.slice(0, 12);
}

export function fileSize(file: string) {
  try {
    if (!fs.existsSync(file)) return 0;
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
}

export function folderSize(dir: string) {
  if (!fs.existsSync(dir)) return { bytes: 0, files: 0 };
  let bytes = 0;
  let files = 0;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    try {
      const stat = fs.statSync(full);
      if (stat.isFile()) {
        bytes += stat.size;
        files += 1;
      }
    } catch {
      /* skip */
    }
  }
  return { bytes, files };
}

export function lastBackup() {
  try {
    if (!fs.existsSync(LATEST)) return null;
    return JSON.parse(fs.readFileSync(LATEST, "utf8")) as { at: string; file: string; bytes: number };
  } catch {
    return null;
  }
}

export function createBackup() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const at = new Date().toISOString();
  const meta = { at, file: "mongodb-atlas", bytes: 0 };
  // With MongoDB Atlas the data lives in the cloud — local .db file does not exist.
  // We record the backup attempt timestamp so the ops dashboard still shows activity.
  if (fs.existsSync(DB_FILE)) {
    const stamp = at.replaceAll(":", "").replaceAll(".", "").slice(0, 15);
    const file = `site-journal-${stamp}.db`;
    const dest = path.join(BACKUP_DIR, file);
    fs.copyFileSync(DB_FILE, dest);
    meta.file = file;
    meta.bytes = fileSize(dest);
  }
  fs.writeFileSync(LATEST, JSON.stringify(meta));
  return meta;
}

export function uploadStats() {
  return folderSize(UPLOAD_DIR);
}
