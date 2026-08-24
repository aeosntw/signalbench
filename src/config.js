const fs = require("fs");
const path = require("path");

const CONFIG_PATH = path.join(__dirname, "..", "data", "config.json");

const DEFAULT_CONFIG = {
  proxy: {
    baseUrl: "http://localhost:8080/v1",
    apiKey: "",
  },
  judge: {
    
    
    mode: "cloud",
    baseUrl: "https://api.anthropic.com/v1",
    apiKey: "",
    model: "claude-sonnet-4-6",
  },
  run: {
    
    
    maxConsecutiveStreamFailures: 2,
    
    
    maxDateFailures: 2,
    
    requestTimeoutMs: 45000,
    
    
    
    
    rateLimitRetries: 3,
    rateLimitRetryDelayMs: 15000,
    
    
    
    
    requestMode: "server",
    
    includeLongTpsTest: true,
    
    temperature: 0,
  },
};

function deepMerge(base, override) {
  if (typeof override !== "object" || override === null || Array.isArray(override)) {
    return override === undefined ? base : override;
  }
  const out = { ...base };
  for (const key of Object.keys(override)) {
    out[key] = deepMerge(base ? base[key] : undefined, override[key]);
  }
  return out;
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return deepMerge(DEFAULT_CONFIG, parsed);
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  }
}

function saveConfig(cfg) {
  const merged = deepMerge(DEFAULT_CONFIG, cfg);
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2));
  return merged;
}

module.exports = { loadConfig, saveConfig, DEFAULT_CONFIG, CONFIG_PATH };
