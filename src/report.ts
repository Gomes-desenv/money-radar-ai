import type {
  AiReport,
  AiRoute,
  Cause,
  Confidence,
  Effort,
  Insight,
  InsightKind,
  ReportMeta,
  RiskLevel,
  RouteId,
  RouteQuality,
  RouteStep,
  ScenarioMode,
  ScenarioReport,
  ScenarioVerdict,
  Snapshot,
  StoredMap,
  UserInput,
  VerdictStatus,
} from "./types";
import { QUALITY_LABEL, ROUTE_LABEL, ROUTE_ORDER, ROUTE_QUALITY } from "./types";
import {
  brl,
  clamp,
  monthsLabel,
  pluralize,
  scenarioModeLabel,
  formatDateLong,
} from "./format";
import { EXAMPLE_INPUT, FALLBACK_REPORT } from "./sample";

type Dict = Record<string, unknown>;

function rec(value: unknown): Dict {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Dict) : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown, fallback: string, max = 1200): string {
  if (typeof value === "string" && value.trim()) return value.trim().slice(0, max);
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function num(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function computeSnapshot(input: UserInput): Snapshot {
  const income = Math.max(0, num(input.income, 0));
  const fixedCosts = Math.max(0, num(input.fixedCosts, 0));
  const variableSpending = Math.max(0, num(input.variableSpending, 0));
  const debtPayments = Math.max(0, num(input.debtPayments, 0));
  const reserve = Math.max(0, num(input.reserve, 0));
  const round = (v: number, digits: number): number => {
    const f = 10 ** digits;
    return Math.round((v + Number.EPSILON) * f) / f;
  };
  const outflow = fixedCosts + variableSpending + debtPayments;
  const monthlySurplus = round(income - outflow, 2);
  const pct = (part: number): number => (income > 0 ? round(part / income, 4) : 0);
  const mode: ScenarioMode = pick(input.scenarioMode, ["avista", "parcelado", "mensal", "corte"] as const, "avista");
  const amount = Math.max(0, num(input.scenarioAmount, 0));
  const installments = Math.max(1, Math.round(num(input.scenarioInstallments, 0)));
  const rawMonthlyCost = mode === "parcelado" ? amount / installments : amount;
  const scenarioMonthlyCost = round(rawMonthlyCost, 2);

  let scenarioEffect = "mensal";
  let scenarioSignedMonthly = 0;
  if (mode === "avista") {
    scenarioEffect = "unico";
  } else if (mode === "corte") {
    scenarioEffect = "economia_mensal";
    scenarioSignedMonthly = scenarioMonthlyCost;
  } else {
    scenarioSignedMonthly = -scenarioMonthlyCost;
  }
  const postScenarioMonthlySurplus = round(monthlySurplus + scenarioSignedMonthly, 2);
  const goalAmount = Math.max(0, num(input.goalAmount, 0));
  const goalMonths = Math.max(0, Math.round(num(input.goalMonths, 0)));
  const goalMonthlyNeeded = goalAmount > 0 && goalMonths > 0 ? round(goalAmount / goalMonths, 2) : null;
  const goalMonthsAtCurrentPace = goalAmount > 0 && monthlySurplus > 0 ? round(goalAmount / monthlySurplus, 1) : null;
  const goalMonthlyShortfall =
    goalMonthlyNeeded !== null ? round(Math.max(0, goalMonthlyNeeded - Math.max(0, monthlySurplus)), 2) : null;
  const goalMonthsAfterScenario =
    goalAmount > 0 && postScenarioMonthlySurplus > 0 ? round(goalAmount / postScenarioMonthlySurplus, 1) : null;

  return {
    income,
    fixedCosts,
    variableSpending,
    debtPayments,
    reserve,
    monthlySurplus,
    savingsRate: pct(monthlySurplus),
    debtShare: pct(debtPayments),
    reserveMonths: outflow > 0 ? round(reserve / outflow, 1) : 0,
    scenarioMonthlyCost,
    scenarioEffect,
    scenarioSignedMonthly,
    postScenarioMonthlySurplus,
    goalMonthlyNeeded,
    goalMonthsAtCurrentPace,
    goalMonthlyShortfall,
    goalMonthsAfterScenario,
  };
}

const STEP_DEFAULTS: RouteStep[] = [
  {
    title: "Organize os números do mês",
    detail: "Anote renda, custos fixos, gastos do dia a dia e dívidas para enxergar o mês inteiro antes de decidir.",
    impact: "Diagnóstico claro",
  },
  {
    title: "Proteja a sobra mensal",
    detail: "Defina um valor para guardar ou antecipar dívidas logo que a renda entra, antes que o dinheiro se dissolva.",
    impact: "Sobra protegida",
  },
  {
    title: "Acompanhe e ajuste o rumo",
    detail: "Revise no fim do mês o que funcionou e ajuste o plano com base nos números reais, sem culpa.",
    impact: "Plano sustentável",
  },
];

function normalizeSteps(raw: unknown): RouteStep[] {
  const steps = list(raw).map((item) => {
    const s = rec(item);
    return {
      title: str(s.title, "Próximo passo"),
      detail: str(s.detail, "Dê um passo pequeno e possível nesta etapa."),
      impact: str(s.impact, "Avanço no objetivo"),
    };
  });
  const out = steps.slice(0, 3);
  while (out.length < 3) out.push({ ...STEP_DEFAULTS[out.length] });
  return out;
}

function placeholderRoute(id: RouteId, index: number): AiRoute {
  const fallback = FALLBACK_REPORT.routes.find((r) => r.id === id) ?? FALLBACK_REPORT.routes[index];
  return {
    ...fallback,
    id,
    quality: ROUTE_QUALITY[id],
    steps: fallback.steps.map((s) => ({ ...s })),
    risks: [...fallback.risks],
  };
}

function normalizeRoutes(raw: unknown): AiRoute[] {
  const rawRoutes = list(raw).map(rec);
  return ROUTE_ORDER.map((id, index) => {
    const quality = ROUTE_QUALITY[id];
    const found =
      rawRoutes.find((r) => r.id === id) ??
      rawRoutes.find((r) => r.quality === quality) ??
      (index < rawRoutes.length && !ROUTE_ORDER.includes(rawRoutes[index].id as RouteId) ? rawRoutes[index] : null);
    if (!found) return placeholderRoute(id, index);
    const fb = placeholderRoute(id, index);
    const risks = list(found.risks)
      .map((r) => str(r, "", 320))
      .filter(Boolean)
      .slice(0, 5);
    return {
      id,
      quality,
      title: str(found.title, fb.title, 160),
      subtitle: str(found.subtitle, fb.subtitle, 220),
      score: Math.round(clamp(num(found.score, fb.score), 0, 100)),
      summary: str(found.summary, fb.summary, 900),
      outcome: str(found.outcome, fb.outcome, 200),
      outcomeDetail: str(found.outcomeDetail, fb.outcomeDetail, 900),
      steps: normalizeSteps(found.steps),
      risks: risks.length ? risks : fb.risks,
    };
  });
}

function defaultCenterLabel(input: UserInput): string {
  const title = str(input.goalTitle, "Meu objetivo", 120);
  const amount = Math.max(0, num(input.goalAmount, 0));
  const months = Math.max(0, Math.round(num(input.goalMonths, 0)));
  if (amount > 0 && months > 0) return `${title}: ${brl(amount)} em ${monthsLabel(months)}`;
  if (amount > 0) return `${title}: ${brl(amount)}`;
  if (months > 0) return `${title} em ${monthsLabel(months)}`;
  return title;
}

function normalizeInsights(raw: unknown, snapshot: Snapshot): Insight[] {
  const kinds: InsightKind[] = ["forca", "atencao", "alerta", "descoberta"];
  const out = list(raw)
    .map(rec)
    .map((i) => ({
      kind: pick(i.kind, kinds, "descoberta"),
      title: str(i.title, "Ponto de atenção", 160),
      detail: str(i.detail, "", 700),
      metric: str(i.metric, "", 120),
    }))
    .filter((i) => i.detail.length > 0);
  if (out.length > 0) return out;
  return [
    {
      kind: "forca",
      title: "Sua sobra mensal sustenta o plano",
      detail: `Depois de custos fixos, gastos variáveis e dívidas, sobram ${brl(snapshot.monthlySurplus)} por mês.`,
      metric: `${brl(snapshot.monthlySurplus)}/mês de sobra`,
    },
    {
      kind: "atencao",
      title: "Reserva ainda curta",
      detail: `Sua reserva cobre ${monthsLabel(snapshot.reserveMonths)} dos seus custos essenciais.`,
      metric: `${monthsLabel(snapshot.reserveMonths)} de reserva`,
    },
  ];
}

function normalizeCauses(raw: unknown, snapshot: Snapshot): Cause[] {
  const confidences: Confidence[] = ["alta", "media", "baixa"];
  const out = list(raw)
    .map(rec)
    .map((c) => ({
      title: str(c.title, "Hipótese sobre seus hábitos", 180),
      evidence: str(c.evidence, "Baseado nos números que você informou.", 700),
      confidence: pick(c.confidence, confidences, "media"),
    }))
    .filter((c) => c.evidence.length > 0);
  if (out.length > 0) return out;
  return [
    {
      title: "Sobra mensal sob pressão",
      evidence: `A diferença entre renda e gastos deixa ${brl(snapshot.monthlySurplus)} por mês. Pequenas mudanças de hábito alteram bastante esse valor.`,
      confidence: "media",
    },
  ];
}

function normalizeScenario(raw: unknown, input: UserInput, snapshot: Snapshot): ScenarioReport {
  const s = rec(raw);
  const verdicts: ScenarioVerdict[] = ["viavel", "apertado", "arriscado"];
  const risks: RiskLevel[] = ["baixo", "medio", "alto"];
  const fb = FALLBACK_REPORT.scenario;
  const cost = brl(snapshot.scenarioMonthlyCost);
  return {
    headline: str(s.headline, `“${str(input.scenarioTitle, "Esse gasto", 80)}” mexe com a sua sobra`, 200),
    summary: str(
      s.summary,
      `O cenário custa cerca de ${cost} por mês e reduz o espaço disponível para os seus objetivos.`,
      900,
    ),
    verdict: pick(s.verdict, verdicts, "apertado"),
    riskLevel: pick(s.riskLevel, risks, "medio"),
    immediateImpact: str(s.immediateImpact, `Impacto imediato de ${cost} por mês no orçamento.`, 400),
    goalImpact: str(s.goalImpact, "O objetivo tende a demorar mais para ser concluído.", 400),
    delayMonths: Math.round(clamp(num(s.delayMonths, fb.delayMonths), 0, 120)),
    alternative: str(s.alternative, fb.alternative, 600),
  };
}

function normalizePlan(raw: unknown): AiReport["plan"] {
  const efforts: Effort[] = ["baixo", "medio", "alto"];
  const out: AiReport["plan"] = [];
  for (const item of list(raw)) {
    const p = rec(item);
    const title = str(p.title, "", 160);
    if (!title) continue;
    const week = clamp(Math.round(num(p.week, 1)), 1, 4) as 1 | 2 | 3 | 4;
    out.push({
      week,
      title,
      detail: str(p.detail, "Escolha um horário na semana para cuidar disso.", 600),
      effort: pick(p.effort, efforts, "medio"),
    });
  }
  if (out.length >= 2) return out.slice(0, 10);
  // Completa com o plano de exemplo apenas se a IA devolver menos de 2 tarefas.
  return FALLBACK_REPORT.plan.map((p) => ({ ...p }));
}

/** Normaliza qualquer relatório vindo da API/demo para o contrato AiReport, sem lançar exceções. */
export function normalizeReport(raw: unknown, input: UserInput): AiReport {
  const r = rec(raw);
  if (Object.keys(r).length === 0) {
    return structuredCloneSafe(FALLBACK_REPORT);
  }
  const computed = computeSnapshot(input);
  const rawSnap = rec(r.snapshot);
  const snapshot: Snapshot = {
    income: num(rawSnap.income, computed.income),
    fixedCosts: num(rawSnap.fixedCosts, computed.fixedCosts),
    variableSpending: num(rawSnap.variableSpending, computed.variableSpending),
    debtPayments: num(rawSnap.debtPayments, computed.debtPayments),
    reserve: num(rawSnap.reserve, computed.reserve),
    monthlySurplus: num(rawSnap.monthlySurplus, computed.monthlySurplus),
    savingsRate: num(rawSnap.savingsRate, computed.savingsRate),
    debtShare: num(rawSnap.debtShare, computed.debtShare),
    reserveMonths: num(rawSnap.reserveMonths, computed.reserveMonths),
    scenarioMonthlyCost: num(rawSnap.scenarioMonthlyCost, computed.scenarioMonthlyCost),
    ...(typeof rawSnap.scenarioEffect === "string" ? { scenarioEffect: rawSnap.scenarioEffect } : {}),
    ...(typeof rawSnap.scenarioSignedMonthly === "number" ? { scenarioSignedMonthly: rawSnap.scenarioSignedMonthly } : {}),
    ...(typeof rawSnap.postScenarioMonthlySurplus === "number"
      ? { postScenarioMonthlySurplus: rawSnap.postScenarioMonthlySurplus }
      : {}),
    ...(rawSnap.goalMonthlyNeeded === null || typeof rawSnap.goalMonthlyNeeded === "number"
      ? { goalMonthlyNeeded: rawSnap.goalMonthlyNeeded as number | null }
      : {}),
    ...(rawSnap.goalMonthsAtCurrentPace === null || typeof rawSnap.goalMonthsAtCurrentPace === "number"
      ? { goalMonthsAtCurrentPace: rawSnap.goalMonthsAtCurrentPace as number | null }
      : {}),
    ...(rawSnap.goalMonthlyShortfall === null || typeof rawSnap.goalMonthlyShortfall === "number"
      ? { goalMonthlyShortfall: rawSnap.goalMonthlyShortfall as number | null }
      : {}),
    ...(rawSnap.goalMonthsAfterScenario === null || typeof rawSnap.goalMonthsAfterScenario === "number"
      ? { goalMonthsAfterScenario: rawSnap.goalMonthsAfterScenario as number | null }
      : {}),
  };

  const goalRaw = rec(r.goal);
  const fbGoal = FALLBACK_REPORT.goal;
  const goalTitle = str(input.goalTitle, "Meu objetivo", 120);
  const amount = Math.max(0, num(input.goalAmount, 0));
  const months = Math.max(0, Math.round(num(input.goalMonths, 0)));
  const goal = {
    title: str(goalRaw.title, goalTitle, 140),
    amountLabel: str(goalRaw.amountLabel, amount > 0 ? brl(amount) : "Valor em aberto", 80),
    deadlineLabel: str(goalRaw.deadlineLabel, months > 0 ? monthsLabel(months) : "Sem prazo fixo", 80),
    centerLabel: str(goalRaw.centerLabel, defaultCenterLabel(input), 180),
  };

  const verdictRaw = rec(r.verdict);
  const statuses: VerdictStatus[] = ["tranquilo", "atencao", "critico"];
  const verdict = {
    headline: str(verdictRaw.headline, FALLBACK_REPORT.verdict.headline, 240),
    summary: str(verdictRaw.summary, FALLBACK_REPORT.verdict.summary, 900),
    status: pick(verdictRaw.status, statuses, "atencao"),
    radarScore: Math.round(clamp(num(verdictRaw.radarScore, FALLBACK_REPORT.verdict.radarScore), 0, 100)),
  };

  const comparisonRaw = rec(r.comparison);
  const comparison = {
    best: str(comparisonRaw.best, FALLBACK_REPORT.comparison.best, 700),
    worst: str(comparisonRaw.worst, FALLBACK_REPORT.comparison.worst, 700),
    bottomLine: str(comparisonRaw.bottomLine, FALLBACK_REPORT.comparison.bottomLine, 500),
  };

  const report: AiReport = {
    version: 1,
    goal: {
      ...goal,
      // Mantém rótulos coerentes quando o objetivo não tem valor/prazo.
      amountLabel: goal.amountLabel || (amount > 0 ? brl(amount) : "Valor em aberto"),
      deadlineLabel: goal.deadlineLabel || (months > 0 ? monthsLabel(months) : "Sem prazo fixo"),
      centerLabel: goal.centerLabel || defaultCenterLabel(input) || fbGoal.centerLabel,
    },
    verdict,
    snapshot,
    insights: normalizeInsights(r.insights, snapshot),
    causes: normalizeCauses(r.causes, snapshot),
    scenario: normalizeScenario(r.scenario, input, snapshot),
    routes: normalizeRoutes(r.routes),
    comparison,
    plan: normalizePlan(r.plan),
    followUpQuestion: str(
      r.followUpQuestion,
      FALLBACK_REPORT.followUpQuestion,
      260,
    ),
    disclaimer: str(r.disclaimer, FALLBACK_REPORT.disclaimer, 800),
  };
  return report;
}

function structuredCloneSafe(report: AiReport): AiReport {
  return JSON.parse(JSON.stringify(report)) as AiReport;
}

export function routeById(report: AiReport, id: RouteId): AiRoute {
  return report.routes.find((r) => r.id === id) ?? report.routes[0];
}

/**
 * Entrada usada para EXIBIR o mapa. Quando o mapa aberto é o exemplo (inclusive fallback
 * após falha da IA), toda a história visual precisa ser a do exemplo — nunca misturar os
 * números digitados pela pessoa com o relatório de exemplo.
 */
export function displayInput(map: StoredMap): UserInput {
  return map.meta?.example || map.isExample ? EXAMPLE_INPUT : map.input;
}

export interface ScenarioPresentation {
  effect: "unico" | "mensal" | "economia_mensal";
  label: string;
  value: string;
  caption: string;
  summary: string;
  tone: "good" | "warn" | "bad";
}

/** Rótulo, unidade e tom coerentes com o efeito real do cenário (à vista, mensal ou corte). */
export function scenarioPresentation(snapshot: AiReport["snapshot"], input: UserInput): ScenarioPresentation {
  const effect =
    snapshot.scenarioEffect === "unico" || snapshot.scenarioEffect === "mensal" || snapshot.scenarioEffect === "economia_mensal"
      ? snapshot.scenarioEffect
      : input.scenarioMode === "corte"
        ? "economia_mensal"
        : input.scenarioMode === "avista"
          ? "unico"
          : "mensal";
  const cost = snapshot.scenarioMonthlyCost;
  const after = snapshot.postScenarioMonthlySurplus ?? (effect === "economia_mensal" ? snapshot.monthlySurplus + cost : effect === "mensal" ? snapshot.monthlySurplus - cost : snapshot.monthlySurplus);
  if (effect === "unico") {
    return {
      effect,
      label: "Impacto do cenário",
      value: brl(cost),
      caption: "saída única à vista; não se repete todo mês",
      summary: `Impacto único do cenário: ${brl(cost)} à vista`,
      tone: after < 0 ? "bad" : cost >= snapshot.reserve && cost > 0 ? "warn" : "good",
    };
  }
  if (effect === "economia_mensal") {
    return {
      effect,
      label: "Economia do cenário",
      value: `+${brl(cost)}/mês`,
      caption: `a sobra mensal passaria a ${brl(after)}`,
      summary: `Economia do cenário: +${brl(cost)} por mês (sobra passaria a ${brl(after)})`,
      tone: after >= 0 ? "good" : "warn",
    };
  }
  return {
    effect,
    label: "Custo do cenário",
    value: `${brl(cost)}/mês`,
    caption: after < 0 ? "deixa o mês no vermelho" : input.scenarioMode === "parcelado" ? `${Math.max(1, Math.round(input.scenarioInstallments || 1))}x no cenário testado` : "de gasto recorrente todo mês",
    summary: `Custo do cenário: ${brl(cost)} por mês`,
    tone: after < 0 ? "bad" : "warn",
  };
}

export function qualityToId(quality: RouteQuality): RouteId {
  const found = ROUTE_ORDER.find((id) => ROUTE_QUALITY[id] === quality);
  return found ?? "best";
}

/** Texto do resumo copiado (sem dados sensíveis, sem link com informações pessoais). */
export function buildSummaryText(map: StoredMap): string {
  const { report, meta } = map;
  const input = displayInput(map);
  const best = routeById(report, "best");
  const worst = routeById(report, "worst");
  const lines: string[] = [];
  lines.push("MONEY RADAR AI — RESUMO DO MAPA");
  lines.push(`Objetivo: ${report.goal.centerLabel}`);
  lines.push(`Gerado em: ${formatDateLong(map.createdAt)}${meta.mode === "demo" ? " (modo demonstração)" : ""}`);
  lines.push("");
  lines.push(`Veredito: ${report.verdict.headline}`);
  lines.push(report.verdict.summary);
  lines.push(`Radar: ${report.verdict.radarScore}/100`);
  lines.push("");
  lines.push("LEITURA RÁPIDA");
  lines.push(`• Sobra mensal: ${brl(report.snapshot.monthlySurplus)}`);
  lines.push(`• Dívidas: ${(report.snapshot.debtShare * 100).toFixed(1).replace(".", ",")}% da renda`);
  lines.push(`• Taxa de poupança: ${(report.snapshot.savingsRate * 100).toFixed(1).replace(".", ",")}%`);
  lines.push(`• Reserva: ${monthsLabel(report.snapshot.reserveMonths)} de custos cobertos`);
  lines.push(`• ${scenarioPresentation(report.snapshot, input).summary}`);
  lines.push("");
  lines.push("MELHOR CAMINHO");
  lines.push(`${best.title} (${best.score}/100)`);
  best.steps.forEach((s, i) => lines.push(`  ${i + 1}. ${s.title} — ${s.impact}`));
  lines.push(`Resultado: ${best.outcome}`);
  lines.push("");
  lines.push("PIOR CAMINHO");
  lines.push(`${worst.title} (${worst.score}/100)`);
  worst.steps.forEach((s, i) => lines.push(`  ${i + 1}. ${s.title} — ${s.impact}`));
  lines.push(`Resultado: ${worst.outcome}`);
  lines.push("");
  lines.push(`Em uma frase: ${report.comparison.bottomLine}`);
  lines.push("");
  lines.push("E SE VOCÊ GASTAR ASSIM?");
  lines.push(`${input.scenarioTitle || "Cenário"} (${brl(input.scenarioAmount)}, ${scenarioModeLabel(input.scenarioMode)}${input.scenarioMode === "parcelado" ? ` em ${input.scenarioInstallments}x` : ""})`);
  lines.push(`${report.scenario.headline} — ${report.scenario.summary}`);
  lines.push("");
  lines.push("PLANO DE 30 DIAS");
  report.plan.forEach((p, i) => {
    const done = map.planDone[`p${i}`] ? "[x]" : "[ ]";
    lines.push(`  ${done} Semana ${p.week}: ${p.title}`);
  });
  lines.push("");
  lines.push(`Próxima pergunta para afinar o radar: ${report.followUpQuestion}`);
  lines.push("");
  lines.push(report.disclaimer);
  return lines.join("\n");
}

export function modeLabel(meta: ReportMeta): string {
  return meta.mode === "live" ? "IA ao vivo" : "Demonstração";
}

export function goalPillText(report: AiReport): string {
  return report.goal.centerLabel || report.goal.title;
}

export function routeQualityTitle(id: RouteId): string {
  return ROUTE_LABEL[id] ?? QUALITY_LABEL[ROUTE_QUALITY[id]];
}

export function scenarioLine(input: UserInput): string {
  const title = input.scenarioTitle.trim() || "Cenário";
  const amount = brl(input.scenarioAmount);
  const mode = scenarioModeLabel(input.scenarioMode);
  const times =
    input.scenarioMode === "parcelado" && input.scenarioInstallments > 1 ? ` em ${input.scenarioInstallments}x` : "";
  return `${title} · ${amount} ${mode}${times}`;
}

export function countDone(map: StoredMap): number {
  return Object.values(map.planDone).filter(Boolean).length;
}

export function totalTasks(report: AiReport): number {
  return report.plan.length;
}

export function exampleToStoredMap(report: AiReport, input: UserInput, meta: ReportMeta, existingId?: string): StoredMap {
  const now = new Date().toISOString();
  return {
    id: existingId ?? `exemplo_${Date.now().toString(36)}`,
    createdAt: now,
    updatedAt: now,
    input: { ...input },
    report,
    meta: { ...meta, mode: "demo" },
    isExample: true,
    planDone: {},
  };
}

export function makeStoredMap(
  report: AiReport,
  input: UserInput,
  meta: ReportMeta,
  opts: { isExample?: boolean; existingId?: string } = {},
): StoredMap {
  const now = new Date().toISOString();
  return {
    id: opts.existingId ?? `mapa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now,
    updatedAt: now,
    input: { ...input },
    report,
    meta,
    ...(opts.isExample ? { isExample: true } : {}),
    planDone: {},
  };
}

export function planCountLabel(done: number, total: number): string {
  return `${done} de ${total} ${pluralize(total, "tarefa concluída", "tarefas concluídas")}`;
}
