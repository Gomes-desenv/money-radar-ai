import type { AiReport, Confidence, Effort, InsightKind, RouteId, StoredMap, TreeSelection } from "./types";
import { QUALITY_LABEL, ROUTE_LABEL, ROUTE_ORDER, ROUTE_SHORT } from "./types";
import { displayInput, routeById, scenarioLine, scenarioPresentation, totalTasks } from "./report";
import {
  brl,
  clamp,
  delayLabel,
  escapeHtml,
  monthsLabel,
  percent,
  pluralize,
  scenarioModeLabel,
  shorten,
} from "./format";
import { icon } from "./icons";

/* ------------------------------------------------------------------ */
/* Metadados visuais                                                   */
/* ------------------------------------------------------------------ */

export const KIND_META: Record<InsightKind, { label: string; icon: string }> = {
  forca: { label: "Força", icon: "sprout" },
  atencao: { label: "Atenção", icon: "eye" },
  alerta: { label: "Alerta", icon: "alert" },
  descoberta: { label: "Descoberta", icon: "sparkles" },
};

const CONFIDENCE_META: Record<Confidence, { label: string; bars: number }> = {
  alta: { label: "Confiança alta", bars: 3 },
  media: { label: "Confiança média", bars: 2 },
  baixa: { label: "Confiança baixa", bars: 1 },
};

const EFFORT_LABEL: Record<Effort, string> = { baixo: "Esforço baixo", medio: "Esforço médio", alto: "Esforço alto" };

const SCENARIO_VERDICT_LABEL: Record<string, string> = { viavel: "Viável", apertado: "Apertado", arriscado: "Arriscado" };
const RISK_LABEL: Record<string, string> = { baixo: "Risco baixo", medio: "Risco médio", alto: "Risco alto" };

/* ------------------------------------------------------------------ */
/* Gating suave (CSS controla pelo estado .is-pro no .ws-view)         */
/* ------------------------------------------------------------------ */

function gateOverlay(title: string, text: string): string {
  return `
    <div class="gated-overlay">
      <div class="gate-card">
        <span class="gate-icon" aria-hidden="true">${icon("lock", 16)}</span>
        <strong>${escapeHtml(title)}</strong>
        <span>${escapeHtml(text)}</span>
        <button class="btn btn--primary btn--sm" type="button" data-action="open-pro">${icon("sparkles", 15)}<span>Quero o Pro</span></button>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Palco: legenda, métricas, painel, lista, peek                       */
/* ------------------------------------------------------------------ */

export function legendChipsHtml(report: AiReport, activeRoute: RouteId | null): string {
  return ROUTE_ORDER.map((id) => {
    const route = routeById(report, id);
    return `<button class="legend-chip legend-chip--${id}" type="button" data-action="select-route" data-route="${id}" aria-pressed="${activeRoute === id}" title="Ver ${ROUTE_LABEL[id]}">
      <span class="legend-dot" aria-hidden="true"></span>
      <span class="legend-name">${ROUTE_SHORT[id]}</span>
      <span class="legend-score">${Math.round(route.score)}</span>
    </button>`;
  }).join("");
}

export function metricsHtml(map: StoredMap): string {
  const { snapshot: s } = map.report;
  const shownInput = displayInput(map);
  const scenario = scenarioPresentation(s, shownInput);
  const cards: Array<{ icon: string; label: string; value: string; caption: string; tone: string }> = [
    {
      icon: s.monthlySurplus >= 0 ? "wallet" : "alert",
      label: "Sobra mensal",
      value: brl(s.monthlySurplus),
      caption: s.monthlySurplus >= 0 ? "livre por mês depois de custos e dívidas" : "o mês fecha no vermelho antes do cenário",
      tone: s.monthlySurplus >= 0 ? (s.savingsRate >= 0.1 ? "good" : "warn") : "bad",
    },
    {
      icon: "card",
      label: "Dívidas e parcelas",
      value: percent(s.debtShare),
      caption: "da renda comprometida por mês",
      tone: s.debtShare > 0.2 ? "bad" : s.debtShare > 0.1 ? "warn" : "good",
    },
    {
      icon: "percent",
      label: "Taxa de poupança",
      value: percent(s.savingsRate, 2),
      caption: "da renda vira sobra todo mês",
      tone: s.savingsRate >= 0.2 ? "good" : s.savingsRate >= 0.05 ? "warn" : "bad",
    },
    {
      icon: "vault",
      label: "Reserva",
      value: monthsLabel(s.reserveMonths),
      caption: "de custos essenciais cobertos hoje",
      tone: s.reserveMonths >= 3 ? "good" : s.reserveMonths >= 1 ? "warn" : "bad",
    },
    {
      icon: "chart",
      label: scenario.label,
      value: scenario.value,
      caption: scenario.caption,
      tone: scenario.tone,
    },
  ];
  return cards
    .map(
      (c) => `
      <article class="metric-card metric-card--${c.tone}">
        <header><span class="metric-icon" aria-hidden="true">${icon(c.icon, 16)}</span><span class="metric-label">${escapeHtml(c.label)}</span></header>
        <strong class="metric-value">${escapeHtml(c.value)}</strong>
        <p class="metric-caption">${escapeHtml(c.caption)}</p>
      </article>`,
    )
    .join("");
}

export function peekHtml(map: StoredMap, sel: TreeSelection | null): string {
  const route = routeById(map.report, sel?.routeId ?? "best");
  return `<span class="peek-dot peek-dot--${route.id}" aria-hidden="true"></span><span class="peek-label">${QUALITY_LABEL[route.quality]}</span><span class="peek-score">${Math.round(route.score)}/100</span><span class="peek-cta">Ver detalhes ${icon("chevron-right", 14)}</span>`;
}

export function panelHtml(map: StoredMap, sel: TreeSelection): string {
  const { report } = map;
  const route = routeById(report, sel.routeId);
  const deep = route.id !== "best";
  const gateAttr = deep ? ' data-gate="pro"' : "";
  const score = Math.round(clamp(route.score, 0, 100));
  const circ = 2 * Math.PI * 27;
  const activeStep = sel.kind === "step" && typeof sel.stepIndex === "number" ? sel.stepIndex : -1;
  const activeRisk = sel.kind === "risk" ? (sel.riskIndex ?? -1) : -1;
  const steps = route.steps.slice(0, 3);
  const actions = report.plan.slice(0, 3);

  return `
    <div class="panel-grab" data-panel-grab aria-hidden="true"><span class="panel-handle"></span></div>
    <header class="panel-head" data-panel-grab>
      <span class="qbadge qbadge--${route.id}">${icon(route.id === "best" ? "sprout" : route.id === "worst" ? "alert" : route.id === "balanced" ? "compare" : "compass", 14)}<span>${QUALITY_LABEL[route.quality]}</span></span>
      <button class="icon-btn panel-close" type="button" data-action="close-panel" aria-label="Fechar detalhes do caminho">${icon("close", 18)}</button>
    </header>
    <div class="panel-scroll" tabindex="-1">
      <div class="panel-hero">
        <div class="panel-hero-copy">
          <h2 class="panel-title">${escapeHtml(route.title)}</h2>
          <p class="panel-subtitle">${escapeHtml(route.subtitle)}</p>
        </div>
        <div class="score-ring score-ring--${route.id}" role="img" aria-label="Pontuação ${score} de 100">
          <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
            <circle class="ring-bg" cx="32" cy="32" r="27"></circle>
            <circle class="ring-val" cx="32" cy="32" r="27" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - score / 100)).toFixed(1)}"></circle>
          </svg>
          <span class="score-ring-num"><strong>${score}</strong><small>/100</small></span>
        </div>
      </div>
      <p class="panel-summary">${escapeHtml(route.summary)}</p>

      <section class="panel-block panel-block--outcome">
        <h3 class="panel-block-title">Resultado</h3>
        <p class="panel-outcome">${icon("flag", 16)}<strong>${escapeHtml(route.outcome)}</strong></p>
        <div class="gated gated--inline"${gateAttr}>
          <div class="gated-body"><p class="panel-outcome-detail">${escapeHtml(route.outcomeDetail)}</p></div>
          ${deep ? gateOverlay("Como este caminho chega lá", "O detalhamento do resultado faz parte do Pro.") : ""}
        </div>
      </section>

      <section class="panel-block">
        <h3 class="panel-block-title">Etapas do caminho <span>${steps.length} passos</span></h3>
        <ol class="panel-steps">
          ${steps
            .map(
              (s, i) => `
            <li>
              <button class="panel-step${activeStep === i ? " is-active" : ""}" type="button" data-action="select-step" data-route="${route.id}" data-step="${i}" aria-pressed="${activeStep === i}">
                <span class="panel-step-num">${i + 1}</span>
                <span class="panel-step-body">
                  <strong>${escapeHtml(s.title)}</strong>
                  <span class="panel-step-detail">${escapeHtml(s.detail)}</span>
                  <span class="panel-step-impact">${icon("bolt", 13)}<span>${escapeHtml(s.impact)}</span></span>
                </span>
              </button>
            </li>`,
            )
            .join("")}
        </ol>
        <p class="panel-step-hint">${icon("info", 13)}<span>Toque em uma etapa para destacá-la no mapa.</span></p>
      </section>

      <div class="panel-deep gated"${gateAttr}>
        <div class="gated-body">
          <section class="panel-block">
            <h3 class="panel-block-title">Riscos deste caminho</h3>
            <ul class="panel-risks">
              ${
                route.risks.length
                  ? route.risks.map((r, i) => `<li class="${activeRisk === i ? "is-active" : ""}">${icon("alert", 15)}<span>${escapeHtml(r)}</span></li>`).join("")
                  : `<li>${icon("info", 15)}<span>Nenhum risco relevante apontado pela IA para este caminho.</span></li>`
              }
            </ul>
          </section>
          <section class="panel-block">
            <h3 class="panel-block-title">Ações sugeridas <span>do plano de 30 dias</span></h3>
            <ul class="panel-actions">
              ${actions
                .map(
                  (p, i) => `<li><span class="panel-action-check" aria-hidden="true">${i + 1}</span><div><strong>${escapeHtml(p.title)}</strong><span>Semana ${p.week}</span></div></li>`,
                )
                .join("")}
            </ul>
          </section>
        </div>
        ${deep ? gateOverlay("Riscos e ações no Pro", "Entenda o que pode dar errado neste caminho e o que fazer a seguir.") : ""}
      </div>
    </div>
    <footer class="panel-foot">
      <div class="panel-quick" role="group" aria-label="Trocar de rota">
        ${ROUTE_ORDER.map((id) => {
          const r = routeById(report, id);
          return `<button class="panel-quick-btn panel-quick-btn--${id}${route.id === id ? " is-active" : ""}" type="button" data-action="select-route" data-route="${id}" aria-pressed="${route.id === id}" title="${ROUTE_LABEL[id]} (${Math.round(r.score)}/100)"><span class="legend-dot"></span><span>${ROUTE_SHORT[id]}</span></button>`;
        }).join("")}
      </div>
      <div class="panel-jump">
        <button class="btn btn--sm panel-jump-btn panel-jump-btn--best${route.id === "best" ? " is-current" : ""}" type="button" data-action="jump-route" data-route="best">${icon("sprout", 15)}<span>Ver melhor caminho</span></button>
        <button class="btn btn--sm panel-jump-btn panel-jump-btn--worst${route.id === "worst" ? " is-current" : ""}" type="button" data-action="jump-route" data-route="worst">${icon("alert", 15)}<span>Ver pior caminho</span></button>
      </div>
      <button class="panel-compare-link" type="button" data-action="scroll-compare">${icon("compare", 14)}<span>Comparar melhor x pior lado a lado</span></button>
    </footer>
  `;
}

export function listViewHtml(map: StoredMap): string {
  const { report } = map;
  return ROUTE_ORDER.map((id) => {
    const route = routeById(report, id);
    const deep = route.id !== "best";
    return `
      <article class="list-route list-route--${route.id}">
        <header class="list-route-head">
          <span class="qbadge qbadge--${route.id}">${icon(route.id === "best" ? "sprout" : route.id === "worst" ? "alert" : route.id === "balanced" ? "compare" : "compass", 14)}<span>${QUALITY_LABEL[route.quality]}</span></span>
          <span class="list-route-score"><strong>${Math.round(route.score)}</strong>/100</span>
        </header>
        <h3>${escapeHtml(route.title)}</h3>
        <p class="list-route-sub">${escapeHtml(route.subtitle)}</p>
        <p class="list-route-summary">${escapeHtml(route.summary)}</p>
        <p class="list-route-outcome">${icon("flag", 15)}<strong>${escapeHtml(route.outcome)}</strong></p>
        <ol class="list-steps">
          ${route.steps
            .map(
              (s, i) => `<li><span class="list-step-num">${i + 1}</span><div><strong>${escapeHtml(s.title)}</strong><p>${escapeHtml(s.detail)}</p><span class="list-impact">${escapeHtml(s.impact)}</span></div></li>`,
            )
            .join("")}
        </ol>
        <div class="list-deep gated"${deep ? ' data-gate="pro"' : ""}>
          <div class="gated-body">
            <p class="list-outcome-detail">${escapeHtml(route.outcomeDetail)}</p>
            <h4>Riscos</h4>
            <ul class="list-risks">${route.risks.map((r) => `<li>${icon("alert", 14)}<span>${escapeHtml(r)}</span></li>`).join("")}</ul>
          </div>
          ${deep ? gateOverlay("Aprofundamento no Pro", "Riscos e detalhes deste caminho estão liberados no modo Pro.") : ""}
        </div>
        <button class="btn btn--outline btn--sm list-graph-btn" type="button" data-action="show-in-graph" data-route="${route.id}">${icon("radar", 15)}<span>Ver este caminho no grafo</span></button>
      </article>`;
  }).join("");
}

/* ------------------------------------------------------------------ */
/* Seções abaixo do palco                                              */
/* ------------------------------------------------------------------ */

export function insightsHtml(report: AiReport): string {
  return report.insights
    .map((ins) => {
      const meta = KIND_META[ins.kind] ?? KIND_META.descoberta;
      return `
        <article class="insight-card insight-card--${ins.kind}">
          <header class="insight-card-head">
            <span class="kind-badge kind-badge--${ins.kind}">${icon(meta.icon, 14)}<span>${meta.label}</span></span>
            ${ins.metric ? `<span class="insight-metric" title="${escapeHtml(ins.metric)}">${escapeHtml(ins.metric)}</span>` : ""}
          </header>
          <h3>${escapeHtml(ins.title)}</h3>
          <p>${escapeHtml(ins.detail)}</p>
        </article>`;
    })
    .join("");
}

export function causesHtml(report: AiReport): string {
  return report.causes
    .map((c, i) => {
      const meta = CONFIDENCE_META[c.confidence] ?? CONFIDENCE_META.media;
      return `
        <article class="cause-card">
          <header class="cause-head">
            <span class="cause-index">Hipótese ${String(i + 1).padStart(2, "0")}</span>
            <span class="confidence confidence--${c.confidence}" aria-label="${meta.label}">
              <span class="confidence-bars" aria-hidden="true">${[1, 2, 3].map((k) => `<i class="${k <= meta.bars ? "on" : ""}"></i>`).join("")}</span>
              <span>${meta.label}</span>
            </span>
          </header>
          <h3>${escapeHtml(c.title)}</h3>
          <p>${escapeHtml(c.evidence)}</p>
        </article>`;
    })
    .join("");
}

export function scenarioHtml(map: StoredMap): string {
  const { report } = map;
  const input = displayInput(map);
  const sc = report.scenario;
  const delay = Math.max(0, Math.round(sc.delayMonths));
  const verdictLabel = SCENARIO_VERDICT_LABEL[sc.verdict] ?? sc.verdict;
  const riskLabel = RISK_LABEL[sc.riskLevel] ?? sc.riskLevel;
  return `
    <div class="scenario-context">
      <span class="scenario-chip">${icon("card", 15)}<strong>${escapeHtml(input.scenarioTitle)}</strong></span>
      <span class="scenario-context-text">${escapeHtml(scenarioLine(input))}</span>
    </div>
    <article class="scenario-card scenario-card--${sc.verdict}">
      <div class="scenario-main">
        <div class="scenario-pills">
          <span class="status-pill status-pill--${sc.verdict}">${icon(sc.verdict === "viavel" ? "check-circle" : sc.verdict === "apertado" ? "eye" : "alert", 15)}<span>Cenário ${verdictLabel.toLowerCase()}</span></span>
          <span class="status-pill status-pill--risk-${sc.riskLevel}">${icon("radar", 15)}<span>${riskLabel}</span></span>
        </div>
        <h3 class="scenario-headline">${escapeHtml(sc.headline)}</h3>
        <p class="scenario-summary">${escapeHtml(sc.summary)}</p>
      </div>
      <div class="scenario-tiles">
        <div class="scenario-tile">
          <span class="scenario-tile-icon">${icon("wallet", 18)}</span>
          <h4>Impacto imediato</h4>
          <p>${escapeHtml(sc.immediateImpact)}</p>
        </div>
        <div class="scenario-tile">
          <span class="scenario-tile-icon">${icon("target", 18)}</span>
          <h4>Impacto no objetivo</h4>
          <p>${escapeHtml(sc.goalImpact)}</p>
        </div>
        <div class="scenario-tile scenario-tile--delay">
          <span class="scenario-tile-icon">${icon("clock", 18)}</span>
          <h4>Atraso estimado</h4>
          <strong class="scenario-delay">${escapeHtml(delay === 0 ? "Sem atraso" : delayLabel(delay))}</strong>
          <p>${delay === 0 ? "O objetivo segue dentro do prazo planejado." : "além do prazo original, mantendo o ritmo atual."}</p>
        </div>
      </div>
      <div class="scenario-alternative">
        <span class="scenario-alt-icon" aria-hidden="true">${icon("bulb", 20)}</span>
        <div>
          <h4>Alternativa sugerida pela IA</h4>
          <p>${escapeHtml(sc.alternative)}</p>
        </div>
      </div>
    </article>`;
}

export function comparisonHtml(report: AiReport): string {
  const best = routeById(report, "best");
  const worst = routeById(report, "worst");
  const card = (route: typeof best, tone: "best" | "worst"): string => {
    const isBest = tone === "best";
    return `
      <article class="cmp-card cmp-card--${tone}">
        <header class="cmp-card-head">
          <span class="qbadge qbadge--${tone}">${icon(isBest ? "sprout" : "alert", 15)}<span>${isBest ? "Melhor caminho" : "Pior caminho"}</span></span>
          <span class="cmp-score">${Math.round(route.score)}<small>/100</small></span>
        </header>
        <h3>${escapeHtml(route.title)}</h3>
        <p class="cmp-sub">${escapeHtml(route.subtitle)}</p>
        <div class="cmp-body">
          <div class="cmp-col">
            <h4>O que exige</h4>
            <ul class="cmp-steps">
              ${route.steps
                .slice(0, 3)
                .map((s, i) => `<li><span>${i + 1}</span><div><strong>${escapeHtml(s.title)}</strong><small>${escapeHtml(s.impact)}</small></div></li>`)
                .join("")}
            </ul>
          </div>
          <div class="cmp-col cmp-col--deliver">
            <h4>${isBest ? "O que entrega" : "O que cobra"}</h4>
            <p class="cmp-outcome">${icon(isBest ? "flag" : "clock", 16)}<strong>${escapeHtml(route.outcome)}</strong></p>
            <p class="cmp-text">${escapeHtml(isBest ? report.comparison.best : report.comparison.worst)}</p>
          </div>
        </div>
      </article>`;
  };
  return `
    <div class="cmp-grid">
      ${card(best, "best")}
      <div class="cmp-vs" aria-hidden="true"><span>vs</span></div>
      ${card(worst, "worst")}
    </div>
    <blockquote class="cmp-bottom">
      <span class="cmp-bottom-icon" aria-hidden="true">${icon("bulb", 20)}</span>
      <p><strong>Em uma frase:</strong> ${escapeHtml(report.comparison.bottomLine)}</p>
    </blockquote>
    <div class="cmp-all gated" data-gate="pro">
      <div class="gated-body">
        <div class="cmp-table-wrap">
          <table class="cmp-table">
            <caption>Comparação detalhada das quatro rotas</caption>
            <thead><tr><th scope="col">Rota</th><th scope="col">Nota</th><th scope="col">Resultado</th><th scope="col">Resumo</th></tr></thead>
            <tbody>
              ${ROUTE_ORDER.map((id) => {
                const r = routeById(report, id);
                return `<tr><th scope="row"><span class="qbadge qbadge--${r.id}"><span>${QUALITY_LABEL[r.quality]}</span></span><strong>${escapeHtml(r.title)}</strong></th><td class="cmp-table-score">${Math.round(r.score)}</td><td>${escapeHtml(r.outcome)}</td><td>${escapeHtml(shorten(r.summary, 150))}</td></tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
      ${gateOverlay("Compare as 4 rotas lado a lado", "Notas, resultados e resumos de todos os caminhos em uma tabela só.")}
    </div>`;
}

export function planHtml(map: StoredMap, isPro: boolean): string {
  const plan = map.report.plan;
  const total = totalTasks(map.report);
  const done = plan.reduce((acc, _p, i) => acc + (map.planDone[`p${i}`] ? 1 : 0), 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  let lastWeek = 0;
  let restBody = "";
  let restOpen = false;
  const openParts: string[] = [];
  const closeRest = (): void => {
    if (!restOpen) return;
    restBody += `</div>${gateOverlay("Seu plano completo está no Pro", "Mais tarefas para as 4 semanas, com progresso salvo e comemoração ao concluir.")}</div>`;
    restOpen = false;
    openParts.push(restBody);
    restBody = "";
  };
  const taskHtml = (p: AiReport["plan"][number], idx: number, locked: boolean): string => {
    const key = `p${idx}`;
    const checked = Boolean(map.planDone[key]);
    return `
      <label class="plan-task${checked ? " is-done" : ""}${locked ? " is-locked" : ""}">
        <input type="checkbox" data-plan-key="${key}" ${checked ? "checked" : ""} ${locked ? "disabled" : ""} />
        <span class="plan-check" aria-hidden="true">${icon("check", 14)}</span>
        <span class="plan-task-body">
          <strong>${escapeHtml(p.title)}</strong>
          <span>${escapeHtml(p.detail)}</span>
        </span>
        <span class="effort-chip effort-chip--${p.effort}">${EFFORT_LABEL[p.effort] ?? p.effort}</span>
      </label>`;
  };
  plan.forEach((p, idx) => {
    const locked = idx >= 2 && !isPro;
    if (idx === 2) {
      restOpen = true;
      restBody += `<div class="plan-rest gated" data-gate="pro"><div class="gated-body">`;
    }
    if (p.week !== lastWeek) {
      const weekHtml = `<div class="plan-week-head"><span class="plan-week-badge">Semana ${p.week}</span><span class="plan-week-line" aria-hidden="true"></span></div>`;
      if (restOpen) restBody += weekHtml;
      else openParts.push(weekHtml);
      lastWeek = p.week;
    }
    if (restOpen) restBody += taskHtml(p, idx, locked);
    else openParts.push(taskHtml(p, idx, locked));
  });
  if (restOpen) closeRest();
  // closeRest coloca o bloco fechado no fim de openParts (ordem correta: tarefas abertas vieram antes).
  const tasksHtml = openParts.join("");

  const allDone = total > 0 && done === total && isPro;
  return `
    <div class="plan-progress-card${allDone ? " is-complete" : ""}" id="plan-progress-card">
      <div class="plan-progress-top">
        <div>
          <span class="eyebrow">Seu progresso</span>
          <strong id="plan-progress-label">${done} de ${total} ${pluralize(total, "tarefa concluída", "tarefas concluídas")}</strong>
        </div>
        <span class="plan-progress-pct" id="plan-progress-pct">${pct}%</span>
      </div>
      <div class="plan-progress-track" id="plan-progress-bar" role="progressbar" aria-label="Progresso do plano de 30 dias" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}">
        <span id="plan-progress-fill" style="width:${pct}%"></span>
      </div>
      <div class="plan-celebrate" id="plan-celebrate" ${allDone ? "" : "hidden"}>
        <span class="celebrate-confetti" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="confetti confetti--${i + 1}"></i>`).join("")}</span>
        <span class="celebrate-icon" aria-hidden="true">${icon("check-circle", 22)}</span>
        <div><strong>Plano de 30 dias concluído!</strong><span>Você transformou o mapa em ação. Agora é manter o ritmo e reavaliar o radar quando quiser.</span></div>
      </div>
      ${!isPro ? `<p class="plan-progress-note">${icon("lock", 13)}<span>As 2 primeiras tarefas estão liberadas no Grátis. O restante do plano está no Pro — ou na demonstração Pro.</span></p>` : ""}
    </div>
    <div class="plan-weeks">${tasksHtml}</div>
  `;
}

export function followUpHtml(report: AiReport): string {
  return `
    <div class="followup-card">
      <span class="followup-mark" aria-hidden="true">${icon("sparkles", 22)}</span>
      <div class="followup-body">
        <p class="eyebrow">Pergunta que pode afinar seu radar</p>
        <blockquote class="followup-quote">“${escapeHtml(report.followUpQuestion)}”</blockquote>
        <p class="followup-text">Responder isso no próximo raio-x ajuda a IA a trocar hipóteses por dados e deixar o mapa ainda mais preciso.</p>
      </div>
      <div class="followup-actions">
        <button class="btn btn--primary" type="button" data-action="reassess">${icon("refresh", 17)}<span>Refazer raio-x com estes dados</span></button>
        <button class="btn btn--ghost" type="button" data-action="new-test">${icon("plus", 16)}<span>Começar um novo teste</span></button>
      </div>
    </div>`;
}

export function proSectionHtml(isPro: boolean): string {
  const freeFeatures = [
    "Mapa visual completo com as 4 rotas",
    "Diagnóstico principal: insights, causas e veredito",
    "Veredito do cenário e comparação melhor x pior",
    "Resumo de todas as rotas no painel",
    "As 2 primeiras tarefas do plano de 30 dias",
  ];
  const proFeatures = [
    "Até 10 mapas por mês (uso justo)",
    "Aprofundamento de todas as rotas: riscos, resultado e ações",
    "Plano de 30 dias completo, com progresso salvo",
    "Comparação detalhada das 4 rotas lado a lado",
    "Exportar / imprimir e copiar resumo",
    "Histórico de mapas para acompanhar sua evolução",
  ];
  return `
    <div class="pro-panel${isPro ? " is-active" : ""}">
      <div class="pro-panel-head">
        <p class="eyebrow eyebrow--light">Money Radar Pro</p>
        <h2 class="section-title section-title--light" id="pro-title">Seu mapa está completo. <em>O Pro aprofunda e acompanha.</em></h2>
        <p class="section-lead section-lead--light">Você já tem o essencial para decidir. O Pro existe para quem quer comparar cada caminho a fundo e transformar a leitura em rotina.</p>
      </div>
      <div class="pro-panel-grid">
        <div class="pro-col pro-col--free">
          <h3>${icon("check-circle", 18)}<span>No Grátis você já tem</span></h3>
          <ul>${freeFeatures.map((f) => `<li>${icon("check", 16)}<span>${escapeHtml(f)}</span></li>`).join("")}</ul>
        </div>
        <div class="pro-col pro-col--pro">
          <div class="pro-col-head">
            <h3>${icon("sparkles", 18)}<span>Pro</span></h3>
            <span class="pro-price">R$ 19,90<small>/mês</small></span>
          </div>
          <ul>${proFeatures.map((f) => `<li>${icon("check", 16)}<span>${escapeHtml(f)}</span></li>`).join("")}</ul>
          ${
            isPro
              ? `<div class="pro-active-flag">${icon("unlock", 17)}<div><strong>Modo Pro de demonstração ativo</strong><span>Tudo liberado neste navegador. Nenhuma cobrança foi feita.</span></div></div>
                 <button class="btn btn--light btn--lg btn--block" type="button" data-action="open-pro">${icon("sparkles", 18)}<span>Gerenciar modo Pro</span></button>`
              : `<button class="btn btn--light btn--lg btn--block" type="button" data-action="open-pro">${icon("sparkles", 18)}<span>Quero o Pro</span></button>
                 <p class="pro-panel-note">Nesta versão não há cobrança real: você registra seu interesse (opcional) ou ativa a demonstração Pro local e explora tudo sem pagar.</p>`
          }
        </div>
      </div>
    </div>`;
}

const DEMO_NOTICE_CLEAN =
  "Este é um mapa de exemplo gerado pela IA; os números que você preencheu não foram usados nesta análise.";

/** Remove o prefixo "Modo demonstração:" para o selo e o texto não ficarem duplicados. */
export function cleanDemoNotice(notice?: string): string {
  const raw = (notice || "").trim();
  const stripped = raw.replace(/^modo\s+demonstra[çc][ãa]o\s*[:\-–—]\s*/i, "").trim();
  const text = stripped || DEMO_NOTICE_CLEAN;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function demoNoticeText(map: StoredMap): string {
  const text = cleanDemoNotice(map.meta.notice);
  if (map.meta.fallback) {
    return `<strong>Não conseguimos falar com o radar agora.</strong> ${escapeHtml(text)}`;
  }
  return `<strong>Modo demonstração.</strong> ${escapeHtml(text)}`;
}

export function scenarioModeText(mode: string, installments: number): string {
  if (mode === "parcelado") return `${installments > 1 ? `${installments}x ` : ""}${scenarioModeLabel(mode)}`;
  return scenarioModeLabel(mode);
}
