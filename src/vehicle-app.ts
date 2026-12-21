/// <reference types="vite/client" />
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./styles.css";
import "./openllm/webview-src/graph.css";
import "./vehicle.css";
import { GraphView, defaultGraphSettings, DEFAULT_TYPE_COLORS, EDGE_STYLES, TYPE_GROUP_LABELS, TYPE_LABELS } from "./openllm/webview-src/graph";
import type { GraphData } from "./openllm/types";
import { formatRate, perspectives } from "./planner";
import { buildVehicleMap, MAX_GENERATION } from "./vehicle-graph";
import type { PlanResource } from "./planner";
import { criteria, criteriaFor, detectTopic, topicOf, topics } from "./topics";
import type { CriterionId, Weights } from "./topics";
import type { VehicleScenario } from "./vehicle-graph";
import { createVehicleMotion } from "./vehicle-motion";
import { createLoader } from "./vehicle-loader";
import { createDropdown } from "./vehicle-ui";

const SCREENS = ["inicio", "cenario", "mapa"] as const;
type Screen = (typeof SCREENS)[number];
const DEFAULT_ACCENT = "#9bd9ff";
const RISK_COLOR = "#7891a8";

const root = document.querySelector("#app");
if (!root) throw new Error("Nexora: elemento raiz ausente.");
root.innerHTML = `
  <main class="vehicle-app" id="nexora" data-cursor="off">
    <div class="nx-frame" aria-hidden="true"></div>
    <div class="nx-aurora" aria-hidden="true"><span></span><span></span><span></span></div>
    <div class="nx-cursor-light" aria-hidden="true"></div>
    <nav class="vehicle-topbar" aria-label="Navegação principal">
      <a class="vehicle-brand" href="#inicio"><span aria-hidden="true">✦</span>Nexora</a>
      <div class="nx-tabs">
        <a href="#inicio" data-screen-link="inicio">Início</a>
        <a href="#cenario" data-screen-link="cenario">Cenário</a>
        <a href="#mapa" data-screen-link="mapa">Mapa</a>
      </div>
      <div class="vehicle-topbar-tools">
        <div class="nx-dropdown">
          <button id="examples-toggle" class="nx-chip" type="button">Exemplos <span aria-hidden="true">▾</span></button>
          <div id="examples-menu" class="nx-menu">
            <button type="button" role="menuitem" class="nx-menu-item" data-example="ferrari"><strong>Ferrari azul</strong><small>Perfil de 27 anos, renda de R$ 10 mil</small></button>
            <button type="button" role="menuitem" class="nx-menu-item" data-example="popular"><strong>Carro popular</strong><small>Todos os dados de cálculo informados</small></button>
            <button type="button" role="menuitem" class="nx-menu-item" data-example="apartamento"><strong>Apartamento</strong><small>Imóvel com custos de condomínio e IPTU</small></button>
            <button type="button" role="menuitem" class="nx-menu-item" data-example="dividas"><strong>Quitar cartão</strong><small>Dívida com pesos de prazo e segurança</small></button>
            <button type="button" role="menuitem" class="nx-menu-item" data-example="viagem"><strong>Viagem ao Japão</strong><small>Meta de lazer com prazo flexível</small></button>
            <button type="button" role="menuitem" class="nx-menu-item" data-example="english"><strong>Aprender inglês</strong><small>Esforço em horas por semana e duração em anos</small></button>
          </div>
        </div>
        <button id="open-help" class="nx-chip" type="button">Como funciona</button>
        <button id="pause-motion" class="nx-chip" type="button" aria-pressed="false">Pausar animações</button>
      </div>
    </nav>

    <section class="nx-screen" id="screen-inicio" aria-labelledby="hero-title">
      <header class="vehicle-intro">
        <div class="vehicle-intro-copy">
          <p class="vehicle-kicker"><span class="nx-pulse-dot" aria-hidden="true"></span>Planejador de metas · 10 assuntos · local</p>
          <h1 id="hero-title">Veja os caminhos <em>antes de decidir.</em></h1>
          <p>Metas diferentes pedem recursos diferentes: algumas exigem dinheiro, outras horas de dedicação e constância. Escolha um assunto, modele seu ponto de partida e compare rotas, prazos e riscos num mapa vivo. Sem IA e sem enviar seus dados.</p>
          <div class="vehicle-actions">
            <a class="vehicle-primary" href="#cenario" data-magnetic>Montar meu cenário <span aria-hidden="true">→</span></a>
            <button type="button" class="vehicle-secondary" id="load-example" data-magnetic>Ver exemplo Ferrari azul</button>
          </div>
          <dl class="nx-stats">
            <div><dt>Pontos iniciais</dt><dd>62</dd></div>
            <div><dt>Assuntos</dt><dd>10</dd></div>
            <div><dt>Gerações</dt><dd>+3</dd></div>
            <div><dt>Dados enviados</dt><dd>0</dd></div>
          </dl>
        </div>
        <figure class="vehicle-blueprint nx-glow">
          <div class="blueprint-stars" aria-hidden="true"></div>
          <figcaption><span>Mapa de possibilidades</span><span>Prévia</span></figcaption>
          <svg viewBox="0 0 480 258" aria-hidden="true" focusable="false">
            <g class="blueprint-grid">
              <path d="M24 129H456 M240 12V246"/>
              <circle cx="240" cy="129" r="44"/><circle cx="240" cy="129" r="79"/>
              <circle cx="240" cy="129" r="112"/>
            </g>
            <g class="blueprint-links" fill="none" stroke-width="2">
              <path pathLength="1" stroke="#8fd5ff" d="M240 129 176 91 113 43 45 68"/>
              <path pathLength="1" stroke="#8fd5ff" d="M240 129 161 116 102 98 45 68"/>
              <path pathLength="1" stroke="#8fd5ff" d="M240 129 161 148 105 165 45 68"/>
              <path pathLength="1" stroke="#8fd5ff" d="M240 129 176 174 111 214 45 68"/>
              <path pathLength="1" stroke="#7891a8" stroke-dasharray="4 5" d="M240 129 307 88 371 64 431 42 M240 129 314 115 366 106 434 95 M240 129 314 145 366 153 434 164 M240 129 307 174 371 195 431 219"/>
            </g>
            <g fill="#edf9ff"><circle cx="176" cy="91" r="4"/><circle cx="113" cy="43" r="4"/><circle cx="45" cy="68" r="6"/><circle cx="161" cy="116" r="4"/><circle cx="102" cy="98" r="4"/><circle cx="161" cy="148" r="4"/><circle cx="105" cy="165" r="4"/><circle cx="176" cy="174" r="4"/><circle cx="111" cy="214" r="4"/></g>
            <g fill="#a9bbcc"><circle cx="307" cy="88" r="4"/><circle cx="431" cy="42" r="5"/><circle cx="314" cy="115" r="4"/><circle cx="434" cy="95" r="5"/><circle cx="314" cy="145" r="4"/><circle cx="434" cy="164" r="5"/><circle cx="307" cy="174" r="4"/><circle cx="431" cy="219" r="5"/></g>
            <circle cx="240" cy="129" r="12" fill="#10243c" stroke="#8fd5ff"/>
            <circle cx="240" cy="129" r="5" fill="#e2f2ff"/>
          </svg>
          <div class="blueprint-legend"><span>4 rotas para a meta</span><span>4 cenários de risco</span></div>
        </figure>
      </header>

      <section class="nx-section" aria-labelledby="proposal-title">
        <p class="vehicle-kicker">A proposta</p>
        <h2 id="proposal-title">Transforme uma meta <em>em próximos passos.</em></h2>
        <p class="nx-lead">Comprar um veículo pode exigir dinheiro; aprender um idioma pode exigir centenas de horas ao longo de anos. O Nexora deixa você escolher o recurso principal, explicita as estimativas e transforma o plano em caminhos que podem ser comparados e ajustados.</p>
        <div class="nx-cards nx-cards-3" data-reveal>
          <article class="nx-card nx-glow"><span class="nx-card-index">01 · Problema</span><h3>Uma estimativa isolada esconde o caminho</h3><p>Um número não mostra etapas, dependências, ritmos sustentáveis nem os riscos de cada escolha. Fica difícil comparar alternativas.</p></article>
          <article class="nx-card nx-glow"><span class="nx-card-index">02 · Abordagem</span><h3>Um mapa determinístico</h3><p>As mesmas entradas geram sempre o mesmo mapa. Nada é sorteado e nada é inferido por IA: tudo vem de regras explícitas.</p></article>
          <article class="nx-card nx-glow"><span class="nx-card-index">03 · Resultado</span><h3>Compare antes de agir</h3><p>Quatro rotas até a meta e quatro desvios de risco, com ritmo de avanço, prazo estimado e demanda recorrente.</p></article>
        </div>
      </section>

      <section class="nx-section" aria-labelledby="how-title">
        <p class="vehicle-kicker">Como funciona</p>
        <h2 id="how-title">Quatro passos, <em>um mapa vivo.</em></h2>
        <ol class="nx-steps" data-reveal>
          <li class="nx-glow"><b>Descreva o cenário</b><span>Escolha dinheiro ou horas de dedicação e informe disponibilidade, progresso atual, esforço total e demanda recorrente se souber.</span></li>
          <li class="nx-glow"><b>O cálculo é feito no navegador</b><span>Cada rota usa uma fração do recurso disponível. Horas semanais são convertidas em semanas, meses ou anos; a estimativa é sua, não inventada pelo app.</span></li>
          <li class="nx-glow"><b>Explore os dois lados</b><span>À esquerda, rotas que levam à meta. À direita, desvios tracejados em azul-acinzentado que terminam em outro destino.</span></li>
          <li class="nx-glow"><b>Aumente as opções</b><span>Até três gerações extras abrem novos ramos nos dois lados, chegando a 110 pontos, sem perder o que já foi explorado.</span></li>
        </ol>
      </section>

      <section class="nx-section nx-split" aria-labelledby="read-title">
        <div>
          <p class="vehicle-kicker">Leitura do mapa</p>
          <h2 id="read-title">Cada rota revela <em>um ritmo.</em></h2>
          <p class="nx-lead">O mapa usa uma paleta azul-noite de constelação: pontos claros, ligações discretas e uma trilha quase branca da origem ao ponto selecionado. Desvios tracejados sinalizam os caminhos de risco sem depender de um arco-íris de cores.</p>
        </div>
        <ul class="nx-route-list" data-reveal>
          <li style="--c:#8fd5ff"><b>Mais rápida</b><span>100% do recurso disponível</span></li>
          <li style="--c:#8fd5ff"><b>Ritmo constante</b><span>75% do recurso, com margem preservada</span></li>
          <li style="--c:#8fd5ff"><b>Ritmo sustentável</b><span>40% do recurso e mais espaço para outras prioridades</span></li>
          <li style="--c:#8fd5ff"><b>Equilibrada</b><span>60% do recurso, dividido com outras prioridades</span></li>
          <li style="--c:#7891a8"><b>Desvios de risco</b><span>Atalhos tracejados que levam a outro destino</span></li>
        </ul>
      </section>

      <section class="nx-section" aria-labelledby="principles-title">
        <p class="vehicle-kicker">Princípios</p>
        <h2 id="principles-title">Feito para <em>confiar.</em></h2>
        <div class="nx-cards nx-cards-4" data-reveal>
          <article class="nx-card nx-glow"><h3>100% local</h3><p>Nenhum dado sai do seu computador. Não há servidor, conta nem rastreamento.</p></article>
          <article class="nx-card nx-glow"><h3>Determinístico</h3><p>Mesmo cenário, mesmo mapa. Você pode repetir, revisar e comparar com segurança.</p></article>
          <article class="nx-card nx-glow"><h3>Transparente</h3><p>O percentual de dados mostra quanto do cálculo foi informado; não é probabilidade de sucesso.</p></article>
          <article class="nx-card nx-glow"><h3>Sem promessas</h3><p>É uma ferramenta de planejamento, não uma recomendação financeira ou de crédito.</p></article>
        </div>
      </section>

      <section class="nx-section nx-faq" aria-labelledby="faq-title">
        <p class="vehicle-kicker">Perguntas frequentes</p>
        <h2 id="faq-title">Antes de <em>começar.</em></h2>
        <details class="nx-disclosure"><summary>Meus dados saem do computador?</summary><p>Não. O mapa é calculado no navegador e nada é enviado. Ao fechar a página, os valores digitados não ficam salvos.</p></details>
        <details class="nx-disclosure"><summary>Por que não usa inteligência artificial?</summary><p>Para que o resultado seja reproduzível e explicável. Cada ponto do mapa vem de uma regra fixa, então você sabe exatamente de onde ele veio.</p></details>
        <details class="nx-disclosure"><summary>O prazo considera juros ou pausas?</summary><p>Não. No modo financeiro, não considera juros, inflação ou rendimento. No modo de dedicação, supõe o ritmo semanal informado e não prevê pausas; use o resultado para comparar caminhos, não como promessa.</p></details>
        <details class="nx-disclosure"><summary>O que acontece se eu não souber um valor?</summary><p>Deixe em branco. O mapa continua sendo gerado, mas indica o que falta para estimar o prazo e reduz o percentual de dados informados.</p></details>
      </section>

      <section class="nx-cta nx-glow" aria-labelledby="cta-title">
        <h2 id="cta-title">Pronto para ver <em>seus caminhos?</em></h2>
        <p>Leva menos de um minuto. Comece com um exemplo ou com os seus números.</p>
        <div class="vehicle-actions">
          <a class="vehicle-primary" href="#cenario" data-magnetic>Montar meu cenário <span aria-hidden="true">→</span></a>
          <button type="button" class="vehicle-secondary" data-example="popular" data-magnetic>Ver exemplo carro popular</button>
        </div>
      </section>
    </section>

    <section class="nx-screen" id="screen-cenario" aria-labelledby="scenario-title" hidden>
      <div class="nx-scenario">
      <form id="plan-form" class="vehicle-panel nx-glow">
        <p class="vehicle-kicker">01 / Ponto de partida</p>
        <h2 id="scenario-title" tabindex="-1">Seu <em>cenário</em></h2>
        <div class="vehicle-fields" data-stagger>
          <label class="nx-wide">Meta desejada<input name="goal" maxlength="100" required placeholder="Ex.: comprar um apartamento, aprender inglês, treinar para uma maratona"></label>
          <label class="nx-wide">Assunto<select name="topic" id="topic-select"></select><small class="nx-field-hint" id="topic-hint"></small></label>
          <label class="nx-wide">Recurso principal
            <select name="resource" id="resource-select">
              <option value="money">Dinheiro (R$)</option>
              <option value="hours">Tempo de dedicação (horas)</option>
            </select>
            <small class="nx-field-hint" id="resource-hint"></small>
          </label>
          <label><span id="capacity-label">Sobra mensal após despesas (R$)</span><input name="capacity" type="number" min="0" max="1000000000" step="0.01"></label>
          <label><span id="progress-label">Valor já reservado (R$)</span><input name="progress" type="number" min="0" max="1000000000" step="0.01"></label>
          <label><span id="target-label">Valor da meta (R$)</span><input name="target" type="number" min="0" max="1000000000" step="0.01"></label>
          <label><span id="recurring-label">Custo anual recorrente (R$)</span><input name="recurring" type="number" min="0" max="1000000000" step="0.01"><small class="nx-field-hint" id="cost-hint"></small></label>
        </div>
        <fieldset class="nx-weights-form" id="weights-form">
          <legend>Pesos do assunto <small id="weights-origin">automáticos</small></legend>
          <div class="nx-sliders" id="weight-sliders"></div>
          <button type="button" class="nx-chip" id="reset-weights">Restaurar pesos do assunto</button>
        </fieldset>
        <details class="nx-disclosure" id="context-details">
          <summary>Contexto pessoal <small>opcional · não entra no cálculo</small></summary>
          <div class="vehicle-fields">
            <label>Perfil<input name="profile" maxlength="160" placeholder="Ocupação e contexto"></label>
            <label>Renda informada (R$)<input name="income" type="number" min="0" max="1000000000" step="0.01"></label>
          </div>
        </details>
        <p class="nx-hint">Campos em branco são desconhecidos; use zero somente quando o valor real for zero. As horas e os valores são estimativas informadas por você.</p>
        <button type="submit" data-magnetic>Gerar mapa <span aria-hidden="true">→</span></button>
      </form>
      <aside class="vehicle-panel nx-guide" aria-labelledby="guide-title">
        <p class="vehicle-kicker">Guia</p>
        <h3 id="guide-title">O que cada campo significa</h3>
        <dl class="nx-glossary">
          <div><dt>Meta desejada</dt><dd>Nome da meta. Aparece como destino final à esquerda do mapa e define o assunto automaticamente.</dd></div>
          <div><dt>Assunto</dt><dd>O tema selecionado define etapas próprias. Selecione dinheiro ou horas conforme o recurso que quer planejar nesta simulação.</dd></div>
          <div><dt>Pesos</dt><dd>Importância de custo ou carga semanal, prazo, segurança ou sustentabilidade, flexibilidade, qualidade e impacto. Reordenam as rotas pela pontuação ponderada.</dd></div>
          <div><dt>Disponibilidade</dt><dd>No modo financeiro, é a sobra mensal após despesas. No modo de dedicação, são as horas livres realistas por semana.</dd></div>
          <div><dt>Progresso atual</dt><dd>Dinheiro que já está reservado ou horas de dedicação já realizadas. É descontado do total informado.</dd></div>
          <div><dt>Meta total</dt><dd>Valor total em reais ou esforço total estimado em horas. No modo de dedicação, informe o total incluindo o que já realizou.</dd></div>
          <div><dt>Demanda recorrente</dt><dd>Custo anual no modo financeiro ou horas semanais que podem ser necessárias para manter a meta depois de alcançá-la.</dd></div>
        </dl>
        <details class="nx-disclosure">
          <summary>Como a estimativa é calculada</summary>
          <p id="resource-formula">Aporte mensal = sobra mensal × fração da rota. Prazo = (valor − reserva) ÷ aporte, arredondado para cima. Juros, reajustes e rendimentos não entram.</p>
        </details>
        <details class="nx-disclosure">
          <summary>Como a pontuação é calculada</summary>
          <p>Cada rota tem uma nota fixa de 0 a 1 em seis critérios; o prazo usa os meses calculados quando todos são conhecidos. Pontuação = Σ(peso × nota) ÷ Σpesos × 100. Mesmos dados, mesma pontuação.</p>
        </details>
        <details class="nx-disclosure">
          <summary>Exemplo rápido</summary>
          <p id="resource-example">Sobra de R$ 1.500, reserva de R$ 12.000 e preço de R$ 72.000: na rota mais rápida faltam R$ 60.000, ou 40 meses de aporte.</p>
        </details>
      </aside>
      </div>
    </section>

    <section class="nx-screen" id="screen-mapa" aria-labelledby="map-title" hidden>
      <div class="nx-map-empty vehicle-panel nx-glow" id="map-empty">
        <p class="vehicle-kicker">02 / Árvore de decisões</p>
        <h2>Nenhum mapa ainda</h2>
        <p>Monte um cenário ou abra um exemplo para gerar a árvore.</p>
        <a class="vehicle-primary" href="#cenario" data-magnetic>Ir para o cenário</a>
      </div>
      <div class="nx-map" id="map-content" hidden>
        <div class="vehicle-map-controls vehicle-panel nx-glow">
          <div class="nx-map-title">
            <p class="vehicle-kicker">02 / Árvore de decisões</p>
            <h2 id="map-title" tabindex="-1">Escolha um <em>lado</em></h2>
            <p id="generation-status" role="status"></p>
          </div>
          <div class="map-actions">
            <div class="nx-dropdown">
              <button id="go-left" type="button" class="nx-side nx-side-goal">← Meta <span aria-hidden="true">▾</span></button>
              <div id="route-summary" class="nx-menu"></div>
            </div>
            <div class="nx-dropdown">
              <button id="go-right" type="button" class="nx-side nx-side-risk">Risco → <span aria-hidden="true">▾</span></button>
              <div id="risk-summary" class="nx-menu nx-menu-risk"></div>
            </div>
            <button id="back-point" type="button" disabled>Voltar</button>
            <button id="generate-branches" type="button" disabled>Aumentar opções</button>
            <button id="coverage-chip" type="button" class="nx-chip">Dados</button>
            <span class="nx-chip nx-topic-chip" id="topic-chip">Assunto</span>
            <button id="fullscreen" type="button" class="nx-chip" aria-pressed="false">⛶ Tela cheia</button>
            <span class="nx-keys" aria-hidden="true"><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>Enter</kbd></span>
          </div>
        </div>
        <div class="nx-map-body">
          <div id="vehicle-graph"></div>
          <p class="nx-map-hint">Selecione um ponto para acender a trilha desde a origem · desvios tracejados indicam risco · setas navegam · Enter avança · Backspace volta · Shift+setas movem a câmera · F enquadra · roda para zoom</p>
          <div class="nx-map-panels">
            <aside class="vehicle-panel nx-glow" id="step-details" aria-live="polite"><h2>Detalhes do ponto</h2><p>Selecione um ponto no grafo ou na lista.</p></aside>
            <section class="vehicle-panel nx-glow nx-weights" aria-labelledby="weights-title">
              <p class="vehicle-kicker">Pesos por assunto</p>
              <h3 id="weights-title">Pontuação <em>ponderada</em></h3>
              <div class="nx-weights-body">
                <svg id="weights-radar" class="nx-radar" viewBox="-130 -118 260 236" role="img" aria-label="Radar dos pesos e da rota selecionada"></svg>
                <ol class="nx-ranking" id="route-ranking"></ol>
              </div>
              <p class="nx-hint" id="weights-note"></p>
            </section>
            <section class="vehicle-panel nx-glow nx-compare" aria-labelledby="compare-title">
              <p class="vehicle-kicker">Comparativo</p>
              <h3 id="compare-title">As quatro rotas lado a lado</h3>
              <div class="nx-table-wrap">
                <table class="nx-table">
                  <thead><tr><th scope="col">Rota</th><th scope="col">Pontuação</th><th scope="col" id="resource-share-heading">Sobra usada</th><th scope="col" id="resource-rate-heading">Aporte</th><th scope="col">Prazo</th><th scope="col" id="resource-recurring-heading">Custo recorrente</th><th scope="col">Desvio de risco</th></tr></thead>
                  <tbody id="route-table"></tbody>
                </table>
              </div>
              <div class="nx-read" data-reveal>
                <div><b>Esquerda</b><span>Rotas que levam à meta.</span></div>
                <div><b>Direita</b><span>Desvios que terminam em outro destino.</span></div>
                <div><b>Pontos grandes</b><span>Destinos finais de cada caminho.</span></div>
                <div><b>Linha acesa</b><span>Caminho até o ponto selecionado.</span></div>
              </div>
            </section>
          </div>
        </div>
      </div>
      <p id="graph-notice" role="status"></p>
    </section>

    <dialog id="help-dialog" class="nx-dialog" aria-labelledby="help-title">
      <header><p class="vehicle-kicker">Guia rápido</p><h2 id="help-title">Como <em>funciona</em></h2></header>
      <p>O mapa é calculado no seu navegador, de forma determinística. O assunto e o recurso escolhido definem etapas, estimativas e pesos; as rotas são ordenadas pela pontuação ponderada. A partida fica no centro; a meta, à esquerda; os desvios de risco, à direita.</p>
      <ul class="nx-legend">
        <li style="--c:#8fd5ff"><b>Trilha clara</b> caminho selecionado desde a origem</li>
        <li style="--c:#7891a8"><b>Traço contínuo</b> rota para a meta</li>
        <li style="--c:#7891a8"><b>Traço tracejado</b> desvio de risco</li>
        <li style="--c:#edf9ff"><b>Ponto branco</b> etapa ou destino</li>
      </ul>
      <details class="nx-disclosure">
        <summary>Atalhos do grafo</summary>
        <p>No mapa: ← e → andam pelo caminho (à esquerda rumo à meta, à direita rumo ao risco), ↑ e ↓ trocam de ramo, Enter avança ou explora, Backspace volta, Shift+setas movem a câmera, F enquadra e o botão Tela cheia amplia o grafo (Esc sai).</p>
      </details>
      <button type="button" class="nx-dialog-close" data-close>Entendi</button>
    </dialog>
    <dialog id="coverage-dialog" class="nx-dialog" aria-labelledby="coverage-title">
      <header><p class="vehicle-kicker">Cálculo</p><h2 id="coverage-title">Confiabilidade dos <em>dados</em></h2></header>
      <div class="nx-meter" aria-hidden="true"><span id="coverage-meter"></span></div>
      <p id="coverage">Preencha ou carregue um cenário para começar.</p>
      <button type="button" class="nx-dialog-close" data-close>Fechar</button>
    </dialog>
  </main>`;

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Nexora: elemento obrigatório ausente: ${selector}`);
  return element;
}

const app = required<HTMLElement>(".vehicle-app");
const form = required<HTMLFormElement>("#plan-form");
const summary = required<HTMLDivElement>("#route-summary");
const riskSummary = required<HTMLDivElement>("#risk-summary");
const coverage = required<HTMLParagraphElement>("#coverage");
const coverageMeter = required<HTMLElement>("#coverage-meter");
const coverageChip = required<HTMLButtonElement>("#coverage-chip");
const details = required<HTMLElement>("#step-details");
const routeTable = required<HTMLTableSectionElement>("#route-table");
const notice = required<HTMLElement>("#graph-notice");
const generate = required<HTMLButtonElement>("#generate-branches");
const back = required<HTMLButtonElement>("#back-point");
const goLeft = required<HTMLButtonElement>("#go-left");
const goRight = required<HTMLButtonElement>("#go-right");
const generationStatus = required<HTMLElement>("#generation-status");
const mapEmpty = required<HTMLElement>("#map-empty");
const mapContent = required<HTMLElement>("#map-content");
const helpDialog = required<HTMLDialogElement>("#help-dialog");
const coverageDialog = required<HTMLDialogElement>("#coverage-dialog");
const topicSelect = required<HTMLSelectElement>("#topic-select");
const resourceSelect = required<HTMLSelectElement>("#resource-select");
const capacityLabel = required<HTMLElement>("#capacity-label");
const progressLabel = required<HTMLElement>("#progress-label");
const targetLabel = required<HTMLElement>("#target-label");
const recurringLabel = required<HTMLElement>("#recurring-label");
const topicHint = required<HTMLElement>("#topic-hint");
const costHint = required<HTMLElement>("#cost-hint");
const resourceHint = required<HTMLElement>("#resource-hint");
const resourceFormula = required<HTMLElement>("#resource-formula");
const resourceExample = required<HTMLElement>("#resource-example");
const resourceShareHeading = required<HTMLElement>("#resource-share-heading");
const resourceRateHeading = required<HTMLElement>("#resource-rate-heading");
const resourceRecurringHeading = required<HTMLElement>("#resource-recurring-heading");
const sliders = required<HTMLElement>("#weight-sliders");
const weightsOrigin = required<HTMLElement>("#weights-origin");
const topicChip = required<HTMLElement>("#topic-chip");
const radar = required<SVGSVGElement>("#weights-radar");
const ranking = required<HTMLOListElement>("#route-ranking");
const weightsNote = required<HTMLElement>("#weights-note");
const fullscreenButton = required<HTMLButtonElement>("#fullscreen");
const listeners = new AbortController();
const signal = listeners.signal;
let currentMap: GraphData | null = null;
let scenario: VehicleScenario | null = null;
const explored = new Set<string>();
let generation = 0;
let selected = "origin";
const history: string[] = [];
let screen: Screen | null = null;
let weightsTouched = false;
let scored: ReturnType<typeof buildVehicleMap>["routes"] = [];
type ResourceFieldName = "capacity" | "progress" | "target" | "recurring";
type ResourceValues = Record<ResourceFieldName, string>;
const resourceFields: ResourceFieldName[] = ["capacity", "progress", "target", "recurring"];
const savedResourceValues: Record<PlanResource, ResourceValues> = {
  money: { capacity: "", progress: "", target: "", recurring: "" },
  hours: { capacity: "", progress: "", target: "", recurring: "" },
};
let currentResource: PlanResource = "money";

const trailStyles = {
  concept: { pulse: "comet", speed: 0.9 },
  entity: { pulse: "comet", speed: 0.9 },
  source: { pulse: "comet", speed: 0.9 },
  synthesis: { pulse: "comet", speed: 0.9 },
} as const;
for (const route of perspectives) {
  DEFAULT_TYPE_COLORS[route.type] = route.color;
  TYPE_LABELS[route.type] = TYPE_GROUP_LABELS[route.type] = route.title;
  const style = trailStyles[route.type];
  EDGE_STYLES[route.type] = { dash: [], pulse: style.pulse, speed: style.speed };
}
TYPE_LABELS.overview = TYPE_GROUP_LABELS.overview = "Partida";
TYPE_LABELS.query = TYPE_GROUP_LABELS.query = "Objetivo";
TYPE_LABELS.other = TYPE_GROUP_LABELS.other = "Caminho de risco";
DEFAULT_TYPE_COLORS.overview = DEFAULT_TYPE_COLORS.query = "#dff4ff";
DEFAULT_TYPE_COLORS.other = RISK_COLOR;
EDGE_STYLES.other = { dash: [6, 5], pulse: "comet", speed: 0.9 };

const graphHost = required<HTMLElement>("#vehicle-graph");
// Caminhos só iluminados: sem setas de direção.
const graph = new GraphView(graphHost, { ...defaultGraphSettings(), arrows: false }, {
  onOpenPage: showPoint,
  onSettingsChange: () => {},
  onNotice: (_kind, message) => { notice.textContent = message; },
});
const motion = createVehicleMotion(app, required("#pause-motion"), (reduced) => graph.setReducedMotion(reduced));
import.meta.hot?.dispose(() => { listeners.abort(); motion.dispose(); graph.destroy(); });

function parseScreen(hash: string): Screen {
  const name = hash.replace("#", "");
  return (SCREENS as readonly string[]).includes(name) ? (name as Screen) : "inicio";
}

function showScreen(next: Screen, focus?: HTMLElement): void {
  if (next === screen) {
    focus?.focus({ preventScroll: true });
    return;
  }
  const from = screen ? required<HTMLElement>(`#screen-${screen}`) : null;
  const to = required<HTMLElement>(`#screen-${next}`);
  screen = next;
  app.dataset.screen = next;
  for (const link of app.querySelectorAll<HTMLAnchorElement>("[data-screen-link]")) {
    if (link.dataset.screenLink === next) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (`#${next}` !== location.hash) {
    if (from) window.history.pushState(null, "", `#${next}`);
    else window.history.replaceState(null, "", `#${next}`);
  }
  motion.screen(from, to, () => {
    for (const name of SCREENS) required<HTMLElement>(`#screen-${name}`).hidden = name !== next;
    window.scrollTo({ top: 0 });
    if (next === "mapa") graph.onShown();
    else setFullscreen(false);
    (focus ?? to.querySelector<HTMLElement>("h1, h2[tabindex]"))?.focus({ preventScroll: true });
  });
}

function navigateTo(id: string): void {
  graph.focusNode(id);
  showPoint(id);
}

function pointColor(type: string): string {
  if (type === "overview") return DEFAULT_ACCENT;
  return DEFAULT_TYPE_COLORS[type] ?? DEFAULT_ACCENT;
}

function showPoint(id: string, record = true): void {
  const map = currentMap;
  if (!map) throw new Error("Nexora: selecione um cenário antes de navegar.");
  const point = map.nodes.find((node) => node.id === id);
  if (!point) throw new Error(`Nexora: ponto desconhecido: ${id}`);
  graph.setSelectedPath(id);
  if (record && selected !== id) history.push(selected);
  selected = id;
  back.disabled = history.length === 0;
  motion.setAccent(pointColor(point.type));
  if (perspectives.some(({ type }) => type === point.type)) renderWeights(point.type);
  details.classList.toggle("risk-details", point.type === "other");
  const kicker = document.createElement("p");
  kicker.className = "vehicle-kicker";
  kicker.textContent = point.terminal ? "Destino final" : TYPE_LABELS[point.type] ?? "Ponto";
  const title = document.createElement("h2");
  title.textContent = point.title;
  title.tabIndex = -1;
  const description = document.createElement("p");
  description.textContent = point.summary;
  details.replaceChildren(kicker, title, description);

  const next = map.edges.filter(({ source }) => source === id);
  if (next.length > 0) {
    const disclosure = document.createElement("details");
    disclosure.className = "nx-disclosure";
    disclosure.open = true;
    const label = document.createElement("summary");
    label.textContent = `Próximos pontos (${next.length})`;
    const navigation = document.createElement("nav");
    navigation.className = "step-navigation";
    navigation.setAttribute("aria-label", "Próximos pontos");
    for (const { target } of next) {
      const step = map.nodes.find((node) => node.id === target);
      if (!step) throw new Error(`Nexora: destino desconhecido: ${target}`);
      const button = document.createElement("button");
      button.type = "button";
      button.style.setProperty("--route-color", pointColor(step.type));
      button.textContent = step.title;
      button.addEventListener("click", () => {
        navigateTo(step.id);
        details.querySelector("h2")?.focus({ preventScroll: true });
      });
      navigation.append(button);
    }
    disclosure.append(label, navigation);
    details.append(disclosure);
  }

  if (generation === 0 && perspectives.some(({ id: routeId }) => routeId === id) && !explored.has(id)) {
    const expand = document.createElement("button");
    expand.type = "button";
    expand.className = "step-expand";
    expand.textContent = "Explorar ramo adicional";
    expand.addEventListener("click", () => {
      explored.add(id);
      renderPlan(id);
      details.querySelector("h2")?.focus({ preventScroll: true });
    });
    details.append(expand);
  }
  notice.textContent = `Ponto selecionado: ${point.title}`;
  motion.enter(Array.from(details.children), { opacity: 0, y: 7, filter: "blur(4px)" }, { opacity: 1, y: 0, filter: "blur(0px)", stagger: 0.045 });
}

const SVG = "http://www.w3.org/2000/svg";
const RADAR_RADIUS = 86;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

function radarPoint(index: number, value: number): [number, number] {
  const angle = (Math.PI * 2 * index) / criteria.length - Math.PI / 2;
  return [Math.cos(angle) * RADAR_RADIUS * value, Math.sin(angle) * RADAR_RADIUS * value];
}

const polygon = (values: readonly number[]) => values.map((value, index) => radarPoint(index, value).map((n) => n.toFixed(1)).join(",")).join(" ");

/** Radar com os pesos do assunto e as notas da rota do ponto selecionado, mais a classificação das rotas. */
function renderWeights(focusType?: string): void {
  if (scored.length === 0) return;
  const weights = scenario?.weights ?? topicOf("geral").weights;
  const activeCriteria = criteriaFor(scenario?.plan.resource ?? currentResource);
  const route = scored.find(({ type }) => type === focusType) ?? scored.find(({ rank }) => rank === 1) ?? scored[0];
  const top = Math.max(1, ...activeCriteria.map(({ id }) => weights[id]));
  const children: SVGElement[] = [];
  for (const ring of [0.25, 0.5, 0.75, 1]) children.push(svg("polygon", { class: "nx-radar-ring", points: polygon(activeCriteria.map(() => ring)) }));
  activeCriteria.forEach(({ label }, index) => {
    const [x, y] = radarPoint(index, 1);
    children.push(svg("line", { class: "nx-radar-axis", x1: 0, y1: 0, x2: x.toFixed(1), y2: y.toFixed(1) }));
    const [lx, ly] = radarPoint(index, 1.2);
    const text = svg("text", { x: lx.toFixed(1), y: (ly + 3).toFixed(1), "text-anchor": Math.abs(lx) < 8 ? "middle" : lx > 0 ? "start" : "end" });
    text.textContent = label.split(" ")[0];
    children.push(text);
  });
  children.push(svg("polygon", { class: "nx-radar-weights", points: polygon(activeCriteria.map(({ id }) => weights[id] / top)) }));
  const shape = svg("polygon", { class: "nx-radar-route", points: polygon(activeCriteria.map(({ id }) => route.notes[id])) });
  shape.style.setProperty("--route-color", route.color);
  children.push(shape);
  radar.replaceChildren(...children);
  radar.setAttribute("aria-label", `Radar: pesos do assunto e notas da rota ${route.title}`);
  motion.enter([shape], { opacity: 0, scale: 0.6, transformOrigin: "0px 0px" }, { opacity: 1, scale: 1, duration: 0.45 });

  ranking.replaceChildren(...[...scored].sort((a, b) => a.rank - b.rank).map((item) => {
    const li = document.createElement("li");
    li.style.setProperty("--route-color", item.color);
    li.classList.toggle("is-active", item.id === route.id);
    const button = document.createElement("button");
    button.type = "button";
    const name = document.createElement("span");
    name.textContent = `${item.rank}º ${item.title}`;
    const value = document.createElement("b");
    value.textContent = `${item.score}`;
    const bar = document.createElement("i");
    bar.style.setProperty("--score", `${item.score}%`);
    button.append(name, value, bar);
    button.addEventListener("click", () => navigateTo(item.id));
    li.append(button);
    return li;
  }));
  const strongest = [...route.parts].sort((a, b) => b.points - a.points).slice(0, 2)
    .map(({ id }) => activeCriteria.find((criterion) => criterion.id === id)?.label.toLowerCase()).join(" e ");
  weightsNote.textContent = `${route.title}: ${route.score}/100. Mais pontos vêm de ${strongest}. Área clara = pesos; área colorida = notas da rota.`;
}

function field(name: string): HTMLInputElement {
  const input = form.elements.namedItem(name);
  if (!(input instanceof HTMLInputElement)) throw new Error(`Nexora: campo desconhecido: ${name}`);
  return input;
}

function readMoney(name: string): number | null {
  const input = field(name);
  return input.value === "" ? null : Math.round(input.valueAsNumber * 100);
}

function selectedResource(): PlanResource {
  if (resourceSelect.value === "money" || resourceSelect.value === "hours") return resourceSelect.value;
  throw new Error(`Nexora: recurso desconhecido: ${resourceSelect.value}`);
}

function readResource(name: ResourceFieldName): number | null {
  const input = field(name);
  if (input.value === "") return null;
  return Math.round(input.valueAsNumber * (currentResource === "money" ? 100 : 60));
}

function syncResourceUi(): void {
  const hours = currentResource === "hours";
  capacityLabel.textContent = hours ? "Horas livres por semana" : "Sobra mensal após despesas (R$)";
  progressLabel.textContent = hours ? "Horas de dedicação já realizadas" : "Valor já reservado (R$)";
  targetLabel.textContent = hours ? "Esforço total estimado (horas)" : "Valor da meta (R$)";
  recurringLabel.textContent = hours ? "Dedicação recorrente após a meta (h/semana)" : "Custo anual recorrente (R$)";
  for (const name of resourceFields) field(name).step = hours ? "0.25" : "0.01";
  resourceHint.textContent = hours
    ? "Informe disponibilidade e esforço em horas; o mapa converte o ritmo semanal em semanas, meses ou anos."
    : "Informe valores em reais. A renda, se preenchida no contexto, não é usada como sobra.";
  costHint.textContent = hours
    ? "Opcional: horas por semana que talvez sejam necessárias para manter o resultado."
    : resolvedTopic().costHint;
  resourceFormula.textContent = hours
    ? "Horas por semana = horas livres × fração da rota. Prazo = (esforço total − horas já dedicadas) ÷ horas semanais, arredondado para cima. A estimativa supõe um ritmo constante e não inclui pausas."
    : "Aporte mensal = sobra mensal × fração da rota. Prazo = (valor da meta − valor já reservado) ÷ aporte, arredondado para cima. Juros, reajustes e rendimentos não entram.";
  resourceExample.textContent = hours
    ? "Com 8 horas livres por semana, 120 horas já dedicadas e um esforço total estimado de 960 horas: na rota mais rápida faltam 840 horas, cerca de 105 semanas (aproximadamente 2 anos e 1 mês), sem prever pausas."
    : "Sobra de R$ 1.500, reserva de R$ 12.000 e meta de R$ 72.000: na rota mais rápida faltam R$ 60.000, ou 40 meses de aporte.";
  resourceShareHeading.textContent = hours ? "Tempo livre usado" : "Sobra usada";
  resourceRateHeading.textContent = hours ? "Dedicação semanal" : "Aporte";
  resourceRecurringHeading.textContent = hours ? "Demanda semanal" : "Custo recorrente";

  for (const { id, label, hint } of criteriaFor(currentResource)) {
    const input = weightInput(id);
    const wrapper = input.closest("label");
    const name = wrapper?.querySelector<HTMLElement>(".nx-slider-name");
    if (!wrapper || !name) throw new Error(`Nexora: controle de peso ausente: ${id}`);
    name.textContent = label;
    wrapper.title = hint;
  }
}

function changeResource(): void {
  const next = selectedResource();
  if (next !== currentResource) {
    for (const name of resourceFields) savedResourceValues[currentResource][name] = field(name).value;
    currentResource = next;
    for (const name of resourceFields) field(name).value = savedResourceValues[currentResource][name];
  }
  syncResourceUi();
  syncTopic();
}

function submitPlan(): void {
  const goal = field("goal").value.trim();
  if (!goal) {
    field("goal").setCustomValidity("Informe a meta desejada.");
    field("goal").reportValidity();
    return;
  }
  scenario = {
    goal,
    topic: resolvedTopic().id,
    weights: readWeights(),
    profile: field("profile").value.trim(),
    income: readMoney("income"),
    plan: {
      resource: currentResource,
      capacity: readResource("capacity"),
      progress: readResource("progress"),
      target: readResource("target"),
      recurring: readResource("recurring"),
    },
  };
  explored.clear();
  generation = 0;
  history.length = 0;
  mapEmpty.hidden = true;
  mapContent.hidden = false;
  renderPlan("origin", true);
  showScreen("mapa", required<HTMLElement>("#map-title"));
}

function menuItem(title: string, meta: string, color: string, onPick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("role", "menuitem");
  button.className = "nx-menu-item";
  button.style.setProperty("--route-color", color);
  const strong = document.createElement("strong");
  strong.textContent = title;
  const small = document.createElement("small");
  small.textContent = meta;
  button.append(strong, small);
  button.addEventListener("click", onPick);
  return button;
}

function renderPlan(focus: string, resetPositions = false): void {
  if (!scenario) throw new Error("Nexora: nenhum cenário gerado.");
  const { plan } = scenario;
  const { data, routes, topic } = buildVehicleMap(scenario, explored, generation);
  scored = routes;
  for (const route of routes) TYPE_LABELS[route.type] = TYPE_GROUP_LABELS[route.type] = route.title;
  topicChip.textContent = `Assunto · ${topic.label} · ${plan.resource === "money" ? "R$" : "h/sem"}`;
  const previous = resetPositions ? null : new Set(currentMap?.nodes.map(({ id }) => id));
  currentMap = data;
  generate.disabled = generation >= MAX_GENERATION;
  generationStatus.textContent = `${generation === 0 ? "Mapa inicial" : `Geração ${generation}/${MAX_GENERATION}`} · ${data.nodes.length} pontos${generate.disabled ? " · limite" : ""}`;
  const missing = routes[0].missing;
  const known = 4 - missing.length - Number(plan.recurring === null);
  coverageChip.textContent = `Dados ${known * 25}%`;
  coverageMeter.style.transform = `scaleX(${known / 4})`;
  coverage.textContent = `${known}/4 dados de cálculo informados (${known * 25}% de preenchimento; não é probabilidade). ${
    missing.length ? `Para estimar o prazo, informe: ${missing.join(", ")}.` :
      plan.resource === "money" ? "Prazo calculado sem juros, reajustes ou rendimento." :
        "Prazo estimado com dedicação semanal constante; pausas e mudanças de ritmo não estão incluídas."
  } ${plan.recurring === null ? "Demanda recorrente não informada." : ""}`;

  summary.replaceChildren(...routes.map((route) => menuItem(`${route.rank}º ${route.title}`, `${route.score} pts · ${route.estimate} · ${route.contributionLabel}`, route.color, () => navigateTo(route.id))));
  routeTable.replaceChildren(...routes.map((route) => {
    const row = document.createElement("tr");
    row.style.setProperty("--route-color", route.color);
    const head = document.createElement("th");
    head.scope = "row";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "nx-route-link";
    open.textContent = route.title;
    open.addEventListener("click", () => {
      navigateTo(route.id);
      graphHost.scrollIntoView({ behavior: motion.reduced() ? "auto" : "smooth", block: "center" });
    });
    head.append(open);
    const ownership = route.recurringDemand === null ? route.ownership :
      `${route.ownership} · ${formatRate(route.recurringDemand, plan.resource)}`;
    const risk = document.createElement("button");
    risk.type = "button";
    risk.className = "nx-route-link nx-risk-link";
    risk.textContent = route.riskTitle;
    risk.addEventListener("click", () => {
      navigateTo(route.riskId);
      graphHost.scrollIntoView({ behavior: motion.reduced() ? "auto" : "smooth", block: "center" });
    });
    const riskCell = document.createElement("td");
    riskCell.append(risk);
    const contribution = route.contributionLabel.replace(/^(Aporte|Dedicação): /, "");
    row.append(head, ...[`${route.score}/100 · ${route.rank}º`, `${route.share}%`, contribution, route.estimate, ownership].map((text) => {
      const cell = document.createElement("td");
      cell.textContent = text;
      return cell;
    }), riskCell);
    return row;
  }));
  riskSummary.replaceChildren(...routes.map((route) => menuItem(route.riskTitle, "Desvio que não leva à meta", RISK_COLOR, () => navigateTo(route.riskId))));
  goLeft.disabled = false;
  goRight.disabled = false;
  graph.setSelectedPath(null);
  graph.setSpotlight(null);
  graph.setData(data, resetPositions);
  graph.onShown();
  if (previous) graph.highlightNewNodes(data.nodes.filter(({ id }) => !previous.has(id)).map(({ id }) => id));
  renderWeights();
  motion.enter([generationStatus, coverageChip, topicChip], { scale: 0.94, opacity: 0.4 }, { scale: 1, opacity: 1, stagger: 0.05 });
  showPoint(focus, false);
}

interface Example {
  goal: string;
  resource?: PlanResource;
  capacity?: string;
  progress?: string;
  target?: string;
  recurring?: string;
  profile?: string;
  income?: string;
}

const examples: Record<string, Example> = {
  ferrari: { profile: "Brasileiro, 27 anos, trabalha no banco como assistente 3", goal: "Comprar uma Ferrari azul", income: "10000" },
  popular: { goal: "Comprar um carro popular", capacity: "1500", progress: "12000", target: "72000", recurring: "9000" },
  apartamento: { goal: "Comprar um apartamento de 2 quartos", capacity: "4000", progress: "80000", target: "450000", recurring: "9600" },
  dividas: { goal: "Quitar o cartão de crédito", capacity: "1200", progress: "2000", target: "18000", recurring: "0" },
  viagem: { goal: "Viajar para o Japão nas férias", capacity: "1800", progress: "6000", target: "28000", recurring: "0" },
  english: { goal: "Aprender inglês com conversação avançada", resource: "hours", capacity: "8", progress: "120", target: "960", recurring: "2" },
};

function loadExample(kind: string): void {
  const values = examples[kind];
  if (!values) throw new Error(`Nexora: exemplo desconhecido: ${kind}`);
  form.reset();
  field("goal").setCustomValidity("");
  for (const resource of ["money", "hours"] as const) {
    for (const name of resourceFields) savedResourceValues[resource][name] = "";
  }
  currentResource = values.resource ?? "money";
  resourceSelect.value = currentResource;
  field("goal").value = values.goal;
  for (const name of resourceFields) field(name).value = values[name] ?? "";
  field("profile").value = values.profile ?? "";
  field("income").value = values.income ?? "";
  weightsTouched = false;
  syncResourceUi();
  syncTopic();
  submitPlan();
}

function resolvedTopic() {
  return topicOf(topicSelect.value || detectTopic(field("goal").value));
}

function weightInput(id: CriterionId): HTMLInputElement {
  return required<HTMLInputElement>(`#weight-${id}`);
}

function readWeights(): Weights {
  return Object.fromEntries(criteria.map(({ id }) => [id, weightInput(id).valueAsNumber])) as Weights;
}

function setWeights(weights: Weights): void {
  for (const { id } of criteria) {
    const input = weightInput(id);
    input.value = String(weights[id]);
    paintSlider(input);
  }
}

function paintSlider(input: HTMLInputElement): void {
  input.style.setProperty("--value", `${input.valueAsNumber}%`);
  const output = input.parentElement?.querySelector("output");
  if (output) output.textContent = input.value;
}

/** Atualiza assunto detectado, dicas e pesos automáticos enquanto o usuário digita. */
function syncTopic(): void {
  const detected = topicOf(detectTopic(field("goal").value));
  topicSelect.options[0].textContent = `Automático (detectado: ${detected.label})`;
  const topic = resolvedTopic();
  topicHint.textContent = currentResource === "hours"
    ? `Etapas para planejar dedicação, marcos e ritmo sustentável; assunto detectado: ${topic.label.toLowerCase()}.`
    : topic.checks
      ? `Etapas próprias de ${topic.label.toLowerCase()}; alternativa: ${topic.alternative.toLowerCase()}.`
      : `Etapas detalhadas de ${topic.label.toLowerCase()}; alternativa: ${topic.alternative.toLowerCase()}.`;
  if (currentResource === "money") costHint.textContent = topic.costHint;
  if (!weightsTouched) setWeights(topic.weights);
  weightsOrigin.textContent = weightsTouched ? "ajustados por você" : `automáticos · ${topic.label}`;
}

topicSelect.append(new Option("Automático", ""), ...topics.map((topic) => new Option(topic.label, topic.id)));
sliders.replaceChildren(...criteria.map(({ id, label, hint }) => {
  const wrap = document.createElement("label");
  wrap.className = "nx-slider";
  wrap.title = hint;
  const name = document.createElement("span");
  name.className = "nx-slider-name";
  name.textContent = label;
  const output = document.createElement("output");
  const input = document.createElement("input");
  input.type = "range";
  input.min = "0";
  input.max = "100";
  input.step = "5";
  input.id = `weight-${id}`;
  input.name = `weight-${id}`;
  input.setAttribute("aria-describedby", "weights-origin");
  input.addEventListener("input", () => {
    weightsTouched = true;
    paintSlider(input);
    weightsOrigin.textContent = "ajustados por você";
  }, { signal });
  const small = document.createElement("small");
  small.textContent = hint;
  wrap.append(name, output, input, small);
  return wrap;
}));
syncResourceUi();
syncTopic();

function isFullscreen(): boolean {
  return document.fullscreenElement === mapContent || mapContent.classList.contains("nx-fs");
}

function syncFullscreen(): void {
  const on = isFullscreen();
  fullscreenButton.setAttribute("aria-pressed", String(on));
  fullscreenButton.textContent = on ? "✕ Sair da tela cheia" : "⛶ Tela cheia";
  document.documentElement.classList.toggle("nx-fs-lock", mapContent.classList.contains("nx-fs"));
  requestAnimationFrame(() => {
    graph.resize();
    graph.onShown();
  });
}

function setFullscreen(on: boolean): void {
  if (on === isFullscreen()) return;
  if (!on) {
    if (document.fullscreenElement) void document.exitFullscreen();
    mapContent.classList.remove("nx-fs");
    syncFullscreen();
    return;
  }
  // Sem a API de tela cheia (ou se ela for negada), o mapa ocupa a janela por CSS.
  const fallback = () => { mapContent.classList.add("nx-fs"); syncFullscreen(); };
  if (mapContent.requestFullscreen) mapContent.requestFullscreen().catch(fallback);
  else fallback();
}

function nodeById(id: string) {
  return currentMap?.nodes.find((node) => node.id === id);
}

/** Próximo ponto ao andar no sentido indicado; à esquerda e à direita segue as ligações, para cima e para baixo troca de ramo. */
function nextPoint(key: string): string | null {
  const map = currentMap;
  const current = nodeById(selected);
  if (!map || !current?.layout) return null;
  const { x, y } = current.layout;
  if (selected === "origin" && (key === "ArrowLeft" || key === "ArrowRight")) {
    const best = [...scored].sort((a, b) => a.rank - b.rank)[0];
    return key === "ArrowLeft" ? best.id : best.riskId;
  }
  const near = (ids: Iterable<string>, accept: (dx: number, dy: number) => boolean, cost: (dx: number, dy: number) => number) => {
    let bestId: string | null = null;
    let bestCost = Infinity;
    for (const id of ids) {
      const layout = nodeById(id)?.layout;
      if (!layout || id === selected) continue;
      const dx = layout.x - x;
      const dy = layout.y - y;
      if (!accept(dx, dy)) continue;
      const value = cost(dx, dy);
      if (value < bestCost) { bestCost = value; bestId = id; }
    }
    return bestId;
  };
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const sign = key === "ArrowLeft" ? -1 : 1;
    const linked = map.edges.flatMap(({ source, target }) => source === selected ? [target] : target === selected ? [source] : []);
    return near(linked, (dx) => dx * sign > 0.5, (dx, dy) => Math.abs(dy) * 2 + Math.abs(dx));
  }
  const sign = key === "ArrowUp" ? -1 : 1;
  const side = Math.sign(x);
  return near(map.nodes.map(({ id }) => id), (dx, dy) => dy * sign > 0.5 && Math.sign(x + dx) === side && (x + dx) !== 0, (dx, dy) => Math.abs(dx) * 2.5 + Math.abs(dy));
}

function onMapKey(event: KeyboardEvent): void {
  if (screen !== "mapa" || !currentMap || mapContent.hidden || event.altKey || event.ctrlKey || event.metaKey) return;
  if (document.querySelector("dialog[open]")) return;
  const target = event.target as HTMLElement;
  if (target.closest("input, select, textarea, .nx-menu, [contenteditable]")) return;
  if (event.key === "Escape" && mapContent.classList.contains("nx-fs")) {
    event.preventDefault();
    setFullscreen(false);
    return;
  }
  if (event.shiftKey) return;
  if (event.key.startsWith("Arrow")) {
    const next = nextPoint(event.key);
    event.preventDefault();
    event.stopPropagation();
    if (next) navigateTo(next);
    else notice.textContent = "Não há ponto nessa direção.";
    return;
  }
  if (event.key === "Enter" && !target.closest("button, a, summary")) {
    event.preventDefault();
    if (generation === 0 && perspectives.some(({ id }) => id === selected) && !explored.has(selected)) {
      explored.add(selected);
      renderPlan(selected);
      return;
    }
    const current = nodeById(selected)?.layout;
    const children = currentMap.edges.filter(({ source }) => source === selected).map(({ target }) => nodeById(target)).filter((node) => node?.layout);
    children.sort((a, b) => Math.abs(a!.layout!.y - (current?.y ?? 0)) - Math.abs(b!.layout!.y - (current?.y ?? 0)));
    if (children[0]) navigateTo(children[0].id);
    else notice.textContent = "Destino final: escolha outro ramo com ↑ ↓ ou volte com Backspace.";
    return;
  }
  if (event.key === "Backspace" && !back.disabled) {
    event.preventDefault();
    back.click();
  }
}

const dropdownMotion = (items: HTMLElement[]) => motion.enter(items, { opacity: 0, x: -6 }, { opacity: 1, x: 0, stagger: 0.03, duration: 0.24 });
for (const [toggle, menu] of [[goLeft, summary], [goRight, riskSummary], [required<HTMLButtonElement>("#examples-toggle"), required<HTMLElement>("#examples-menu")]] as const) {
  createDropdown(toggle, menu, (items) => {
    motion.enter([menu], { opacity: 0, y: -6, scale: 0.97, filter: "blur(6px)" }, { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.26 });
    dropdownMotion(items);
  }, signal);
}

for (const dialog of [helpDialog, coverageDialog]) {
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); motion.closeDialog(dialog); }, { signal });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || (event.target as Element).closest("[data-close]")) motion.closeDialog(dialog);
  }, { signal });
}
required("#open-help").addEventListener("click", () => motion.openDialog(helpDialog), { signal });
coverageChip.addEventListener("click", () => motion.openDialog(coverageDialog), { signal });

form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitPlan();
}, { signal });
generate.addEventListener("click", () => {
  generation += 1;
  renderPlan(selected);
}, { signal });
back.addEventListener("click", () => {
  const previous = history.pop();
  if (previous === undefined) throw new Error("Nexora: histórico de navegação vazio.");
  graph.focusNode(previous);
  showPoint(previous, false);
  if (back.disabled) goLeft.focus({ preventScroll: true });
}, { signal });
field("goal").addEventListener("input", () => { field("goal").setCustomValidity(""); syncTopic(); }, { signal });
topicSelect.addEventListener("change", syncTopic, { signal });
resourceSelect.addEventListener("change", changeResource, { signal });
required("#reset-weights").addEventListener("click", () => { weightsTouched = false; syncTopic(); }, { signal });
fullscreenButton.addEventListener("click", () => setFullscreen(!isFullscreen()), { signal });
document.addEventListener("fullscreenchange", syncFullscreen, { signal });
window.addEventListener("keydown", onMapKey, { capture: true, signal });
required("#load-example").addEventListener("click", () => loadExample("ferrari"), { signal });
app.addEventListener("click", (event) => {
  const kind = (event.target as Element).closest<HTMLElement>("[data-example]")?.dataset.example;
  if (kind) loadExample(kind);
}, { signal });
app.addEventListener("click", (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>("a[href^='#']");
  const name = link?.getAttribute("href")?.slice(1);
  if (!link || !name || !(SCREENS as readonly string[]).includes(name)) return;
  event.preventDefault();
  showScreen(name as Screen);
}, { signal });
window.addEventListener("popstate", () => showScreen(parseScreen(location.hash)), { signal });

for (const disclosure of app.querySelectorAll<HTMLDetailsElement>("details")) {
  disclosure.addEventListener("toggle", () => {
    if (disclosure.open) motion.enter(Array.from(disclosure.querySelectorAll(":scope > :not(summary)")), { opacity: 0, y: -6, filter: "blur(4px)" }, { opacity: 1, y: 0, filter: "blur(0px)" });
  }, { signal });
}

// Seções aparecem ao entrar na tela; sem IntersectionObserver ou com movimento reduzido, ficam visíveis.
if (typeof IntersectionObserver !== "undefined") {
  const reveal = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      motion.enter(Array.from(entry.target.children), { opacity: 0, y: 16, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", stagger: 0.07, duration: 0.5 });
    }
  }, { rootMargin: "0px 0px -10% 0px" });
  for (const group of app.querySelectorAll("[data-reveal]")) reveal.observe(group);
  signal.addEventListener("abort", () => reveal.disconnect());
}

const loader = createLoader(document.querySelector<HTMLElement>("#nx-loader"), motion.reduced);
loader.track("Carregando fontes personalizadas", Promise.all([
  document.fonts.load('700 1em "Space Grotesk Variable"'),
  document.fonts.load('italic 400 1em "Instrument Serif"'),
  document.fonts.load('500 1em "JetBrains Mono Variable"'),
]));
loader.track("Preparando motor do grafo", Promise.resolve(graph));
loader.track("Acendendo campo estelar 3D", motion.starsReady);
loader.track("Desenhando primeiro quadro", new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
showScreen(parseScreen(location.hash));
void loader.finish(() => motion.intro());
