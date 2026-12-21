import type { AnalyzeResponse, HealthResponse, ReportMeta, Snapshot, UserInput } from "./types";
import { normalizeReport } from "./report";
import { DEMO_NOTICE, EXAMPLE_INPUT } from "./sample";

export type ApiErrorKind = "network" | "timeout" | "http" | "parse";

export interface ApiErrorInit {
  status?: number;
  code?: string;
  retryAfter?: number;
}

export class ApiError extends Error {
  kind: ApiErrorKind;
  status?: number;
  code?: string;
  retryAfter?: number;

  constructor(kind: ApiErrorKind, message: string, init: ApiErrorInit = {}) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = init.status;
    this.code = init.code;
    this.retryAfter = init.retryAfter;
  }
}

interface FetchOptions {
  method?: string;
  body?: unknown;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

function asDict(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function defaultHttpMessage(status: number): string {
  if (status === 429) return "Muitas tentativas em pouco tempo. Aguarde alguns segundos e tente de novo.";
  if (status === 503) return "O radar está momentaneamente indisponível. Tente de novo em alguns segundos.";
  if (status === 504) return "A análise demorou mais que o esperado. Seus dados continuam aqui; tente de novo.";
  if (status === 404) return "O serviço de análise não foi encontrado neste endereço.";
  if (status >= 500) return "Não foi possível gerar seu mapa com IA agora. Tente novamente em instantes.";
  return `O servidor não aceitou a solicitação (erro ${status}).`;
}

async function fetchJson(url: string, opts: FetchOptions = {}): Promise<unknown> {
  const { method = "GET", body, timeoutMs = 15000, headers = {} } = opts;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    window.clearTimeout(timer);
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(
        "timeout",
        "A análise demorou mais que o esperado. Seus dados continuam aqui; tente de novo.",
      );
    }
    throw new ApiError("network", "Não conseguimos conectar ao radar agora. Verifique sua internet e tente de novo.");
  }
  window.clearTimeout(timer);

  if (!response.ok) {
    // O backend devolve { ok:false, error, message } e, em 429/503, Retry-After.
    let payload: Record<string, unknown> = {};
    try {
      payload = asDict(await response.json());
    } catch {
      payload = {};
    }
    const retryHeader = response.headers.get("Retry-After");
    const retryParsed = retryHeader !== null ? Number.parseInt(retryHeader, 10) : NaN;
    const retryAfter = Number.isFinite(retryParsed) && retryParsed >= 0 ? retryParsed : undefined;
    const message =
      typeof payload.message === "string" && payload.message.trim()
        ? payload.message.trim()
        : defaultHttpMessage(response.status);
    const code = typeof payload.error === "string" ? payload.error : undefined;
    throw new ApiError("http", message, { status: response.status, code, retryAfter });
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    throw new ApiError("parse", "A resposta do servidor veio em um formato inesperado. Tente novamente.");
  }
}

function parseSnapshot(value: unknown): Snapshot | undefined {
  const s = asDict(value);
  if (typeof s.income !== "number" || typeof s.monthlySurplus !== "number") return undefined;
  return s as unknown as Snapshot;
}

/**
 * Aceita tanto { report, meta } quanto o relatório "cru" + meta (formato de
 * public/demo-report.json) e devolve sempre o contrato normalizado.
 */
export function parseAnalyzePayload(data: unknown, input: UserInput, forceDemo = false): AnalyzeResponse {
  const root = asDict(data);
  const hasWrapper = Boolean(root.report && typeof root.report === "object");
  const rawReport = hasWrapper ? root.report : data;
  const rawMeta = asDict(root.meta);
  const mode = forceDemo ? "demo" : rawMeta.mode === "live" ? "live" : "demo";
  const generatedAt =
    typeof rawMeta.generatedAt === "string" && rawMeta.generatedAt ? rawMeta.generatedAt : new Date().toISOString();
  const snapshot = parseSnapshot(rawMeta.snapshot);
  const isExample = forceDemo || rawMeta.example === true || mode === "demo";
  const meta: ReportMeta = {
    mode,
    generatedAt,
    ...(typeof rawMeta.model === "string" && rawMeta.model ? { model: rawMeta.model } : {}),
    ...(isExample ? { example: true } : {}),
    ...(typeof rawMeta.notice === "string" && rawMeta.notice.trim()
      ? { notice: rawMeta.notice.trim() }
      : mode === "demo"
        ? { notice: DEMO_NOTICE }
        : {}),
    ...(snapshot ? { snapshot } : {}),
  };
  return { report: normalizeReport(rawReport, input), meta };
}

/** GET /api/health -> { ok, aiConfigured, model? } */
export async function checkHealth(): Promise<HealthResponse> {
  const data = asDict(await fetchJson("/api/health", { timeoutMs: 5000 }));
  return {
    ok: data.ok === true,
    aiConfigured: data.aiConfigured === true,
    ...(typeof data.model === "string" ? { model: data.model } : {}),
  };
}

/** POST /api/analyze com body { input } */
export async function requestAnalysis(input: UserInput): Promise<AnalyzeResponse> {
  let data: unknown;
  try {
    data = await fetchJson("/api/analyze", {
      method: "POST",
      body: { input },
      timeoutMs: 90000,
    });
  } catch (error) {
    // Timeout do cliente é tratado como erro de rede para permitir o fallback demo.
    if (error instanceof ApiError && error.kind === "timeout") {
      throw new ApiError("timeout", error.message);
    }
    throw error;
  }
  return parseAnalyzePayload(data, input);
}

/** Busca o relatório de exemplo estático (public/demo-report.json). */
export async function fetchDemoReport(): Promise<AnalyzeResponse> {
  const data = await fetchJson("/demo-report.json", { timeoutMs: 9000 });
  const parsed = parseAnalyzePayload(data, EXAMPLE_INPUT, true);
  parsed.meta = {
    ...parsed.meta,
    mode: "demo",
    example: true,
    notice: DEMO_NOTICE,
  };
  return parsed;
}

export interface LeadPayload {
  email: string;
  source: string;
  interest?: string;
  consent: true;
}

export interface LeadResponse {
  ok: boolean;
  alreadyRegistered: boolean;
}

/** POST /api/leads -> registra interesse (sem cobrança). Exige consentimento explícito. */
export async function submitLead(payload: LeadPayload): Promise<LeadResponse> {
  const data = asDict(await fetchJson("/api/leads", { method: "POST", body: payload, timeoutMs: 10000 }));
  if (data.ok === false) {
    const message =
      typeof data.message === "string" && data.message.trim()
        ? data.message.trim()
        : "Não conseguimos guardar seu e-mail agora. Tente novamente em instantes.";
    throw new ApiError("http", message);
  }
  return { ok: true, alreadyRegistered: data.alreadyRegistered === true };
}
