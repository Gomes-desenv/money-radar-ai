import { ApiError, checkHealth, fetchDemoReport, requestAnalysis } from "./api";
import type { AppContext, GenerationTask, ViewHandle } from "./context";
import type { AnalyzeResponse, ReportMeta, StoredMap, UserInput } from "./types";
import { DEMO_NOTICE, EXAMPLE_INPUT, EXAMPLE_META, FALLBACK_REPORT } from "./sample";
import { makeStoredMap, normalizeReport } from "./report";
import { escapeHtml } from "./format";
import { brandHtml, icon } from "./icons";
import { RadarTree } from "./radar-tree";
import * as store from "./store";

const STAGES = [
  "Lendo seus números…",
  "Investigando causas prováveis…",
  "Cultivando caminhos…",
  "Destacando o melhor e o pior caminho…",
];
const STAGE_DELAYS = [0, 780, 1500, 2300];
const MIN_ANALYZE_MS = 2700;
const MIN_EXAMPLE_MS = 1800;
const EXPECTED_MS = 4300;
const LONG_WAIT_MS = 11000;
const LONG_WAIT_MS_2 = 24000;

function builtinExampleResponse(): AnalyzeResponse {
  return {
    report: normalizeReport(FALLBACK_REPORT, EXAMPLE_INPUT),
    meta: {
      mode: "demo",
      example: true,
      model: EXAMPLE_META.model,
      generatedAt: new Date().toISOString(),
      notice: DEMO_NOTICE,
    },
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, Math.max(0, ms)));
}

function isAutoFallbackError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.kind === "network" || error.kind === "timeout") return true;
  if (error.kind === "http" && (error.status === 404 || error.status === 405)) return true;
  return false;
}

function errorMessageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Não conseguimos gerar seu mapa agora. Tente novamente em instantes.";
}

export function mountGeneration(root: HTMLElement, ctx: AppContext, initialTask: GenerationTask): ViewHandle {
  let task: GenerationTask = { ...initialTask, input: { ...initialTask.input } };
  let destroyed = false;
  let attempt = 0;
  let phase: "working" | "done" | "error" = "working";
  let workStart = performance.now();
  let expected = EXPECTED_MS;
  let progressRaf = 0;
  let navTimer = 0;
  let tree: RadarTree | null = null;
  let currentProgress = 6;
  let stageIndex = 0;

  root.innerHTML = `
    <div class="gen-view">
      <header class="gen-header">
        <div class="container gen-header-inner">
          ${brandHtml({ href: "#/", size: 32, className: "brand--gen" })}
          <span class="gen-secure">${icon("shield", 15)}<span>Raio-x seguro · sem CPF ou senha de banco</span></span>
        </div>
      </header>
      <main class="container gen-grid">
        <section class="gen-copy" aria-labelledby="gen-title">
          <p class="eyebrow" id="gen-eyebrow">Analisando seus números</p>
          <h1 class="gen-title" id="gen-title" tabindex="-1">Cultivando <em>o seu mapa.</em></h1>
          <p class="gen-lead" id="gen-lead">A IA está lendo o que você contou para desenhar os caminhos até o seu objetivo.</p>
          <ol class="gen-stages" id="gen-stages">
            ${STAGES.map(
              (label, i) => `
              <li class="gen-stage" data-stage="${i}">
                <span class="gen-stage-marker" aria-hidden="true"><span class="gen-stage-num">${i + 1}</span><span class="gen-stage-check">${icon("check", 13)}</span></span>
                <span class="gen-stage-label">${escapeHtml(label)}</span>
              </li>`,
            ).join("")}
          </ol>
          <div class="gen-progress" id="gen-progress" role="progressbar" aria-label="Progresso da análise" aria-valuemin="0" aria-valuemax="100" aria-valuenow="6">
            <span id="gen-progress-fill"></span>
          </div>
          <p class="gen-note" id="gen-note">${icon("lock", 14)}<span>Ao gerar, seus números são enviados ao Google Gemini apenas para produzir esta análise e não ficam guardados no servidor. O mapa fica salvo neste navegador.</span></p>
          <div class="gen-error" id="gen-error" role="alert" hidden></div>
        </section>
        <section class="gen-visual" aria-label="Prévia ilustrativa do mapa">
          <div class="gen-canvas-wrap">
            <canvas id="gen-canvas" class="radar-canvas" aria-hidden="true"></canvas>
          </div>
          <div class="gen-visual-caption">
            <span class="chip chip--demo"><span class="chip-dot" aria-hidden="true"></span>Prévia ilustrativa</span>
            <span>O seu mapa abre no próximo passo</span>
          </div>
        </section>
      </main>
    </div>
  `;

  const $ = <T extends HTMLElement = HTMLElement>(sel: string): T | null => root.querySelector<T>(sel);
  const eyebrowEl = $("#gen-eyebrow");
  const titleEl = $("#gen-title");
  const leadEl = $("#gen-lead");
  const progressEl = $("#gen-progress");
  const progressFill = $("#gen-progress-fill");
  const errorEl = $("#gen-error");
  const noteEl = $("#gen-note");
  const stageEls = Array.from(root.querySelectorAll<HTMLElement>(".gen-stage"));
  const canvas = root.querySelector<HTMLCanvasElement>("#gen-canvas");

  if (canvas) {
    try {
      tree = new RadarTree({
        canvas,
        report: FALLBACK_REPORT,
        compact: true,
        interactive: false,
        animate: true,
        initialRoute: null,
      });
    } catch {
      tree = null;
    }
  }

  /* ------------------------------ pintura da UI --------------------------- */

  const paint = (now: number): void => {
    const elapsed = now - workStart;
    let p: number;
    if (phase === "done") {
      p = 100;
    } else if (phase === "error") {
      p = currentProgress;
    } else {
      p = Math.min(93, 6 + (elapsed / expected) * 82);
      if (elapsed > expected) p = Math.min(94, p + Math.min(4, ((elapsed - expected) / 5000) * 4));
    }
    currentProgress = p;
    if (progressFill) progressFill.style.width = `${p.toFixed(1)}%`;
    progressEl?.setAttribute("aria-valuenow", String(Math.round(p)));

    if (phase === "working") {
      let nextStage = 0;
      for (let i = 0; i < STAGE_DELAYS.length; i++) if (elapsed >= STAGE_DELAYS[i]) nextStage = i;
      stageIndex = nextStage;
      stageEls.forEach((el, i) => {
        el.classList.toggle("is-done", i < stageIndex);
        el.classList.toggle("is-active", i === stageIndex);
      });
      if (leadEl) {
        if (elapsed >= LONG_WAIT_MS_2) {
          leadEl.textContent = "Quase lá: a IA está revisando os detalhes finais do seu mapa. Obrigado pela paciência.";
        } else if (elapsed >= LONG_WAIT_MS) {
          leadEl.textContent = "A IA está pensando com calma. Isso pode levar até um minuto — o seu mapa aparece aqui assim que ficar pronto.";
        }
      }
    }
  };

  const loopProgress = (): void => {
    if (destroyed || phase !== "working") return;
    paint(performance.now());
    progressRaf = requestAnimationFrame(loopProgress);
  };

  const startProgress = (): void => {
    cancelAnimationFrame(progressRaf);
    workStart = performance.now();
    phase = "working";
    currentProgress = 6;
    stageIndex = 0;
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.innerHTML = "";
    }
    if (noteEl) noteEl.hidden = false;
    stageEls.forEach((el, i) => {
      el.classList.toggle("is-done", false);
      el.classList.toggle("is-active", i === 0);
    });
    paint(workStart);
    progressRaf = requestAnimationFrame(loopProgress);
  };

  const setDonePaint = (): void => {
    phase = "done";
    cancelAnimationFrame(progressRaf);
    stageEls.forEach((el) => {
      el.classList.remove("is-active");
      el.classList.add("is-done");
    });
    paint(performance.now());
  };

  const resetCopy = (mode: GenerationTask["mode"]): void => {
    if (eyebrowEl) eyebrowEl.textContent = mode === "example" ? "Mapa de exemplo" : "Analisando seus números";
    if (titleEl) titleEl.innerHTML = mode === "example" ? "Abrindo o <em>mapa de exemplo.</em>" : "Cultivando <em>o seu mapa.</em>";
    if (leadEl) {
      leadEl.textContent =
        mode === "example"
          ? "Buscando o mapa de exemplo gerado pela IA para você explorar o produto por dentro."
          : "A IA está lendo o que você contou para desenhar os caminhos até o seu objetivo.";
    }
  };

  /* ------------------------------ navegação ------------------------------- */

  const finishWithMap = async (record: StoredMap, minMs: number, myAttempt: number): Promise<void> => {
    store.saveMap(record);
    store.clearDraft();
    // Mantém a animação de crescimento e o progresso rodando pelo tempo mínimo antes de concluir.
    const remaining = Math.max(0, minMs - (performance.now() - workStart));
    await wait(remaining);
    if (destroyed || myAttempt !== attempt) return;
    setDonePaint();
    if (titleEl) titleEl.innerHTML = "Seu mapa está <em>pronto.</em>";
    if (leadEl) leadEl.textContent = "Abrindo o seu mapa…";
    await wait(420);
    if (destroyed || myAttempt !== attempt) return;
    ctx.openMap(record.id);
  };

  const showError = (error: unknown, myAttempt: number): void => {
    if (destroyed || myAttempt !== attempt) return;
    phase = "error";
    cancelAnimationFrame(progressRaf);
    const message = errorMessageOf(error);
    const retryAfter = error instanceof ApiError ? error.retryAfter : undefined;
    const errorCode = error instanceof ApiError ? error.code : undefined;
    const waitLabel =
      retryAfter && retryAfter >= 3600
        ? `cerca de ${Math.max(1, Math.round(retryAfter / 3600))} h`
        : retryAfter && retryAfter >= 120
          ? `cerca de ${Math.max(2, Math.round(retryAfter / 60))} min`
          : retryAfter && retryAfter > 0
            ? `cerca de ${retryAfter} ${retryAfter === 1 ? "segundo" : "segundos"}`
            : "";
    const hint =
      errorCode === "daily_limit"
        ? "O limite de hoje terminou; o contador reinicia à meia-noite de Brasília. Seus dados continuam preenchidos no raio-x."
        : waitLabel
          ? `Você pode tentar de novo em ${waitLabel}. Seus dados continuam preenchidos no raio-x.`
          : "Seus dados continuam preenchidos no raio-x — nada foi perdido.";
    if (titleEl) titleEl.innerHTML = "O mapa não cresceu <em>desta vez.</em>";
    if (eyebrowEl) eyebrowEl.textContent = "Algo interrompeu a análise";
    if (leadEl) leadEl.textContent = "Não foi possível concluir a análise com IA agora. Você pode tentar novamente ou explorar o mapa de exemplo enquanto isso.";
    if (errorEl) {
      errorEl.hidden = false;
      errorEl.innerHTML = `
        <div class="gen-error-card">
          <span class="gen-error-icon" aria-hidden="true">${icon("alert", 22)}</span>
          <div class="gen-error-body">
            <strong>O que aconteceu</strong>
            <p class="gen-error-message">${escapeHtml(message)}</p>
            <p class="gen-error-hint">${escapeHtml(hint)}</p>
          </div>
          <div class="gen-error-actions">
            <button class="btn btn--primary" type="button" data-gen="retry">${icon("refresh", 17)}<span>Tentar novamente</span></button>
            <button class="btn btn--outline" type="button" data-gen="example">${icon("play", 15)}<span>Abrir mapa de exemplo</span></button>
          </div>
        </div>
      `;
    }
    window.setTimeout(() => {
      if (destroyed || myAttempt !== attempt) return;
      errorEl?.querySelector<HTMLButtonElement>("[data-gen='retry']")?.focus({ preventScroll: true });
    }, 40);
  };

  /* ------------------------------ execuções ------------------------------- */

  const runExample = async (reason?: string): Promise<void> => {
    const myAttempt = ++attempt;
    task = { mode: "example", input: { ...EXAMPLE_INPUT } };
    resetCopy("example");
    startProgress();
    tree?.replay();
    const minMs = MIN_EXAMPLE_MS;

    let response: AnalyzeResponse;
    try {
      response = await fetchDemoReport();
    } catch {
      response = builtinExampleResponse();
    }
    if (destroyed || myAttempt !== attempt) return;
    const baseMeta: ReportMeta = {
      ...response.meta,
      mode: "demo",
      example: true,
      notice: response.meta.notice || DEMO_NOTICE,
    };
    const meta: ReportMeta = reason
      ? { ...baseMeta, fallback: true, fallbackReason: reason, notice: DEMO_NOTICE }
      : baseMeta;
    const record = makeStoredMap(response.report, EXAMPLE_INPUT, meta, { isExample: true });
    const existing = store.listMaps().find((m) => m.isExample);
    const saved = existing ? store.saveExampleMap({ ...record, id: existing.id }) : store.saveExampleMap(record);
    await wait(minMs);
    if (destroyed || myAttempt !== attempt) return;
    setDonePaint();
    if (titleEl) titleEl.innerHTML = "Mapa de exemplo <em>pronto.</em>";
    if (leadEl) leadEl.textContent = "Abrindo o mapa de exemplo…";
    await wait(320);
    if (destroyed || myAttempt !== attempt) return;
    ctx.openMap(saved.id);
  };

  const runAnalyze = async (): Promise<void> => {
    const myAttempt = ++attempt;
    const input: UserInput = { ...task.input };
    resetCopy("analyze");
    startProgress();
    tree?.replay();
    const minMs = MIN_ANALYZE_MS;

    // Consulta o health em paralelo (não bloqueia nem impede a análise).
    const healthPromise = checkHealth().catch(() => null);

    let response: AnalyzeResponse | null = null;
    let failure: unknown = null;
    try {
      response = await requestAnalysis(input);
    } catch (error) {
      failure = error;
    }
    if (destroyed || myAttempt !== attempt) return;

    if (response) {
      const health = await healthPromise;
      if (destroyed || myAttempt !== attempt) return;
      const meta: ReportMeta = {
        ...response.meta,
        generatedAt: response.meta.generatedAt || new Date().toISOString(),
        ...(response.meta.mode === "live" && !response.meta.model && health?.model ? { model: health.model } : {}),
        ...(response.meta.mode === "demo" ? { example: true, notice: response.meta.notice || DEMO_NOTICE } : {}),
      };
      const record = makeStoredMap(response.report, input, meta);
      await finishWithMap(record, minMs, myAttempt);
      return;
    }

    // Falha na análise: erro de rede/timeout/serviço ausente -> fallback demo claro.
    if (isAutoFallbackError(failure)) {
      const reason = errorMessageOf(failure);
      let demo: AnalyzeResponse;
      try {
        demo = await fetchDemoReport();
      } catch {
        demo = builtinExampleResponse();
      }
      if (destroyed || myAttempt !== attempt) return;
      const meta: ReportMeta = {
        ...demo.meta,
        mode: "demo",
        example: true,
        fallback: true,
        fallbackReason: reason,
        notice: DEMO_NOTICE,
        generatedAt: new Date().toISOString(),
      };
      const record = makeStoredMap(demo.report, input, meta);
      await finishWithMap(record, minMs, myAttempt);
      return;
    }

    // Erro HTTP com mensagem do servidor (429, 503, 504, 502...): mostra a mensagem real.
    showError(failure, myAttempt);
  };

  const startTask = (): void => {
    if (task.mode === "example") void runExample();
    else void runAnalyze();
  };

  const onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-gen]") : null;
    if (!target) return;
    const action = target.dataset.gen;
    if (action === "retry") {
      window.clearTimeout(navTimer);
      task = { ...initialTask, input: { ...initialTask.input } };
      void runAnalyze();
    } else if (action === "example") {
      window.clearTimeout(navTimer);
      void runExample();
    }
  };
  root.addEventListener("click", onClick);

  startTask();

  return {
    destroy(): void {
      destroyed = true;
      attempt += 1;
      cancelAnimationFrame(progressRaf);
      window.clearTimeout(navTimer);
      root.removeEventListener("click", onClick);
      tree?.destroy();
    },
  };
}
