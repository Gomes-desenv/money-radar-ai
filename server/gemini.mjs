// Cliente Gemini REST do Money Radar AI. A chave nunca sai do servidor.
import { buildUserPrompt, SYSTEM_PROMPT } from "./prompts.mjs";
import { computeSnapshot, findForbiddenCopy, normalizeInput, normalizeReport, softenCopy } from "./report-contract.mjs";

export const DEFAULT_MODEL = "gemini-3.1-flash-lite";
export const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function intEnv(value, fallback, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

export function getAiConfig(env = process.env) {
  const key = (env.GEMINI_API_KEY || env.GOOGLE_AI_API_KEY || "").trim();
  const model = (env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  return {
    key,
    model,
    configured: key.length > 0,
    timeoutMs: intEnv(env.GEMINI_TIMEOUT_MS, 45_000, 5_000, 120_000),
    maxOutputTokens: intEnv(env.GEMINI_MAX_OUTPUT_TOKENS, 8_000, 2_000, 32_768),
  };
}

function aiError(code, message, extra = {}) {
  const err = new Error(message);
  err.code = code;
  Object.assign(err, extra);
  return err;
}

function extractJson(text) {
  let cleaned = String(text || "").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // cai no erro padronizado abaixo
      }
    }
    throw aiError("ai_invalid_json", "A resposta da IA não continha JSON válido.", { retryable: true });
  }
}

function extractGeminiText(data) {
  const candidate = data?.candidates?.[0];
  const finishReason = String(candidate?.finishReason || "");
  const parts = candidate?.content?.parts;
  const block = data?.promptFeedback?.blockReason;
  if (block) throw aiError("ai_blocked", `Resposta bloqueada pelo provedor (${block}).`, { finishReason: block });
  if (!Array.isArray(parts)) {
    if (finishReason && finishReason !== "STOP") {
      const code = finishReason === "MAX_TOKENS" ? "ai_invalid_json" : "ai_blocked";
      throw aiError(code, `A IA encerrou a resposta (${finishReason}).`, { finishReason, retryable: code === "ai_invalid_json" });
    }
    throw aiError("ai_invalid_json", "A IA não retornou conteúdo.", { finishReason, retryable: true });
  }
  const text = parts
    .filter((part) => part && typeof part.text === "string" && part.thought !== true)
    .map((part) => part.text)
    .join("\n")
    .trim();
  if (!text) throw aiError("ai_invalid_json", "A IA retornou uma resposta vazia.", { finishReason, retryable: true });
  if (finishReason && !["STOP", "FINISH_REASON_UNSPECIFIED"].includes(finishReason)) {
    // JSON truncado por limite de tokens ainda pode ser corrigido numa nova tentativa.
    const code = finishReason === "MAX_TOKENS" ? "ai_invalid_json" : "ai_blocked";
    throw aiError(code, `A IA encerrou a resposta (${finishReason}).`, { finishReason, retryable: code === "ai_invalid_json" });
  }
  return text;
}

function parseRetryAfter(headerValue) {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(headerValue);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

function sleep(ms) {
  return new Promise((ok) => setTimeout(ok, ms));
}

async function callGemini({ key, model, systemPrompt, userPrompt, timeoutMs, maxOutputTokens, fetchImpl = fetch, signal }) {
  const endpoint = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const payload = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.62,
      topP: 0.9,
      maxOutputTokens,
      responseMimeType: "application/json",
    },
  };
  const signals = [AbortSignal.timeout(Math.max(1000, timeoutMs))];
  if (signal) signals.push(signal);
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(payload),
      signal: AbortSignal.any(signals),
    });
  } catch (error) {
    if (error?.code === "ERR_ASSERTION" || error?.name === "AssertionError") throw error;
    if (signal?.aborted) throw aiError("ai_aborted", "A requisição foi cancelada pelo cliente.", { retryable: false });
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw aiError("ai_timeout", "A IA demorou mais que o esperado.", { retryable: false });
    }
    throw aiError("ai_network", "Falha de rede ao falar com a IA.", { retryable: true });
  }
  const rawText = await response.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const apiMessage = data?.error?.message ? String(data.error.message).slice(0, 200) : "";
    const retryAfterMs = parseRetryAfter(response.headers?.get?.("retry-after"));
    if (response.status === 429) {
      throw aiError("ai_rate_limited", `Gemini respondeu HTTP 429${apiMessage ? `: ${apiMessage}` : ""}`, { status: 429, retryable: true, retryAfterMs });
    }
    if (response.status >= 500) {
      throw aiError("ai_upstream_unavailable", `Gemini respondeu HTTP ${response.status}${apiMessage ? `: ${apiMessage}` : ""}`, { status: response.status, retryable: true, retryAfterMs });
    }
    throw aiError("ai_bad_request", `Gemini respondeu HTTP ${response.status}${apiMessage ? `: ${apiMessage}` : ""}`, { status: response.status, retryable: false });
  }
  const usage = data?.usageMetadata || {};
  return {
    text: extractGeminiText(data),
    tokensIn: Number(usage.promptTokenCount) || 0,
    tokensOut: Number(usage.candidatesTokenCount) || 0,
  };
}

/**
 * Gera e valida o relatório ao vivo.
 * - Erros de validação/cópia/JSON: uma nova tentativa corretiva.
 * - 429/5xx/rede: uma nova tentativa com espera curta (respeita Retry-After).
 * - Timeout, bloqueio do provedor e erros 4xx: não repete.
 * @returns {Promise<{report: object, model: string, attempts: number, tokensIn: number, tokensOut: number}>}
 */
export async function generateReport(rawInput, { env = process.env, fetchImpl = fetch, timeoutMs, signal, maxAttempts = 3, sleepImpl = sleep, logger = null } = {}) {
  const cfg = getAiConfig(env);
  if (!cfg.configured) throw aiError("ai_not_configured", "Nenhuma chave de IA configurada no servidor.");
  const input = normalizeInput(rawInput);
  const snapshot = computeSnapshot(input);
  const basePrompt = buildUserPrompt(input, snapshot);
  const totalTimeout = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0 ? Number(timeoutMs) : cfg.timeoutMs;
  const deadline = Date.now() + totalTimeout;
  let lastError = null;
  let tokensIn = 0;
  let tokensOut = 0;
  let calls = 0;
  let transientRetries = 0;
  let copyFailures = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const remaining = deadline - Date.now();
    if (remaining < 1500) {
      lastError = lastError || aiError("ai_timeout", "A IA demorou mais que o esperado.", { retryable: false });
      break;
    }
    const corrective = attempt > 0 && lastError && ["ai_invalid_json", "ai_invalid_report", "ai_copy_blocked"].includes(lastError.code);
    const userPrompt = corrective
      ? `${basePrompt}\n\nSua tentativa anterior não passou na validação (${String(lastError?.message || "formato inválido").slice(0, 220)}). Gere novamente o relatório COMPLETO, somente JSON válido, seguindo exatamente o modelo, todos os campos obrigatórios, as contas coerentes com o retrato calculado e sem termos alarmistas ou proibidos.`
      : basePrompt;
    try {
      calls += 1;
      const result = await callGemini({
        key: cfg.key,
        model: cfg.model,
        systemPrompt: SYSTEM_PROMPT,
        userPrompt,
        timeoutMs: Math.min(remaining, cfg.timeoutMs),
        maxOutputTokens: cfg.maxOutputTokens,
        fetchImpl,
        signal,
      });
      tokensIn += result.tokensIn;
      tokensOut += result.tokensOut;
      const raw = extractJson(result.text);
      let report = normalizeReport(raw, input, snapshot);
      const banned = findForbiddenCopy(report);
      if (banned.length) {
        // Uma tentativa corretiva; se o modelo reincidir, o servidor suaviza os termos antes de entregar.
        if (copyFailures < 1) {
          copyFailures += 1;
          throw aiError("ai_copy_blocked", `O texto usou termos proibidos: ${banned.join(", ")}.`, { retryable: true });
        }
        report = softenCopy(report);
        if (logger && typeof logger.warn === "function") logger.warn(`[money-radar-ai] termos suavizados: ${banned.join(", ")}`);
      }
      return { report, model: cfg.model, attempts: calls, tokensIn, tokensOut };
    } catch (error) {
      lastError = error;
      const transient = ["ai_rate_limited", "ai_upstream_unavailable", "ai_network"].includes(error?.code);
      const validationError = !error?.code || ["ai_invalid_report", "ai_invalid_json", "ai_copy_blocked"].includes(error.code);
      let canRetry = attempt + 1 < maxAttempts && (error?.retryable === true || validationError) && !signal?.aborted;
      if (transient && canRetry) {
        // Erros de rede/provedor têm no máximo uma segunda tentativa; validação/cópia podem tentar mais uma vez.
        if (transientRetries >= 1) canRetry = false;
        else transientRetries += 1;
      }
      if (!canRetry) break;
      if (transient) {
        const suggested = Number.isFinite(error.retryAfterMs) ? error.retryAfterMs : 450 + Math.round(Math.random() * 450);
        const waitMs = Math.min(Math.max(0, suggested), Math.max(0, deadline - Date.now() - 2500), 5000);
        if (waitMs > 0) await sleepImpl(waitMs);
      }
    }
  }

  const code = lastError?.code && ["ai_timeout", "ai_rate_limited", "ai_upstream_unavailable", "ai_bad_request", "ai_blocked", "ai_invalid_json", "ai_copy_blocked", "ai_network", "ai_aborted"].includes(lastError.code)
    ? lastError.code
    : "ai_invalid_report";
  const finalError = aiError(code, lastError?.message || "A IA retornou um relatório inválido.", {
    attempts: calls,
    tokensIn,
    tokensOut,
    finishReason: lastError?.finishReason,
    retryAfterMs: lastError?.retryAfterMs,
    status: lastError?.status,
  });
  if (logger && typeof logger.warn === "function") {
    // Log sanitizado: nunca inclui entrada do usuário, e-mail ou corpo da resposta.
    logger.warn(`[money-radar-ai] ${code}`, JSON.stringify({ code, attempts: finalError.attempts, tokensIn, tokensOut, status: finalError.status || null }));
  }
  throw finalError;
}
