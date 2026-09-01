export class ApiError extends Error {
  status: number;
  existingId?: string;
  journal?: unknown;
  constructor(message: string, status: number, extra?: { existingId?: string; journal?: unknown }) {
    super(message);
    this.status = status;
    this.existingId = extra?.existingId;
    this.journal = extra?.journal;
  }
}

async function readJson(res: Response) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { error: text };
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${API_BASE}${path}`, { credentials: "include", ...init, headers });
  const data = await readJson(res);
  if (!res.ok) {
    throw new ApiError(String(data.error || res.statusText || "Request failed"), res.status, {
      existingId: data.existingId as string | undefined,
      journal: data.journal
    });
  }
  return data as T;
}

export function messageOf(error: unknown, fallback = "Request failed") {
  return error instanceof Error ? error.message : fallback;
}
