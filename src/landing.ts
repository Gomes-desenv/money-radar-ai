import type { AppContext, ViewHandle } from "./context";
import type { InsightKind, RouteId } from "./types";
import { ROUTE_ORDER, ROUTE_SHORT, QUALITY_LABEL } from "./types";
import { FALLBACK_REPORT, EXAMPLE_INPUT } from "./sample";
import { routeById } from "./report";
import { brl, escapeHtml, monthsLabel, percent, shorten } from "./format";
import { brandHtml, icon } from "./icons";
import { RadarTree } from "./radar-tree";
import * as store from "./store";
import { openProModal } from "./pro";
import { prefersReducedMotion, showToast } from "./ui";

const R = FALLBACK_REPORT;

const KIND_META: Record<InsightKind, { label: string; icon: string }> = {
  forca: { label: "Força", icon: "sprout" },
  atencao: { label: "Atenção", icon: "eye" },
  alerta: { label: "Alerta", icon: "alert" },
  descoberta: { label: "Descoberta", icon: "sparkles" },
};

function insightCards(): string {
  return R.insights
    .map((ins) => {
      const meta = KIND_META[ins.kind];
      return `
        <article class="insight-demo insight-demo--${ins.kind}">
          <header class="insight-demo-head">
            <span class="kind-badge kind-badge--${ins.kind}">${icon(meta.icon, 14)}<span>${meta.label}</span></span>
            <span class="insight-metric">${escapeHtml(ins.metric)}</span>
          </header>
          <h4>${escapeHtml(ins.title)}</h4>
          <p>${escapeHtml(ins.detail)}</p>
        </article>`;
    })
    .join("");
}

function causesDemo(): string {
  const labels: Record<string, string> = { alta: "Confiança alta", media: "Confiança média", baixa: "Confiança baixa" };
  const bars: Record<string, number> = { alta: 3, media: 2, baixa: 1 };
  return R.causes
    .map((c, i) => {
      const n = bars[c.confidence] ?? 2;
      return `
        <li class="cause-demo">
          <span class="cause-index">Hipótese ${String(i + 1).padStart(2, "0")}</span>
          <div class="cause-demo-body">
            <h4>${escapeHtml(c.title)}</h4>
            <p>${escapeHtml(c.evidence)}</p>
            <span class="confidence" aria-label="${labels[c.confidence] ?? "Confiança média"}">
              <span class="confidence-bars" aria-hidden="true">${[1, 2, 3].map((k) => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span>
              <span>${labels[c.confidence] ?? "Confiança média"}</span>
            </span>
          </div>
        </li>`;
    })
    .join("");
}

function legendChips(): string {
  return ROUTE_ORDER.map((id) => {
    const route = routeById(R, id);
    return `<button class="legend-chip legend-chip--${id}" type="button" data-preview-route="${id}" aria-pressed="${id === "best"}">
      <span class="legend-dot" aria-hidden="true"></span>
      <span class="legend-name">${ROUTE_SHORT[id]}</span>
      <span class="legend-score">${Math.round(route.score)}</span>
    </button>`;
  }).join("");
}

function planWeekCount(): string {
  return `${R.plan.length} tarefas em 4 semanas`;
}

function landingHtml(): string {
  const hasMaps = store.listMaps().length > 0;
  const goal = R.goal.centerLabel;
  const best = routeById(R, "best");
  const worst = routeById(R, "worst");
  const snap = R.snapshot;
  const year = new Date().getFullYear();

  const metricTiles = [
    { label: "Sobra mensal", value: brl(snap.monthlySurplus), tone: snap.monthlySurplus >= 0 ? "good" : "bad", icon: "wallet" },
    { label: "Dívidas", value: percent(snap.debtShare), sub: "da renda", tone: "warn", icon: "card" },
    { label: "Poupança", value: percent(snap.savingsRate, 2), sub: "da renda", tone: "warn", icon: "percent" },
    { label: "Reserva", value: monthsLabel(snap.reserveMonths), sub: "de custos", tone: "bad", icon: "vault" },
    { label: "Cenário", value: `${brl(snap.scenarioMonthlyCost)}/mês`, sub: "celular em 10x", tone: "bad", icon: "chart" },
  ];

  return `
  <div class="landing">
    <a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
    <header class="site-header" id="site-header">
      <div class="container header-inner">
        ${brandHtml({ href: "#/", className: "brand--header" })}
        <nav class="site-nav" aria-label="Navegação principal">
          <a href="#como-funciona">Como funciona</a>
          <a href="#o-que-a-ia-ve">O que a IA vê</a>
          <a href="#privacidade">Privacidade</a>
          <a href="#planos">Planos</a>
          <a href="#duvidas">Dúvidas</a>
        </nav>
        <div class="header-actions">
          ${hasMaps ? `<button class="btn btn--ghost header-enter" type="button" data-action="enter">${icon("user", 17)}<span>Entrar</span></button>` : ""}
          <a class="btn btn--primary header-cta" href="#/raio-x" data-action="start"><span>Criar meu mapa grátis</span>${icon("arrow-right", 17)}</a>
          <button class="nav-toggle" type="button" data-action="menu-toggle" aria-expanded="false" aria-controls="mobile-menu" aria-label="Abrir menu de navegação">${icon("menu", 22)}</button>
        </div>
      </div>
      <div class="mobile-menu" id="mobile-menu" hidden>
        <nav aria-label="Navegação no celular">
          <a href="#como-funciona">Como funciona</a>
          <a href="#o-que-a-ia-ve">O que a IA vê</a>
          <a href="#privacidade">Privacidade</a>
          <a href="#planos">Planos</a>
          <a href="#duvidas">Dúvidas</a>
        </nav>
        <div class="mobile-menu-actions">
          <a class="btn btn--primary btn--lg btn--block" href="#/raio-x">Criar meu mapa grátis ${icon("arrow-right", 18)}</a>
          <button class="btn btn--outline btn--block" type="button" data-action="example">${icon("play", 16)}<span>Ver mapa de exemplo</span></button>
          ${hasMaps ? `<button class="btn btn--ghost btn--block" type="button" data-action="enter">${icon("user", 17)}<span>Entrar no meu último mapa</span></button>` : ""}
        </div>
      </div>
    </header>

    <main id="conteudo">
      <!-- ============================== HERO ============================== -->
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-backdrop" aria-hidden="true">
          <span class="hero-orb hero-orb--teal"></span>
          <span class="hero-orb hero-orb--amber"></span>
          <span class="hero-orb hero-orb--coral"></span>
        </div>
        <div class="container hero-grid">
          <div class="hero-copy">
            <p class="eyebrow hero-eyebrow" data-reveal><span class="pulse-dot" aria-hidden="true"></span>Guia financeiro com IA · raio-x em 90 segundos</p>
            <h1 class="hero-title" id="hero-title" data-reveal>Descubra o que acontece <em>se você gastar assim.</em></h1>
            <p class="hero-lead" data-reveal>O Money Radar AI lê seus números, mostra por que o dinheiro não sobra e desenha os caminhos possíveis até o seu objetivo — do melhor ao pior. <strong>Sem julgamento e sem planilha.</strong></p>
            <div class="hero-actions" data-reveal>
              <a class="btn btn--primary btn--lg" href="#/raio-x"><span>Criar meu mapa grátis</span>${icon("arrow-right", 19)}</a>
              <button class="btn btn--outline btn--lg" type="button" data-action="example">${icon("play", 16)}<span>Ver mapa de exemplo</span></button>
            </div>
            <ul class="hero-trust" aria-label="Sem riscos" data-reveal>
              <li>${icon("check", 15)}<span>Sem cadastro</span></li>
              <li>${icon("check", 15)}<span>Sem CPF ou senha de banco</span></li>
              <li>${icon("check", 15)}<span>Grátis para começar</span></li>
            </ul>
          </div>

          <div class="hero-visual" data-reveal>
            <div class="hero-radar-card">
              <div class="radar-card-top">
                <span class="chip chip--demo"><span class="chip-dot" aria-hidden="true"></span>Mapa de exemplo · interativo</span>
                <span class="radar-card-meta">${icon("radar", 14)}<span>seu objetivo no centro</span></span>
              </div>
              <div class="hero-canvas-wrap">
                <canvas id="hero-radar" class="radar-canvas" tabindex="0" role="application" aria-roledescription="mapa interativo de caminhos" aria-label="Prévia do mapa de exemplo. Objetivo no centro: ${escapeHtml(goal)}. Use as setas para navegar entre rotas e etapas, Enter para selecionar. Os mesmos caminhos estão nos botões de legenda logo abaixo."></canvas>
              </div>
              <div class="hero-legend" role="group" aria-label="Caminhos do mapa de exemplo">
                ${legendChips()}
              </div>
              <div class="hero-readout" id="hero-readout" aria-live="polite"></div>
            </div>
            <div class="hero-float hero-float--insight" aria-hidden="true">
              <span class="hero-float-label">${icon("sparkles", 13)} O que a IA vê</span>
              <strong>${escapeHtml(R.insights[2]?.title ?? "Baixa taxa de poupança")}</strong>
              <span class="hero-float-value">${escapeHtml(R.insights[2]?.metric ?? "4,05%")}</span>
            </div>
            <div class="hero-float hero-float--metric" aria-hidden="true">
              <span class="hero-float-label">${icon("wallet", 13)} Sobra mensal · exemplo</span>
              <strong>${escapeHtml(brl(snap.monthlySurplus))}</strong>
              <span class="hero-float-sub">com o celular em 10x: ${escapeHtml(brl((snap.postScenarioMonthlySurplus ?? snap.monthlySurplus - snap.scenarioMonthlyCost)))}</span>
            </div>
          </div>
        </div>
        <div class="container">
          <ul class="hero-pillars" data-reveal>
            <li>${icon("compass", 18)}<span><strong>Linguagem simples</strong> sem termos de banco</span></li>
            <li>${icon("heart", 18)}<span><strong>Sem julgamento</strong> números não definem você</span></li>
            <li>${icon("shield", 18)}<span><strong>Privacidade por padrão</strong> histórico só no seu navegador</span></li>
            <li>${icon("bulb", 18)}<span><strong>Educação financeira</strong> não é recomendação de investimento</span></li>
          </ul>
        </div>
      </section>

      <!-- ========================= COMO FUNCIONA ========================== -->
      <section class="section section--how" id="como-funciona" aria-labelledby="how-title">
        <div class="container">
          <header class="section-head" data-reveal>
            <p class="eyebrow">Como funciona</p>
            <h2 class="section-title" id="how-title">Do seu extrato mental a um <em>mapa claro</em> em três passos.</h2>
            <p class="section-lead">Nada de planilha infinita nem conselho genérico. Você conta seus números, a IA investiga e devolve caminhos possíveis — com o que cada um exige e entrega.</p>
          </header>
          <ol class="steps-grid">
            <li class="step-card" data-reveal>
              <div class="step-card-top"><span class="step-num">01</span><span class="step-icon">${icon("edit", 20)}</span></div>
              <h3>Conte seus números em 90 segundos</h3>
              <p>Seis perguntas simples: objetivo, renda, custos, dívidas e o gasto que você quer testar. Sem CPF, sem senha de banco, sem conectar conta.</p>
              <span class="step-tag">Raio-x guiado</span>
            </li>
            <li class="step-card" data-reveal>
              <div class="step-card-top"><span class="step-num">02</span><span class="step-icon step-icon--violet">${icon("radar", 20)}</span></div>
              <h3>A IA investiga o que você não perguntou</h3>
              <p>Seus números viram forças, alertas, causas prováveis com evidência e um veredito sobre o gasto que você está pensando em fazer.</p>
              <span class="step-tag">Diagnóstico com IA</span>
            </li>
            <li class="step-card" data-reveal>
              <div class="step-card-top"><span class="step-num">03</span><span class="step-icon step-icon--amber">${icon("sprout", 20)}</span></div>
              <h3>Explore os caminhos e siga um plano</h3>
              <p>Gire o mapa, compare o melhor e o pior caminho, entenda riscos e saia com um plano de 30 dias para transformar leitura em ação.</p>
              <span class="step-tag">Mapa vivo + plano</span>
            </li>
          </ol>
        </div>
      </section>

      <!-- ======================== O QUE A IA VÊ =========================== -->
      <section class="section section--see" id="o-que-a-ia-ve" aria-labelledby="see-title">
        <div class="container">
          <header class="section-head section-head--split" data-reveal>
            <div>
              <p class="eyebrow">O que a IA vê</p>
              <h2 class="section-title" id="see-title">O que os seus números dizem <em>antes</em> de você decidir.</h2>
            </div>
            <p class="section-lead">A IA não olha só o que você perguntou. Ela cruza renda, gastos, dívidas e reserva para mostrar o que está forte, o que merece atenção e o que ninguém tinha colocado no papel ainda.</p>
          </header>

          <div class="see-metrics" role="list" aria-label="Retrato financeiro do exemplo" data-reveal>
            ${metricTiles
              .map(
                (m) => `
              <div class="see-metric" role="listitem">
                <span class="see-metric-icon see-metric-icon--${m.tone}">${icon(m.icon, 17)}</span>
                <span class="see-metric-label">${escapeHtml(m.label)}</span>
                <strong class="see-metric-value">${escapeHtml(m.value)}</strong>
                ${m.sub ? `<span class="see-metric-sub">${escapeHtml(m.sub)}</span>` : ""}
              </div>`,
              )
              .join("")}
            <p class="see-metrics-note"><span class="example-tag">Exemplo ilustrativo</span> Retrato do mapa de exemplo: quitar R$ 8.000 do cartão em 12 meses.</p>
          </div>

          <div class="bento">
            <div class="bento-card bento-card--insights" data-reveal>
              <header class="bento-head">
                <h3>${icon("sparkles", 19)} Insights que mudam a leitura</h3>
                <p>Cada sinal vem com um tipo, uma explicação em português claro e o número que o sustenta.</p>
              </header>
              <div class="insight-demo-grid">
                ${insightCards()}
              </div>
            </div>

            <div class="bento-card bento-card--causes" data-reveal>
              <header class="bento-head">
                <h3>${icon("search", 19)} Causas prováveis, com evidência</h3>
                <p>Hipóteses sobre o que está por trás dos números — não diagnósticos nem rótulos.</p>
              </header>
              <ul class="cause-demo-list">
                ${causesDemo()}
              </ul>
            </div>

            <div class="bento-card bento-card--scenario" data-reveal>
              <header class="bento-head">
                <h3>${icon("card", 19)} “E se eu gastar assim?”</h3>
                <p>${escapeHtml(R.scenario.headline)}.</p>
              </header>
              <div class="scenario-demo">
                <p>${escapeHtml(shorten(R.scenario.summary, 250))}</p>
                <div class="scenario-demo-tags">
                  <span class="pill pill--danger">${icon("alert", 14)} Risco alto</span>
                  <span class="pill pill--coral">${icon("clock", 14)} +${R.scenario.delayMonths} meses no objetivo</span>
                </div>
                <div class="scenario-demo-impact">
                  <span>Impacto imediato</span>
                  <strong>${escapeHtml(R.scenario.immediateImpact)}</strong>
                </div>
              </div>
            </div>

            <div class="bento-card bento-card--plan" data-reveal>
              <header class="bento-head">
                <h3>${icon("calendar", 19)} Do mapa para a rotina</h3>
                <p>${escapeHtml(planWeekCount())} com esforço estimado, progresso salvo e uma pergunta para afinar o próximo raio-x.</p>
              </header>
              <ul class="plan-demo-list">
                ${R.plan
                  .slice(0, 4)
                  .map(
                    (p) => `
                  <li>
                    <span class="plan-demo-check">${icon("check", 13)}</span>
                    <div><strong>${escapeHtml(p.title)}</strong><span>Semana ${p.week} · esforço ${escapeHtml(p.effort === "medio" ? "médio" : p.effort)}</span></div>
                  </li>`,
                  )
                  .join("")}
              </ul>
              <div class="plan-demo-quote">
                <span class="plan-demo-quote-label">${icon("sparkles", 13)} Pergunta para o próximo raio-x</span>
                <p>“${escapeHtml(shorten(R.followUpQuestion, 140))}”</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ===================== MELHOR x PIOR CAMINHO ====================== -->
      <section class="section section--compare" aria-labelledby="compare-title">
        <div class="container">
          <header class="section-head section-head--center" data-reveal>
            <p class="eyebrow">Melhor x pior caminho</p>
            <h2 class="section-title" id="compare-title">Mesmo objetivo. <em>Consequências opostas.</em></h2>
            <p class="section-lead">No mapa, cada caminho é um ramo que você pode girar, abrir e comparar. Estes são os extremos do mapa de exemplo — do plano que chega em 12 meses ao que empurra a dívida por quase 4 anos.</p>
          </header>
          <div class="compare-grid">
            <article class="compare-card compare-card--best" data-reveal>
              <header class="compare-card-head">
                <span class="qbadge qbadge--best">${icon("sprout", 15)} Melhor caminho</span>
                <span class="compare-score">${Math.round(best.score)}<small>/100</small></span>
              </header>
              <h3>${escapeHtml(best.title)}</h3>
              <p class="compare-sub">${escapeHtml(best.subtitle)}</p>
              <div class="compare-columns">
                <div>
                  <h4>O que exige</h4>
                  <ul class="compare-steps">
                    ${best.steps.map((s, i) => `<li><span>${i + 1}</span><div><strong>${escapeHtml(s.title)}</strong><small>${escapeHtml(s.impact)}</small></div></li>`).join("")}
                  </ul>
                </div>
                <div class="compare-deliver">
                  <h4>O que entrega</h4>
                  <p class="compare-outcome">${icon("flag", 16)}<strong>${escapeHtml(best.outcome)}</strong></p>
                  <p>${escapeHtml(R.comparison.best)}</p>
                </div>
              </div>
            </article>
            <div class="compare-vs" aria-hidden="true"><span>vs</span></div>
            <article class="compare-card compare-card--worst" data-reveal>
              <header class="compare-card-head">
                <span class="qbadge qbadge--worst">${icon("alert", 15)} Pior caminho</span>
                <span class="compare-score">${Math.round(worst.score)}<small>/100</small></span>
              </header>
              <h3>${escapeHtml(worst.title)}</h3>
              <p class="compare-sub">${escapeHtml(worst.subtitle)}</p>
              <div class="compare-columns">
                <div>
                  <h4>O que exige</h4>
                  <ul class="compare-steps">
                    ${worst.steps.map((s, i) => `<li><span>${i + 1}</span><div><strong>${escapeHtml(s.title)}</strong><small>${escapeHtml(s.impact)}</small></div></li>`).join("")}
                  </ul>
                </div>
                <div class="compare-deliver">
                  <h4>O que cobra</h4>
                  <p class="compare-outcome">${icon("clock", 16)}<strong>${escapeHtml(worst.outcome)}</strong></p>
                  <p>${escapeHtml(R.comparison.worst)}</p>
                </div>
              </div>
            </article>
          </div>
          <blockquote class="bottom-line" data-reveal>
            <span class="bottom-line-icon">${icon("bulb", 20)}</span>
            <p><strong>Em uma frase:</strong> ${escapeHtml(R.comparison.bottomLine)}</p>
          </blockquote>
        </div>
      </section>

      <!-- =========================== PRIVACIDADE ========================== -->
      <section class="privacy" id="privacidade" aria-labelledby="privacy-title">
        <div class="container privacy-grid">
          <div class="privacy-copy" data-reveal>
            <p class="eyebrow eyebrow--light">Privacidade por padrão</p>
            <h2 class="section-title section-title--light" id="privacy-title">Seus números são seus. <em>Nós só ajudamos a enxergar.</em></h2>
            <p class="section-lead section-lead--light">O Money Radar AI foi desenhado para você pensar em dinheiro sem entregar sua vida financeira em troca.</p>
            <ul class="privacy-list">
              <li>${icon("shield", 20)}<div><strong>Nada de CPF, senha de banco ou cartão.</strong><span>Você só digita valores aproximados do seu orçamento.</span></div></li>
              <li>${icon("vault", 20)}<div><strong>O raio-x não fica guardado no servidor.</strong><span>Quando a IA ao vivo está configurada, seus números são processados pelo Google Gemini apenas para gerar a análise. O histórico de mapas e o progresso do plano ficam no seu próprio navegador.</span></div></li>
              <li>${icon("mail", 20)}<div><strong>E-mail só se você quiser.</strong><span>O aviso de abertura do Pro usa seu e-mail apenas para isso — e nunca os dados financeiros do raio-x.</span></div></li>
              <li>${icon("bulb", 20)}<div><strong>Educação financeira, não recomendação.</strong><span>O mapa ajuda a organizar e entender cenários. Não prometemos retorno nem substituímos um profissional certificado.</span></div></li>
            </ul>
          </div>
          <div class="privacy-art" aria-hidden="true" data-reveal>
            <span class="privacy-ring privacy-ring--1"></span>
            <span class="privacy-ring privacy-ring--2"></span>
            <span class="privacy-ring privacy-ring--3"></span>
            <span class="privacy-core">${icon("shield", 42)}</span>
            <span class="privacy-chip privacy-chip--1">${icon("check", 14)} Sem CPF</span>
            <span class="privacy-chip privacy-chip--2">${icon("check", 14)} Sem senha de banco</span>
            <span class="privacy-chip privacy-chip--3">${icon("check", 14)} Sem número de cartão</span>
            <span class="privacy-chip privacy-chip--4">${icon("check", 14)} Histórico local</span>
          </div>
        </div>
      </section>

      <!-- ============================== PLANOS ============================ -->
      <section class="section section--pricing" id="planos" aria-labelledby="pricing-title">
        <div class="container">
          <header class="section-head section-head--center" data-reveal>
            <p class="eyebrow">Planos</p>
            <h2 class="section-title" id="pricing-title">Comece grátis. <em>Vá mais fundo</em> quando quiser.</h2>
            <p class="section-lead">O mapa completo e o diagnóstico principal são grátis, para você entender sua situação sem pagar nada. O Pro aprofunda cada caminho e transforma a leitura em rotina.</p>
          </header>
          <div class="pricing-grid">
            <article class="price-card price-card--free" data-reveal>
              <header class="price-card-head">
                <span class="price-name">Grátis</span>
                <p>Para entender seus números e enxergar os caminhos.</p>
              </header>
              <div class="price-value"><strong>R$ 0</strong><span>para sempre</span></div>
              <ul class="price-list">
                <li class="is-in">${icon("check", 17)}<span>Mapa visual completo com as 4 rotas</span></li>
                <li class="is-in">${icon("check", 17)}<span>Diagnóstico principal: insights, causas e veredito</span></li>
                <li class="is-in">${icon("check", 17)}<span>Comparação melhor x pior caminho</span></li>
                <li class="is-in">${icon("check", 17)}<span>Resumo de todas as rotas e 2 primeiras tarefas do plano</span></li>
                <li class="is-off">${icon("minus", 17)}<span>Aprofundamento de todas as rotas</span></li>
                <li class="is-off">${icon("minus", 17)}<span>Plano de 30 dias completo e exportação</span></li>
              </ul>
              <a class="btn btn--outline btn--lg btn--block" href="#/raio-x"><span>Criar meu mapa grátis</span>${icon("arrow-right", 18)}</a>
            </article>
            <article class="price-card price-card--pro" data-reveal>
              <span class="price-ribbon">${icon("sparkles", 13)} Mais completo</span>
              <header class="price-card-head">
                <span class="price-name">Pro</span>
                <p>Para decidir com calma, comparar cenários e acompanhar a execução.</p>
              </header>
              <div class="price-value"><strong>R$ 19,90</strong><span>/mês</span></div>
              <ul class="price-list">
                <li class="is-in">${icon("check", 17)}<span><strong>Tudo do Grátis</strong>, com até 10 mapas por mês (uso justo)</span></li>
                <li class="is-in">${icon("check", 17)}<span>Aprofundamento de todas as rotas: riscos, detalhes e ações</span></li>
                <li class="is-in">${icon("check", 17)}<span>Plano de 30 dias completo, com progresso salvo</span></li>
                <li class="is-in">${icon("check", 17)}<span>Comparação detalhada das 4 rotas</span></li>
                <li class="is-in">${icon("check", 17)}<span>Exportar / imprimir e copiar resumo</span></li>
                <li class="is-in">${icon("check", 17)}<span>Histórico de mapas para comparar sua evolução</span></li>
              </ul>
              <button class="btn btn--primary btn--lg btn--block" type="button" data-action="pro" id="landing-pro-btn">
                ${icon("sparkles", 18)}<span class="btn-label">Quero o Pro</span>
              </button>
              <p class="price-note" id="landing-pro-note">Nesta versão não há cobrança real. O botão registra seu interesse ou ativa uma demonstração local do Pro.</p>
            </article>
          </div>
        </div>
      </section>

      <!-- =============================== FAQ ============================== -->
      <section class="section section--faq" id="duvidas" aria-labelledby="faq-title">
        <div class="container faq-grid">
          <header class="faq-intro" data-reveal>
            <p class="eyebrow">FAQ · Dúvidas honestas</p>
            <h2 class="section-title" id="faq-title">Perguntas que <em>todo mundo</em> faz antes de começar.</h2>
            <p class="section-lead">Se ficar alguma dúvida, lembre: o mapa é uma ferramenta de clareza, não uma promessa de resultado.</p>
          </header>
          <div class="faq-list" data-reveal>
            ${faqHtml()}
          </div>
        </div>
      </section>

      <!-- ============================ CTA FINAL =========================== -->
      <section class="final-cta" aria-labelledby="cta-title">
        <div class="container final-cta-inner" data-reveal>
          <div class="final-cta-copy">
            <p class="eyebrow eyebrow--light">Seu próximo passo</p>
            <h2 class="section-title section-title--light" id="cta-title">Antes da próxima compra, <em>veja os caminhos.</em></h2>
            <p class="section-lead section-lead--light">Em 90 segundos você sai com um mapa claro do seu dinheiro — e do que muda se você gastar assim.</p>
          </div>
          <div class="final-cta-actions">
            <a class="btn btn--primary btn--lg" href="#/raio-x"><span>Criar meu mapa grátis</span>${icon("arrow-right", 19)}</a>
            <button class="btn btn--outline-light btn--lg" type="button" data-action="example">${icon("play", 16)}<span>Ver mapa de exemplo</span></button>
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="container footer-grid">
        <div class="footer-brand">
          ${brandHtml({ href: "#/", className: "brand--footer" })}
          <p>Um guia financeiro com IA para olhar seus números com clareza — e decidir sem julgamento.</p>
          <a class="footer-cta" href="#/raio-x">Criar meu mapa grátis ${icon("arrow-right", 16)}</a>
        </div>
        <nav class="footer-col" aria-label="Explorar">
          <h3>Explorar</h3>
          <a href="#como-funciona">Como funciona</a>
          <a href="#o-que-a-ia-ve">O que a IA vê</a>
          <a href="#privacidade">Privacidade</a>
          <a href="#planos">Planos</a>
          <a href="#duvidas">Dúvidas</a>
        </nav>
        <div class="footer-col footer-col--wide">
          <h3>Aviso de educação financeira</h3>
          <p>${escapeHtml(R.disclaimer)} O Money Radar AI não é banco, não faz análise de crédito e não recomenda produtos de investimento. Prazos e valores projetados são estimativas baseadas apenas nos números que você informar.</p>
        </div>
      </div>
      <div class="container footer-bottom">
        <span>© ${year} Money Radar AI · Feito para decisões mais claras.</span>
        <span>Nesta versão não há cobrança real · seus mapas ficam salvos apenas neste navegador.</span>
      </div>
    </footer>
  </div>`;
}

function faqHtml(): string {
  const items: Array<[string, string]> = [
    [
      "O Money Radar AI diz onde investir?",
      "Não. Ele é uma ferramenta de educação e organização financeira: ajuda você a entender por que o dinheiro não sobra, o que pode acontecer se gastar de determinada forma e quais caminhos existem até o seu objetivo. Não é recomendação de investimento, não promete retorno e não substitui um profissional certificado.",
    ],
    [
      "Preciso conectar minha conta bancária ou informar CPF?",
      "Não. Você digita valores aproximados do seu orçamento em um raio-x de 6 passos. Nunca pedimos CPF, senha de banco, número de cartão ou acesso à sua conta.",
    ],
    [
      "Os meus números ficam salvos em algum servidor?",
      "O raio-x é enviado apenas para gerar a análise e não é armazenado pelo serviço. Quando a IA ao vivo está configurada, esses números são processados pelo Google Gemini exclusivamente para produzir o relatório. O histórico de mapas, o progresso do plano e suas preferências ficam no armazenamento local do seu navegador — e você pode excluir cada mapa quando quiser.",
    ],
    [
      "A análise é feita por IA de verdade?",
      "Quando o serviço está com a IA configurada, sim: seus números são enviados ao Google Gemini, que gera um relatório só para você. Sem IA configurada, o app avisa com clareza que está em modo demonstração e mostra um mapa de exemplo — nunca fingimos que um exemplo é a sua análise.",
    ],
    [
      "O que vem no Grátis e o que vem no Pro?",
      "No Grátis você recebe o mapa visual completo com as 4 rotas, o diagnóstico principal (insights, causas prováveis, veredito e cenário), a comparação melhor x pior caminho, o resumo de todas as rotas e as 2 primeiras tarefas do plano. O Pro libera o aprofundamento de todas as rotas, o plano de 30 dias completo, a comparação detalhada das 4 rotas e a exportação do resumo.",
    ],
    [
      "Quanto custa o Pro? Existe cobrança nesta versão?",
      "O preço sugerido do Pro é R$ 19,90 por mês, mas nesta versão não há cobrança real. Você pode registrar seu e-mail na lista de interesse (com consentimento, usado só para avisar quando o Pro abrir) e/ou ativar uma demonstração local do Pro, que libera os recursos apenas no seu navegador e sem nenhum pagamento.",
    ],
    [
      "Os prazos e valores mostrados são garantia de resultado?",
      "Não. São estimativas construídas a partir dos números que você informou e de hipóteses sobre hábitos e juros. A vida real muda: use o mapa como bússola para decidir, não como contrato. Decisões importantes devem considerar também orientação profissional certificada.",
    ],
  ];
  return items
    .map(
      ([q, a], i) => `
      <details class="faq-item"${i === 0 ? " open" : ""}>
        <summary><span>${escapeHtml(q)}</span><span class="faq-icon" aria-hidden="true">${icon("plus", 18)}</span></summary>
        <div class="faq-answer"><p>${escapeHtml(a)}</p></div>
      </details>`,
    )
    .join("");
}

function readoutHtml(routeId: RouteId | null, stepIndex?: number | null): string {
  if (!routeId) {
    return `
      <div class="readout-top">
        <span class="chip chip--soft">${icon("radar", 14)} Visão geral</span>
        <span class="readout-example">Exemplo</span>
      </div>
      <strong class="readout-title">Quatro caminhos, um objetivo</strong>
      <p class="readout-text">Clique nos ramos ou nas legendas para comparar o que cada caminho exige e entrega — do melhor ao pior.</p>
      <div class="readout-foot">
        <span class="readout-outcome">${icon("target", 15)}<span>${escapeHtml(R.goal.centerLabel)}</span></span>
        <button class="link-arrow link-arrow--btn" type="button" data-action="example"><span>Abrir mapa completo</span>${icon("arrow-right", 15)}</button>
      </div>`;
  }
  const route = routeById(R, routeId);
  const step = typeof stepIndex === "number" ? route.steps[stepIndex] : null;
  const outcome = step ? `${step.title}: ${step.impact}` : route.outcome;
  return `
    <div class="readout-top">
      <span class="qbadge qbadge--${route.id}">${QUALITY_LABEL[route.quality]}</span>
      <span class="readout-score" aria-label="Pontuação ${Math.round(route.score)} de 100">${Math.round(route.score)}<small>/100</small></span>
    </div>
    <strong class="readout-title">${escapeHtml(route.title)}</strong>
    <p class="readout-text">${escapeHtml(step ? step.detail : route.summary)}</p>
    <div class="readout-foot">
      <span class="readout-outcome">${icon(step ? "sprout" : "flag", 15)}<span>${escapeHtml(step ? `Etapa ${(stepIndex ?? 0) + 1} de 3 · ${route.steps[stepIndex ?? 0]?.impact ?? ""}` : outcome)}</span></span>
      <button class="link-arrow link-arrow--btn" type="button" data-action="example"><span>Explorar no mapa</span>${icon("arrow-right", 15)}</button>
    </div>`;
}

export function mountLanding(root: HTMLElement, ctx: AppContext): ViewHandle {
  root.innerHTML = landingHtml();
  const cleanups: Array<() => void> = [];
  const readout = root.querySelector<HTMLElement>("#hero-readout");
  const live = root.querySelector<HTMLElement>("#hero-live");
  const legendButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-preview-route]"));
  const canvas = root.querySelector<HTMLCanvasElement>("#hero-radar");

  let previewRoute: RouteId | null = "best";
  let previewStep: number | null = null;

  const paintReadout = (): void => {
    if (readout) readout.innerHTML = readoutHtml(previewRoute, previewStep);
    for (const btn of legendButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.previewRoute === previewRoute));
    }
  };
  paintReadout();

  let tree: RadarTree | null = null;
  if (canvas) {
    try {
      tree = new RadarTree({
        canvas,
        report: R,
        compact: true,
        interactive: true,
        waitForVisible: true,
        initialRoute: "best",
        onSelect: (sel) => {
          if (!sel) {
            previewRoute = null;
            previewStep = null;
          } else {
            previewRoute = sel.routeId;
            previewStep = sel.kind === "step" && typeof sel.stepIndex === "number" ? sel.stepIndex : null;
          }
          paintReadout();
        },
        onAnnounce: (message) => {
          if (live) live.textContent = message;
        },
      });
    } catch {
      tree = null;
    }
  }

  const selectPreviewRoute = (routeId: RouteId, stepIndex: number | null = null): void => {
    previewRoute = routeId;
    previewStep = stepIndex;
    tree?.setSelection(stepIndex !== null ? { routeId, kind: "step", stepIndex } : { routeId, kind: "route" });
    paintReadout();
  };

  const onRootClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const chip = target.closest<HTMLButtonElement>("[data-preview-route]");
    if (chip && chip.dataset.previewRoute) {
      selectPreviewRoute(chip.dataset.previewRoute as RouteId, null);
      return;
    }

    const actionEl = target.closest<HTMLElement>("[data-action]");
    const action = actionEl?.dataset.action;

    if (action === "start") {
      ctx.navigate("#/raio-x");
      return;
    }
    if (action === "example") {
      ctx.startGeneration({ mode: "example", input: EXAMPLE_INPUT });
      return;
    }
    if (action === "enter") {
      const active = store.getActiveMap();
      if (active) ctx.openMap(active.id);
      else showToast("Você ainda não tem um mapa salvo. Crie o primeiro em 90 segundos.");
      return;
    }
    if (action === "pro") {
      if (store.isProDemo()) {
        ctx.navigate("#/raio-x");
      } else {
        openProModal({
          onActivated: () => syncProUi(),
        });
      }
      return;
    }
    if (action === "menu-toggle") {
      toggleMenu();
      return;
    }

    // Fecha o menu mobile ao clicar em um link interno.
    const link = target.closest<HTMLAnchorElement>(".mobile-menu a");
    if (link) setMenu(false);

    // Âncoras internas: rolagem suave com compensação do cabeçalho fixo.
    const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (anchor) {
      const href = anchor.getAttribute("href") ?? "";
      if (href.length > 1 && !href.startsWith("#/")) {
        const section = document.getElementById(href.slice(1));
        if (section) {
          event.preventDefault();
          section.setAttribute("tabindex", "-1");
          section.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
          section.focus({ preventScroll: true });
          history.replaceState(null, "", href);
        }
      }
    }
  };
  root.addEventListener("click", onRootClick);
  cleanups.push(() => root.removeEventListener("click", onRootClick));

  /* ------------------------------ menu mobile ------------------------------ */
  const menuEl = root.querySelector<HTMLElement>("#mobile-menu");
  const menuBtn = root.querySelector<HTMLButtonElement>("[data-action='menu-toggle']");
  const setMenu = (open: boolean): void => {
    if (!menuEl || !menuBtn) return;
    menuEl.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Fechar menu de navegação" : "Abrir menu de navegação");
    menuBtn.innerHTML = icon(open ? "close" : "menu", 22);
  };
  const toggleMenu = (): void => setMenu(menuEl?.hidden === true);

  const onDocKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && menuEl && !menuEl.hidden) {
      setMenu(false);
      menuBtn?.focus();
    }
  };
  const onDocClick = (event: MouseEvent): void => {
    if (menuEl && !menuEl.hidden) {
      const t = event.target;
      if (t instanceof Node && !menuEl.contains(t) && !menuBtn?.contains(t)) setMenu(false);
    }
  };
  const onResize = (): void => {
    if (window.innerWidth >= 1024 && menuEl && !menuEl.hidden) setMenu(false);
  };
  document.addEventListener("keydown", onDocKey);
  document.addEventListener("click", onDocClick);
  window.addEventListener("resize", onResize);
  cleanups.push(() => {
    document.removeEventListener("keydown", onDocKey);
    document.removeEventListener("click", onDocClick);
    window.removeEventListener("resize", onResize);
  });

  /* --------------------------- estado Pro na landing ----------------------- */
  const syncProUi = (): void => {
    const pro = store.isProDemo();
    const btn = root.querySelector<HTMLButtonElement>("#landing-pro-btn");
    const note = root.querySelector<HTMLElement>("#landing-pro-note");
    if (btn) {
      btn.dataset.action = pro ? "start" : "pro";
      btn.innerHTML = pro
        ? `${icon("sparkles", 18)}<span class="btn-label">Pro ativo · criar meu mapa</span>${icon("arrow-right", 18)}`
        : `${icon("sparkles", 18)}<span class="btn-label">Quero o Pro</span>`;
      btn.classList.toggle("btn--teal", pro);
    }
    if (note) {
      note.textContent = pro
        ? "Modo Pro de demonstração ativo neste navegador. Nenhuma cobrança real foi feita."
        : "Nesta versão não há cobrança real. O botão registra seu interesse ou ativa uma demonstração local do Pro.";
    }
  };
  syncProUi();

  /* ------------------------------- cabeçalho ------------------------------- */
  const header = root.querySelector<HTMLElement>("#site-header");
  const onScroll = (): void => {
    header?.classList.toggle("is-scrolled", window.scrollY > 10);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  cleanups.push(() => window.removeEventListener("scroll", onScroll));

  /* ------------------------------ revelação -------------------------------- */
  let revealIO: IntersectionObserver | null = null;
  const revealEls = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
  if ("IntersectionObserver" in window && !prefersReducedMotion()) {
    revealIO = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            revealIO?.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -6% 0px" },
    );
    revealEls.forEach((el) => revealIO?.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-revealed"));
  }

  return {
    destroy(): void {
      tree?.destroy();
      revealIO?.disconnect();
      for (const off of cleanups) off();
    },
  };
}
