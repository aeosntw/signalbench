const fs = require("fs");
const path = require("path");

const REPORTS_DIR = path.join(__dirname, "..", "data", "reports");

function ensureDir() {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

function saveReport(report) {
  ensureDir();
  const id = report.id || `run-${Date.now()}`;
  report.id = id;
  const file = path.join(REPORTS_DIR, `${id}.json`);
  fs.writeFileSync(file, JSON.stringify(report, null, 2));
  return id;
}

function listReports() {
  ensureDir();
  return fs
    .readdirSync(REPORTS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const full = path.join(REPORTS_DIR, f);
      const stat = fs.statSync(full);
      let summary = {};
      try {
        const data = JSON.parse(fs.readFileSync(full, "utf8"));
        summary = {
          id: data.id,
          startedAt: data.startedAt,
          finishedAt: data.finishedAt,
          proxyBaseUrl: data.proxyBaseUrl,
          modelCount: (data.models || []).length,
          modelNames: (data.models || []).map((m) => m.model),
        };
      } catch (e) {
        summary = { id: f.replace(/\.json$/, ""), error: "unreadable report file" };
      }
      return { ...summary, mtime: stat.mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

function getReport(id) {
  const file = path.join(REPORTS_DIR, `${id}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function deleteReport(id) {
  const file = path.join(REPORTS_DIR, `${id}.json`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

module.exports = { saveReport, listReports, getReport, deleteReport, REPORTS_DIR };
