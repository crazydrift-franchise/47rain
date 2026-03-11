import type {
  Employee, ShiftRecord, Task, CrmContact, TouchTask,
  TouchSetting, HolidaySetting, ViewMode,
} from "./components/calendarTypes";
import { STORAGE_KEYS } from "./storageKeys";

// ── Typed AppData ─────────────────────────────────────────────
export interface AppData {
  tasks:              Task[];
  contacts:           CrmContact[];
  touchTasks:         TouchTask[];
  dayWidths?:         Record<ViewMode, number>;
  touchSettings?:     TouchSetting[];
  holidays?:          HolidaySetting[];
  maxDailyCommTasks?: number;
  savedAt?:           string;
}

// ── Generic fetch helper ──────────────────────────────────────
async function fetchJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
  }
  return res.json() as Promise<T>;
}

// ── Load ──────────────────────────────────────────────────────
export async function apiLoad(): Promise<AppData | null> {
  try {
    const data = await fetchJSON<AppData>("/api/data");
    if (data) {
      try { localStorage.setItem(STORAGE_KEYS.plannerData, JSON.stringify(data)); } catch {}
    }
    return data;
  } catch (err) {
    console.warn("[api] Load from server failed, using localStorage cache:", err);
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.plannerData);
      return raw ? (JSON.parse(raw) as AppData) : null;
    } catch { return null; }
  }
}

// ── Save (debounced 600 ms) ───────────────────────────────────
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingData: AppData | null = null;
const saveCallbacks: Array<(ok: boolean) => void> = [];

export function apiSave(data: AppData, onDone?: (ok: boolean) => void): void {
  try { localStorage.setItem(STORAGE_KEYS.plannerData, JSON.stringify(data)); } catch {}
  pendingData = data;
  if (onDone) saveCallbacks.push(onDone);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    const payload = pendingData!;
    pendingData = null;
    const cbs = saveCallbacks.splice(0);
    try {
      await fetchJSON("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      cbs.forEach(cb => cb(true));
    } catch (err) {
      console.warn("[api] Save failed, data safe in localStorage:", err);
      cbs.forEach(cb => cb(false));
    }
  }, 600);
}

// ── Immediate save ────────────────────────────────────────────
export async function apiSaveNow(data: AppData): Promise<boolean> {
  try { localStorage.setItem(STORAGE_KEYS.plannerData, JSON.stringify(data)); } catch {}
  try {
    await fetchJSON("/api/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return true;
  } catch (err) {
    console.warn("[api] Immediate save failed:", err);
    return false;
  }
}

// ── Backup / Restore ──────────────────────────────────────────
export function downloadBackup(): void { window.open("/api/backup", "_blank"); }

export async function restoreFromFile(file: File): Promise<AppData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string) as AppData;
        if (!Array.isArray(data.tasks)) throw new Error("Invalid backup: missing tasks");
        const res = await fetch("/api/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error(`Restore failed: HTTP ${res.status}`);
        try { localStorage.setItem(STORAGE_KEYS.plannerData, JSON.stringify(data)); } catch {}
        resolve(data);
      } catch (e) { reject(e instanceof Error ? e : new Error(String(e))); }
    };
    reader.onerror = () => reject(new Error("File read error"));
    reader.readAsText(file, "utf-8");
  });
}

// ── Employees ─────────────────────────────────────────────────
export async function apiLoadEmployees(): Promise<Employee[]> {
  try {
    return await fetchJSON<Employee[]>("/api/employees");
  } catch (err) {
    console.warn("[api] Load employees failed:", err);
    try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.employees) || "[]") as Employee[]; }
    catch { return []; }
  }
}

export async function apiSaveEmployees(list: Employee[]): Promise<boolean> {
  try { localStorage.setItem(STORAGE_KEYS.employees, JSON.stringify(list)); } catch {}
  try {
    await fetchJSON("/api/employees", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(list),
    });
    return true;
  } catch (err) { console.warn("[api] Save employees failed:", err); return false; }
}

// ── Shifts ────────────────────────────────────────────────────
export async function apiLoadShifts(): Promise<ShiftRecord[]> {
  try {
    return await fetchJSON<ShiftRecord[]>("/api/shifts");
  } catch (err) {
    console.warn("[api] Load shifts failed:", err);
    try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.shifts) || "[]") as ShiftRecord[]; }
    catch { return []; }
  }
}

export async function apiSaveShifts(list: ShiftRecord[]): Promise<boolean> {
  try { localStorage.setItem(STORAGE_KEYS.shifts, JSON.stringify(list)); } catch {}
  try {
    await fetchJSON("/api/shifts", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(list),
    });
    return true;
  } catch (err) { console.warn("[api] Save shifts failed:", err); return false; }
}
