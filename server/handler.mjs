// Endpoints /api do Money Radar AI, usados pelo Vite em desenvolvimento e pelo server.mjs em produção.
import { randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateReport, getAiConfig } from "./gemini.mjs";
import { computeSnapshot, findForbiddenCopy, normalizeInput, normalizeReport, validateInput } from "./report-contract.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DEMO_PATH = resolve(HERE, "demo-report.json");
const MAX_BODY_BYTES = 32 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const CONSENT_VERSION = "2026-12-21";

function envInt(env, key, fallback, min = 1, max = 1_000_000) {
  const n = Number(env?.[key]);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  for (const [key, value] of Object.entries(extraHeaders)) res.setHeader(key, value);
  res.end(body);
}

async function readJsonBody(req) {
  const declared = Number(req.headers?.["content-length"]);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    const err = new Error("Corpo da requisição muito grande.");
    err.code = "body_too_large";
    throw err;
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const err = new Error("Corpo da requisição muito grande.");
      err.code = "body_too_large";
      throw err;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    const err = new Error("JSON inválido.");
    err.code = "invalid_json";
    throw err;
  }
}

/** Limite por janela deslizante fixa, com expurgo periódico para não crescer sem controle. */
function createWindowLimiter(limit, windowMs) {
  const hits = new Map();
  let lastSweep = Date.now();
  return {
    check(key) {
      const now = Date.now();
      if (now - lastSweep > windowMs) {
        for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
        lastSweep = now;
      }
      const entry = hits.get(key);
      if (!entry || entry.resetAt <= now) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, retryAfter: 0 };
      }
      if (entry.count >= limit) {
        return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
      }
      entry.count += 1;
      return { allowed: true, retryAfter: 0 };
    },
  };
}

function saoPauloDay(date = new Date()) {
  // O dia do limite vira à meia-noite de Brasília, não à meia-noite UTC (21h da véspera).
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function secondsToSaoPauloMidnight(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
  const elapsed = get("hour") * 3600 + get("minute") * 60 + get("second");
  return Math.max(1, 24 * 3600 - elapsed + 5);
}

function createDailyLimiter(limit) {
  const counts = new Map();
  return {
    check(key) {
      const day = saoPauloDay();
      if (!counts.has(day)) {
        for (const k of counts.keys()) counts.delete(k);
        counts.set(day, new Map());
      }
      const today = counts.get(day);
      const count = today.get(key) || 0;
      if (count >= limit) {
        return { allowed: false, retryAfter: secondsToSaoPauloMidnight() };
      }
      today.set(key, count + 1);
      return { allowed: true, retryAfter: 0 };
    },
  };
}

function cleanText(value, max) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function requestIp(req, trustProxy) {
  if (trustProxy) {
    const forwarded = String(req.headers?.["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (forwarded.length) return forwarded[0];
  }
  return req.socket?.remoteAddress || "local";
}

/**
 * Cria o handler da API. Injetável para testes (env, fetchImpl, demoReportPath, dataDir, logger).
 */
export function createApiHandler({
  env = process.env,
  fetchImpl = fetch,
  demoReportPath = DEFAULT_DEMO_PATH,
  dataDir = resolve(process.cwd(), "data"),
  analyzeLimit,
  leadLimit,
  logger = console,
} = {}) {
  const trustProxy = String(env.TRUST_PROXY || "").toLowerCase() === "true";
  const windowMs = envInt(env, "AI_RATE_LIMIT_WINDOW_MS", 10 * 60_000, 10_000, 24 * 60 * 60_000);
  const analyzeMax = analyzeLimit ?? envInt(env, "AI_RATE_LIMIT_MAX", 8, 1, 10_000);
  const leadMax = leadLimit ?? envInt(env, "LEAD_RATE_LIMIT_MAX", 10, 1, 10_000);
  const ipDailyLimit = envInt(env, "AI_IP_DAILY_LIMIT", 12, 1, 100_000);
  const globalDailyLimit = envInt(env, "AI_DAILY_LIMIT", 200, 1, 1_000_000);
  const maxConcurrency = envInt(env, "AI_MAX_CONCURRENCY", 3, 1, 100);
  const allowedOrigins = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const analyzeWindow = createWindowLimiter(analyzeMax, windowMs);
  const leadWindow = createWindowLimiter(leadMax, windowMs);
  const ipDaily = createDailyLimiter(ipDailyLimit);
  const globalDaily = createDailyLimiter(globalDailyLimit);
  let activeAnalyses = 0;
  let demoCache = null;
  let leadsAvailable = true;

  async function loadDemo() {
    if (demoCache) return demoCache;
    const raw = JSON.parse(await readFile(demoReportPath, "utf8"));
    if (!raw || typeof raw !== "object" || !raw.demoInput) throw new Error("Mapa de exemplo inválido.");
    const check = validateInput(raw.demoInput);
    if (!check.ok) throw new Error(`Mapa de exemplo inválido: ${check.message}`);
    const input = normalizeInput(raw.demoInput);
    const snapshot = computeSnapshot(input);
    const report = normalizeReport(raw, input, snapshot);
    if (findForbiddenCopy(report).length) throw new Error("Mapa de exemplo contém termos proibidos.");
    demoCache = { report, model: raw.meta?.model || null, generatedAt: raw.meta?.generatedAt || null };
    return demoCache;
  }

  function originAllowed(req) {
    const origin = req.headers?.origin;
    if (!origin) return true;
    if (allowedOrigins.includes(origin)) return true;
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const host = String(req.headers?.["x-forwarded-host"] && trustProxy ? req.headers["x-forwarded-host"] : req.headers?.host || "").split(",")[0].trim().toLowerCase();
      return Boolean(host) && originHost === host;
    } catch {
      return false;
    }
  }

  function guardWrite(req, res) {
    const type = String(req.headers?.["content-type"] || "").toLowerCase();
    if (!type.startsWith("application/json")) {
      sendJson(res, 415, { ok: false, error: "unsupported_media_type", message: "Envie os dados em JSON." });
      return false;
    }
    const site = String(req.headers?.["sec-fetch-site"] || "").toLowerCase();
    if (site && !["same-origin", "none"].includes(site)) {
      sendJson(res, 403, { ok: false, error: "forbidden_origin", message: "Origem não permitida." });
      return false;
    }
    if (!originAllowed(req)) {
      sendJson(res, 403, { ok: false, error: "forbidden_origin", message: "Origem não permitida." });
      return false;
    }
    return true;
  }

  return async function handleApi(req, res) {
    let pathname = "/";
    try {
      pathname = new URL(req.url || "/", "http://127.0.0.1").pathname;
    } catch {
      return sendJson(res, 400, { ok: false, error: "bad_request" });
    }
    if (!pathname.startsWith("/api/")) return false;

    const method = (req.method || "GET").toUpperCase();
    if (method === "OPTIONS") {
      res.statusCode = 204;
      res.setHeader("Allow", "GET, POST, OPTIONS");
      if (req.headers?.origin && allowedOrigins.includes(req.headers.origin)) {
        res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        res.setHeader("Access-Control-Max-Age", "600");
      }
      res.end();
      return true;
    }
    const ip = requestIp(req, trustProxy);

    try {
      if (pathname === "/api/health" && method === "GET") {
        const cfg = getAiConfig(env);
        let demoAvailable = false;
        try {
          await loadDemo();
          demoAvailable = true;
        } catch {
          demoAvailable = false;
        }
        sendJson(res, cfg.configured || demoAvailable ? 200 : 503, {
          ok: cfg.configured || demoAvailable,
          aiConfigured: cfg.configured,
          model: cfg.configured ? cfg.model : undefined,
          mode: cfg.configured ? "live" : "demo",
          demoAvailable,
        });
        return true;
      }

      if (pathname === "/api/analyze" && method === "POST") {
        if (!guardWrite(req, res)) return true;
        const body = await readJsonBody(req);
        const rawInput = body.input;
        const check = validateInput(rawInput);
        if (!check.ok) {
          sendJson(res, 400, { ok: false, error: "invalid_input", message: check.message });
          return true;
        }
        const cfg = getAiConfig(env);

        if (cfg.configured && activeAnalyses >= maxConcurrency) {
          sendJson(res, 503, { ok: false, error: "ai_busy", message: "Nosso radar está com fila agora. Tente de novo em alguns segundos." }, { "Retry-After": "5" });
          return true;
        }
        const windowCheck = analyzeWindow.check(ip);
        if (!windowCheck.allowed) {
          sendJson(res, 429, { ok: false, error: "rate_limited", message: `Muitas análises em pouco tempo. Tente de novo em ${windowCheck.retryAfter} segundos.` }, { "Retry-After": String(windowCheck.retryAfter) });
          return true;
        }
        if (cfg.configured) {
          // Tetos diários valem para a análise ao vivo (custos de IA); o modo demonstração só usa a janela por IP.
          const dailyCheck = ipDaily.check(ip);
          if (!dailyCheck.allowed) {
            sendJson(res, 429, { ok: false, error: "daily_limit", message: "Você atingiu o limite de mapas por hoje. Volte amanhã para uma nova análise." }, { "Retry-After": String(dailyCheck.retryAfter) });
            return true;
          }
          const globalCheck = globalDaily.check("global");
          if (!globalCheck.allowed) {
            sendJson(res, 429, { ok: false, error: "daily_limit", message: "O radar atingiu o limite de análises de hoje. Tente novamente amanhã." }, { "Retry-After": String(globalCheck.retryAfter) });
            return true;
          }
        }

        const generatedAt = new Date().toISOString();
        const input = normalizeInput(rawInput);
        const snapshot = computeSnapshot(input);

        if (!cfg.configured) {
          let demo;
          try {
            demo = await loadDemo();
          } catch {
            sendJson(res, 503, { ok: false, error: "demo_unavailable", message: "O mapa de exemplo ainda não está disponível." });
            return true;
          }
          sendJson(res, 200, {
            ok: true,
            report: demo.report,
            meta: {
              mode: "demo",
              example: true,
              generatedAt,
              snapshot: demo.report.snapshot,
              model: demo.model,
              notice: "Modo demonstração: este é um mapa de exemplo gerado pela IA; os números que você preencheu não foram usados nesta análise.",
            },
          });
          return true;
        }

        activeAnalyses += 1;
        const controller = new AbortController();
        const onClose = () => { if (!res.writableEnded) controller.abort(); };
        res.on("close", onClose);
        try {
          const result = await generateReport(input, { env, fetchImpl, timeoutMs: cfg.timeoutMs, signal: controller.signal, logger });
          sendJson(res, 200, { ok: true, report: result.report, meta: { mode: "live", model: result.model, generatedAt } });
        } catch (error) {
          if (error?.code === "ai_aborted") return true;
          const code = error?.code || "ai_error";
          let status = 502;
          let retryAfter = null;
          let message = "Não foi possível gerar seu mapa com IA agora. Tente novamente em instantes.";
          if (code === "ai_timeout") {
            status = 504;
            message = "A análise demorou mais que o esperado. Seus dados continuam aqui; tente de novo.";
          } else if (code === "ai_rate_limited") {
            status = 429;
            retryAfter = String(Math.max(5, Math.ceil((error.retryAfterMs || 10_000) / 1000)));
            message = `A IA está com fila agora. Tente de novo em cerca de ${retryAfter} segundos.`;
          } else if (code === "ai_upstream_unavailable" || code === "ai_busy") {
            status = 503;
            retryAfter = "5";
            message = "A IA está momentaneamente indisponível. Tente de novo em alguns segundos.";
          } else if (code === "ai_not_configured") {
            status = 503;
            message = "A análise com IA não está configurada neste servidor.";
          } else if (code === "ai_copy_blocked" || code === "ai_invalid_report" || code === "ai_invalid_json") {
            status = 502;
            message = "A IA devolveu uma análise que não passou na nossa revisão. Tente gerar novamente.";
          } else if (code === "ai_blocked") {
            status = 502;
            message = "A IA não conseguiu responder a esta análise. Tente ajustar as observações e gerar de novo.";
          }
          sendJson(res, status, { ok: false, error: code, message }, retryAfter ? { "Retry-After": retryAfter } : {});
        } finally {
          res.off("close", onClose);
          activeAnalyses = Math.max(0, activeAnalyses - 1);
        }
        return true;
      }

      if (pathname === "/api/leads" && method === "POST") {
        if (!guardWrite(req, res)) return true;
        const body = await readJsonBody(req);
        const email = cleanText(body.email, 254).toLowerCase();
        if (!EMAIL_RE.test(email)) {
          sendJson(res, 400, { ok: false, error: "invalid_email", message: "Confira o e-mail e tente novamente." });
          return true;
        }
        if (body.consent !== true) {
          sendJson(res, 400, { ok: false, error: "consent_required", message: "Precisamos do seu consentimento para guardar o e-mail e avisar sobre o Pro." });
          return true;
        }
        const limitCheck = leadWindow.check(ip);
        if (!limitCheck.allowed) {
          sendJson(res, 429, { ok: false, error: "rate_limited", message: `Muitas tentativas em pouco tempo. Tente de novo em ${limitCheck.retryAfter} segundos.` }, { "Retry-After": String(limitCheck.retryAfter) });
          return true;
        }
        const source = cleanText(body.source, 60) || "site";
        const interest = cleanText(body.interest, 60) || source;
        const leadsPath = resolve(dataDir, "leads.jsonl");
        await mkdir(dataDir, { recursive: true });
        try {
          const existing = await readFile(leadsPath, "utf8");
          const already = existing.split("\n").some((line) => {
            if (!line.trim()) return false;
            try { return JSON.parse(line).email === email; } catch { return false; }
          });
          if (already) {
            sendJson(res, 200, { ok: true, alreadyRegistered: true });
            return true;
          }
        } catch {
          // arquivo ainda não existe
        }
        const lead = {
          id: randomUUID(),
          email,
          source,
          interest,
          consent: true,
          consentVersion: CONSENT_VERSION,
          createdAt: new Date().toISOString(),
        };
        try {
          await appendFile(leadsPath, JSON.stringify(lead) + "\n", { encoding: "utf8", mode: 0o600 });
        } catch {
          leadsAvailable = false;
          sendJson(res, 503, { ok: false, error: "leads_unavailable", message: "Não conseguimos guardar seu e-mail agora. Tente novamente em instantes." });
          return true;
        }
        sendJson(res, 201, { ok: true, id: lead.id });
        return true;
      }

      sendJson(res, 404, { ok: false, error: "not_found" });
      return true;
    } catch (error) {
      if (error?.code === "body_too_large") {
        sendJson(res, 413, { ok: false, error: "body_too_large", message: "Dados muito grandes." }, { Connection: "close" });
        return true;
      }
      if (error?.code === "invalid_json") {
        sendJson(res, 400, { ok: false, error: "invalid_json", message: "JSON inválido." });
        return true;
      }
      if (logger && typeof logger.warn === "function") logger.warn("[money-radar-ai] internal_error", JSON.stringify({ pathname, leadsAvailable }));
      sendJson(res, 500, { ok: false, error: "internal_error", message: "Algo deu errado no servidor. Tente novamente." });
      return true;
    }
  };
}
