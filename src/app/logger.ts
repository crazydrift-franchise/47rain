// ── Activity Logger ────────────────────────────────────────────
// Writes to server (/api/log) so ALL users' actions are centralized.
// On read: merges server + localStorage so no entries are lost.

const LS_KEY = "planner_log_v1";
const MAX_DAYS = 180;

export interface LogEntry {
  id: string;
  ts: string;      // ISO timestamp
  who: string;     // employee name
  whoId: string;   // employee id
  action: string;  // brief action description
  page: string;    // tab/page name
}

function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ── Local cache ───────────────────────────────────────────────
function loadLocalLog(): LogEntry[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const cutoff = Date.now() - MAX_DAYS * 24 * 60 * 60 * 1000;
    return (JSON.parse(raw) as LogEntry[]).filter(e => new Date(e.ts).getTime() > cutoff);
  } catch { return []; }
}

function appendLocalLog(entry: LogEntry) {
  try {
    const entries = loadLocalLog();
    entries.push(entry);
    localStorage.setItem(LS_KEY, JSON.stringify(entries.slice(-2000)));
  } catch {}
}

// ── Merge helper: dedup by id, sort by ts ────────────────────
function mergeLogs(a: LogEntry[], b: LogEntry[]): LogEntry[] {
  const seen = new Set<string>();
  const merged: LogEntry[] = [];
  for (const e of [...a, ...b]) {
    if (!seen.has(e.id)) { seen.add(e.id); merged.push(e); }
  }
  return merged.sort((x, y) => x.ts.localeCompare(y.ts));
}

// ── Read: server + localStorage merged ───────────────────────
export async function loadLog(): Promise<LogEntry[]> {
  const local = loadLocalLog();
  try {
    const res = await fetch("/api/log");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const server = await res.json() as LogEntry[];
    const merged = mergeLogs(server, local);

    // Sync any local-only entries back to server (fire & forget)
    const serverIds = new Set(server.map(e => e.id));
    const missing = local.filter(e => !serverIds.has(e.id));
    if (missing.length > 0) {
      missing.forEach(e => {
        fetch("/api/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(e),
        }).catch(() => {});
      });
    }

    return merged;
  } catch {
    // Server unavailable — return only local
    return local;
  }
}

// ── Write: localStorage immediately + server async ────────────
export function logAction(who: string, whoId: string, action: string, page: string): void {
  const entry: LogEntry = { id: genId(), ts: new Date().toISOString(), who, whoId, action, page };
  appendLocalLog(entry);
  fetch("/api/log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(entry),
  }).catch(() => {
    // Already in localStorage — will sync next time loadLog() is called
  });
}

export function fmtTs(ts: string): string {
  const d = new Date(ts);
  const date = `${String(d.getDate()).padStart(2,"0")}.${String(d.getMonth()+1).padStart(2,"0")}.${d.getFullYear()}`;
  const time = `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
  return `${date} ${time}`;
}
