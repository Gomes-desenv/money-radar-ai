import type { GraphData, GraphNode } from "./openllm/types";
import { calculateRoutes, formatDuration, formatRate, formatResource, perspectives } from "./planner.ts";
import type { PlanResource, VehiclePlan } from "./planner";
import { stepsFor } from "./route-steps.ts";
import type { Step } from "./route-steps";
import { detectTopic, scoreRoutes, topicOf } from "./topics.ts";
import type { Weights } from "./topics";

export interface VehicleScenario {
  goal: string;
  profile: string;
  income: number | null;
  plan: VehiclePlan;
  /** Assunto escolhido; sem ele, é detectado pelo texto da meta. */
  topic?: string;
  /** Pesos por critério (0–100); sem eles, valem os pesos do assunto. */
  weights?: Weights;
}

export const MAX_GENERATION = 3;
// Espaçamento do mapa em unidades de mundo: faixas mais afastadas deixam rótulos legíveis.
const X_START = 100;
const X_STEP = 80;
const LANE_GAP = 150;
const LANE_SPREAD = 15;
const DETOUR_OFFSET = 84;
const PLAN_B_OFFSET = -64;
const EXTRA_OFFSET = 176;
const GOAL_X = X_START + 8.8 * X_STEP;
const financialRiskPaths = (object: string, vehicle: boolean) => ({
  fast: [vehicle ? "Comprar antes de conferir" : "Fechar antes de conferir", `A pressa pode fazer com que você avance sem verificar a disponibilidade ou o estado d${object}.`, vehicle ? "Compra adiada por falta de confirmação" : "Meta adiada por falta de confirmação"],
  budget: ["Escolher só pelo menor preço", "O menor preço anunciado pode esconder taxas, juros ou condições diferentes.", "Orçamento comprometido por custos não previstos"],
  steady: [vehicle ? "Ignorar custos de uso" : "Ignorar custos recorrentes", "Mesmo com margem no início, as despesas recorrentes podem pesar mais que o esperado.", vehicle ? "Manutenção fora do orçamento" : "Custos recorrentes fora do orçamento"],
  balanced: ["Usar a reserva de outras metas", "Redirecionar a reserva pode deixar uma despesa prioritária sem cobertura.", "Outra prioridade fica sem cobertura"],
}) satisfies Record<(typeof perspectives)[number]["id"], [string, string, string]>;
const effortRiskPaths = {
  fast: ["Dedicar horas demais de uma vez", "Uma carga intensa pode tomar o tempo de descanso e outras responsabilidades.", "Rotina interrompida por sobrecarga"],
  budget: ["Contar horas sem acompanhar progresso", "Tempo registrado não garante que as etapas estejam sendo concluídas.", "Horas dedicadas sem avanço verificável"],
  steady: ["Não revisar a estimativa de esforço", "A meta pode exigir mais prática ou etapas do que o previsto.", "Prazo se estende sem revisão do plano"],
  balanced: ["Trocar de método com frequência", "Muitas mudanças podem interromper a continuidade e dificultar a avaliação do que funciona.", "Progresso disperso entre abordagens"],
} satisfies Record<(typeof perspectives)[number]["id"], [string, string, string]>;
const riskPaths = (object: string, vehicle: boolean, resource: PlanResource) =>
  resource === "hours" ? effortRiskPaths : financialRiskPaths(object, vehicle);

/** Ramo separado de cada rota: uma saída que adapta a meta em vez de abandoná-la. */
const financialPlanB = {
  fast: ["Reduzir o escopo para chegar antes", "Mantenha só o essencial da meta para encurtar o prazo sem assumir dívida."],
  budget: ["Trocar por uma opção mais simples", "Compare uma versão mais simples que preserve o principal por menos."],
  steady: ["Adiar e reforçar a reserva", "Dê prioridade à segurança: aumente a reserva antes de retomar a meta."],
  balanced: ["Dividir a meta em etapas", "Quebre a meta em partes menores e conclua uma de cada vez."],
} satisfies Record<(typeof perspectives)[number]["id"], [string, string]>;
const effortPlanB = {
  fast: ["Reduzir o escopo para avançar sem sobrecarga", "Mantenha o resultado essencial e deixe as etapas opcionais para depois."],
  budget: ["Experimentar uma abordagem mais simples", "Troque por um método que preserve o resultado com uma rotina mais fácil de sustentar."],
  steady: ["Reduzir o ritmo e preservar energia", "Faça uma pausa ou diminua as horas semanais antes de retomar."],
  balanced: ["Dividir a meta em marcos menores", "Conclua uma etapa por vez e atualize o esforço restante a cada marco."],
} satisfies Record<(typeof perspectives)[number]["id"], [string, string]>;

const financialRiskSteps = [
  ["Registrar a premissa ignorada", "Identifique qual condição precisaria ser verdadeira para esse desvio fazer sentido."],
  ["Rever o impacto imediato", "Compare o impacto dessa escolha com o orçamento e as prioridades que você informou."],
  ["Identificar compromissos assumidos", "Liste os gastos ou condições que seriam difíceis de desfazer depois da decisão."],
  ["Considerar custos de correção", "Inclua gastos adicionais que podem aparecer para corrigir o problema."],
  ["Avaliar o que ficaria descoberto", "Verifique se outra despesa essencial perderia cobertura nesse cenário."],
  ["Projetar o desfecho alternativo", "Explore a consequência simulada se o problema identificado não for corrigido."],
];
const effortRiskSteps = [
  ["Registrar a premissa ignorada", "Identifique qual suposição sobre tempo, método ou esforço precisa ser revista."],
  ["Rever o impacto na rotina", "Compare a carga planejada com descanso, trabalho e outras responsabilidades."],
  ["Identificar obstáculos e interrupções", "Liste tarefas, pré-requisitos ou pausas que podem afetar a continuidade."],
  ["Estimar o esforço de retomada", "Inclua o tempo para revisar o que já aprendeu ou reconstruir o ritmo."],
  ["Avaliar o que ficou sem atenção", "Verifique se outra prioridade importante perdeu espaço nesse cenário."],
  ["Projetar um desfecho alternativo", "Considere o que acontece se a dificuldade não for corrigida."],
];
const financialGenerationSteps = [
  { title: "Conferir os dados da rota", detail: "Compare as premissas do ramo anterior com os valores que você de fato confirmou.", figures: "contribution" },
  { title: "Registrar o que falta confirmar", detail: "Separe os pontos já comprovados dos que ainda exigem orçamento, documento ou revisão.", figures: "price" },
  { title: "Reavaliar a rota após novas informações", detail: "Se uma cotação ou despesa mudou, revise o cenário antes de avançar.", figures: "ownership" },
  { title: "Escolher entre continuar ou esperar", detail: "Só retome o caminho principal se as condições da rota ainda fizerem sentido; caso contrário, aguarde ou monte outro cenário." },
] satisfies Omit<Step, "id">[];

const effortGenerationSteps = [
  { title: "Conferir o progresso realizado", detail: "Compare as entregas concluídas com o plano e atualize as horas já dedicadas.", figures: "contribution" },
  { title: "Registrar o que ainda precisa ser praticado", detail: "Separe as habilidades demonstradas das etapas que ainda exigem experiência.", figures: "price" },
  { title: "Reavaliar o esforço restante", detail: "Use o tempo observado nas últimas etapas para ajustar a estimativa, sem presumir um ritmo perfeito.", figures: "ownership" },
  { title: "Escolher entre continuar ou pausar", detail: "Retome apenas se a dedicação couber na rotina; se necessário, reduza a carga ou reorganize as etapas." },
] satisfies Omit<Step, "id">[];

export function buildVehicleMap({ goal, profile, income, plan, topic: topicId, weights: chosen }: VehicleScenario, explored: ReadonlySet<string>, generation = 0) {
  const topic = topicOf(topicId ?? detectTopic(goal));
  const weights = chosen ?? topic.weights;
  const routeSteps = stepsFor(topic, plan.resource);
  const risks = riskPaths(topic.object, !topic.checks, plan.resource);
  const data: GraphData = { nodes: [], edges: [], generatedAt: "" };
  const nodes = new Map<string, GraphNode>();
  const planB = plan.resource === "money" ? financialPlanB : effortPlanB;
  const riskSteps = plan.resource === "money" ? financialRiskSteps : effortRiskSteps;
  const generationSteps = plan.resource === "money" ? financialGenerationSteps : effortGenerationSteps;
  const alternative = plan.resource === "money" ? topic.alternative : "Meta adaptada: etapa menor com ritmo ajustado";

  function add(id: string, title: string, summary: string, type: GraphNode["type"], layout: GraphNode["layout"]): void {
    if (nodes.has(id)) throw new Error(`Nexora: ponto duplicado: ${id}`);
    const node = { id, path: id, title, summary, type, tags: [], degree: 0, sourceCount: 0, layout };
    nodes.set(id, node);
    data.nodes.push(node);
  }

  function link(source: string, target: string, weight = 1): void {
    const start = nodes.get(source);
    const end = nodes.get(target);
    if (!start || !end) throw new Error(`Nexora: conexão inválida: ${source} → ${target}`);
    start.degree++;
    end.degree++;
    data.edges.push({ id: `${source}:${target}`, source, target, weight, mutual: false });
  }

  add("origin", "Seu ponto de partida", [
    profile, income === null ? "" : `Renda informada: ${formatResource(income, "money")}.`,
    plan.resource === "money" ? "Renda não é sobra mensal." : "Renda é apenas contexto; o cálculo usa horas de dedicação.",
  ].filter(Boolean).join(" · "), "overview", { x: 0, y: 0 });
  add("goal", goal, `${topic.label}. ${plan.target === null
    ? `${plan.resource === "money" ? "O valor financeiro" : "O esforço total estimado"} da meta não foi informado. O objetivo não representa uma meta viável ou concluída.`
    : `${plan.resource === "money" ? "Valor informado" : "Esforço total estimado"}: ${formatResource(plan.target, plan.resource)}.`}`, "query", { x: -GOAL_X, y: 0 });

  const scored = scoreRoutes(calculateRoutes(plan), weights, plan.resource);
  const routes = scored.map((route) => {
    // Faixas ordenadas pela pontuação ponderada: a rota mais bem avaliada fica no topo.
    const lane = route.rank - 2.5;
    const position = (depth: number, offset = 0, side = -1) => ({
      x: side * (X_START + depth * X_STEP),
      y: lane * (LANE_GAP + depth * LANE_SPREAD) + Math.sign(lane) * offset,
    });
    const { main, detours, extra } = routeSteps[route.id];
    const estimate = route.months !== null ? formatDuration(route.months, route.weeks, plan.resource) :
      route.missing.length ? "Prazo não calculado" : plan.resource === "money" ? "Sem aporte para atingir a meta" : "Sem horas disponíveis para avançar";
    const contributionLabel = route.contribution === null
      ? plan.resource === "money" ? "Aporte não informado" : "Horas semanais não informadas"
      : plan.resource === "money"
        ? `Aporte: ${formatRate(route.contribution, plan.resource)}`
        : `Dedicação: ${formatRate(route.contribution, plan.resource)}`;
    const figures: Record<NonNullable<Step["figures"]>, string> = {
      contribution: `${route.share}% ${plan.resource === "money" ? "da sobra mensal" : "das horas livres por semana"}. ${contributionLabel}. ${estimate}.`,
      price: plan.target === null
        ? plan.resource === "money" ? "Valor da meta não informado." : "Esforço total estimado não informado."
        : `${plan.resource === "money" ? "Valor da meta" : "Esforço total estimado"}: ${formatResource(plan.target, plan.resource)}.`,
      ownership: `${route.ownership}${route.recurringDemand === null ? "" : ` (${formatRate(route.recurringDemand, plan.resource)})`}.`,
    };

    const stepId = (id: string) => `${route.id}-${id}`;
    function addStep(step: Step, depth: number, offset = 0): void {
      const detail = step.figures ? `${step.detail} ${figures[step.figures]}` : step.detail;
      add(stepId(step.id), step.title, detail, route.type, position(depth, offset));
    }
    // Rotas com pontuação maior acendem linhas mais fortes.
    const strength = 1 + route.score / 34;
    function connect(source: string, target: string): void {
      link(source, target, strength);
    }

    add(route.id, route.title, `${route.action}. ${figures.contribution} Pontuação ponderada: ${route.score}/100 (${route.rank}º para ${topic.label.toLowerCase()}).`, route.type, position(0));
    connect("origin", route.id);
    let previous: string = route.id;
    for (const [depth, step] of main.entries()) {
      addStep(step, depth + 1);
      connect(previous, stepId(step.id));
      previous = stepId(step.id);
    }
    connect(previous, "goal");

    for (const detour of detours) {
      addStep(detour, main.findIndex(({ id }) => id === detour.from) + 2, DETOUR_OFFSET);
      connect(stepId(detour.from), stepId(detour.id));
      if (detour.to) connect(stepId(detour.id), stepId(detour.to));
    }

    const [planTitle, planDetail] = planB[route.id];
    const planIds = [stepId("plan-b"), stepId("plan-b-review"), stepId("plan-b-outcome")];
    add(planIds[0], `Plano B · ${planTitle}`, planDetail, route.type, position(4, PLAN_B_OFFSET));
    add(planIds[1], `Recalcular o cenário · ${route.title}`, `Atualize o ${plan.resource === "money" ? "valor" : "esforço estimado"} e compare com a rota original. ${figures.contribution}`, route.type, position(5.5, PLAN_B_OFFSET));
    add(planIds[2], `${alternative} · ${route.title}`, "Destino alternativo que ainda atende ao essencial. Compare com a meta original antes de decidir.", route.type, position(7, PLAN_B_OFFSET));
    connect(stepId(main[2].id), planIds[0]);
    connect(planIds[0], planIds[1]);
    connect(planIds[1], planIds[2]);

    if (generation > 0 || explored.has(route.id)) {
      const [first, second] = extra.steps;
      addStep(first, 1, EXTRA_OFFSET);
      addStep(second, 2, EXTRA_OFFSET);
      connect(route.id, stepId(first.id));
      connect(stepId(first.id), stepId(second.id));
      connect(stepId(second.id), stepId(extra.rejoin));

      let tail = second.id;
      const count = (Math.min(MAX_GENERATION, generation) - 1) * 2;
      for (const [index, stage] of generationSteps.slice(0, Math.max(0, count)).entries()) {
        const id = `generation-${index + 2}`;
        addStep({ ...stage, id, title: `${stage.title} · ${route.title}` }, index + 3, EXTRA_OFFSET);
        connect(stepId(tail), stepId(id));
        tail = id;
        if (index % 2 === 1) connect(stepId(id), stepId(extra.rejoin));
      }
    }

    const riskId = `risk-${route.id}`;
    const [riskTitle, riskDetail, outcome] = risks[route.id];
    const outcomeId = `${riskId}-outcome`;
    add(riskId, riskTitle, riskDetail, "other", position(0, 0, 1));
    add(outcomeId, outcome, "Destino alternativo simulado, não uma previsão. Volte e compare com as rotas que seguem para a meta.", "other", position(8, 0, 1));
    connect("origin", riskId);
    connect(riskId, outcomeId);
    let tail = riskId;
    const riskCount = Math.min(MAX_GENERATION, generation) * 2;
    for (const [index, [title, detail]] of riskSteps.slice(0, riskCount).entries()) {
      const id = `${riskId}-${index + 1}`;
      add(id, `${title} · ${riskTitle}`, detail, "other", position(index + 1, 0, 1));
      connect(tail, id);
      tail = id;
      if (index % 2 === 1) connect(id, outcomeId);
    }

    return { ...route, estimate, contributionLabel, riskId, riskTitle };
  });
  routes.sort((a, b) => a.rank - b.rank);

  const outgoing = new Set(data.edges.map(({ source }) => source));
  for (const node of data.nodes) {
    if (!outgoing.has(node.id)) node.terminal = true;
  }
  return { data, routes, topic, weights };
}
