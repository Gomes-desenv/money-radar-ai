/**
 * Money Radar AI — contratos de dados compartilhados no frontend.
 * Espelham o contrato do backend descrito em docs/BRIEFING-MONEY-RADAR.md.
 */

export type ScenarioMode = "avista" | "parcelado" | "mensal" | "corte";
export type RouteId = "best" | "balanced" | "risky" | "worst";
export type RouteQuality = "melhor" | "equilibrado" | "arriscado" | "pior";
export type InsightKind = "forca" | "atencao" | "alerta" | "descoberta";
export type Confidence = "alta" | "media" | "baixa";
export type VerdictStatus = "tranquilo" | "atencao" | "critico";
export type ScenarioVerdict = "viavel" | "apertado" | "arriscado";
export type RiskLevel = "baixo" | "medio" | "alto";
export type Effort = "baixo" | "medio" | "alto";

export interface UserInput {
  goalTitle: string;
  goalAmount: number;
  goalMonths: number;
  income: number;
  reserve: number;
  fixedCosts: number;
  variableSpending: number;
  debtPayments: number;
  scenarioTitle: string;
  scenarioAmount: number;
  scenarioMode: ScenarioMode;
  scenarioInstallments: number;
  notes: string;
}

export interface RouteStep {
  title: string;
  detail: string;
  impact: string;
}

export interface AiRoute {
  id: RouteId;
  quality: RouteQuality;
  title: string;
  subtitle: string;
  score: number;
  summary: string;
  outcome: string;
  outcomeDetail: string;
  steps: RouteStep[];
  risks: string[];
}

export interface Snapshot {
  income: number;
  fixedCosts: number;
  variableSpending: number;
  debtPayments: number;
  reserve: number;
  monthlySurplus: number;
  savingsRate: number;
  debtShare: number;
  reserveMonths: number;
  scenarioMonthlyCost: number;
  /** Campos extras calculados pelo servidor (opcionais no contrato). */
  scenarioEffect?: string;
  scenarioSignedMonthly?: number;
  postScenarioMonthlySurplus?: number;
  goalMonthlyNeeded?: number | null;
  goalMonthsAtCurrentPace?: number | null;
  goalMonthlyShortfall?: number | null;
  goalMonthsAfterScenario?: number | null;
}

export interface Insight {
  kind: InsightKind;
  title: string;
  detail: string;
  metric: string;
}

export interface Cause {
  title: string;
  evidence: string;
  confidence: Confidence;
}

export interface ScenarioReport {
  headline: string;
  summary: string;
  verdict: ScenarioVerdict;
  riskLevel: RiskLevel;
  immediateImpact: string;
  goalImpact: string;
  delayMonths: number;
  alternative: string;
}

export interface AiReport {
  version: 1;
  goal: { title: string; amountLabel: string; deadlineLabel: string; centerLabel: string };
  verdict: { headline: string; summary: string; status: VerdictStatus; radarScore: number };
  snapshot: Snapshot;
  insights: Insight[];
  causes: Cause[];
  scenario: ScenarioReport;
  routes: AiRoute[];
  comparison: { best: string; worst: string; bottomLine: string };
  plan: Array<{ week: 1 | 2 | 3 | 4; title: string; detail: string; effort: Effort }>;
  followUpQuestion: string;
  disclaimer: string;
}

export type ReportMode = "live" | "demo";

export interface ReportMeta {
  mode: ReportMode;
  model?: string;
  generatedAt: string;
  /** true quando o backend respondeu em modo demo com o mapa de exemplo. */
  example?: boolean;
  /** Aviso do servidor (ex.: modo demonstração, números não usados). */
  notice?: string;
  /** Snapshot do exemplo/relatório, quando o backend envia. */
  snapshot?: Snapshot;
  /** true quando o mapa foi aberto como fallback após falha de rede. */
  fallback?: boolean;
  /** Motivo do fallback (mensagem original do erro). */
  fallbackReason?: string;
}

export interface AnalyzeResponse {
  report: AiReport;
  meta: ReportMeta;
}

export interface HealthResponse {
  ok: boolean;
  aiConfigured: boolean;
  model?: string;
}

export interface StoredMap {
  id: string;
  createdAt: string;
  updatedAt: string;
  input: UserInput;
  report: AiReport;
  meta: ReportMeta;
  isExample?: boolean;
  /** Progresso do plano de 30 dias: chave "p{índice}" -> concluído. */
  planDone: Record<string, boolean>;
}

/** Seleção feita pelo usuário (ou pela prévia da landing) no grafo. */
export interface TreeSelection {
  routeId: RouteId;
  kind: "route" | "step" | "outcome" | "risk";
  stepIndex?: number;
  riskIndex?: number;
}

export const ROUTE_ORDER: RouteId[] = ["best", "balanced", "risky", "worst"];

export const ROUTE_QUALITY: Record<RouteId, RouteQuality> = {
  best: "melhor",
  balanced: "equilibrado",
  risky: "arriscado",
  worst: "pior",
};

export const ROUTE_LABEL: Record<RouteId, string> = {
  best: "Melhor caminho",
  balanced: "Caminho equilibrado",
  risky: "Caminho arriscado",
  worst: "Pior caminho",
};

export const ROUTE_SHORT: Record<RouteId, string> = {
  best: "Melhor",
  balanced: "Equilibrado",
  risky: "Arriscado",
  worst: "Pior",
};

export const QUALITY_LABEL: Record<RouteQuality, string> = {
  melhor: "Melhor caminho",
  equilibrado: "Caminho equilibrado",
  arriscado: "Caminho arriscado",
  pior: "Pior caminho",
};

export const SCENARIO_MODE_LABEL: Record<ScenarioMode, string> = {
  avista: "à vista",
  parcelado: "parcelado",
  mensal: "todo mês",
  corte: "corte mensal",
};
