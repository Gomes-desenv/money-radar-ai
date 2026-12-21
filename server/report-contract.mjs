// Contrato, validação e normalização do relatório do Money Radar AI.
// Aritmética básica fica aqui para os números exibidos nunca divergirem do que o usuário informou.

export const SCENARIO_MODES = ["avista", "parcelado", "mensal", "corte"];
export const ROUTE_QUALITIES = ["melhor", "equilibrado", "arriscado", "pior"];
export const ROUTE_IDS = { melhor: "best", equilibrado: "balanced", arriscado: "risky", pior: "worst" };
export const INSIGHT_KINDS = ["forca", "atencao", "alerta", "descoberta"];
export const CONFIDENCE = ["alta", "media", "baixa"];
export const STATUS = ["tranquilo", "atencao", "critico"];
export const SCENARIO_VERDICTS = ["viavel", "apertado", "arriscado"];
export const RISK_LEVELS = ["baixo", "medio", "alto"];
export const EFFORTS = ["baixo", "medio", "alto"];

export const LIMITS = {
  insights: 5,
  causes: 4,
  plan: 8,
  centerLabel: 28,
  steps: 3,
  routes: 4,
  notes: 900,
};

export const DISCLAIMER =
  "Conteúdo educativo gerado com apoio de IA. Não é recomendação de investimento nem consultoria financeira. Prazos e valores são estimativas.";

/** Termos que disparam nova tentativa na IA ou reprovam o mapa de exemplo. */
export const FORBIDDEN_COPY = [
  "sai de controle",
  "sair de controle",
  "incapacidade",
  "improvável",
  "será interrompido",
  "paz financeira",
  "ponto de virada",
  "no limite da operação",
  "matematicamente",
  "inviabiliza",
  "inviabilizando",
  "inviável",
  "impossível",
  "impossibilidade",
  "impossibilitando",
  "impagável",
  "inalcançável",
  "insolvência",
  "inadimplência total",
  "exponencial",
  "sacrificar",
  "frustração",
  "garantido",
  "retorno certo",
  "rende mais",
  "invista em",
  "compre ações",
  "cripto",
  "enriqueça",
  "dinheiro fácil",
];

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function brl(value) {
  return BRL.format(Number.isFinite(Number(value)) ? Number(value) : 0).replace(/\u00a0/g, " ");
}

function cleanSpaces(value) {
  return value.replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ");
}

/** Remove caracteres de controle, invisíveis, bidi, tags HTML e marcação markdown. */
function sanitize(value, max) {
  if (typeof value !== "string") return "";
  let s = value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[*_`~#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  s = cleanSpaces(s);
  if (s.length <= max) return s;
  const slice = Array.from(s).slice(0, max).join("");
  return slice.replace(/\s+\S*$/, "").replace(/[,.;:\s]+$/, "") || slice;
}

function text(value, max = 600, fallback = "") {
  const s = sanitize(value, max);
  return s || fallback;
}

function longText(value, max = 1400, fallback = "") {
  return text(value, max, fallback);
}

function round(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Converte números e strings numéricas sem corromper decimais com ponto. */
export function parseNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  if (typeof value !== "string") return NaN;
  const s = value.trim().replace(/\s/g, "");
  if (!s) return NaN;
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  if (hasComma && hasDot) {
    return Number(s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, ""));
  }
  if (hasComma) return Number(s.replace(",", "."));
  return Number(s);
}

function num(value, { min = 0, max = 1_000_000_000, fallback = 0, decimals = 2 } = {}) {
  const n = parseNumber(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  return round(clamped, decimals);
}

const ALIASES = {
  // flexão de gênero, sinônimos e termos comuns que a IA pode devolver
  moderado: "medio", moderada: "medio", medio: "medio", media: "medio", regular: "medio",
  baixo: "baixo", baixa: "baixo", alto: "alto", alta: "alto", elevado: "alto", elevada: "alto",
  inviavel: "arriscado", arriscada: "arriscado", apertado: "apertado", apertada: "apertado",
  viavel: "viavel", tranquilo: "tranquilo", calmo: "tranquilo", critico: "critico", critica: "critico",
  atencao: "atencao", forca: "forca", melhoria: "forca", ponto_forte: "forca",
  descoberta: "descoberta", descobertas: "descoberta", oportunidade: "descoberta",
  alerta: "alerta", risco: "alerta", cuidado: "atencao",
  melhor: "melhor", best: "melhor", otimo: "melhor", otima: "melhor",
  equilibrado: "equilibrado", equilibrada: "equilibrado", balanced: "equilibrado",
  arriscado: "arriscado", risky: "arriscado",
  pior: "pior", worst: "pior",
  avista: "avista", "à vista": "avista", "a vista": "avista", parcelado: "parcelado", parcelada: "parcelado",
  mensal: "mensal", recorrente: "mensal", corte: "corte", economia: "corte", reducao: "corte",
};

function normalizeToken(value) {
  return typeof value === "string"
    ? value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
    : "";
}

function oneOf(value, allowed, fallback) {
  const norm = normalizeToken(value);
  const mapped = ALIASES[norm] || ALIASES[String(value || "").toLowerCase().trim()] || norm;
  return allowed.includes(mapped) ? mapped : fallback;
}

function list(value, max) {
  return Array.isArray(value) ? value.slice(0, max) : [];
}

/** Remove CPF, cartão, telefone e e-mail de textos livres antes de enviar à IA. */
export function redactSensitive(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[removido]")
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[removido]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[removido]")
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}[-\s]?\d{4}\b/g, "[removido]");
}

/**
 * Validação estrita para a entrada da API. Devolve {ok, message}.
 * Números precisam ser números finitos (string vazia, null, boolean e array são rejeitados).
 */
export function validateInput(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, message: "Envie os dados do raio-x em input." };
  const fail = (message) => ({ ok: false, message });
  if (typeof raw.goalTitle !== "string" || !raw.goalTitle.trim()) return fail("Informe o objetivo do seu mapa.");
  if (raw.goalTitle.trim().length > 120) return fail("O objetivo pode ter no máximo 120 caracteres.");

  const numberField = (key, { min = 0, max = 100_000_000, optional = false, integer = false, label }) => {
    const value = raw[key];
    if (value === undefined) return optional ? null : fail(`Informe ${label}.`);
    if (typeof value !== "number" || !Number.isFinite(value)) return fail(`O campo ${label} precisa ser um número.`);
    if (value < min || value > max) return fail(`O campo ${label} está fora do intervalo permitido.`);
    if (integer && !Number.isInteger(value)) return fail(`O campo ${label} precisa ser um número inteiro.`);
    return null;
  };

  const checks = [
    numberField("income", { min: 0.01, max: 100_000_000, label: "renda mensal" }),
    numberField("reserve", { optional: true, max: 1_000_000_000, label: "reserva" }),
    numberField("fixedCosts", { optional: true, label: "custos fixos" }),
    numberField("variableSpending", { optional: true, label: "gastos variáveis" }),
    numberField("debtPayments", { optional: true, label: "dívidas e parcelas" }),
    numberField("goalAmount", { optional: true, max: 1_000_000_000, label: "valor do objetivo" }),
    numberField("goalMonths", { optional: true, max: 600, integer: true, label: "prazo em meses" }),
    numberField("scenarioAmount", { optional: true, max: 1_000_000_000, label: "valor do gasto testado" }),
  ];
  for (const problem of checks) if (problem) return problem;

  if (typeof raw.scenarioTitle !== "string" || !raw.scenarioTitle.trim()) return fail("Conte o gasto ou mudança que você quer testar.");
  if (raw.scenarioTitle.trim().length > 140) return fail("O gasto testado pode ter no máximo 140 caracteres.");
  const mode = oneOf(raw.scenarioMode, SCENARIO_MODES, "");
  if (!mode) return fail("Escolha uma forma de pagamento válida: à vista, parcelado, todo mês ou corte mensal.");
  if (mode === "parcelado") {
    if (typeof raw.scenarioInstallments !== "number" || !Number.isInteger(raw.scenarioInstallments) || raw.scenarioInstallments < 1 || raw.scenarioInstallments > 360) {
      return fail("Informe em quantas parcelas (1 a 360).");
    }
    if ((raw.scenarioAmount || 0) <= 0) return fail("Informe o valor do gasto parcelado.");
  }
  if (raw.notes !== undefined && typeof raw.notes !== "string") return fail("As observações precisam ser um texto.");
  if (typeof raw.notes === "string" && raw.notes.length > LIMITS.notes) return fail("As observações podem ter no máximo 900 caracteres.");
  return { ok: true };
}

/** Valida e limita os dados (usado também para normalizar o fixture de exemplo). */
export function normalizeInput(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const mode = oneOf(src.scenarioMode, SCENARIO_MODES, "avista");
  const income = num(src.income, { max: 100_000_000 });
  const reserve = num(src.reserve, { max: 1_000_000_000 });
  const fixedCosts = num(src.fixedCosts, { max: 100_000_000 });
  const variableSpending = num(src.variableSpending, { max: 100_000_000 });
  const debtPayments = num(src.debtPayments, { max: 100_000_000 });
  const installments = mode === "parcelado" ? Math.max(1, Math.round(num(src.scenarioInstallments, { max: 360, fallback: 1 }))) : 0;
  return {
    goalTitle: text(src.goalTitle, 120, "Meu objetivo financeiro"),
    goalAmount: num(src.goalAmount, { max: 1_000_000_000 }),
    goalMonths: Math.round(num(src.goalMonths, { max: 600 })),
    income,
    reserve,
    fixedCosts,
    variableSpending,
    debtPayments,
    scenarioTitle: text(src.scenarioTitle, 140, "O gasto que quero testar"),
    scenarioAmount: num(src.scenarioAmount, { max: 1_000_000_000 }),
    scenarioMode: mode,
    scenarioInstallments: installments,
    notes: redactSensitive(text(src.notes, LIMITS.notes, "")),
  };
}

/** Aritmética básica do retrato financeiro e âncoras do objetivo. Não há regras de rota aqui. */
export function computeSnapshot(input) {
  const outflow = input.fixedCosts + input.variableSpending + input.debtPayments;
  const monthlySurplus = round(input.income - outflow, 2);
  // Taxas como fração da renda (0,04 = 4%), alinhadas ao contrato do frontend.
  const pct = (part) => (input.income > 0 ? round(part / input.income, 4) : 0);
  let scenarioMonthlyCost = 0;
  if (input.scenarioMode === "parcelado") scenarioMonthlyCost = input.scenarioInstallments > 0 ? input.scenarioAmount / input.scenarioInstallments : input.scenarioAmount;
  else scenarioMonthlyCost = input.scenarioAmount;
  scenarioMonthlyCost = round(scenarioMonthlyCost, 2);

  let scenarioEffect = "mensal";
  let scenarioSignedMonthly = 0;
  if (input.scenarioMode === "avista") {
    scenarioEffect = "unico";
  } else if (input.scenarioMode === "corte") {
    scenarioEffect = "economia_mensal";
    scenarioSignedMonthly = scenarioMonthlyCost;
  } else {
    scenarioEffect = "mensal";
    scenarioSignedMonthly = -scenarioMonthlyCost;
  }
  const postScenarioMonthlySurplus = round(monthlySurplus + scenarioSignedMonthly, 2);

  const goalMonthlyNeeded = input.goalAmount > 0 && input.goalMonths > 0 ? round(input.goalAmount / input.goalMonths, 2) : null;
  const goalMonthsAtCurrentPace = input.goalAmount > 0 && monthlySurplus > 0 ? round(input.goalAmount / monthlySurplus, 1) : null;
  const goalMonthlyShortfall = goalMonthlyNeeded !== null ? round(Math.max(0, goalMonthlyNeeded - Math.max(0, monthlySurplus)), 2) : null;
  const goalMonthsAfterScenario = input.goalAmount > 0 && postScenarioMonthlySurplus > 0 ? round(input.goalAmount / postScenarioMonthlySurplus, 1) : null;

  return {
    income: input.income,
    fixedCosts: input.fixedCosts,
    variableSpending: input.variableSpending,
    debtPayments: input.debtPayments,
    reserve: input.reserve,
    monthlySurplus,
    savingsRate: pct(monthlySurplus),
    debtShare: pct(input.debtPayments),
    reserveMonths: outflow > 0 ? round(input.reserve / outflow, 1) : 0,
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

function normalizeGoal(raw, input) {
  const g = raw && typeof raw === "object" ? raw : {};
  const amountLabel = text(g.amountLabel, 80, input.goalAmount > 0 ? brl(input.goalAmount) : "valor livre");
  const deadlineLabel = text(g.deadlineLabel, 80, input.goalMonths > 0 ? `${input.goalMonths} meses` : "sem prazo fixo");
  const title = text(g.title, 120, input.goalTitle);
  const fallbackCenter = title.length > 26 ? title.slice(0, 25).trim() + "…" : title;
  return {
    title,
    amountLabel,
    deadlineLabel,
    centerLabel: text(g.centerLabel, LIMITS.centerLabel, fallbackCenter),
  };
}

function normalizeVerdict(raw) {
  const v = raw && typeof raw === "object" ? raw : {};
  return {
    headline: text(v.headline, 160, "Seu dinheiro tem mais saída do que o radar mostra à primeira vista."),
    summary: longText(v.summary, 700, "O retrato abaixo cruza seus números com o gasto que você quer testar para mostrar o que sustenta o seu objetivo e o que o atrasa."),
    status: oneOf(v.status, STATUS, "atencao"),
    radarScore: Math.round(num(v.radarScore, { max: 100, fallback: 55, decimals: 0 })),
  };
}

function normalizeInsights(raw) {
  const items = list(raw, LIMITS.insights).map((item, index) => {
    const i = item && typeof item === "object" ? item : {};
    return {
      kind: oneOf(i.kind, INSIGHT_KINDS, "descoberta"),
      title: text(i.title, 100, `Ponto de atenção ${index + 1}`),
      detail: longText(i.detail, 520, "A IA não recebeu detalhe suficiente para este ponto."),
      metric: text(i.metric, 48, "veja o impacto"),
    };
  });
  if (items.length < 3) throw new Error("A IA retornou menos de 3 insights.");
  return items;
}

function normalizeCauses(raw) {
  const items = list(raw, LIMITS.causes).map((item, index) => {
    const c = item && typeof item === "object" ? item : {};
    return {
      title: text(c.title, 110, `Hipótese ${index + 1}`),
      evidence: longText(c.evidence, 480, "Sem evidência detalhada nos dados informados."),
      confidence: oneOf(c.confidence, CONFIDENCE, "media"),
    };
  });
  if (items.length < 2) throw new Error("A IA retornou menos de 2 causas prováveis.");
  return items;
}

function normalizeScenario(raw, input) {
  const s = raw && typeof raw === "object" ? raw : {};
  const verdict = oneOf(s.verdict, SCENARIO_VERDICTS, "apertado");
  const riskLevel = oneOf(s.riskLevel, RISK_LEVELS, "medio");
  if (verdict === "viavel" && riskLevel === "alto") throw new Error("Cenário incoerente: viável com risco alto. Reveja a avaliação.");
  if (verdict === "arriscado" && riskLevel === "baixo") throw new Error("Cenário incoerente: arriscado com risco baixo. Reveja a avaliação.");
  return {
    headline: text(s.headline, 120, `E se você gastar assim: ${input.scenarioTitle}?`),
    summary: longText(s.summary, 620, "O cenário foi comparado com sua sobra mensal e com o seu objetivo. Veja abaixo o impacto estimado."),
    verdict,
    riskLevel,
    immediateImpact: text(s.immediateImpact, 260, "O gasto reduz o valor disponível todo mês."),
    goalImpact: text(s.goalImpact, 260, "O objetivo tende a demorar mais para ser alcançado."),
    delayMonths: Math.round(num(s.delayMonths, { max: 600, fallback: 0 })),
    alternative: text(s.alternative, 320, "Teste um valor menor ou adie o gasto por alguns meses para proteger o objetivo."),
  };
}

function normalizeRoutes(raw) {
  if (!Array.isArray(raw) || raw.length < 4) throw new Error("A IA não retornou as quatro rotas.");
  const byQuality = new Map();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    // Aceita qualidade explícita; se faltar, tenta inferir pelo id/ordem.
    let quality = oneOf(item.quality, ROUTE_QUALITIES, "");
    if (!quality) {
      const idMap = { best: "melhor", balanced: "equilibrado", risky: "arriscado", worst: "pior" };
      quality = idMap[String(item.id || "").toLowerCase()] || "";
    }
    if (!quality || byQuality.has(quality)) continue;
    const steps = list(item.steps, LIMITS.steps).map((step, index) => {
      const st = step && typeof step === "object" ? step : {};
      return {
        title: text(st.title, 80, `Etapa ${index + 1}`),
        detail: longText(st.detail, 380, "Ação deste caminho."),
        impact: text(st.impact, 120, "impacto estimado"),
      };
    });
    if (steps.length < 3) throw new Error(`A rota ${quality} retornou menos de 3 etapas.`);
    const risks = list(item.risks, 3).map((r) => text(r, 200)).filter(Boolean);
    byQuality.set(quality, {
      id: ROUTE_IDS[quality],
      quality,
      title: text(item.title, 60, `Caminho ${quality}`),
      subtitle: text(item.subtitle, 100, "Uma forma de chegar ao objetivo."),
      score: Math.round(num(item.score, { max: 100, fallback: 50, decimals: 0 })),
      summary: longText(item.summary, 560, "Este caminho mostra o que muda no seu mês e como isso afeta o objetivo."),
      outcome: text(item.outcome, 100, "Resultado estimado"),
      outcomeDetail: longText(item.outcomeDetail, 360, "Resultado aproximado com base nos dados informados."),
      steps,
      risks: risks.length ? risks : ["Mudanças exigem constância para o resultado aparecer."],
    });
  }
  const missing = ROUTE_QUALITIES.filter((q) => !byQuality.has(q));
  if (missing.length) throw new Error(`Faltam rotas no relatório: ${missing.join(", ")}.`);
  const routes = ROUTE_QUALITIES.map((q) => byQuality.get(q));
  for (let i = 1; i < routes.length; i += 1) {
    if (routes[i].score > routes[i - 1].score) {
      throw new Error(`Pontuações incoerentes entre as rotas: ${routes[i - 1].quality} (${routes[i - 1].score}) ficou abaixo de ${routes[i].quality} (${routes[i].score}).`);
    }
  }
  return routes;
}

function normalizeComparison(raw, routes) {
  const c = raw && typeof raw === "object" ? raw : {};
  return {
    best: longText(c.best, 360, `${routes[0].title}: ${routes[0].outcome}. ${routes[0].summary}`),
    worst: longText(c.worst, 360, `${routes[3].title}: ${routes[3].outcome}. ${routes[3].summary}`),
    bottomLine: longText(c.bottomLine, 360, "A diferença entre o melhor e o pior caminho está nas escolhas pequenas que se repetem todo mês."),
  };
}

function normalizePlan(raw) {
  const tasks = list(raw, LIMITS.plan).map((item, index) => {
    const t = item && typeof item === "object" ? item : {};
    return {
      week: Math.min(4, Math.max(1, Math.round(num(t.week, { min: 1, max: 4, fallback: 1 })))),
      title: text(t.title, 100, `Tarefa ${index + 1}`),
      detail: longText(t.detail, 420, "Coloque em prática e acompanhe o efeito no seu mês."),
      effort: oneOf(t.effort, EFFORTS, "medio"),
    };
  });
  if (tasks.length < 6) throw new Error("A IA retornou menos de 6 tarefas no plano de 30 dias.");
  const sorted = tasks.sort((a, b) => a.week - b.week);
  for (const week of [1, 2, 3, 4]) {
    if (!sorted.some((t) => t.week === week)) throw new Error(`Plano sem tarefa na semana ${week}.`);
  }
  return sorted;
}

/** Procura termos alarmistas ou proibidos em todos os textos visíveis do relatório. */
export function findForbiddenCopy(report) {
  const parts = [];
  const push = (value) => {
    if (typeof value === "string") parts.push(value);
  };
  push(report?.verdict?.headline); push(report?.verdict?.summary);
  for (const i of report?.insights || []) { push(i.title); push(i.detail); push(i.metric); }
  for (const c of report?.causes || []) { push(c.title); push(c.evidence); }
  const sc = report?.scenario || {};
  push(sc.headline); push(sc.summary); push(sc.immediateImpact); push(sc.goalImpact); push(sc.alternative);
  for (const r of report?.routes || []) {
    push(r.title); push(r.subtitle); push(r.summary); push(r.outcome); push(r.outcomeDetail);
    for (const s of r.steps || []) { push(s.title); push(s.detail); push(s.impact); }
    for (const risk of r.risks || []) push(risk);
  }
  push(report?.comparison?.best); push(report?.comparison?.worst); push(report?.comparison?.bottomLine);
  for (const t of report?.plan || []) { push(t.title); push(t.detail); }
  push(report?.followUpQuestion);
  const haystack = parts.join(" \n ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return FORBIDDEN_COPY.filter((term) => {
    const needle = term.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return haystack.includes(needle);
  });
}

const SOFTEN = [
  [/praticamente\s+inalcan[cç][aá]vel/gi, "distante no prazo"],
  [/inalcan[cç][aá]vel/gi, "distante"],
  [/inviabilizando/gi, "dificultando"],
  [/inviabiliz\w*/gi, "dificulta"],
  [/invi[aá]vel/gi, "difícil no prazo"],
  [/impossibilitando/gi, "dificultando"],
  [/impossibilita\w*/gi, "dificulta"],
  [/imposs[ií]vel/gi, "difícil"],
  [/impag[aá]vel/gi, "difícil de quitar"],
  [/sai de controle/gi, "pede atenção"],
  [/sair de controle/gi, "pedir atenção"],
  [/não\s+(é|está|fica|será)\s+garantid[ao]s?/gi, "não é certo"],
  [/está\s+garantid[ao]\b/gi, "é possível"],
  [/impossibilidad\w*/gi, "dificuldade"],
  [/incapacidade/gi, "dificuldade"],
  [/improvável/gi, "incerto"],
  [/será interrompido/gi, "tende a atrasar"],
  [/paz financeira/gi, "tranquilidade financeira"],
  [/ponto de virada/gi, "mudança importante"],
  [/no limite da operação/gi, "sem folga"],
  [/matematicamente\s*/gi, ""],
  [/insolvência/gi, "dificuldade financeira"],
  [/inadimplência total/gi, "atrasos"],
  [/exponencial/gi, "rápido"],
  [/sacrificar/gi, "abrir mão de"],
  [/frustração/gi, "desgaste"],
  [/garantid[ao]s?\b/gi, "previsto"],
  [/retorno certo/gi, "retorno possível"],
  [/rende mais/gi, "pode render mais"],
  [/invista em/gi, "pense em"],
  [/compre ações/gi, "avalie com calma"],
  [/cripto\w*/gi, "ativos digitais"],
  [/enriqueça/gi, "organize"],
  [/dinheiro fácil/gi, "dinheiro sem esforço"],
];

/** Suaviza termos proibidos que sobraram depois das tentativas de correção da IA. */
export function softenCopy(value) {
  if (typeof value === "string") {
    let s = value;
    for (const [pattern, replacement] of SOFTEN) s = s.replace(pattern, replacement);
    return s.replace(/\s{2,}/g, " ").trim();
  }
  if (Array.isArray(value)) return value.map((item) => softenCopy(item));
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = softenCopy(item);
    return out;
  }
  return value;
}

/** Valida e normaliza o JSON gerado pela IA. Lança erro se faltarem partes essenciais. */
export function normalizeReport(raw, input, snapshot) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Relatório da IA não é um objeto JSON.");
  const routes = normalizeRoutes(raw.routes);
  if (input.goalMonths > 0) {
    const answersDeadline = /\d+\s*(mes|mês|meses|ano|anos)\b|prazo|não (chega|alcança|atinge|cumpre|bate)|nao (chega|alcanca|atinge|cumpre|bate)|fora do|indefinid|nunca|distante/i;
    for (const route of routes) {
      if (!answersDeadline.test(route.outcome)) {
        throw new Error(`O resultado da rota ${route.quality} ("${route.outcome}") não responde ao prazo desejado de ${input.goalMonths} meses.`);
      }
    }
  }
  return {
    version: 1,
    goal: normalizeGoal(raw.goal, input),
    verdict: normalizeVerdict(raw.verdict),
    snapshot,
    insights: normalizeInsights(raw.insights),
    causes: normalizeCauses(raw.causes),
    scenario: normalizeScenario(raw.scenario, input),
    routes,
    comparison: normalizeComparison(raw.comparison, routes),
    plan: normalizePlan(raw.plan),
    followUpQuestion: text(raw.followUpQuestion, 220, "O que mais costuma mudar na sua renda de um mês para o outro?"),
    disclaimer: DISCLAIMER,
  };
}
