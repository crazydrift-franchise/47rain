"use strict";
const express  = require("express");
const fs       = require("fs");
const fsp      = require("fs/promises");
const path     = require("path");

const app      = express();
const PORT     = parseInt(process.env.PORT || "3000", 10);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");

const DATA_FILE           = path.join(DATA_DIR, "planner.json");
const EMPLOYEES_FILE      = path.join(DATA_DIR, "employees.json");
const MANAGER_FILE        = path.join(DATA_DIR, "manager.json");
const SHIFTS_FILE         = path.join(DATA_DIR, "shifts.json");
const YCLIENTS_CONFIG_FILE = path.join(DATA_DIR, "yclients_config.json");

// Ensure data directory exists (sync, once at startup)
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

console.log(`[server] Starting on port ${PORT}`);
console.log(`[server] Data dir: ${DATA_DIR}`);

// ── Async JSON helpers ──────────────────────────────────────────
async function readJSON(file, fallback) {
  try {
    const raw = await fsp.readFile(file, "utf-8");
    return JSON.parse(raw);
  } catch { return fallback; }
}
async function writeJSON(file, data) {
  await fsp.writeFile(file, JSON.stringify(data, null, 2), "utf-8");
}

// ── Middleware ──────────────────────────────────────────────────
app.use(express.json({ limit: "10mb" }));

// CORS — allow same origin; wildcard only if no referer (health checks etc.)
app.use((req, res, next) => {
  const origin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// Request logger (skip static assets)
app.use((req, _res, next) => {
  if (req.url.startsWith("/api/")) console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── Health check ────────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, port: PORT, dataDir: DATA_DIR, ts: new Date().toISOString() });
});

// ── Planner data ────────────────────────────────────────────────
app.get("/api/data", async (_req, res) => {
  try {
    res.json(await readJSON(DATA_FILE, null));
  } catch (err) {
    console.error("[data] Read error:", err);
    res.status(500).json({ error: "Failed to read data" });
  }
});

app.post("/api/data", async (req, res) => {
  try {
    const payload = { ...req.body, savedAt: new Date().toISOString() };
    await writeJSON(DATA_FILE, payload);
    res.json({ ok: true, savedAt: payload.savedAt });
  } catch (err) {
    console.error("[data] Write error:", err);
    res.status(500).json({ error: "Failed to save data" });
  }
});

// ── Backup / Restore ────────────────────────────────────────────
app.get("/api/backup", async (_req, res) => {
  try {
    const raw = await fsp.readFile(DATA_FILE, "utf-8").catch(() => null);
    if (!raw) return res.status(404).json({ error: "No data yet" });
    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    res.setHeader("Content-Disposition", `attachment; filename="planner_backup_${ts}.json"`);
    res.setHeader("Content-Type", "application/json");
    res.send(raw);
  } catch (err) {
    res.status(500).json({ error: "Failed to read backup" });
  }
});

app.post("/api/restore", async (req, res) => {
  try {
    if (!req.body || !Array.isArray(req.body.tasks))
      return res.status(400).json({ error: "Invalid backup: missing tasks array" });
    const payload = { ...req.body, restoredAt: new Date().toISOString() };
    await writeJSON(DATA_FILE, payload);
    res.json({ ok: true });
  } catch (err) {
    console.error("[restore] Error:", err);
    res.status(500).json({ error: "Failed to restore" });
  }
});

// ── Employees ───────────────────────────────────────────────────
app.get("/api/employees", async (_req, res) => {
  res.json(await readJSON(EMPLOYEES_FILE, []));
});
app.post("/api/employees", async (req, res) => {
  try {
    await writeJSON(EMPLOYEES_FILE, req.body);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save employees" });
  }
});

// ── Manager ─────────────────────────────────────────────────────
// GET — never expose password
app.get("/api/manager", async (_req, res) => {
  const mgr = await readJSON(MANAGER_FILE, { name: "" });
  res.json({ name: mgr.name || "" });
});

// POST — save (password stored plain; hash upgrade is future work)
app.post("/api/manager", async (req, res) => {
  try {
    const current = await readJSON(MANAGER_FILE, { name: "", password: "admin" });
    // Only update password if explicitly sent and non-empty
    const updated = { ...current, name: req.body.name ?? current.name };
    if (req.body.password && req.body.password.trim()) {
      updated.password = req.body.password.trim();
    }
    await writeJSON(MANAGER_FILE, updated);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save manager" });
  }
});

// ── Auth ────────────────────────────────────────────────────────
app.post("/api/auth/login", async (req, res) => {
  const { login, password } = req.body || {};
  if (!login || !password)
    return res.status(400).json({ error: "login и password обязательны" });

  const manager = await readJSON(MANAGER_FILE, { name: "", password: "admin" });
  if (login === "manager" && password === manager.password) {
    return res.json({ ok: true, role: "manager", name: manager.name || "Управляющий", id: "manager" });
  }

  const employees = await readJSON(EMPLOYEES_FILE, []);
  const emp = employees.find(e => e.login === login && e.password === password && !e.isArchived);
  if (emp) {
    return res.json({ ok: true, role: emp.role, name: emp.name, id: emp.id });
  }

  res.status(401).json({ error: "Неверный логин или пароль" });
});

// ── Shifts ──────────────────────────────────────────────────────
app.get("/api/shifts", async (_req, res) => {
  res.json(await readJSON(SHIFTS_FILE, []));
});
app.post("/api/shifts", async (req, res) => {
  try {
    await writeJSON(SHIFTS_FILE, req.body);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save shifts" });
  }
});

// ── Activity log ────────────────────────────────────────────────
const LOG_FILE = path.join(DATA_DIR, "activity_log.json");
const MAX_LOG_ENTRIES = 5000;

app.get("/api/log", async (_req, res) => {
  res.json(await readJSON(LOG_FILE, []));
});

app.post("/api/log", async (req, res) => {
  try {
    const entry = req.body;
    if (!entry || !entry.who || !entry.action) return res.status(400).json({ error: "Invalid log entry" });
    const entries = await readJSON(LOG_FILE, []);
    entries.push({ ...entry, ts: entry.ts || new Date().toISOString() });
    // Keep last MAX_LOG_ENTRIES
    const trimmed = entries.slice(-MAX_LOG_ENTRIES);
    await writeJSON(LOG_FILE, trimmed);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save log entry" });
  }
});

app.delete("/api/log", async (_req, res) => {
  try {
    await writeJSON(LOG_FILE, []);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to clear log" });
  }
});

// ── YClients config ─────────────────────────────────────────────
const YCLIENTS_DEFAULTS = { partnerToken: "", userToken: "", companyId: "", autoSync: false, syncIntervalHours: 24 };

app.get("/api/yclients/config", async (_req, res) => {
  res.json(await readJSON(YCLIENTS_CONFIG_FILE, YCLIENTS_DEFAULTS));
});
app.post("/api/yclients/config", async (req, res) => {
  try {
    await writeJSON(YCLIENTS_CONFIG_FILE, req.body);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to save yclients config" });
  }
});

// ── YClients auth ───────────────────────────────────────────────
app.post("/api/yclients/auth", async (req, res) => {
  const { partnerToken, login, password } = req.body || {};
  if (!partnerToken || !login || !password)
    return res.status(400).json({ error: "partnerToken, login, password required" });
  try {
    const r = await fetch("https://api.yclients.com/api/v1/auth", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/vnd.yclients.v2+json",
        "Authorization": `Bearer ${partnerToken}`,
      },
      body: JSON.stringify({ login, password }),
    });
    const rawText = await r.text();
    let data = {};
    try { data = JSON.parse(rawText); } catch {
      return res.status(502).json({ error: `YClients вернул не-JSON (HTTP ${r.status})` });
    }
    if (!r.ok) return res.status(r.status).json({ error: data.meta?.message || `HTTP ${r.status}` });
    if (data.success && data.data?.user_token)
      return res.json({ ok: true, userToken: data.data.user_token });
    res.status(401).json({ error: data.meta?.message || "Авторизация не удалась" });
  } catch (err) {
    console.error("[yclients/auth] Error:", err);
    res.status(500).json({ error: String(err.message) });
  }
});

// ── YClients sync ───────────────────────────────────────────────
app.post("/api/yclients/sync", async (req, res) => {
  const { partnerToken, userToken, companyId } = req.body || {};
  if (!partnerToken || !userToken || !companyId)
    return res.status(400).json({ error: "partnerToken, userToken, companyId required" });
  try {
    let page = 1, allClients = [];
    while (true) {
      const r = await fetch(
        `https://api.yclients.com/api/v1/clients/${companyId}?page=${page}&count=200`,
        { headers: { "Accept": "application/vnd.yclients.v2+json", "Authorization": `Bearer ${partnerToken}, User ${userToken}` } }
      );
      const rawText = await r.text();
      let data = {};
      try { data = JSON.parse(rawText); } catch {
        return res.status(502).json({ error: `YClients вернул не-JSON (HTTP ${r.status})` });
      }
      if (!data.success) return res.status(400).json({ error: data.meta?.message || "YClients API error" });
      const batch = data.data ?? [];
      allClients.push(...batch);
      if (batch.length < 200 || page >= 50) break;
      page++;
    }

    const plannerData = await readJSON(DATA_FILE, { contacts: [], touchTasks: [], tasks: [] });
    const existing = plannerData.contacts || [];
    const existingPhones = new Set(existing.map(c => c.phone?.replace(/\D/g, "")));
    const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
    const fmt = (raw) => {
      const d = String(raw || "").replace(/\D/g, "");
      let n = d;
      if (n.startsWith("8") && n.length === 11) n = "7" + n.slice(1);
      if (n.startsWith("7") && n.length === 11) return `+7 ${n.slice(1,4)} ${n.slice(4,7)} ${n.slice(7,9)} ${n.slice(9,11)}`;
      if (n.length === 10) return `+7 ${n.slice(0,3)} ${n.slice(3,6)} ${n.slice(6,8)} ${n.slice(8,10)}`;
      return raw;
    };
    let added = 0;
    for (const yc of allClients) {
      const rawPhone = String(yc.phone || "").replace(/\D/g, "");
      if (!rawPhone || existingPhones.has(rawPhone)) continue;
      existingPhones.add(rawPhone);
      existing.push({ id: genId(), name: yc.name || yc.phone || "Без имени", phone: fmt(yc.phone), email: yc.email || undefined, source: "yclients", notes: yc.comment || undefined, createdAt: new Date().toISOString().slice(0, 10), tags: ["yclients"] });
      added++;
    }
    plannerData.contacts = existing;
    plannerData.savedAt  = new Date().toISOString();
    await writeJSON(DATA_FILE, plannerData);

    const cfg = await readJSON(YCLIENTS_CONFIG_FILE, {});
    await writeJSON(YCLIENTS_CONFIG_FILE, { ...cfg, lastSync: new Date().toISOString(), lastSyncAdded: added, lastSyncTotal: allClients.length });

    res.json({ ok: true, total: allClients.length, added, skipped: allClients.length - added });
  } catch (err) {
    console.error("[yclients/sync] Error:", err);
    res.status(500).json({ error: String(err.message) });
  }
});

// ── 404 for unknown /api/* ──────────────────────────────────────
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

// ── Static frontend ─────────────────────────────────────────────
const distPath = path.resolve(__dirname, "..", "dist");
console.log(`[server] Serving static from: ${distPath}, exists: ${fs.existsSync(distPath)}`);
app.use(express.static(distPath));

app.get("*", (_req, res) => {
  const indexPath = path.join(distPath, "index.html");
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(503).send("Frontend not built. Run: npm run build");
  }
});

// ── Error handlers ──────────────────────────────────────────────
process.on("uncaughtException", (err) => {
  console.error("[FATAL] Uncaught exception:", err.message, err.stack);
});
process.on("unhandledRejection", (reason) => {
  console.error("[FATAL] Unhandled rejection:", reason);
});

const server = app.listen(PORT, "0.0.0.0", () => {
  const distExists = fs.existsSync(path.resolve(__dirname, "..", "dist"));
  console.log(`✅ Server running on http://0.0.0.0:${PORT}`);
  console.log(`✅ Dist exists: ${distExists}`);
});
server.on("error", (err) => { console.error("[SERVER] Listen error:", err.message); });
