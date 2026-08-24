const path = require("path");
const express = require("express");
const http = require("http");
const { WebSocketServer } = require("ws");

const { loadConfig, saveConfig } = require("./src/config");
const { fetchModels } = require("./src/modelClient");
const { BenchmarkRunner } = require("./src/runner");
const { listReports, getReport, deleteReport, saveReport } = require("./src/reportStore");
const { STABILITY_LADDER, TIMELINE, LONG_TPS_QUESTION } = require("./src/questions");

const PORT = process.env.PORT || 4173;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));



app.use("/shared", express.static(path.join(__dirname, "src"), { extensions: ["js"] }));

const runner = new BenchmarkRunner();


const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

function broadcast(type, payload) {
  const msg = JSON.stringify({ type, payload, ts: Date.now() });
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(msg);
  });
}

[
  "run:start",
  "run:end",
  "model:start",
  "model:end",
  "question:start",
  "question:end",
  "question:retry",
  "token",
  "log",
  "models:discovered",
].forEach((evt) => {
  runner.on(evt, (payload) => broadcast(evt, payload));
});

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "hello", payload: { running: runner.running }, ts: Date.now() }));
});



app.get("/api/config", (req, res) => {
  const cfg = loadConfig();
  res.json(cfg);
});

app.post("/api/config", (req, res) => {
  const saved = saveConfig(req.body || {});
  res.json(saved);
});

app.get("/api/questions", (req, res) => {
  res.json({ stability: STABILITY_LADDER, timeline: TIMELINE, longForm: LONG_TPS_QUESTION });
});

app.get("/api/models", async (req, res) => {
  const cfg = loadConfig();
  try {
    const models = await fetchModels({ baseUrl: cfg.proxy.baseUrl, apiKey: cfg.proxy.apiKey });
    res.json({ models });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post("/api/run/start", async (req, res) => {
  if (runner.running) {
    return res.status(409).json({ error: "A run is already in progress" });
  }
  const cfg = loadConfig();
  const overrides = req.body && req.body.config ? req.body.config : {};
  const effectiveConfig = { ...cfg, ...overrides, proxy: { ...cfg.proxy, ...(overrides.proxy || {}) }, judge: { ...cfg.judge, ...(overrides.judge || {}) }, run: { ...cfg.run, ...(overrides.run || {}) } };
  const modelIds = req.body && req.body.modelIds;

  res.json({ started: true });

  runner.start(effectiveConfig, modelIds).catch((err) => {
    broadcast("log", { level: "error", message: `Unhandled run error: ${err.message}` });
  });
});

app.post("/api/run/stop", (req, res) => {
  runner.stop();
  res.json({ stopping: true });
});

app.get("/api/run/status", (req, res) => {
  res.json({ running: runner.running });
});

app.get("/api/reports", (req, res) => {
  res.json({ reports: listReports() });
});

app.post("/api/reports", (req, res) => {
  
  
  const report = req.body;
  if (!report || !Array.isArray(report.models)) {
    return res.status(400).json({ error: "Invalid report payload" });
  }
  const id = saveReport(report);
  res.json({ id });
});

app.get("/api/reports/:id", (req, res) => {
  const report = getReport(req.params.id);
  if (!report) return res.status(404).json({ error: "not found" });
  res.json(report);
});

app.get("/api/reports/:id/export", (req, res) => {
  const report = getReport(req.params.id);
  if (!report) return res.status(404).json({ error: "not found" });
  res.setHeader("Content-Disposition", `attachment; filename="${req.params.id}.json"`);
  res.setHeader("Content-Type", "application/json");
  res.send(JSON.stringify(report, null, 2));
});

app.delete("/api/reports/:id", (req, res) => {
  deleteReport(req.params.id);
  res.json({ deleted: true });
});

server.listen(PORT, () => {
  console.log(`AI Proxy Benchmark running at http://localhost:${PORT}`);
});
