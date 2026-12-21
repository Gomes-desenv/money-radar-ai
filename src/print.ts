import type { StoredMap } from "./types";
import { QUALITY_LABEL, ROUTE_ORDER } from "./types";
import { displayInput, routeById, scenarioLine, scenarioPresentation } from "./report";
import { brl, escapeHtml, formatDateLong, monthsLabel, percent } from "./format";
import { logoMark, icon } from "./icons";

/** Relatório limpo para impressão/PDF (window.print). */
export function buildPrintReportHtml(map: StoredMap): string {
  const { report, meta } = map;
  const input = displayInput(map);
  const sc = scenarioPresentation(report.snapshot, input);
  const best = routeById(report, "best");
  const worst = routeById(report, "worst");
  const s = report.snapshot;
  const doneCount = report.plan.filter((_p, i) => map.planDone[`p${i}`]).length;

  return `
    <div class="pr-page">
      <header class="pr-header">
        <div class="pr-brand">${logoMark(34)}<div><strong>Money Radar AI</strong><span>Mapa financeiro · relatório resumido</span></div></div>
        <div class="pr-meta">
          <span>Gerado em ${escapeHtml(formatDateLong(map.createdAt))}</span>
          <span>${meta.mode === "live" ? "Análise com IA ao vivo" : "Modo demonstração — mapa de exemplo"}</span>
        </div>
      </header>

      <section class="pr-goal">
        <p class="pr-kicker">Objetivo</p>
        <h1>${escapeHtml(report.goal.centerLabel)}</h1>
        <div class="pr-goal-meta">
          <span>Meta: <strong>${escapeHtml(report.goal.amountLabel)}</strong></span>
          <span>Prazo: <strong>${escapeHtml(report.goal.deadlineLabel)}</strong></span>
          <span>Radar: <strong>${report.verdict.radarScore}/100</strong></span>
        </div>
      </section>

      ${
        meta.mode === "demo"
          ? `<p class="pr-demo">${escapeHtml(meta.notice || "Modo demonstração: este é um mapa de exemplo; os números preenchidos não foram usados nesta análise.")}</p>`
          : ""
      }

      <section class="pr-section">
        <h2>Veredito</h2>
        <h3>${escapeHtml(report.verdict.headline)}</h3>
        <p>${escapeHtml(report.verdict.summary)}</p>
      </section>

      <section class="pr-section">
        <h2>Leitura rápida</h2>
        <table class="pr-table pr-table--metrics">
          <tbody>
            <tr><th>Renda líquida mensal</th><td>${brl(s.income)}</td><th>Sobra mensal</th><td>${brl(s.monthlySurplus)}</td></tr>
            <tr><th>Custos fixos</th><td>${brl(s.fixedCosts)}</td><th>Gastos do dia a dia</th><td>${brl(s.variableSpending)}</td></tr>
            <tr><th>Dívidas e parcelas</th><td>${brl(s.debtPayments)} (${percent(s.debtShare)})</td><th>Taxa de poupança</th><td>${percent(s.savingsRate, 2)}</td></tr>
            <tr><th>Reserva guardada</th><td>${brl(s.reserve)}</td><th>Reserva em meses</th><td>${monthsLabel(s.reserveMonths)}</td></tr>
            <tr><th>${escapeHtml(sc.label)}</th><td>${escapeHtml(sc.value)}</td><th>Como fica o mês</th><td>${escapeHtml(sc.caption)}</td></tr>
          </tbody>
        </table>
      </section>

      <section class="pr-section">
        <h2>O que a IA viu em você</h2>
        <ul class="pr-insights">
          ${report.insights
            .map(
              (ins) => `<li><strong>${escapeHtml(ins.title)}</strong>${ins.metric ? ` <span>(${escapeHtml(ins.metric)})</span>` : ""}<p>${escapeHtml(ins.detail)}</p></li>`,
            )
            .join("")}
        </ul>
      </section>

      ${
        report.causes.length
          ? `<section class="pr-section">
              <h2>Causas prováveis <small>(hipóteses, não diagnósticos)</small></h2>
              <ul class="pr-causes">
                ${report.causes
                  .map((c) => `<li><strong>${escapeHtml(c.title)}</strong> — confiança ${escapeHtml(c.confidence)}<p>${escapeHtml(c.evidence)}</p></li>`)
                  .join("")}
              </ul>
            </section>`
          : ""
      }

      <section class="pr-section">
        <h2>E se você gastar assim?</h2>
        <p class="pr-scenario-line"><strong>${escapeHtml(input.scenarioTitle)}</strong> · ${escapeHtml(scenarioLine(input))}</p>
        <h3>${escapeHtml(report.scenario.headline)}</h3>
        <p>${escapeHtml(report.scenario.summary)}</p>
        <ul class="pr-scenario-facts">
          <li><strong>Veredito:</strong> ${escapeHtml(report.scenario.verdict)} · risco ${escapeHtml(report.scenario.riskLevel)}</li>
          <li><strong>Impacto imediato:</strong> ${escapeHtml(report.scenario.immediateImpact)}</li>
          <li><strong>Impacto no objetivo:</strong> ${escapeHtml(report.scenario.goalImpact)}</li>
          <li><strong>Atraso estimado:</strong> ${report.scenario.delayMonths > 0 ? `+${report.scenario.delayMonths} meses` : "sem atraso"}</li>
          <li><strong>Alternativa sugerida:</strong> ${escapeHtml(report.scenario.alternative)}</li>
        </ul>
      </section>

      <section class="pr-section">
        <h2>Melhor x pior caminho</h2>
        <div class="pr-compare">
          <div class="pr-compare-col pr-compare-col--best">
            <h3>Melhor caminho — ${escapeHtml(best.title)} (${Math.round(best.score)}/100)</h3>
            <p><strong>Resultado:</strong> ${escapeHtml(best.outcome)}</p>
            <p>${escapeHtml(report.comparison.best)}</p>
          </div>
          <div class="pr-compare-col pr-compare-col--worst">
            <h3>Pior caminho — ${escapeHtml(worst.title)} (${Math.round(worst.score)}/100)</h3>
            <p><strong>Resultado:</strong> ${escapeHtml(worst.outcome)}</p>
            <p>${escapeHtml(report.comparison.worst)}</p>
          </div>
        </div>
        <p class="pr-bottomline"><strong>Em uma frase:</strong> ${escapeHtml(report.comparison.bottomLine)}</p>
      </section>

      <section class="pr-section pr-section--pagebreak">
        <h2>As quatro rotas em detalhe</h2>
        ${ROUTE_ORDER.map((id) => {
          const r = routeById(report, id);
          return `
            <article class="pr-route">
              <header>
                <h3>${escapeHtml(QUALITY_LABEL[r.quality])}: ${escapeHtml(r.title)} <span>${Math.round(r.score)}/100</span></h3>
                <p class="pr-route-sub">${escapeHtml(r.subtitle)}</p>
              </header>
              <p>${escapeHtml(r.summary)}</p>
              <p><strong>Resultado:</strong> ${escapeHtml(r.outcome)} ${escapeHtml(r.outcomeDetail)}</p>
              <ol class="pr-steps">
                ${r.steps.map((st) => `<li><strong>${escapeHtml(st.title)}</strong> — ${escapeHtml(st.detail)} <em>(${escapeHtml(st.impact)})</em></li>`).join("")}
              </ol>
              ${r.risks.length ? `<p class="pr-risks"><strong>Riscos:</strong> ${r.risks.map((x) => escapeHtml(x)).join(" · ")}</p>` : ""}
            </article>`;
        }).join("")}
      </section>

      <section class="pr-section">
        <h2>Plano de 30 dias — ${doneCount} de ${report.plan.length} tarefas concluídas</h2>
        <ol class="pr-plan">
          ${report.plan
            .map((p, i) => {
              const done = Boolean(map.planDone[`p${i}`]);
              return `<li><span class="pr-plan-week">Semana ${p.week}</span><span class="pr-plan-box">${done ? "✓" : " "}</span><div><strong>${escapeHtml(p.title)}</strong> — ${escapeHtml(p.detail)} <em>(esforço ${escapeHtml(p.effort)})</em></div></li>`;
            })
            .join("")}
        </ol>
      </section>

      <section class="pr-section">
        <h2>Próxima pergunta para afinar o radar</h2>
        <p class="pr-question">“${escapeHtml(report.followUpQuestion)}”</p>
      </section>

      <footer class="pr-footer">
        <p>${escapeHtml(report.disclaimer)}</p>
        <p>${icon("shield", 13)} Money Radar AI · Educação e organização financeira. Não é recomendação de investimento. Nenhuma cobrança real foi feita nesta versão.</p>
      </footer>
    </div>
  `;
}
