const { EventEmitter } = require("events");
const { fetchModels, streamChatCompletion } = require("./modelClient");
const { judgeAnswer } = require("./judgeClient");
const { STABILITY_LADDER, TIMELINE, LONG_TPS_QUESTION } = require("./questions");
const { saveReport } = require("./reportStore");

function avg(arr) {
  const nums = arr.filter((n) => typeof n === "number" && !Number.isNaN(n));
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

class BenchmarkRunner extends EventEmitter {
  constructor() {
    super();
    this.running = false;
    this.cancelRequested = false;
    this.currentReport = null;
  }

  stop() {
    this.cancelRequested = true;
    this.emit("log", { level: "warn", message: "Stop requested - will halt after current question." });
  }

  async start(config, requestedModelIds) {
    if (this.running) throw new Error("A benchmark run is already in progress");
    this.running = true;
    this.cancelRequested = false;

    const report = {
      id: `run-${Date.now()}`,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      proxyBaseUrl: config.proxy.baseUrl,
      judgeModel: config.judge.model,
      config,
      models: [],
      cancelled: false,
    };
    this.currentReport = report;

    this.emit("run:start", { id: report.id, startedAt: report.startedAt });

    try {
      let modelIds = requestedModelIds;
      if (!modelIds || !modelIds.length) {
        this.emit("log", { level: "info", message: "Fetching /v1/models from proxy..." });
        const models = await fetchModels({ baseUrl: config.proxy.baseUrl, apiKey: config.proxy.apiKey });
        modelIds = models.map((m) => m.id);
        this.emit("models:discovered", { models: modelIds });
      }

      for (const modelId of modelIds) {
        if (this.cancelRequested) {
          report.cancelled = true;
          break;
        }
        const modelReport = await this._runModel(config, modelId);
        report.models.push(modelReport);
      }
    } catch (err) {
      this.emit("log", { level: "error", message: `Run failed: ${err.message}` });
      report.fatalError = err.message;
    }

    report.finishedAt = new Date().toISOString();
    const id = saveReport(report);
    this.running = false;
    this.emit("run:end", { id, report });
    return report;
  }

  async _runModel(config, modelId) {
    this.emit("model:start", { model: modelId });

    const modelReport = {
      model: modelId,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      stability: [],
      timeline: [],
      longForm: null,
      aborted: false,
      abortReason: null,
      estimatedKnowledgeCutoff: null,
    };

    let streamFailureStreak = 0;
    const failThreshold = config.run.maxConsecutiveStreamFailures;

    const abortModel = (reason) => {
      modelReport.aborted = true;
      modelReport.abortReason = reason;
      this.emit("log", { level: "warn", message: `[${modelId}] aborting further tests: ${reason}` });
    };

    
    for (const q of STABILITY_LADDER) {
      if (this.cancelRequested || modelReport.aborted) break;
      const result = await this._askQuestion(config, modelId, q, { phase: "stability" });
      modelReport.stability.push(result);

      if (result.streamFailure) {
        streamFailureStreak++;
        if (streamFailureStreak >= failThreshold) {
          abortModel(
            `${streamFailureStreak} consecutive stream failures during stability test (threshold ${failThreshold})`
          );
        }
      } else {
        streamFailureStreak = 0;
      }
    }

    
    if (!modelReport.aborted && !this.cancelRequested) {
      let dateFailStreak = 0;
      const dateFailThreshold = config.run.maxDateFailures;
      let lastCorrectDate = null;

      for (const q of TIMELINE) {
        if (this.cancelRequested || modelReport.aborted) break;
        const result = await this._askQuestion(config, modelId, q, { phase: "timeline", date: q.date });
        modelReport.timeline.push(result);

        if (result.streamFailure) {
          streamFailureStreak++;
          if (streamFailureStreak >= failThreshold) {
            abortModel(
              `${streamFailureStreak} consecutive stream failures during timeline test (threshold ${failThreshold})`
            );
          }
          continue; 
        }
        streamFailureStreak = 0;

        if (result.correct) {
          dateFailStreak = 0;
          lastCorrectDate = q.date;
        } else {
          dateFailStreak++;
          if (dateFailStreak >= dateFailThreshold) {
            modelReport.estimatedKnowledgeCutoff = lastCorrectDate;
            this.emit("log", {
              level: "info",
              message: `[${modelId}] locking knowledge-cutoff estimate at ${lastCorrectDate || "before earliest tested date"} after ${dateFailStreak} consecutive misses`,
            });
            break;
          }
        }
      }
      if (!modelReport.estimatedKnowledgeCutoff && lastCorrectDate) {
        
        modelReport.estimatedKnowledgeCutoff = lastCorrectDate;
      }
    }

    
    if (!modelReport.aborted && !this.cancelRequested && config.run.includeLongTpsTest) {
      const result = await this._askQuestion(config, modelId, LONG_TPS_QUESTION, { phase: "longform" });
      modelReport.longForm = result;
    }

    modelReport.finishedAt = new Date().toISOString();
    modelReport.summary = this._summarizeModel(modelReport);

    this.emit("model:end", { model: modelId, summary: modelReport.summary, aborted: modelReport.aborted });
    return modelReport;
  }

  async _askQuestion(config, modelId, q, meta) {
    const questionEvent = { model: modelId, questionId: q.id, prompt: q.prompt, phase: meta.phase, date: meta.date };
    this.emit("question:start", questionEvent);

    let streamed = "";
    const onToken = (piece) => {
      streamed += piece;
      this.emit("token", { model: modelId, questionId: q.id, phase: meta.phase, piece });
    };

    const base = {
      questionId: q.id,
      prompt: q.prompt,
      type: q.type,
      date: meta.date || null,
      difficulty: q.difficulty || null,
    };

    try {
      const res = await streamChatCompletion({
        baseUrl: config.proxy.baseUrl,
        apiKey: config.proxy.apiKey,
        model: modelId,
        messages: [{ role: "user", content: q.prompt }],
        maxTokens: q.maxTokens || 200,
        temperature: config.run.temperature,
        timeoutMs: config.run.requestTimeoutMs,
        onToken,
        rateLimitRetries: config.run.rateLimitRetries,
        rateLimitRetryDelayMs: config.run.rateLimitRetryDelayMs,
        onRetry: ({ attempt, max, delayMs }) => {
          this.emit("log", {
            level: "warn",
            message: `[${modelId}] ${q.id} rate limited (429) - retrying in ${Math.round(delayMs / 1000)}s (attempt ${attempt}/${max})`,
          });
          this.emit("question:retry", { model: modelId, questionId: q.id, attempt, max, delayMs });
        },
      });

      let correct = null;
      let judgeExplanation = null;
      if (q.type === "freeform") {
        correct = res.text.trim().length > 0;
      } else {
        try {
          const verdict = await judgeAnswer({
            judgeConfig: config.judge,
            question: q.prompt,
            expectedAnswer: q.type === "boolean" ? String(q.answer) : q.answer,
            graderNote: q.graderNote,
            candidateAnswer: res.text,
            rateLimitRetries: config.run.rateLimitRetries,
            rateLimitRetryDelayMs: config.run.rateLimitRetryDelayMs,
            onRetry: ({ attempt, max, delayMs }) => {
              this.emit("log", {
                level: "warn",
                message: `[${modelId}] judge for ${q.id} rate limited (429) - retrying in ${Math.round(delayMs / 1000)}s (attempt ${attempt}/${max})`,
              });
            },
          });
          correct = verdict.correct;
          judgeExplanation = verdict.explanation;
        } catch (judgeErr) {
          this.emit("log", {
            level: "error",
            message: `[${modelId}] judge failed for ${q.id}: ${judgeErr.message}`,
          });
          judgeExplanation = `Judge error: ${judgeErr.message}`;
        }
      }

      const result = {
        ...base,
        ok: true,
        streamFailure: false,
        response: res.text,
        ttftMs: res.ttftMs,
        totalMs: res.totalMs,
        genMs: res.genMs,
        completionTokens: res.completionTokens,
        tps: res.tps,
        tokenSource: res.tokenSource,
        correct,
        judgeExplanation,
      };

      this.emit("question:end", { model: modelId, ...result });
      return result;
    } catch (err) {
      const result = {
        ...base,
        ok: false,
        streamFailure: true,
        error: err.message,
        response: streamed || null,
      };
      this.emit("question:end", { model: modelId, ...result });
      this.emit("log", { level: "error", message: `[${modelId}] ${q.id} failed: ${err.message}` });
      return result;
    }
  }

  _summarizeModel(modelReport) {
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
}

module.exports = { BenchmarkRunner };
