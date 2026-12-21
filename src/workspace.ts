import { ApiError, checkHealth, requestAnalysis } from "./api";
import type { AppContext, ViewHandle } from "./context";
import type { RouteId, StoredMap, TreeSelection } from "./types";
import { buildSummaryText } from "./report";
import { escapeHtml } from "./format";
import { brandHtml, icon } from "./icons";
import { buildPrintReportHtml } from "./print";
import { openProModal } from "./pro";
import { RadarTree } from "./radar-tree";
import * as store from "./store";
import { copyText, prefersReducedMotion, scrollToId, showToast } from "./ui";
import {
  causesHtml,
  comparisonHtml,
  demoNoticeText,
  followUpHtml,
  insightsHtml,
  legendChipsHtml,
  listViewHtml,
  metricsHtml,
  panelHtml,
  peekHtml,
  planHtml,
  proSectionHtml,
  scenarioHtml,
} from "./workspace-html";

const DEFAULT_DEMO_NOTICE =
  "Modo demonstração: este é um mapa de exemplo gerado pela IA; os números que você preencheu não foram usados nesta análise.";

function isDesktop(): boolean {
  return window.matchMedia("(min-width: 1024px)").matches;
}

export function mountWorkspace(root: HTMLElement, ctx: AppContext, mapId: string | null): ViewHandle | null {
  const loaded = mapId ? store.getMap(mapId) : store.getActiveMap();
  if (!loaded) return null;
  let map: StoredMap = { ...loaded, planDone: { ...(loaded.planDone ?? {}) } };
  store.setActiveId(map.id);

  let pro = store.isProDemo();
  let sel: TreeSelection | null = { routeId: "best", kind: "route" };
  let panelOpen = false;
  let listMode = false;
  let tree: RadarTree | null = null;
  let destroyed = false;
  let retrying = false;

  const { report } = map;
  const mode = map.meta.mode;

  /* ------------------------------- template ------------------------------- */

  const demoBanner =
    mode === "demo"
      ? `<div class="demo-banner" role="status" id="demo-banner">
          <div class="ws-container demo-banner-inner">
            <span class="demo-banner-icon" aria-hidden="true">${icon(map.meta.fallback ? "alert" : "info", 18)}</span>
            <p class="demo-banner-text">${demoNoticeText(map)}</p>
            ${
              !map.isExample
                ? `<span class="demo-live-note" id="demo-live-note" hidden>IA ao vivo não configurada neste servidor</span>
                   <button class="btn btn--soft btn--sm demo-retry" type="button" data-action="retry-live" id="retry-live-btn" hidden>${icon("refresh", 15)}<span class="btn-label">Gerar com IA ao vivo</span></button>`
                : ""
            }
          </div>
        </div>`
      : "";

  const shell = `
    <div class="ws-view${pro ? " is-pro" : ""}">
      <a class="skip-link" href="#ws-map-stage">Pular para o mapa</a>
      <header class="ws-header" id="ws-header">
        <div class="ws-container ws-header-row">
          ${brandHtml({ href: "#/", size: 34, className: "brand--ws" })}
          <div class="ws-goal-pill" title="Objetivo do seu mapa">
            ${icon("target", 16)}
            <span class="ws-goal-kicker">Objetivo</span>
            <strong class="ws-goal-text">${escapeHtml(report.goal.centerLabel)}</strong>
          </div>
          <div class="ws-header-actions">
            <button class="btn btn--soft btn--sm ws-action-maps" type="button" data-action="my-maps" aria-label="Meus mapas salvos">${icon("maps", 17)}<span class="ws-btn-label">Meus mapas</span><span class="ws-count" data-maps-count>${store.listMaps().length}</span></button>
            <button class="btn btn--primary btn--sm ws-action-new" type="button" data-action="new-test" aria-label="Novo teste">${icon("plus", 16)}<span class="ws-btn-label">Novo teste</span></button>
            <button class="pro-pill${pro ? " is-pro" : ""}" type="button" data-action="open-pro" id="header-pro-btn" aria-label="${pro ? "Modo Pro de demonstração ativo. Gerenciar" : "Conhecer o Money Radar Pro"}">
              ${icon(pro ? "unlock" : "sparkles", 15)}<span>${pro ? "Pro ativo" : "Seja Pro"}</span>
            </button>
          </div>
        </div>
      </header>
      ${demoBanner}
      <main id="ws-main">
        <section class="ws-stage-section" id="ws-map-stage" aria-labelledby="stage-title">
          <div class="ws-container">
            <div class="stage-head">
              <div class="stage-head-copy">
                <p class="eyebrow">Mapa vivo <span class="mode-chip mode-chip--${mode}">${icon(mode === "live" ? "sparkles" : "info", 12)}<span>${mode === "live" ? "IA ao vivo" : "Demonstração"}</span></span></p>
                <h1 class="stage-title" id="stage-title">Caminhos até <em>${escapeHtml(report.goal.title)}</em></h1>
              </div>
              <div class="stage-actions">
                <div class="view-toggle" role="group" aria-label="Forma de visualização do mapa">
                  <button class="is-active" type="button" data-action="view-graph" aria-pressed="true">${icon("radar", 15)}<span>Grafo</span></button>
                  <button type="button" data-action="view-list" aria-pressed="false">${icon("list", 15)}<span>Lista</span></button>
                </div>
                <button class="btn btn--soft btn--sm pro-tool-btn" type="button" data-action="print" title="Exportar ou imprimir o resumo (Pro)">${icon("print", 16)}<span>Exportar / Imprimir</span><span class="pro-tool-lock" aria-hidden="true">${icon("lock", 11)}</span></button>
                <button class="btn btn--soft btn--sm pro-tool-btn" type="button" data-action="copy" title="Copiar resumo em texto (Pro)">${icon("copy", 16)}<span>Copiar resumo</span><span class="pro-tool-lock" aria-hidden="true">${icon("lock", 11)}</span></button>
              </div>
            </div>

            <div class="stage-card" id="stage-card">
              <div class="stage-canvas-col">
                <div class="stage-canvas-wrap" id="stage-canvas-wrap">
                  <div class="stage-legend" role="group" aria-label="Rotas do mapa">
                    ${legendChipsHtml(report, "best")}
                    <p class="stage-hint" id="radar-help">${icon("compass", 14)}<span>Arraste para mover · role ou pinça para zoom · clique nos nós</span></p>
                  </div>
                  <canvas id="radar-canvas" class="radar-canvas" tabindex="0" role="application" aria-roledescription="mapa interativo de caminhos" aria-describedby="radar-help" aria-label="Mapa de caminhos até ${escapeHtml(report.goal.centerLabel)}. Use as setas para navegar entre rotas e etapas, Enter para selecionar, mais e menos para zoom, zero para enquadrar e Escape para fechar o painel. Uma versão em lista está disponível no botão Lista."></canvas>
                  <div class="stage-toolbar" role="group" aria-label="Controles do mapa">
                    <button class="tool-btn" type="button" data-action="zoom-in" aria-label="Aumentar zoom" title="Aumentar zoom (+)">${icon("plus", 18)}</button>
                    <button class="tool-btn" type="button" data-action="zoom-out" aria-label="Diminuir zoom" title="Diminuir zoom (−)">${icon("minus", 18)}</button>
                    <button class="tool-btn" type="button" data-action="zoom-fit" aria-label="Enquadrar mapa" title="Enquadrar (0)">${icon("fit", 18)}</button>
                    <button class="tool-btn tool-btn--desktop" type="button" data-action="replay" aria-label="Rever animação do mapa" title="Rever animação">${icon("refresh", 18)}</button>
                  </div>
                  <button class="stage-peek" type="button" data-action="open-panel" id="stage-peek" aria-label="Abrir detalhes do caminho selecionado" hidden></button>
                </div>
                <div class="stage-list" id="stage-list" hidden></div>
              </div>
              <aside class="route-panel" id="route-panel" aria-label="Detalhes do caminho selecionado" hidden></aside>
            </div>
          </div>
        </section>

        <section class="ws-metrics-section" aria-labelledby="metrics-title">
          <div class="ws-container">
            <div class="metrics-head">
              <h2 class="eyebrow" id="metrics-title">Leitura rápida</h2>
              <p>contas calculadas a partir dos números que você contou</p>
            </div>
            <div class="metrics-grid">${metricsHtml(map)}</div>
          </div>
        </section>

        <section class="ws-section ws-section--insights" id="insights" aria-labelledby="insights-title">
          <div class="ws-container">
            <header class="ws-section-head">
              <p class="eyebrow">01 · Diagnóstico</p>
              <h2 class="section-title" id="insights-title">O que a IA viu <em>em você</em></h2>
              <p class="section-lead">Cruzando renda, custos, dívidas, reserva e o cenário testado, estes foram os sinais que mais chamaram atenção — inclusive o que você não perguntou.</p>
            </header>
            <div class="insight-grid">${insightsHtml(report)}</div>
          </div>
        </section>

        <section class="ws-section ws-section--causes" id="causas" aria-labelledby="causes-title">
          <div class="ws-container">
            <header class="ws-section-head">
              <p class="eyebrow">02 · Causas prováveis</p>
              <h2 class="section-title" id="causes-title">Por que isso <em>está acontecendo?</em></h2>
              <p class="section-lead">Hipóteses construídas com os números e o contexto que você contou. Não são diagnósticos nem rótulos — são pontos de partida para observar sua rotina.</p>
            </header>
            <div class="causes-grid">${causesHtml(report)}</div>
            <p class="hypothesis-note">${icon("info", 16)}<span><strong>Lembrete:</strong> causas são hipóteses, não diagnósticos. Você conhece sua vida melhor do que qualquer algoritmo — use cada hipótese como pergunta, não como sentença.</span></p>
          </div>
        </section>

        <section class="ws-section ws-section--scenario" id="cenario" aria-labelledby="scenario-title">
          <div class="ws-container">
            <header class="ws-section-head">
              <p class="eyebrow">03 · O teste do gasto</p>
              <h2 class="section-title" id="scenario-title">E se você <em>gastar assim?</em></h2>
              <p class="section-lead">Um retrato direto do que o cenário que você testou faz com o seu mês e com o seu objetivo.</p>
            </header>
            ${scenarioHtml(map)}
          </div>
        </section>

        <section class="ws-section ws-section--compare" id="comparacao" aria-labelledby="compare-title">
          <div class="ws-container">
            <header class="ws-section-head">
              <p class="eyebrow">04 · Lado a lado</p>
              <h2 class="section-title" id="compare-title">Melhor caminho <em>x</em> pior caminho</h2>
              <p class="section-lead">Os dois extremos do mapa, com o que cada um exige e o que entrega. A diferença quase nunca está no gasto em si — está no que você faz com o que sobra.</p>
            </header>
            ${comparisonHtml(report)}
          </div>
        </section>

        <section class="ws-section ws-section--plan" id="plano" aria-labelledby="plan-title">
          <div class="ws-container">
            <header class="ws-section-head">
              <p class="eyebrow">05 · Plano de 30 dias</p>
              <h2 class="section-title" id="plan-title">Transforme o mapa em <em>rotina.</em></h2>
              <p class="section-lead">Tarefas pequenas, semana a semana. Marque o que já fez — o progresso fica salvo neste navegador.</p>
            </header>
            <div id="plan-wrap">${planHtml(map, pro)}</div>
            <div class="plan-footer-actions">
              <button class="btn btn--outline" type="button" data-action="reassess">${icon("refresh", 17)}<span>Reavaliar meu mapa</span></button>
              <button class="btn btn--ghost" type="button" data-action="new-test">${icon("plus", 16)}<span>Começar um novo teste</span></button>
            </div>
          </div>
        </section>

        <section class="ws-section ws-section--followup" aria-labelledby="followup-title">
          <div class="ws-container">
            <header class="ws-section-head ws-section-head--center">
              <p class="eyebrow">06 · Próximo raio-x</p>
              <h2 class="section-title" id="followup-title">Uma pergunta para <em>afinar o radar</em></h2>
            </header>
            ${followUpHtml(report)}
          </div>
        </section>

        <section class="ws-section ws-section--pro" id="pro" aria-labelledby="pro-title">
          <div class="ws-container" id="pro-panel-wrap">${proSectionHtml(pro)}</div>
        </section>

        <section class="ws-disclaimer" aria-label="Aviso de educação financeira">
          <div class="ws-container">
            <div class="disclaimer-card">
              <span class="disclaimer-icon" aria-hidden="true">${icon("info", 20)}</span>
              <div>
                <strong>Aviso de educação financeira</strong>
                <p>${escapeHtml(report.disclaimer || DEFAULT_DEMO_NOTICE)}</p>
                <p>O Money Radar AI não é banco, não faz análise de crédito e não recomenda investimentos. Prazos e valores são estimativas baseadas apenas nos números que você informou.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer class="ws-footer">
        <div class="ws-container ws-footer-inner">
          <div class="ws-footer-brand">
            ${brandHtml({ href: "#/", size: 28, className: "brand--footer-sm" })}
            <span>Seus mapas e o progresso do plano ficam salvos somente neste navegador. Na análise ao vivo, os números são processados pelo Google Gemini apenas para gerar o mapa e não ficam guardados no servidor.</span>
          </div>
          <nav class="ws-footer-nav" aria-label="Atalhos do mapa">
            <button type="button" data-action="my-maps">Meus mapas</button>
            <button type="button" data-action="reassess">Reavaliar mapa</button>
            <button type="button" data-action="new-test">Novo teste</button>
            <button type="button" data-action="print">Exportar / Imprimir</button>
          </nav>
        </div>
      </footer>

      <div class="sr-only" id="radar-live" aria-live="polite"></div>
      <div class="sr-only" id="ws-action-live" aria-live="polite"></div>
    </div>
  `;

  root.innerHTML = shell;

  const viewEl = root.querySelector<HTMLElement>(".ws-view");
  const stageCard = root.querySelector<HTMLElement>("#stage-card");
  const canvasWrap = root.querySelector<HTMLElement>("#stage-canvas-wrap");
  const canvas = root.querySelector<HTMLCanvasElement>("#radar-canvas");
  const listEl = root.querySelector<HTMLElement>("#stage-list");
  const panelEl = root.querySelector<HTMLElement>("#route-panel");
  const peekEl = root.querySelector<HTMLButtonElement>("#stage-peek");
  const liveEl = root.querySelector<HTMLElement>("#radar-live");
  const actionLiveEl = root.querySelector<HTMLElement>("#ws-action-live");
  const planWrap = root.querySelector<HTMLElement>("#plan-wrap");
  const proPanelWrap = root.querySelector<HTMLElement>("#pro-panel-wrap");
  const headerProBtn = root.querySelector<HTMLButtonElement>("#header-pro-btn");

  /* ------------------------------- print root ----------------------------- */

  const printRoot = document.createElement("div");
  printRoot.id = "print-root";
  printRoot.className = "print-only";
  printRoot.setAttribute("aria-hidden", "true");
  printRoot.innerHTML = buildPrintReportHtml(map);
  document.body.appendChild(printRoot);

  /* ------------------------------- árvore --------------------------------- */

  if (canvas) {
    try {
      tree = new RadarTree({
        canvas,
        report,
        interactive: true,
        animate: true,
        initialRoute: "best",
        onSelect: (next) => {
          applySelection(next, true);
        },
        onEscape: () => {
          if (panelOpen) closePanel();
          else if (sel) applySelection(null);
        },
        onAnnounce: (message) => {
          if (liveEl) liveEl.textContent = message;
        },
      });
    } catch {
      tree = null;
    }
  }

  /* ------------------------------- painel --------------------------------- */

  function renderPanel(): void {
    if (!sel || !panelEl) return;
    panelEl.innerHTML = panelHtml(map as StoredMap, sel);
    panelEl.dataset.route = sel.routeId;
  }

  function updateLegend(): void {
    root.querySelectorAll<HTMLButtonElement>(".stage-legend .legend-chip").forEach((b) => {
      b.setAttribute("aria-pressed", String(Boolean(sel && b.dataset.route === sel.routeId)));
    });
  }

  function updatePeek(): void {
    if (!peekEl) return;
    peekEl.innerHTML = peekHtml(map as StoredMap, sel);
    peekEl.hidden = panelOpen || listMode;
  }

  function openPanel(): void {
    if (!panelEl || listMode) return;
    if (!sel) sel = { routeId: "best", kind: "route" };
    renderPanel();
    panelEl.hidden = false;
    panelOpen = true;
    stageCard?.classList.add("has-panel");
    updatePeek();
    // Leva o foco para dentro do painel/folha quando ele é aberto por teclado ou toque.
    window.requestAnimationFrame(() => {
      if (destroyed || !panelEl || panelEl.hidden || panelEl.contains(document.activeElement)) return;
      const closeBtn = panelEl.querySelector<HTMLButtonElement>(".panel-close");
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    });
    // No celular, garante que o topo da folha (alça + fechar) nunca fique escondido sob o cabeçalho fixo.
    if (!isDesktop()) {
      window.setTimeout(() => {
        if (destroyed || !panelEl || !panelOpen || panelEl.hidden) return;
        const headerH = root.querySelector<HTMLElement>("#ws-header")?.getBoundingClientRect().height ?? 0;
        const top = panelEl.getBoundingClientRect().top;
        if (top < headerH + 8) {
          window.scrollBy({ top: top - headerH - 8, behavior: "auto" });
        }
      }, 360);
    }
  }

  function closePanel(): void {
    if (!panelEl) return;
    panelOpen = false;
    panelEl.hidden = true;
    panelEl.style.transform = "";
    panelEl.style.transition = "";
    stageCard?.classList.remove("has-panel");
    updatePeek();
  }

  function applySelection(next: TreeSelection | null, fromTree = false): void {
    sel = next;
    if (!fromTree) tree?.setSelection(next);
    updateLegend();
    if (next) {
      openPanel();
    } else {
      closePanel();
    }
    updatePeek();
  }

  function selectRoute(routeId: RouteId): void {
    applySelection({ routeId, kind: "route" });
  }

  function selectStep(routeId: RouteId, stepIndex: number): void {
    const next: TreeSelection = { routeId, kind: "step", stepIndex };
    if (!sel || sel.routeId !== routeId || !panelOpen) {
      applySelection(next);
      return;
    }
    sel = next;
    tree?.setSelection(next);
    panelEl?.querySelectorAll<HTMLElement>(".panel-step").forEach((b) => {
      const active = b.dataset.route === routeId && Number(b.dataset.step) === stepIndex;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    const activeBtn = panelEl?.querySelector<HTMLElement>(".panel-step.is-active");
    activeBtn?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    updateLegend();
    updatePeek();
  }

  /* ------------------------------ modo lista ------------------------------ */

  function setListMode(on: boolean): void {
    if (listMode === on) return;
    listMode = on;
    if (canvasWrap) canvasWrap.hidden = on;
    if (listEl) {
      listEl.hidden = !on;
      if (on) listEl.innerHTML = listViewHtml(map as StoredMap);
    }
    stageCard?.classList.toggle("is-list", on);
    root.querySelectorAll<HTMLButtonElement>(".view-toggle button").forEach((b) => {
      const isGraphBtn = b.dataset.action === "view-graph";
      const active = isGraphBtn ? !on : on;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    if (on) {
      closePanel();
    } else {
      tree?.refresh();
      if (isDesktop()) openPanel();
      else updatePeek();
    }
    if (actionLiveEl) actionLiveEl.textContent = on ? "Visualização em lista acessível ativada." : "Visualização em grafo ativada.";
  }

  /* ------------------------------- plano ---------------------------------- */

  function countPlanDone(): number {
    const m = map as StoredMap;
    let done = 0;
    m.report.plan.forEach((_p, i) => {
      if (m.planDone[`p${i}`]) done++;
    });
    return done;
  }

  function updatePlanProgress(justCompleted: boolean): void {
    const m = map as StoredMap;
    const total = m.report.plan.length;
    const done = countPlanDone();
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const label = root.querySelector<HTMLElement>("#plan-progress-label");
    const pctEl = root.querySelector<HTMLElement>("#plan-progress-pct");
    const fill = root.querySelector<HTMLElement>("#plan-progress-fill");
    const bar = root.querySelector<HTMLElement>("#plan-progress-bar");
    const card = root.querySelector<HTMLElement>("#plan-progress-card");
    const cel = root.querySelector<HTMLElement>("#plan-celebrate");
    const allDone = total > 0 && done === total;
    if (label) label.textContent = `${done} de ${total} ${total === 1 ? "tarefa concluída" : "tarefas concluídas"}`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (fill) fill.style.width = `${pct}%`;
    if (bar) bar.setAttribute("aria-valuenow", String(done));
    card?.classList.toggle("is-complete", allDone);
    if (cel) cel.hidden = !allDone;
    if (justCompleted && allDone && card) {
      card.classList.remove("just-finished");
      void card.offsetWidth;
      card.classList.add("just-finished");
    }
  }

  /* ------------------------------- estado Pro ------------------------------ */

  function updateProUi(): void {
    pro = store.isProDemo();
    viewEl?.classList.toggle("is-pro", pro);
    if (headerProBtn) {
      headerProBtn.classList.toggle("is-pro", pro);
      headerProBtn.innerHTML = `${icon(pro ? "unlock" : "sparkles", 15)}<span>${pro ? "Pro ativo" : "Seja Pro"}</span>`;
      headerProBtn.setAttribute("aria-label", pro ? "Modo Pro de demonstração ativo. Gerenciar" : "Conhecer o Money Radar Pro");
    }
    if (planWrap) planWrap.innerHTML = planHtml(map as StoredMap, pro);
    if (proPanelWrap) proPanelWrap.innerHTML = proSectionHtml(pro);
    updatePlanProgress(false);
    root.querySelectorAll<HTMLElement>(".pro-tool-btn").forEach((b) => {
      b.classList.toggle("is-unlocked", pro);
    });
    if (actionLiveEl) actionLiveEl.textContent = pro ? "Modo Pro de demonstração ativado. Recursos liberados." : "Modo Pro de demonstração desativado.";
  }

  function onProChanged(): void {
    if (destroyed) return;
    updateProUi();
  }

  function requirePro(): boolean {
    if (store.isProDemo()) return true;
    openProModal({ goal: (map as StoredMap).report.goal.centerLabel, onActivated: onProChanged, onDeactivated: onProChanged });
    return false;
  }

  /* ------------------------------- ações ---------------------------------- */

  async function copySummary(): Promise<void> {
    if (!requirePro()) return;
    const ok = await copyText(buildSummaryText(map as StoredMap));
    showToast(ok ? "Resumo copiado! Cole onde quiser." : "Não conseguimos copiar automaticamente neste navegador.", {
      tone: ok ? "success" : "error",
    });
  }

  async function retryLive(button: HTMLButtonElement): Promise<void> {
    if (retrying || destroyed) return;
    retrying = true;
    const label = button.querySelector<HTMLElement>(".btn-label");
    const previous = label?.textContent ?? "Gerar com IA ao vivo";
    button.disabled = true;
    button.classList.add("is-loading");
    if (label) label.textContent = "Chamando a IA…";
    try {
      const res = await requestAnalysis((map as StoredMap).input);
      if (destroyed) return;
      if (res.meta.mode === "live") {
        map = {
          ...(map as StoredMap),
          report: res.report,
          meta: { mode: "live", generatedAt: res.meta.generatedAt, ...(res.meta.model ? { model: res.meta.model } : {}) },
          isExample: false,
        };
        store.updateMap(map);
        showToast("Mapa atualizado com IA ao vivo.", { tone: "success" });
        ctx.openMap(map.id);
        return;
      }
      showToast("A IA ao vivo ainda não está configurada neste servidor. O mapa de exemplo continua valendo.", { tone: "default" });
    } catch (error) {
      if (destroyed) return;
      showToast(
        error instanceof ApiError ? error.message : "Não foi possível falar com a IA agora. Tente novamente em instantes.",
        { tone: "error" },
      );
    } finally {
      retrying = false;
      if (!destroyed && button.isConnected) {
        button.disabled = false;
        button.classList.remove("is-loading");
        if (label) label.textContent = previous;
      }
    }
  }

  /* ------------------------------- eventos -------------------------------- */

  const onClick = (event: MouseEvent): void => {
    const skip = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a.skip-link[href^='#']") : null;
    if (skip) {
      event.preventDefault();
      const dest = document.getElementById("ws-map-stage");
      if (dest) {
        dest.setAttribute("tabindex", "-1");
        dest.scrollIntoView({ block: "start" });
        dest.focus({ preventScroll: true });
      }
      return;
    }
    const actionEl = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-action]") : null;
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const routeId = actionEl.dataset.route as RouteId | undefined;

    switch (action) {
      case "my-maps":
        ctx.showMaps((map as StoredMap).id);
        break;
      case "new-test":
        ctx.newTest();
        break;
      case "open-pro":
        openProModal({
          goal: (map as StoredMap).report.goal.centerLabel,
          onActivated: onProChanged,
          onDeactivated: onProChanged,
        });
        break;
      case "reassess":
        ctx.reassess({ ...(map as StoredMap).input });
        break;
      case "print":
        if (requirePro()) {
          printRoot.innerHTML = buildPrintReportHtml(map as StoredMap);
          window.print();
        }
        break;
      case "copy":
        void copySummary();
        break;
      case "retry-live":
        if (actionEl instanceof HTMLButtonElement) void retryLive(actionEl);
        break;
      case "select-route":
      case "jump-route":
        if (routeId) {
          if (listMode) {
            setListMode(false);
          }
          selectRoute(routeId);
        }
        break;
      case "select-step": {
        const stepIdx = Number(actionEl.dataset.step);
        if (routeId && Number.isFinite(stepIdx)) selectStep(routeId, stepIdx);
        break;
      }
      case "close-panel":
        closePanel();
        break;
      case "open-panel":
        openPanel();
        break;
      case "view-graph":
        setListMode(false);
        break;
      case "view-list":
        setListMode(true);
        break;
      case "show-in-graph":
        setListMode(false);
        if (routeId) selectRoute(routeId);
        break;
      case "zoom-in":
        tree?.zoomIn();
        break;
      case "zoom-out":
        tree?.zoomOut();
        break;
      case "zoom-fit":
        tree?.resetView(true);
        break;
      case "replay":
        tree?.replay();
        break;
      case "scroll-compare":
        scrollToId("comparacao");
        break;
      default:
        break;
    }
  };

  const onChange = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.dataset.planKey) return;
    const key = target.dataset.planKey;
    const idx = Number(key.replace("p", ""));
    const m = map as StoredMap;
    if (idx >= 2 && !store.isProDemo()) {
      target.checked = false;
      openProModal({ goal: m.report.goal.centerLabel, onActivated: onProChanged, onDeactivated: onProChanged });
      return;
    }
    const before = countPlanDone();
    if (target.checked) m.planDone[key] = true;
    else delete m.planDone[key];
    map = store.updateMap(m);
    printRoot.innerHTML = buildPrintReportHtml(map as StoredMap);
    target.closest(".plan-task")?.classList.toggle("is-done", target.checked);
    const after = countPlanDone();
    const total = m.report.plan.length;
    const finishedNow = target.checked && total > 0 && after === total && before < total;
    updatePlanProgress(finishedNow);
    if (finishedNow) {
      if (actionLiveEl) actionLiveEl.textContent = "Plano de 30 dias concluído!";
      showToast("Plano de 30 dias concluído! Você transformou o mapa em ação.", { tone: "success" });
    }
  };

  // Arrastar o bottom sheet para fechar (mobile).
  let dragState: { id: number; startY: number; dy: number } | null = null;
  const onPanelPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === "mouse" || isDesktop() || !panelEl) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || !target.closest("[data-panel-grab]") || target.closest("button")) return;
    dragState = { id: event.pointerId, startY: event.clientY, dy: 0 };
    panelEl.style.transition = "none";
    try {
      panelEl.setPointerCapture(event.pointerId);
    } catch {
      /* ignorado */
    }
  };
  const onPanelPointerMove = (event: PointerEvent): void => {
    if (!dragState || event.pointerId !== dragState.id || !panelEl) return;
    const dy = Math.max(0, event.clientY - dragState.startY);
    dragState.dy = dy;
    panelEl.style.transform = `translateY(${dy}px)`;
  };
  const onPanelPointerUp = (event: PointerEvent): void => {
    if (!dragState || event.pointerId !== dragState.id || !panelEl) return;
    const dy = dragState.dy;
    dragState = null;
    panelEl.style.transition = "";
    panelEl.style.transform = "";
    if (dy > 90) closePanel();
  };

  const onDocumentKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || !panelOpen) return;
    if (document.documentElement.classList.contains("is-modal-open")) return;
    if (document.querySelector(".modal-backdrop")) return;
    event.preventDefault();
    closePanel();
  };

  viewEl?.addEventListener("click", onClick);
  viewEl?.addEventListener("change", onChange);
  document.addEventListener("keydown", onDocumentKeydown);
  panelEl?.addEventListener("pointerdown", onPanelPointerDown);
  window.addEventListener("pointermove", onPanelPointerMove);
  window.addEventListener("pointerup", onPanelPointerUp);
  window.addEventListener("pointercancel", onPanelPointerUp);

  /* ------------------------------- start ---------------------------------- */

  // Só oferece "Gerar com IA ao vivo" quando o servidor informa que a IA está configurada.
  if (mode === "demo" && !map.isExample) {
    const retryBtn = root.querySelector<HTMLButtonElement>("#retry-live-btn");
    const liveNote = root.querySelector<HTMLElement>("#demo-live-note");
    void checkHealth()
      .then((health) => {
        if (destroyed || !retryBtn) return;
        if (health.aiConfigured) {
          retryBtn.hidden = false;
          if (liveNote) liveNote.hidden = true;
        } else {
          retryBtn.hidden = true;
          if (liveNote) {
            liveNote.textContent = "IA ao vivo não configurada neste servidor";
            liveNote.hidden = false;
          }
        }
      })
      .catch(() => {
        if (destroyed || !retryBtn) return;
        retryBtn.hidden = true;
        if (liveNote) {
          liveNote.textContent = "IA ao vivo indisponível agora";
          liveNote.hidden = false;
        }
      });
  }

  updateLegend();
  updatePeek();
  if (isDesktop()) {
    openPanel();
  } else {
    panelOpen = false;
    if (panelEl) panelEl.hidden = true;
    stageCard?.classList.remove("has-panel");
    updatePeek();
  }
  root.querySelectorAll<HTMLElement>(".pro-tool-btn").forEach((b) => b.classList.toggle("is-unlocked", pro));

  return {
    destroy(): void {
      destroyed = true;
      tree?.destroy();
      root.removeEventListener("click", onClick);
      root.removeEventListener("change", onChange);
      document.removeEventListener("keydown", onDocumentKeydown);
      panelEl?.removeEventListener("pointerdown", onPanelPointerDown);
      window.removeEventListener("pointermove", onPanelPointerMove);
      window.removeEventListener("pointerup", onPanelPointerUp);
      window.removeEventListener("pointercancel", onPanelPointerUp);
      printRoot.remove();
    },
  };
}
