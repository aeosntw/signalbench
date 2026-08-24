(() => {
  "use strict";

  
  const tabs = document.querySelectorAll(".tab");
  const views = document.querySelectorAll(".view");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      views.forEach((v) => v.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`view-${tab.dataset.view}`).classList.add("active");
      if (tab.dataset.view === "reports") loadReports();
    });
  });

  
  let QUESTIONS = { stability: [], timeline: [], longForm: null };
  fetch("/api/questions").then((r) => r.json()).then((q) => { QUESTIONS = q; });

  
  const wsDot = document.getElementById("wsDot");
  const wsLabel = document.getElementById("wsLabel");
  let ws;
  function connectWs() {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(`${proto}//${location.host}/ws`);
    ws.onopen = () => { wsDot.className = "dot dot-on"; wsLabel.textContent = "connected"; };
    ws.onclose = () => { wsDot.className = "dot dot-off"; wsLabel.textContent = "disconnected — retrying…"; setTimeout(connectWs, 1500); };
    ws.onerror = () => { ws.close(); };
    ws.onmessage = (evt) => {
      const msg = JSON.parse(evt.data);
      handleEvent(msg.type, msg.payload);
    };
  }
  connectWs();

  
  const logBody = document.getElementById("logBody");
  document.getElementById("clearLogBtn").addEventListener("click", () => { logBody.innerHTML = ""; });
  function log(level, message) {
    const line = document.createElement("div");
    line.className = `log-line ${level || "info"}`;
    const t = new Date().toLocaleTimeString();
    line.textContent = `[${t}] ${message}`;
    logBody.appendChild(line);
    logBody.scrollTop = logBody.scrollHeight;
  }

  
  const settingsForm = document.getElementById("settingsForm");
  const els = {
    proxyBaseUrl: document.getElementById("proxyBaseUrl"),
    proxyApiKey: document.getElementById("proxyApiKey"),
    judgeMode: document.getElementById("judgeMode"),
    judgeBaseUrl: document.getElementById("judgeBaseUrl"),
    judgeApiKey: document.getElementById("judgeApiKey"),
    judgeModelName: document.getElementById("judgeModelName"),
    maxStreamFail: document.getElementById("maxStreamFail"),
    maxDateFail: document.getElementById("maxDateFail"),
    reqTimeout: document.getElementById("reqTimeout"),
    includeLongTps: document.getElementById("includeLongTps"),
    temperature: document.getElementById("temperature"),
    rateLimitRetries: document.getElementById("rateLimitRetries"),
    rateLimitRetryDelayMs: document.getElementById("rateLimitRetryDelayMs"),
    requestMode: document.getElementById("requestMode"),
  };
  document.getElementById("originHint").textContent = location.origin;

  function fillSettings(cfg) {
    els.proxyBaseUrl.value = cfg.proxy.baseUrl || "";
    els.proxyApiKey.value = cfg.proxy.apiKey || "";
    els.judgeMode.value = cfg.judge.mode || "cloud";
    els.judgeBaseUrl.value = cfg.judge.baseUrl || "";
    els.judgeApiKey.value = cfg.judge.apiKey || "";
    els.judgeModelName.value = cfg.judge.model || "";
    els.maxStreamFail.value = cfg.run.maxConsecutiveStreamFailures;
    els.maxDateFail.value = cfg.run.maxDateFailures;
    els.reqTimeout.value = cfg.run.requestTimeoutMs;
    els.includeLongTps.checked = !!cfg.run.includeLongTpsTest;
    els.temperature.value = cfg.run.temperature;
    els.rateLimitRetries.value = cfg.run.rateLimitRetries != null ? cfg.run.rateLimitRetries : 3;
    els.rateLimitRetryDelayMs.value = cfg.run.rateLimitRetryDelayMs != null ? cfg.run.rateLimitRetryDelayMs : 15000;
    els.requestMode.value = cfg.run.requestMode || "server";
    updateModeIndicator();
  }

  function readSettings() {
    return {
      proxy: { baseUrl: els.proxyBaseUrl.value.trim(), apiKey: els.proxyApiKey.value },
      judge: {
        mode: els.judgeMode.value,
        baseUrl: els.judgeBaseUrl.value.trim(),
        apiKey: els.judgeApiKey.value,
        model: els.judgeModelName.value.trim(),
      },
      run: {
        maxConsecutiveStreamFailures: Number(els.maxStreamFail.value) || 2,
        maxDateFailures: Number(els.maxDateFail.value) || 2,
        requestTimeoutMs: Number(els.reqTimeout.value) || 45000,
        includeLongTpsTest: els.includeLongTps.checked,
        temperature: Number(els.temperature.value) || 0,
        rateLimitRetries: Number(els.rateLimitRetries.value) >= 0 ? Number(els.rateLimitRetries.value) : 3,
        rateLimitRetryDelayMs: Number(els.rateLimitRetryDelayMs.value) || 15000,
        requestMode: els.requestMode.value === "browser" ? "browser" : "server",
      },
    };
  }

  fetch("/api/config").then((r) => r.json()).then(fillSettings);

  function updateModeIndicator() {
    const badge = document.getElementById("modeBadge");
    const mode = els.requestMode.value === "browser" ? "browser" : "server";
    badge.textContent = `mode: ${mode}`;
    badge.className = "run-status" + (mode === "browser" ? " running" : "");
  }
  els.requestMode.addEventListener("change", updateModeIndicator);

  settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const cfg = readSettings();
    const res = await fetch("/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cfg) });
    const saved = await res.json();
    fillSettings(saved);
    const msg = document.getElementById("settingsSavedMsg");
    msg.textContent = "Saved ✓";
    setTimeout(() => (msg.textContent = ""), 2000);
  });

  
  const modelListEl = document.getElementById("modelList");
  document.getElementById("fetchModelsBtn").addEventListener("click", async () => {
    modelListEl.innerHTML = `<span class="hint">Fetching…</span>`;
    try {
      const res = await fetch("/api/models");
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (!data.models.length) {
        modelListEl.innerHTML = `<span class="hint">No models returned by /v1/models.</span>`;
        return;
      }
      modelListEl.innerHTML = "";
      data.models.forEach((m) => {
        const label = document.createElement("label");
        label.className = "model-chip";
        label.innerHTML = `<input type="checkbox" value="${m.id}" checked /> ${m.id}`;
        modelListEl.appendChild(label);
      });
    } catch (err) {
      modelListEl.innerHTML = `<span class="hint">Failed to fetch models: ${err.message}</span>`;
    }
  });

  function selectedModelIds() {
    return Array.from(modelListEl.querySelectorAll('input[type="checkbox"]:checked')).map((c) => c.value);
  }

  
  
  
  
  function avg(arr) {
    const nums = arr.filter((n) => typeof n === "number" && !Number.isNaN(n));
    if (!nums.length) return null;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
  }

  function summarizeModelReport(modelReport) {
    const gradedStability = modelReport.stability.filter((r) => r.ok && r.type !== "freeform");
    const allStabilityAttempted = modelReport.stability.filter((r) => r.ok);
    const gradedTimeline = modelReport.timeline.filter((r) => r.ok);
    const stabilityCorrect = gradedStability.filter((r) => r.correct).length;
    const timelineCorrect = gradedTimeline.filter((r) => r.correct).length;
    const streamFailures = [...modelReport.stability, ...modelReport.timeline, modelReport.longForm]
      .filter(Boolean)
      .filter((r) => r.streamFailure).length;
    const shortFormResults = [...modelReport.stability, ...modelReport.timeline].filter((r) => r.ok);
    return {
      stabilityAccuracy: gradedStability.length ? stabilityCorrect / gradedStability.length : null,
      stabilityQuestionsAsked: modelReport.stability.length,
      stabilityQuestionsAnswered: allStabilityAttempted.length,
      timelineAccuracy: gradedTimeline.length ? timelineCorrect / gradedTimeline.length : null,
      timelineQuestionsAsked: modelReport.timeline.length,
      estimatedKnowledgeCutoff: modelReport.estimatedKnowledgeCutoff,
      avgTtftMs: avg(shortFormResults.map((r) => r.ttftMs)),
      avgShortFormTps: avg(shortFormResults.map((r) => r.tps)),
      longFormTps: modelReport.longForm && modelReport.longForm.ok ? modelReport.longForm.tps : null,
      longFormTtftMs: modelReport.longForm && modelReport.longForm.ok ? modelReport.longForm.ttftMs : null,
      streamFailures,
      aborted: modelReport.aborted,
      abortReason: modelReport.abortReason,
    };
  }

  const browserRunner = {
    cancelled: false,

    stop() {
      this.cancelled = true;
      handleEvent("log", { level: "warn", message: "Stop requested (browser mode) - will halt after current question." });
    },

    async start(config, requestedModelIds) {
      this.cancelled = false;
      if (!QUESTIONS.stability.length) QUESTIONS = await fetch("/api/questions").then((r) => r.json());

      const report = {
        id: `run-${Date.now()}`,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        proxyBaseUrl: config.proxy.baseUrl,
        judgeModel: config.judge.model,
        config,
        models: [],
        cancelled: false,
        source: "browser",
      };
      handleEvent("run:start", { id: report.id, startedAt: report.startedAt });

      let modelIds = requestedModelIds;
      try {
        if (!modelIds || !modelIds.length) {
          handleEvent("log", { level: "info", message: "Fetching /v1/models directly from the browser…" });
          const models = await window.ModelClient.fetchModels({ baseUrl: config.proxy.baseUrl, apiKey: config.proxy.apiKey });
          modelIds = models.map((m) => m.id);
          handleEvent("models:discovered", { models: modelIds });
        }
        for (const modelId of modelIds) {
          if (this.cancelled) { report.cancelled = true; break; }
          const modelReport = await this._runModel(config, modelId);
          report.models.push(modelReport);
        }
      } catch (err) {
        handleEvent("log", { level: "error", message: `Run failed: ${err.message}` });
        report.fatalError = err.message;
      }

      report.finishedAt = new Date().toISOString();
      try {
        const saved = await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(report),
        }).then((r) => r.json());
        handleEvent("log", { level: "info", message: `Run ${saved.id || report.id} finished and saved to Reports.` });
      } catch (e) {
        handleEvent("log", { level: "error", message: `Failed to save report: ${e.message}` });
      }
      handleEvent("run:end", { id: report.id, report });
    },

    async _runModel(config, modelId) {
      handleEvent("model:start", { model: modelId });
      const modelReport = {
        model: modelId, startedAt: new Date().toISOString(), finishedAt: null,
        stability: [], timeline: [], longForm: null,
        aborted: false, abortReason: null, estimatedKnowledgeCutoff: null,
      };
      let streamFailureStreak = 0;
      const failThreshold = config.run.maxConsecutiveStreamFailures;
      const abortModel = (reason) => {
        modelReport.aborted = true;
        modelReport.abortReason = reason;
        handleEvent("log", { level: "warn", message: `[${modelId}] aborting further tests: ${reason}` });
      };

      for (const q of QUESTIONS.stability) {
        if (this.cancelled || modelReport.aborted) break;
        const result = await this._askQuestion(config, modelId, q, { phase: "stability" });
        modelReport.stability.push(result);
        if (result.streamFailure) {
          streamFailureStreak++;
          if (streamFailureStreak >= failThreshold) {
            abortModel(`${streamFailureStreak} consecutive stream failures during stability test (threshold ${failThreshold})`);
          }
        } else streamFailureStreak = 0;
      }

      if (!modelReport.aborted && !this.cancelled) {
        let dateFailStreak = 0;
        const dateFailThreshold = config.run.maxDateFailures;
        let lastCorrectDate = null;
        for (const q of QUESTIONS.timeline) {
          if (this.cancelled || modelReport.aborted) break;
          const result = await this._askQuestion(config, modelId, q, { phase: "timeline", date: q.date });
          modelReport.timeline.push(result);
          if (result.streamFailure) {
            streamFailureStreak++;
            if (streamFailureStreak >= failThreshold) {
              abortModel(`${streamFailureStreak} consecutive stream failures during timeline test (threshold ${failThreshold})`);
            }
            continue;
          }
          streamFailureStreak = 0;
          if (result.correct) { dateFailStreak = 0; lastCorrectDate = q.date; }
          else {
            dateFailStreak++;
            if (dateFailStreak >= dateFailThreshold) {
              modelReport.estimatedKnowledgeCutoff = lastCorrectDate;
              handleEvent("log", { level: "info", message: `[${modelId}] locking knowledge-cutoff estimate at ${lastCorrectDate || "before earliest tested date"} after ${dateFailStreak} consecutive misses` });
              break;
            }
          }
        }
        if (!modelReport.estimatedKnowledgeCutoff && lastCorrectDate) modelReport.estimatedKnowledgeCutoff = lastCorrectDate;
      }

      if (!modelReport.aborted && !this.cancelled && config.run.includeLongTpsTest && QUESTIONS.longForm) {
        const result = await this._askQuestion(config, modelId, QUESTIONS.longForm, { phase: "longform" });
        modelReport.longForm = result;
      }

      modelReport.finishedAt = new Date().toISOString();
      modelReport.summary = summarizeModelReport(modelReport);
      handleEvent("model:end", { model: modelId, summary: modelReport.summary, aborted: modelReport.aborted });
      return modelReport;
    },

    async _askQuestion(config, modelId, q, meta) {
      handleEvent("question:start", { model: modelId, questionId: q.id, prompt: q.prompt, phase: meta.phase, date: meta.date });
      let streamed = "";
      const onToken = (piece) => {
        streamed += piece;
        handleEvent("token", { model: modelId, questionId: q.id, phase: meta.phase, piece });
      };
      const base = { questionId: q.id, prompt: q.prompt, type: q.type, date: meta.date || null, difficulty: q.difficulty || null };

      try {
        const res = await window.ModelClient.streamChatCompletion({
          baseUrl: config.proxy.baseUrl, apiKey: config.proxy.apiKey, model: modelId,
          messages: [{ role: "user", content: q.prompt }], maxTokens: q.maxTokens || 200,
          temperature: config.run.temperature, timeoutMs: config.run.requestTimeoutMs, onToken,
          rateLimitRetries: config.run.rateLimitRetries, rateLimitRetryDelayMs: config.run.rateLimitRetryDelayMs,
          onRetry: ({ attempt, max, delayMs }) => {
            handleEvent("log", { level: "warn", message: `[${modelId}] ${q.id} rate limited (429) - retrying in ${Math.round(delayMs / 1000)}s (attempt ${attempt}/${max})` });
            handleEvent("question:retry", { model: modelId, questionId: q.id, attempt, max, delayMs });
          },
        });

        let correct = null, judgeExplanation = null;
        if (q.type === "freeform") correct = res.text.trim().length > 0;
        else {
          try {
            const verdict = await window.JudgeClient.judgeAnswer({
              judgeConfig: config.judge, question: q.prompt,
              expectedAnswer: q.type === "boolean" ? String(q.answer) : q.answer,
              graderNote: q.graderNote, candidateAnswer: res.text,
              rateLimitRetries: config.run.rateLimitRetries, rateLimitRetryDelayMs: config.run.rateLimitRetryDelayMs,
              onRetry: ({ attempt, max, delayMs }) => handleEvent("log", { level: "warn", message: `[${modelId}] judge for ${q.id} rate limited (429) - retrying in ${Math.round(delayMs / 1000)}s (attempt ${attempt}/${max})` }),
            });
            correct = verdict.correct;
            judgeExplanation = verdict.explanation;
          } catch (judgeErr) {
            handleEvent("log", { level: "error", message: `[${modelId}] judge failed for ${q.id}: ${judgeErr.message}` });
            judgeExplanation = `Judge error: ${judgeErr.message}`;
          }
        }

        const result = {
          ...base, ok: true, streamFailure: false, response: res.text,
          ttftMs: res.ttftMs, totalMs: res.totalMs, genMs: res.genMs,
          completionTokens: res.completionTokens, tps: res.tps, tokenSource: res.tokenSource,
          correct, judgeExplanation,
        };
        handleEvent("question:end", { model: modelId, ...result });
        return result;
      } catch (err) {
        const result = { ...base, ok: false, streamFailure: true, error: err.message, response: streamed || null };
        handleEvent("question:end", { model: modelId, ...result });
        handleEvent("log", { level: "error", message: `[${modelId}] ${q.id} failed: ${err.message}` });
        return result;
      }
    },
  };

  // ---------------- Run controls ----------------
  const startBtn = document.getElementById("startBtn");
  const stopBtn = document.getElementById("stopBtn");
  const runStatus = document.getElementById("runStatus");
  const modelCards = document.getElementById("modelCards");

  startBtn.addEventListener("click", async () => {
    modelCards.innerHTML = "";
    cardState.clear();
    const modelIds = selectedModelIds();
    const cfg = await fetch("/api/config").then((r) => r.json());

    if (cfg.run.requestMode === "browser") {
      log("info", "Running in BROWSER mode — requests are made directly from this tab. Open DevTools → Network to inspect raw traffic.");
      setRunning(true);
      try {
        await browserRunner.start(cfg, modelIds.length ? modelIds : undefined);
      } catch (err) {
        log("error", `Browser run failed: ${err.message}`);
      }
      setRunning(false);
      return;
    }

    const res = await fetch("/api/run/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modelIds: modelIds.length ? modelIds : undefined }),
    });
    const data = await res.json();
    if (data.error) { log("error", data.error); return; }
    setRunning(true);
  });

  stopBtn.addEventListener("click", async () => {
    browserRunner.stop();
    await fetch("/api/run/stop", { method: "POST" });
    log("warn", "Stop requested…");
  });

  function setRunning(running) {
    startBtn.disabled = running;
    stopBtn.disabled = !running;
    runStatus.textContent = running ? "running" : "idle";
    runStatus.className = "run-status" + (running ? " running" : "");
  }

  // ---------------- Question detail modal ----------------
  const qModal = {
    overlay: document.getElementById("qModalOverlay"),
    title: document.getElementById("qModalTitle"),
    prompt: document.getElementById("qModalPrompt"),
    response: document.getElementById("qModalResponse"),
    judgeRow: document.getElementById("qModalJudgeRow"),
    judge: document.getElementById("qModalJudge"),
    errorRow: document.getElementById("qModalErrorRow"),
    error: document.getElementById("qModalError"),
    meta: document.getElementById("qModalMeta"),
  };
  document.getElementById("qModalClose").addEventListener("click", closeQModal);
  qModal.overlay.addEventListener("click", (e) => { if (e.target === qModal.overlay) closeQModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeQModal(); });

  function closeQModal() { qModal.overlay.classList.remove("open"); }

  function openQModal(modelId, r) {
    qModal.title.textContent = `${modelId} — ${r.questionId}${r.date ? " · " + r.date : ""}`;
    qModal.prompt.textContent = r.prompt || "—";
    qModal.response.textContent = r.response != null && r.response !== "" ? r.response : "(no response captured)";

    if (r.type && r.type !== "freeform" && r.correct != null) {
      qModal.judgeRow.style.display = "";
      qModal.judge.textContent = `${r.correct ? "✓ Correct" : "✗ Incorrect"}${r.judgeExplanation ? " — " + r.judgeExplanation : ""}`;
    } else {
      qModal.judgeRow.style.display = "none";
    }

    if (r.streamFailure) {
      qModal.errorRow.style.display = "";
      qModal.error.textContent = r.error || "Unknown stream failure";
    } else {
      qModal.errorRow.style.display = "none";
    }

    const bits = [];
    if (r.ttftMs != null) bits.push(`<span>TTFT <b>${Math.round(r.ttftMs)}ms</b></span>`);
    if (r.tps != null) bits.push(`<span>TPS <b>${r.tps.toFixed(1)}</b></span>`);
    if (r.completionTokens != null) bits.push(`<span>tokens <b>${r.completionTokens}</b> (${r.tokenSource})</span>`);
    if (r.difficulty != null) bits.push(`<span>difficulty <b>${r.difficulty}</b></span>`);
    qModal.meta.innerHTML = bits.join("");

    qModal.overlay.classList.add("open");
  }

  // ---------------- Live model cards ----------------
  const cardState = new Map(); // modelId -> { el, ticksEl, streamEl, metricsEl, qLabelEl, results }

  function allQuestionIds() {
    const ids = QUESTIONS.stability.map((q) => ({ id: q.id, group: "stability" }))
      .concat(QUESTIONS.timeline.map((q) => ({ id: q.id, group: "timeline" })));
    if (QUESTIONS.longForm) ids.push({ id: QUESTIONS.longForm.id, group: "longform" });
    return ids;
  }

  function ensureCard(modelId) {
    if (cardState.has(modelId)) return cardState.get(modelId);
    if (modelCards.querySelector(".empty-state")) modelCards.innerHTML = "";

    const card = document.createElement("div");
    card.className = "model-card";
    card.innerHTML = `
      <div class="model-card-head">
        <span class="name">${modelId}</span>
        <div class="badges" data-role="badges"></div>
      </div>
      <div class="signal-ladder" data-role="ladder"></div>
      <div class="model-card-body">
        <div class="current-q" data-role="qlabel"><span class="qlabel">waiting…</span></div>
        <div class="stream-box" data-role="stream"></div>
        <div class="metrics-row" data-role="metrics"></div>
      </div>
    `;
    modelCards.appendChild(card);

    const ladder = card.querySelector('[data-role="ladder"]');
    const ticks = {};
    allQuestionIds().forEach(({ id, group }) => {
      const t = document.createElement("div");
      t.className = "tick pending";
      t.title = id;
      t.textContent = group === "longform" ? "L" : id.replace(/[a-z]/gi, "");
      ladder.appendChild(t);
      ticks[id] = t;
    });

    const state = {
      el: card,
      ticks,
      badges: card.querySelector('[data-role="badges"]'),
      qLabel: card.querySelector('[data-role="qlabel"]'),
      stream: card.querySelector('[data-role="stream"]'),
      metrics: card.querySelector('[data-role="metrics"]'),
      results: {},
    };
    cardState.set(modelId, state);
    return state;
  }

  function setBadges(state, summary, aborted) {
    const parts = [];
    if (summary) {
      if (summary.avgTtftMs != null) parts.push(`<span class="badge">TTFT ${Math.round(summary.avgTtftMs)}ms</span>`);
      if (summary.avgShortFormTps != null) parts.push(`<span class="badge">TPS ${summary.avgShortFormTps.toFixed(1)}</span>`);
      if (summary.stabilityAccuracy != null) parts.push(`<span class="badge ${summary.stabilityAccuracy >= 0.8 ? "ok" : "warn"}">Acc ${Math.round(summary.stabilityAccuracy * 100)}%</span>`);
      if (summary.estimatedKnowledgeCutoff) parts.push(`<span class="badge ok">Cutoff ~${summary.estimatedKnowledgeCutoff}</span>`);
    }
    if (aborted) parts.push(`<span class="badge bad">aborted</span>`);
    state.badges.innerHTML = parts.join("");
  }

  function handleEvent(type, payload) {
    switch (type) {
      case "hello":
        setRunning(!!payload.running);
        break;
      case "log":
        log(payload.level, payload.message);
        break;
      case "models:discovered":
        log("info", `Discovered ${payload.models.length} model(s): ${payload.models.join(", ")}`);
        break;
      case "run:start":
        setRunning(true);
        log("info", `Run ${payload.id} started`);
        break;
      case "run:end":
        setRunning(false);
        log("info", `Run ${payload.id} finished`);
        break;
      case "model:start": {
        const state = ensureCard(payload.model);
        state.qLabel.innerHTML = `<span class="qlabel">starting…</span>`;
        break;
      }
      case "model:end": {
        const state = ensureCard(payload.model);
        setBadges(state, payload.summary, payload.aborted);
        state.qLabel.innerHTML = `<span class="qlabel">done</span>`;
        break;
      }
      case "question:start": {
        const state = ensureCard(payload.model);
        const tick = state.ticks[payload.questionId];
        if (tick) { tick.className = "tick active"; }
        state.qLabel.innerHTML = `<span class="qlabel">${payload.phase}${payload.date ? " · " + payload.date : ""}</span> — ${escapeHtml(payload.prompt)}`;
        state.stream.textContent = "";
        state.stream.classList.remove("clickable");
        state.stream.onclick = null;
        delete state.stream.dataset.questionId;
        break;
      }
      case "token": {
        const state = cardState.get(payload.model);
        if (state) { state.stream.textContent += payload.piece; state.stream.scrollTop = state.stream.scrollHeight; }
        break;
      }
      case "question:retry": {
        const state = ensureCard(payload.model);
        const tick = state.ticks[payload.questionId];
        if (tick) tick.className = "tick retrying";
        state.qLabel.innerHTML = `<span class="qlabel" style="color:var(--coral)">rate limited (429)</span> — retrying in ${Math.round(payload.delayMs / 1000)}s (attempt ${payload.attempt}/${payload.max})…`;
        break;
      }
      case "question:end": {
        const state = ensureCard(payload.model);
        state.results[payload.questionId] = payload;
        const tick = state.ticks[payload.questionId];
        if (tick) {
          if (payload.streamFailure) tick.className = "tick streamfail clickable";
          else if (payload.type === "freeform") tick.className = "tick pass clickable";
          else tick.className = "tick clickable " + (payload.correct ? "pass" : "fail");
          tick.onclick = () => openQModal(payload.model, state.results[payload.questionId]);
        }
        // Keep the last completed answer visible in the stream box (instead of
        // it flashing and then sitting empty) until the next question starts.
        state.stream.textContent = payload.streamFailure
          ? `[stream failure] ${payload.error || ""}`
          : (payload.response || "(empty response)");
        state.stream.dataset.questionId = payload.questionId;
        state.stream.onclick = () => openQModal(payload.model, state.results[payload.questionId]);
        state.stream.classList.add("clickable");
        const bits = [];
        if (payload.ttftMs != null) bits.push(`<span class="metric">TTFT <b>${Math.round(payload.ttftMs)}ms</b></span>`);
        if (payload.tps != null) bits.push(`<span class="metric">TPS <b>${payload.tps.toFixed(1)}</b></span>`);
        if (payload.completionTokens != null) bits.push(`<span class="metric">tokens <b>${payload.completionTokens}</b> (${payload.tokenSource})</span>`);
        if (payload.correct != null) bits.push(`<span class="metric">judged <b>${payload.correct ? "correct" : "incorrect"}</b></span>`);
        if (payload.streamFailure) bits.push(`<span class="metric" style="color:var(--coral)">stream failure: ${escapeHtml(payload.error || "")}</span>`);
        bits.push(`<span class="metric hint">click the tick or the answer box to inspect ↑</span>`);
        state.metrics.innerHTML = bits.join("");
        break;
      }
      default:
        break;
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---------------- Reports ----------------
  const reportsListEl = document.getElementById("reportsList");
  const reportDetailEl = document.getElementById("reportDetail");
  let reportResultLookup = {};

  async function loadReports() {
    const res = await fetch("/api/reports");
    const data = await res.json();
    if (!data.reports.length) {
      reportsListEl.innerHTML = `<span class="hint">No reports yet — run a benchmark first.</span>`;
      return;
    }
    reportsListEl.innerHTML = "";
    data.reports.forEach((r) => {
      const item = document.createElement("div");
      item.className = "report-item";
      const date = new Date(r.startedAt || r.mtime).toLocaleString();
      item.innerHTML = `<div class="rid">${r.id}</div><div class="rmeta">${date} · ${r.modelCount || 0} model(s)</div>`;
      item.addEventListener("click", () => {
        reportsListEl.querySelectorAll(".report-item").forEach((i) => i.classList.remove("selected"));
        item.classList.add("selected");
        loadReportDetail(r.id);
      });
      reportsListEl.appendChild(item);
    });
  }

  function bar(value, max, cls) {
    const pct = value == null || !max ? 0 : Math.min(100, Math.round((value / max) * 100));
    return `<div class="bar-track"><div class="bar-fill ${cls || ""}" style="width:${pct}%"></div></div>`;
  }

  async function loadReportDetail(id) {
    reportDetailEl.innerHTML = `<div class="hint">Loading…</div>`;
    const res = await fetch(`/api/reports/${id}`);
    const report = await res.json();
    if (report.error) { reportDetailEl.innerHTML = `<div class="hint">${report.error}</div>`; return; }

    const maxTps = Math.max(1, ...report.models.map((m) => (m.summary && m.summary.avgShortFormTps) || 0));
    const maxTtft = Math.max(1, ...report.models.map((m) => (m.summary && m.summary.avgTtftMs) || 0));

    // Keep a lookup so the (delegated) click handler below can find the
    // full result object for any question row rendered into this report.
    reportResultLookup = {};

    function questionRowsHtml(modelId, label, list) {
      if (!list || !list.length) return "";
      const rows = list
        .map((r) => {
          const key = `${modelId}::${r.questionId}`;
          reportResultLookup[key] = r;
          let flagCls = "neutral", flagTxt = "—";
          if (r.streamFailure) { flagCls = "fail"; flagTxt = "stream fail"; }
          else if (r.type === "freeform") { flagCls = "neutral"; flagTxt = "n/a"; }
          else if (r.correct != null) { flagCls = r.correct ? "pass" : "fail"; flagTxt = r.correct ? "correct" : "incorrect"; }
          return `
          <div class="qrow" data-key="${key}">
            <span class="qid">${r.questionId}</span>
            <span class="qprompt">${escapeHtml(r.prompt || "")}</span>
            <span class="qflag ${flagCls}">${flagTxt}</span>
          </div>`;
        })
        .join("");
      return `<div class="qlist-title">${label}</div>${rows}`;
    }

    const modelsHtml = report.models
      .map((m) => {
        const s = m.summary || {};
        const longFormList = m.longForm ? [m.longForm] : [];
        return `
        <div class="model-result">
          <div class="model-result-head">
            <span class="name">${m.model}</span>
            <span class="badge ${s.aborted ? "bad" : "ok"}">${s.aborted ? "aborted: " + escapeHtml(s.abortReason || "") : "completed"}</span>
          </div>
          <div class="model-result-body">
            <div class="stat"><div class="stat-label">Avg TTFT</div><div class="stat-value">${s.avgTtftMs != null ? Math.round(s.avgTtftMs) + " ms" : "—"}</div>${bar(s.avgTtftMs, maxTtft, "amber")}</div>
            <div class="stat"><div class="stat-label">Avg TPS (short)</div><div class="stat-value">${s.avgShortFormTps != null ? s.avgShortFormTps.toFixed(1) : "—"}</div>${bar(s.avgShortFormTps, maxTps)}</div>
            <div class="stat"><div class="stat-label">Long-form TPS</div><div class="stat-value">${s.longFormTps != null ? s.longFormTps.toFixed(1) : "—"}</div></div>
            <div class="stat"><div class="stat-label">Stability accuracy</div><div class="stat-value">${s.stabilityAccuracy != null ? Math.round(s.stabilityAccuracy * 100) + "%" : "—"}</div>${bar(s.stabilityAccuracy * 100, 100)}</div>
            <div class="stat"><div class="stat-label">Timeline accuracy</div><div class="stat-value">${s.timelineAccuracy != null ? Math.round(s.timelineAccuracy * 100) + "%" : "—"}</div>${bar(s.timelineAccuracy * 100, 100)}</div>
            <div class="stat"><div class="stat-label">Est. knowledge cutoff</div><div class="stat-value">${s.estimatedKnowledgeCutoff || "unknown"}</div></div>
            <div class="stat"><div class="stat-label">Stream failures</div><div class="stat-value">${s.streamFailures}</div></div>
          </div>
          <div class="model-result-questions">
            ${questionRowsHtml(m.model, "Stability ladder — click a row to see the full answer", m.stability)}
            ${questionRowsHtml(m.model, "Up-to-dateness timeline", m.timeline)}
            ${questionRowsHtml(m.model, "Long-form", longFormList)}
          </div>
        </div>`;
      })
      .join("");

    reportDetailEl.innerHTML = `
      <div class="report-detail-head">
        <h2>${report.id}</h2>
        <a class="btn btn-ghost" href="/api/reports/${report.id}/export" download>⭳ Export JSON</a>
      </div>
      <div class="hint" style="margin-bottom:14px;">Proxy: ${escapeHtml(report.proxyBaseUrl || "")} · Judge: ${escapeHtml(report.judgeModel || "")} · Started ${new Date(report.startedAt).toLocaleString()}</div>
      ${modelsHtml || '<div class="hint">No model results in this report.</div>'}
    `;

    reportDetailEl.querySelectorAll(".qrow").forEach((row) => {
      row.addEventListener("click", () => {
        const r = reportResultLookup[row.dataset.key];
        const modelId = row.dataset.key.split("::")[0];
        if (r) openQModal(modelId, r);
      });
    });
  }
})();
