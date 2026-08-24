











function joinUrl(baseUrl, p) {
  return baseUrl.replace(/\/+$/, "") + p;
}

function authHeaders(apiKey) {
  const h = { "Content-Type": "application/json" };
  if (apiKey) {
    h["Authorization"] = `Bearer ${apiKey}`;
    h["x-api-key"] = apiKey; 
  }
  return h;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchModels({ baseUrl, apiKey, timeoutMs = 20000 }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(joinUrl(baseUrl, "/models"), {
      method: "GET",
      headers: authHeaders(apiKey),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const err = new Error(`GET /models failed: ${res.status} ${res.statusText} ${body.slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    const json = await res.json();
    const list = Array.isArray(json.data) ? json.data : Array.isArray(json) ? json : [];
    return list.map((m) => ({ id: m.id || m.name || String(m), raw: m }));
  } finally {
    clearTimeout(timer);
  }
}






function estimateTokens(text) {
  if (!text) return 0;
  return Math.max(1, Math.round(text.length / 4));
}







async function _streamOnce({
  baseUrl,
  apiKey,
  model,
  messages,
  maxTokens,
  temperature,
  timeoutMs,
  onToken,
}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  let firstTokenAt = null;
  let text = "";
  let usage = null;
  let sawAnyData = false;

  try {
    const res = await fetch(joinUrl(baseUrl, "/chat/completions"), {
      method: "POST",
      headers: authHeaders(apiKey),
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        temperature,
        stream: true,
        stream_options: { include_usage: true },
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const err = new Error(`HTTP ${res.status} ${res.statusText}: ${body.slice(0, 300)}`);
      err.status = res.status;
      err.retryAfterMs = parseRetryAfter(res.headers && res.headers.get ? res.headers.get("retry-after") : null);
      throw err;
    }
    if (!res.body) {
      throw new Error("No response body / stream not supported by this proxy");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let idx;
      while ((idx = buffer.indexOf("\n\n")) !== -1) {
        const rawEvent = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);

        const lines = rawEvent.split("\n").map((l) => l.trim());
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") continue;
          if (!data) continue;

          sawAnyData = true;
          let json;
          try {
            json = JSON.parse(data);
          } catch (e) {
            throw new Error(`Malformed SSE JSON chunk: ${data.slice(0, 200)}`);
          }

          if (json.usage) usage = json.usage;

          const choice = json.choices && json.choices[0];
          const delta = choice && (choice.delta || choice.message);
          const piece = delta && typeof delta.content === "string" ? delta.content : "";
          if (piece) {
            if (firstTokenAt === null) firstTokenAt = Date.now();
            text += piece;
            onToken(piece);
          }
        }
      }
    }

    const endedAt = Date.now();

    if (!sawAnyData) {
      throw new Error("Stream closed with no data events (empty/broken stream)");
    }
    if (!text) {
      throw new Error("Stream completed but produced no content");
    }

    const ttftMs = firstTokenAt !== null ? firstTokenAt - startedAt : null;
    const genMs = firstTokenAt !== null ? Math.max(1, endedAt - firstTokenAt) : Math.max(1, endedAt - startedAt);
    const completionTokens = usage && usage.completion_tokens ? usage.completion_tokens : estimateTokens(text);
    const tps = completionTokens / (genMs / 1000);

    return {
      text,
      ttftMs,
      totalMs: endedAt - startedAt,
      genMs,
      completionTokens,
      tps,
      usage,
      tokenSource: usage && usage.completion_tokens ? "reported" : "estimated",
    };
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function parseRetryAfter(headerVal) {
  if (!headerVal) return null;
  const n = Number(headerVal);
  if (!Number.isNaN(n)) return n * 1000;
  const asDate = Date.parse(headerVal);
  if (!Number.isNaN(asDate)) return Math.max(0, asDate - Date.now());
  return null;
}
















async function streamChatCompletion({
  baseUrl,
  apiKey,
  model,
  messages,
  maxTokens = 200,
  temperature = 0,
  timeoutMs = 45000,
  onToken = () => {},
  rateLimitRetries = 3,
  rateLimitRetryDelayMs = 15000,
  onRetry = () => {},
}) {
  let attempt = 0;
  while (true) {
    try {
      return await _streamOnce({ baseUrl, apiKey, model, messages, maxTokens, temperature, timeoutMs, onToken });
    } catch (err) {
      const is429 = err.status === 429;
      if (is429 && attempt < rateLimitRetries) {
        attempt++;
        const delayMs = err.retryAfterMs && err.retryAfterMs > 0 ? err.retryAfterMs : rateLimitRetryDelayMs;
        onRetry({ attempt, max: rateLimitRetries, delayMs, status: 429, model });
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }
}

const ModelClient = { fetchModels, streamChatCompletion, estimateTokens };

if (typeof module !== "undefined" && module.exports) {
  module.exports = ModelClient;
}
if (typeof window !== "undefined") {
  window.ModelClient = ModelClient;
}
