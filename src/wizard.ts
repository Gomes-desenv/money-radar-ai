import type { AppContext, ViewHandle } from "./context";
import type { ScenarioMode, UserInput } from "./types";
import { SCENARIO_MODE_LABEL } from "./types";
import { EXAMPLE_INPUT, EXAMPLE_NOTICE } from "./sample";
import {
  brl,
  escapeHtml,
  maskCurrency,
  monthsLabel,
  parseCurrency,
  parseIntSafe,
  percent,
  scenarioModeLabel,
  shorten,
} from "./format";
import { brandHtml, icon } from "./icons";
import * as store from "./store";
import { showToast } from "./ui";

const STEP_NAMES = ["Objetivo", "Renda e reserva", "Custos do mês", "Dívidas e parcelas", "Teste do gasto", "Revisão"];

const EMPTY_INPUT: UserInput = {
  goalTitle: "",
  goalAmount: 0,
  goalMonths: 0,
  income: 0,
  reserve: 0,
  fixedCosts: 0,
  variableSpending: 0,
  debtPayments: 0,
  scenarioTitle: "",
  scenarioAmount: 0,
  scenarioMode: "avista",
  scenarioInstallments: 10,
  notes: "",
};

const GOAL_CHIPS = [
  "Quitar o cartão",
  "Montar minha reserva de emergência",
  "Fazer uma viagem",
  "Comprar algo que quero",
  "Sair do vermelho",
];

const SCENARIO_CHIPS: Array<{ label: string; title: string; mode: ScenarioMode; installments?: number }> = [
  { label: "Parcelar um celular", title: "Parcelar um celular", mode: "parcelado", installments: 10 },
  { label: "Assinatura nova", title: "Assinatura nova todo mês", mode: "mensal" },
  { label: "Trocar de carro", title: "Trocar de carro", mode: "parcelado", installments: 36 },
  { label: "Cortar delivery", title: "Cortar delivery", mode: "corte" },
];

const SCENARIO_MODES: Array<{ value: ScenarioMode; label: string; hint: string; icon: string }> = [
  { value: "avista", label: "À vista", hint: "Uma saída só", icon: "wallet" },
  { value: "parcelado", label: "Parcelado", hint: "Dividido em vezes", icon: "card" },
  { value: "mensal", label: "Todo mês", hint: "Gasto recorrente", icon: "calendar" },
  { value: "corte", label: "Corte mensal", hint: "Economia por mês", icon: "trend-down" },
];

type ErrorMap = Record<string, string>;

interface WizardState {
  input: UserInput;
  step: number;
  errors: ErrorMap;
  noDebtZero: boolean;
}

function sanitizeDraft(raw: Partial<UserInput> | null): UserInput | null {
  if (!raw || typeof raw !== "object") return null;
  const numOr = (v: unknown, fb: number): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fb);
  const strOr = (v: unknown, fb: string): string => (typeof v === "string" ? v : fb);
  const mode: ScenarioMode =
    raw.scenarioMode === "parcelado" || raw.scenarioMode === "mensal" || raw.scenarioMode === "corte" || raw.scenarioMode === "avista"
      ? raw.scenarioMode
      : "avista";
  return {
    goalTitle: strOr(raw.goalTitle, "").slice(0, 120),
    goalAmount: numOr(raw.goalAmount, 0),
    goalMonths: Math.round(numOr(raw.goalMonths, 0)),
    income: numOr(raw.income, 0),
    reserve: numOr(raw.reserve, 0),
    fixedCosts: numOr(raw.fixedCosts, 0),
    variableSpending: numOr(raw.variableSpending, 0),
    debtPayments: numOr(raw.debtPayments, 0),
    scenarioTitle: strOr(raw.scenarioTitle, "").slice(0, 140),
    scenarioAmount: numOr(raw.scenarioAmount, 0),
    scenarioMode: mode,
    scenarioInstallments: mode === "parcelado" ? Math.max(2, Math.round(numOr(raw.scenarioInstallments, 10))) : Math.round(numOr(raw.scenarioInstallments, 10)) || 10,
    notes: strOr(raw.notes, "").slice(0, 900),
  };
}

function hasAnyData(input: UserInput): boolean {
  return Boolean(
    input.goalTitle.trim() ||
      input.goalAmount > 0 ||
      input.income > 0 ||
      input.reserve > 0 ||
      input.fixedCosts > 0 ||
      input.variableSpending > 0 ||
      input.debtPayments > 0 ||
      input.scenarioTitle.trim() ||
      input.scenarioAmount > 0 ||
      input.notes.trim(),
  );
}

function validateStep(step: number, input: UserInput): ErrorMap {
  const e: ErrorMap = {};
  if (step === 1) {
    const title = input.goalTitle.trim();
    if (!title) e.goalTitle = "Dê um nome curto ao seu objetivo — ex.: “Quitar o cartão”.";
    else if (title.length > 120) e.goalTitle = "O objetivo pode ter no máximo 120 caracteres.";
    if (!(input.goalAmount > 0)) e.goalAmount = "Quanto custa esse objetivo? Se ainda não souber, coloque uma estimativa.";
    else if (input.goalAmount > 1_000_000_000) e.goalAmount = "Esse valor parece alto demais. Use um valor em reais até R$ 1 bilhão.";
    if (input.goalMonths < 0 || input.goalMonths > 600 || !Number.isInteger(input.goalMonths)) {
      e.goalMonths = "Use um número inteiro de meses, entre 1 e 600 — ou deixe em branco.";
    }
  } else if (step === 2) {
    if (!(input.income > 0)) e.income = "Me conta quanto entra por mês (já descontados impostos) para o mapa fazer sentido.";
    else if (input.income > 100_000_000) e.income = "Confira a renda: o limite é R$ 100 milhões por mês.";
    if (input.reserve > 1_000_000_000) e.reserve = "Confira o valor guardado: o limite é R$ 1 bilhão.";
  } else if (step === 3) {
    if (!(input.fixedCosts > 0) && !(input.variableSpending > 0)) {
      e.fixedCosts = "Informe seus custos fixos e os gastos do dia a dia — mesmo que sejam estimativas.";
    }
    if (input.fixedCosts > 100_000_000) e.fixedCosts = "Confira os custos fixos: o limite é R$ 100 milhões por mês.";
    if (input.variableSpending > 100_000_000) e.variableSpending = "Confira os gastos do dia a dia: o limite é R$ 100 milhões por mês.";
  } else if (step === 4) {
    if (input.debtPayments > 100_000_000) e.debtPayments = "Confira as parcelas: o limite é R$ 100 milhões por mês.";
  } else if (step === 5) {
    const title = input.scenarioTitle.trim();
    if (!title) e.scenarioTitle = "Conte o que você pensa em comprar ou mudar — ex.: “Parcelar um celular”.";
    else if (title.length > 140) e.scenarioTitle = "O gasto testado pode ter no máximo 140 caracteres.";
    if (!(input.scenarioAmount > 0)) e.scenarioAmount = "Qual é o valor total desse gasto ou mudança?";
    else if (input.scenarioAmount > 1_000_000_000) e.scenarioAmount = "Confira o valor: o limite é R$ 1 bilhão.";
    if (input.scenarioMode === "parcelado") {
      if (!Number.isInteger(input.scenarioInstallments) || input.scenarioInstallments < 2 || input.scenarioInstallments > 360) {
        e.scenarioInstallments = "Escolha entre 2 e 360 parcelas — ou use os botões + e −.";
      }
    }
    if (input.notes.length > 900) e.notes = "As observações podem ter até 900 caracteres.";
  }
  return e;
}

function validateAll(input: UserInput): { errors: ErrorMap; firstStep: number } {
  let errors: ErrorMap = {};
  let firstStep = 0;
  for (let s = 1; s <= 5; s++) {
    const stepErrors = validateStep(s, input);
    if (Object.keys(stepErrors).length > 0) {
      if (!firstStep) {
        firstStep = s;
        errors = stepErrors;
      }
    }
  }
  return { errors, firstStep };
}

function sanitizeForSend(input: UserInput): UserInput {
  return {
    goalTitle: input.goalTitle.trim(),
    goalAmount: Math.round(input.goalAmount * 100) / 100,
    goalMonths: Math.max(0, Math.round(input.goalMonths)),
    income: Math.round(input.income * 100) / 100,
    reserve: Math.round(input.reserve * 100) / 100,
    fixedCosts: Math.round(input.fixedCosts * 100) / 100,
    variableSpending: Math.round(input.variableSpending * 100) / 100,
    debtPayments: Math.round(input.debtPayments * 100) / 100,
    scenarioTitle: input.scenarioTitle.trim(),
    scenarioAmount: Math.round(input.scenarioAmount * 100) / 100,
    scenarioMode: input.scenarioMode,
    scenarioInstallments: input.scenarioMode === "parcelado" ? Math.round(input.scenarioInstallments) : 0,
    notes: input.notes.trim().slice(0, 900),
  };
}

function firstIncompleteStep(input: UserInput): number {
  for (let s = 1; s <= 5; s++) {
    if (Object.keys(validateStep(s, input)).length > 0) return s;
  }
  return hasAnyData(input) ? 6 : 1;
}

function moneyValue(value: number): string {
  return value > 0 ? maskCurrency(String(Math.round(value * 100))) : "";
}

function intValue(value: number): string {
  return value > 0 ? String(Math.round(value)) : "";
}

export function mountWizard(root: HTMLElement, ctx: AppContext): ViewHandle {
  const draft = sanitizeDraft(store.getDraft());
  const state: WizardState = {
    input: draft ?? { ...EMPTY_INPUT },
    step: draft && hasAnyData(draft) ? firstIncompleteStep(draft) : 1,
    errors: {},
    noDebtZero: Boolean(draft && draft.debtPayments === 0 && draft.goalTitle.trim() && draft.income > 0),
  };

  root.innerHTML = `
    <div class="wizard-view">
      <a class="skip-link" href="#wz-main">Pular para o formulário</a>
      <header class="wz-header">
        <div class="container wz-header-inner">
          ${brandHtml({ href: "#/", size: 32, className: "brand--wizard" })}
          <div class="wz-header-actions">
            <button class="btn btn--ghost btn--sm" type="button" data-action="use-example">${icon("sparkles", 16)}<span>Usar exemplo<span class="hide-xs"> completo</span></span></button>
            <button class="btn btn--ghost btn--sm wz-exit" type="button" data-action="exit">${icon("exit", 16)}<span>Sair</span></button>
          </div>
        </div>
        <div class="wz-progress">
          <div class="container">
            <div class="wz-progress-top">
              <span id="wz-step-count">Passo ${state.step} de 6</span>
              <span id="wz-step-name" class="wz-progress-name">${STEP_NAMES[state.step - 1]}</span>
            </div>
            <div class="wz-progress-track" id="wz-progressbar" role="progressbar" aria-valuemin="1" aria-valuemax="6" aria-valuenow="${state.step}" aria-valuetext="Passo ${state.step} de 6: ${STEP_NAMES[state.step - 1]}" aria-label="Progresso do raio-x">
              <span id="wz-progress-fill"></span>
            </div>
            <ol class="wz-step-dots" id="wz-step-dots" aria-hidden="true">
              ${STEP_NAMES.map((n, i) => `<li data-dot="${i + 1}"><span class="wz-dot"></span><span class="wz-dot-label">${n}</span></li>`).join("")}
            </ol>
          </div>
        </div>
      </header>
      <main class="container wz-layout" id="wz-main">
        <div class="wz-main">
          <form class="wz-card" id="wz-form" novalidate autocomplete="off">
            <div id="wz-body"></div>
          </form>
          <p class="wz-footnote">${icon("lock", 14)}<span>Seus números são enviados apenas para gerar a análise (pelo Google Gemini, quando a IA ao vivo está configurada) e não ficam guardados no servidor. O histórico de mapas fica neste navegador.</span></p>
        </div>
        <aside class="wz-aside" aria-label="Resumo do seu mapa">
          <div class="wz-aside-card" id="wz-aside"></div>
        </aside>
      </main>
      <div class="sr-only" id="wz-live" aria-live="polite"></div>
    </div>
  `;

  const bodyEl = root.querySelector<HTMLElement>("#wz-body");
  const asideEl = root.querySelector<HTMLElement>("#wz-aside");
  const liveEl = root.querySelector<HTMLElement>("#wz-live");
  const formEl = root.querySelector<HTMLFormElement>("#wz-form");
  const progressBar = root.querySelector<HTMLElement>("#wz-progressbar");
  const progressFill = root.querySelector<HTMLElement>("#wz-progress-fill");
  const stepCount = root.querySelector<HTMLElement>("#wz-step-count");
  const stepName = root.querySelector<HTMLElement>("#wz-step-name");
  const dots = Array.from(root.querySelectorAll<HTMLElement>("#wz-step-dots li"));

  /* ------------------------------- helpers -------------------------------- */

  const persist = (): void => {
    if (hasAnyData(state.input)) store.saveDraft(state.input);
    else store.clearDraft();
  };

  const announce = (message: string): void => {
    if (liveEl) liveEl.textContent = message;
  };

  const errHtml = (name: string): string => {
    const msg = state.errors[name];
    return msg ? `<p class="field-error" id="err-${name}" data-error-for="${name}">${icon("alert", 14)}<span>${escapeHtml(msg)}</span></p>` : "";
  };

  const invalidAttr = (name: string): string => (state.errors[name] ? 'aria-invalid="true"' : "");

  const describedBy = (name: string, base: string): string => {
    const parts = base.split(" ").filter(Boolean);
    if (state.errors[name]) parts.push(`err-${name}`);
    return parts.join(" ");
  };

  /* ------------------------------ atualização ----------------------------- */

  const updateChrome = (): void => {
    const step = state.step;
    if (progressBar) {
      progressBar.setAttribute("aria-valuenow", String(step));
      progressBar.setAttribute("aria-valuetext", `Passo ${step} de 6: ${STEP_NAMES[step - 1]}`);
    }
    if (progressFill) progressFill.style.width = `${(step / 6) * 100}%`;
    if (stepCount) stepCount.textContent = `Passo ${step} de 6`;
    if (stepName) stepName.textContent = STEP_NAMES[step - 1];
    for (const dot of dots) {
      const n = Number(dot.dataset.dot);
      dot.classList.toggle("is-current", n === step);
      dot.classList.toggle("is-done", n < step);
    }
  };

  const asideHtml = (): string => {
    const i = state.input;
    const costs = i.fixedCosts + i.variableSpending;
    const surplus = i.income - costs - i.debtPayments;
    const hasDebt = i.debtPayments > 0 || state.noDebtZero;
    const goalLine = i.goalTitle.trim()
      ? [shorten(i.goalTitle.trim(), 28), i.goalAmount > 0 ? brl(i.goalAmount) : "", i.goalMonths > 0 ? `${i.goalMonths} meses` : ""]
          .filter(Boolean)
          .join(" · ")
      : "—";
    const scenarioLine = i.scenarioTitle.trim()
      ? `${shorten(i.scenarioTitle.trim(), 24)}${i.scenarioAmount > 0 ? ` · ${brl(i.scenarioAmount)}` : ""}${i.scenarioTitle.trim() && i.scenarioAmount > 0 ? ` ${scenarioModeLabel(i.scenarioMode)}` : ""}`
      : "—";
    return `
      <div class="wz-aside-head">
        <p class="eyebrow">Seu mapa até agora</p>
        <h2>${i.goalTitle.trim() ? escapeHtml(shorten(i.goalTitle.trim(), 48)) : "Seu objetivo aparece aqui"}</h2>
      </div>
      <dl class="wz-summary">
        <div><dt>${icon("target", 14)}<span>Objetivo</span></dt><dd>${escapeHtml(goalLine)}</dd></div>
        <div><dt>${icon("wallet", 14)}<span>Renda mensal</span></dt><dd>${i.income > 0 ? brl(i.income) : "—"}</dd></div>
        <div><dt>${icon("chart", 14)}<span>Custos do mês</span></dt><dd>${costs > 0 ? brl(costs) : "—"}</dd></div>
        <div><dt>${icon("card", 14)}<span>Dívidas e parcelas</span></dt><dd>${hasDebt ? brl(i.debtPayments) : "—"}</dd></div>
        <div><dt>${icon("card", 14)}<span>Teste do gasto</span></dt><dd>${escapeHtml(scenarioLine)}</dd></div>
      </dl>
      ${
        i.income > 0
          ? `<div class="wz-sobra ${surplus >= 0 ? "is-pos" : "is-neg"}">
              <span>Sobra estimada ${icon(surplus >= 0 ? "trend-up" : "trend-down", 14)}</span>
              <strong>${brl(surplus)}<small>/mês</small></strong>
            </div>`
          : ""
      }
      <div class="wz-aside-privacy">
        <span class="wz-aside-lock">${icon("shield", 17)}</span>
        <p>Não pedimos CPF, senha de banco ou cartão. Na análise ao vivo, seus números são processados pelo Google Gemini só para gerar o mapa e não ficam guardados no servidor; o histórico fica neste navegador.</p>
      </div>
      <button class="btn btn--soft btn--block" type="button" data-action="use-example">${icon("sparkles", 16)}<span>Usar exemplo completo</span></button>
      ${hasAnyData(i) ? `<button class="btn btn--ghost btn--block btn--sm" type="button" data-action="start-fresh">Começar do zero</button>` : ""}
    `;
  };

  const updateAside = (): void => {
    if (asideEl) asideEl.innerHTML = asideHtml();
  };

  const clearFieldError = (name: string): void => {
    if (!state.errors[name]) return;
    delete state.errors[name];
    const field = bodyEl?.querySelector<HTMLElement>(`.field[data-field="${name}"]`);
    if (field) {
      field.classList.remove("has-error");
      const control = field.querySelector<HTMLElement>("[aria-invalid='true']");
      control?.removeAttribute("aria-invalid");
      const err = field.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
      err?.remove();
    }
  };

  /* ------------------------------- templates ------------------------------ */

  const navHtml = (): string => {
    const isFirst = state.step === 1;
    const isLast = state.step === 6;
    return `
      <div class="wz-actions">
        <button class="btn btn--ghost" type="button" data-action="back">${icon("arrow-left", 18)}<span>${isFirst ? "Início" : "Voltar"}</span></button>
        ${
          isLast
            ? `<button class="btn btn--primary btn--lg wz-generate" type="submit">${icon("sparkles", 19)}<span>Gerar meu mapa com IA</span>${icon("arrow-right", 19)}</button>`
            : `<button class="btn btn--primary btn--lg" type="submit"><span>Continuar</span>${icon("arrow-right", 19)}</button>`
        }
      </div>
    `;
  };

  const step1Html = (): string => {
    const i = state.input;
    return `
      <header class="wz-step-head">
        <p class="eyebrow">Passo 1 de 6 · Objetivo</p>
        <h1 class="wz-step-title" id="wz-step-title" tabindex="-1">Qual objetivo você quer ver <em>mais perto?</em></h1>
        <p class="wz-step-lead">Pode ser quitar uma dívida, montar uma reserva ou realizar algo. Ele vira o centro do seu mapa.</p>
      </header>
      <div class="wz-field">
        <span class="field-label" id="goal-chips-label">Sugestões para começar</span>
        <div class="chips-wrap" role="group" aria-labelledby="goal-chips-label">
          ${GOAL_CHIPS.map(
            (c) => `<button class="chip-suggest${i.goalTitle.trim().toLowerCase() === c.toLowerCase() ? " is-active" : ""}" type="button" data-action="goal-chip" data-title="${escapeHtml(c)}" aria-pressed="${i.goalTitle.trim().toLowerCase() === c.toLowerCase()}">${escapeHtml(c)}</button>`,
          ).join("")}
        </div>
      </div>
      <div class="field${state.errors.goalTitle ? " has-error" : ""}" data-field="goalTitle">
        <label class="field-label" for="f-goalTitle">Seu objetivo <span class="field-optional">em poucas palavras</span></label>
        <input class="input" id="f-goalTitle" name="goalTitle" type="text" maxlength="120" autocomplete="off" placeholder="Ex.: Quitar o cartão" value="${escapeHtml(i.goalTitle)}" data-text="goalTitle" ${invalidAttr("goalTitle")} aria-describedby="${describedBy("goalTitle", "")}" />
        ${errHtml("goalTitle")}
      </div>
      <div class="field-row">
        <div class="field${state.errors.goalAmount ? " has-error" : ""}" data-field="goalAmount">
          <label class="field-label" for="f-goalAmount">Valor-alvo</label>
          <input class="input" id="f-goalAmount" name="goalAmount" type="text" inputmode="numeric" autocomplete="off" placeholder="R$ 0,00" value="${escapeHtml(moneyValue(i.goalAmount))}" data-money="goalAmount" ${invalidAttr("goalAmount")} aria-describedby="${describedBy("goalAmount", "hint-goalAmount")}" />
          <p class="field-hint" id="hint-goalAmount">Quanto você precisa para completar o objetivo?</p>
          ${errHtml("goalAmount")}
        </div>
        <div class="field${state.errors.goalMonths ? " has-error" : ""}" data-field="goalMonths">
          <label class="field-label" for="f-goalMonths">Prazo em meses <span class="field-optional">opcional</span></label>
          <div class="input-suffix">
            <input class="input" id="f-goalMonths" name="goalMonths" type="text" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="Ex.: 12" value="${escapeHtml(intValue(i.goalMonths))}" data-int="goalMonths" ${invalidAttr("goalMonths")} aria-describedby="${describedBy("goalMonths", "hint-goalMonths")}" />
            <span aria-hidden="true">meses</span>
          </div>
          <p class="field-hint" id="hint-goalMonths">Deixe em branco se ainda não tem prazo.</p>
          ${errHtml("goalMonths")}
        </div>
      </div>
      ${navHtml()}
    `;
  };

  const step2Html = (): string => {
    const i = state.input;
    return `
      <header class="wz-step-head">
        <p class="eyebrow">Passo 2 de 6 · Renda e reserva</p>
        <h1 class="wz-step-title" id="wz-step-title" tabindex="-1">Quanto entra — e quanto você tem <em>guardado hoje?</em></h1>
        <p class="wz-step-lead">Valores aproximados já ajudam. Pense no que cai na conta por mês, já descontados impostos e contribuições.</p>
      </header>
      <div class="field-row">
        <div class="field${state.errors.income ? " has-error" : ""}" data-field="income">
          <label class="field-label" for="f-income">Renda líquida mensal</label>
          <input class="input input--big" id="f-income" name="income" type="text" inputmode="numeric" autocomplete="off" placeholder="R$ 0,00" value="${escapeHtml(moneyValue(i.income))}" data-money="income" ${invalidAttr("income")} aria-describedby="${describedBy("income", "hint-income")}" />
          <p class="field-hint" id="hint-income">Salário, freelas e benefícios recorrentes, já líquidos.</p>
          ${errHtml("income")}
        </div>
        <div class="field${state.errors.reserve ? " has-error" : ""}" data-field="reserve">
          <label class="field-label" for="f-reserve">Quanto tem guardado hoje <span class="field-optional">opcional</span></label>
          <input class="input input--big" id="f-reserve" name="reserve" type="text" inputmode="numeric" autocomplete="off" placeholder="R$ 0,00" value="${escapeHtml(moneyValue(i.reserve))}" data-money="reserve" ${invalidAttr("reserve")} aria-describedby="${describedBy("reserve", "hint-reserve")}" />
          <p class="field-hint" id="hint-reserve">Poupança, conta digital, dinheiro em espécie. Se ainda não tem, deixe em branco.</p>
          ${errHtml("reserve")}
        </div>
      </div>
      ${navHtml()}
    `;
  };

  const step3Html = (): string => {
    const i = state.input;
    return `
      <header class="wz-step-head">
        <p class="eyebrow">Passo 3 de 6 · Custos do mês</p>
        <h1 class="wz-step-title" id="wz-step-title" tabindex="-1">Para onde o seu dinheiro <em>já vai todo mês?</em></h1>
        <p class="wz-step-lead">Separe o que é conta fixa do que varia conforme o mês. Não precisa ser exato — uma boa estimativa basta.</p>
      </header>
      <div class="field-row">
        <div class="field${state.errors.fixedCosts ? " has-error" : ""}" data-field="fixedCosts">
          <label class="field-label" for="f-fixedCosts">Custos fixos por mês</label>
          <input class="input input--big" id="f-fixedCosts" name="fixedCosts" type="text" inputmode="numeric" autocomplete="off" placeholder="R$ 0,00" value="${escapeHtml(moneyValue(i.fixedCosts))}" data-money="fixedCosts" ${invalidAttr("fixedCosts")} aria-describedby="${describedBy("fixedCosts", "hint-fixedCosts")}" />
          <p class="field-hint" id="hint-fixedCosts">Aluguel ou financiamento, contas de casa, escola, transporte, assinaturas essenciais.</p>
          ${errHtml("fixedCosts")}
        </div>
        <div class="field${state.errors.variableSpending ? " has-error" : ""}" data-field="variableSpending">
          <label class="field-label" for="f-variableSpending">Gastos do dia a dia por mês</label>
          <input class="input input--big" id="f-variableSpending" name="variableSpending" type="text" inputmode="numeric" autocomplete="off" placeholder="R$ 0,00" value="${escapeHtml(moneyValue(i.variableSpending))}" data-money="variableSpending" ${invalidAttr("variableSpending")} aria-describedby="${describedBy("variableSpending", "hint-variableSpending")}" />
          <p class="field-hint" id="hint-variableSpending">Mercado, delivery, lazer, transporte por app, roupas e compras do mês.</p>
          ${errHtml("variableSpending")}
        </div>
      </div>
      <div class="wz-tip">${icon("info", 17)}<p>Dica: some os gastos de um mês comum (ou veja os três últimos meses do app do banco e tire uma média).</p></div>
      ${navHtml()}
    `;
  };

  const step4Html = (): string => {
    const i = state.input;
    const zeroActive = state.noDebtZero && i.debtPayments === 0;
    return `
      <header class="wz-step-head">
        <p class="eyebrow">Passo 4 de 6 · Dívidas e parcelas</p>
        <h1 class="wz-step-title" id="wz-step-title" tabindex="-1">Quanto sai por mês em <em>parcelas e dívidas?</em></h1>
        <p class="wz-step-lead">Some o que você paga mensalmente em cartão (parcelas e fatura), empréstimos, financiamentos e carnês. Se não tem dívidas, ótimo — é só marcar abaixo.</p>
      </header>
      <div class="field${state.errors.debtPayments ? " has-error" : ""}" data-field="debtPayments">
        <label class="field-label" for="f-debtPayments">Parcelas e dívidas por mês</label>
        <input class="input input--big" id="f-debtPayments" name="debtPayments" type="text" inputmode="numeric" autocomplete="off" placeholder="R$ 0,00" value="${escapeHtml(zeroActive ? "R$ 0,00" : moneyValue(i.debtPayments))}" data-money="debtPayments" ${invalidAttr("debtPayments")} aria-describedby="${describedBy("debtPayments", "hint-debtPayments")}" />
        <p class="field-hint" id="hint-debtPayments">Pode ser zero. Inclua parcelas de cartão, empréstimos, financiamentos e carnês.</p>
        ${errHtml("debtPayments")}
      </div>
      <div class="chips-wrap">
        <button class="chip-suggest${zeroActive ? " is-active" : ""}" type="button" data-action="no-debts" aria-pressed="${zeroActive}">${icon("check", 15)}<span>Não tenho dívidas hoje</span></button>
      </div>
      <div class="wz-tip">${icon("heart", 17)}<p>Sem julgamento por aqui: dívida é dado, não rótulo. O mapa só mostra o peso dela no mês e os caminhos para sair.</p></div>
      ${navHtml()}
    `;
  };

  const step5Html = (): string => {
    const i = state.input;
    const isParcelado = i.scenarioMode === "parcelado";
    const perInstallment = isParcelado && i.scenarioAmount > 0 && i.scenarioInstallments > 0 ? i.scenarioAmount / i.scenarioInstallments : 0;
    const chipActive = (c: (typeof SCENARIO_CHIPS)[number]): boolean =>
      i.scenarioTitle.trim().toLowerCase() === c.title.toLowerCase() && i.scenarioMode === c.mode;
    return `
      <header class="wz-step-head">
        <p class="eyebrow">Passo 5 de 6 · O teste do gasto</p>
        <h1 class="wz-step-title" id="wz-step-title" tabindex="-1">E se você <em>gastar assim?</em></h1>
        <p class="wz-step-lead">Conte a compra ou mudança que você está considerando. A IA mostra o que acontece com o seu mês e com o seu objetivo se você seguir em frente.</p>
      </header>
      <div class="wz-field">
        <span class="field-label" id="scenario-chips-label">Ideias para testar</span>
        <div class="chips-wrap" role="group" aria-labelledby="scenario-chips-label">
          ${SCENARIO_CHIPS.map(
            (c) => `<button class="chip-suggest${chipActive(c) ? " is-active" : ""}" type="button" data-action="scenario-chip" data-title="${escapeHtml(c.title)}" data-mode="${c.mode}" data-installments="${c.installments ?? 10}" aria-pressed="${chipActive(c)}">${escapeHtml(c.label)}</button>`,
          ).join("")}
        </div>
      </div>
      <div class="field${state.errors.scenarioTitle ? " has-error" : ""}" data-field="scenarioTitle">
        <label class="field-label" for="f-scenarioTitle">O que você pensa em comprar ou mudar?</label>
        <input class="input" id="f-scenarioTitle" name="scenarioTitle" type="text" maxlength="140" autocomplete="off" placeholder="Ex.: Parcelar um celular" value="${escapeHtml(i.scenarioTitle)}" data-text="scenarioTitle" ${invalidAttr("scenarioTitle")} aria-describedby="${describedBy("scenarioTitle", "")}" />
        ${errHtml("scenarioTitle")}
      </div>
      <div class="field-row">
        <div class="field${state.errors.scenarioAmount ? " has-error" : ""}" data-field="scenarioAmount">
          <label class="field-label" for="f-scenarioAmount">${i.scenarioMode === "mensal" || i.scenarioMode === "corte" ? "Valor por mês" : "Valor total"}</label>
          <input class="input" id="f-scenarioAmount" name="scenarioAmount" type="text" inputmode="numeric" autocomplete="off" placeholder="R$ 0,00" value="${escapeHtml(moneyValue(i.scenarioAmount))}" data-money="scenarioAmount" ${invalidAttr("scenarioAmount")} aria-describedby="${describedBy("scenarioAmount", "hint-scenarioAmount")}" />
          <p class="field-hint" id="hint-scenarioAmount">${i.scenarioMode === "mensal" || i.scenarioMode === "corte" ? "Quanto esse gasto ou corte pesa por mês." : "Se for parcelado, use o valor total da compra."}</p>
          ${errHtml("scenarioAmount")}
        </div>
        <fieldset class="field field--fieldset" data-field="scenarioMode">
          <legend class="field-label">Como esse gasto entra na sua vida?</legend>
          <div class="mode-grid">
            ${SCENARIO_MODES.map(
              (m) => `
              <label class="mode-option">
                <input type="radio" name="scenarioMode" value="${m.value}" ${i.scenarioMode === m.value ? "checked" : ""} />
                <span class="mode-card">${icon(m.icon, 18)}<span><strong>${m.label}</strong><small>${m.hint}</small></span></span>
              </label>`,
            ).join("")}
          </div>
        </fieldset>
      </div>
      <div class="field field--installments${state.errors.scenarioInstallments ? " has-error" : ""}" data-field="scenarioInstallments"${isParcelado ? "" : " hidden"}>
        <label class="field-label" for="f-scenarioInstallments">Em quantas vezes?</label>
        <div class="installments-row">
          <div class="stepper">
            <button class="stepper-btn" type="button" data-action="installments-dec" aria-label="Diminuir parcelas">${icon("minus", 18)}</button>
            <input class="input stepper-input" id="f-scenarioInstallments" name="scenarioInstallments" type="text" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="10" value="${escapeHtml(intValue(i.scenarioInstallments) || "10")}" data-int="scenarioInstallments" ${invalidAttr("scenarioInstallments")} aria-describedby="${describedBy("scenarioInstallments", "wz-installment-preview")}" />
            <span class="stepper-unit">x</span>
            <button class="stepper-btn" type="button" data-action="installments-inc" aria-label="Aumentar parcelas">${icon("plus", 18)}</button>
          </div>
          <p class="installment-preview" id="wz-installment-preview">${perInstallment > 0 ? `Fica <strong>${brl(perInstallment)}</strong> por mês durante ${i.scenarioInstallments} meses.` : "O valor de cada parcela aparece aqui."}</p>
        </div>
        ${errHtml("scenarioInstallments")}
      </div>
      <div class="field${state.errors.notes ? " has-error" : ""}" data-field="notes">
        <label class="field-label" for="f-notes">Mais alguma coisa que a IA deveria saber? <span class="field-optional">opcional</span></label>
        <textarea class="input textarea" id="f-notes" name="notes" rows="3" maxlength="900" placeholder="Ex.: meu salário cai dia 5 e uso o cartão quando aperta no fim do mês." data-text="notes" ${invalidAttr("notes")} aria-describedby="${describedBy("notes", "wz-notes-count notes-safety")}">${escapeHtml(i.notes)}</textarea>
        <div class="field-between">
          <p class="field-hint">Contexto sobre hábitos e rotina ajuda a IA a entender causas.</p>
          <span class="char-count" id="wz-notes-count">${i.notes.length}/900</span>
        </div>
        <p class="field-hint notes-safety" id="notes-safety">${icon("shield", 13)}<span>Não escreva CPF, senha, número de cartão, telefone ou e-mail aqui. Esses dados são removidos automaticamente antes do envio.</span></p>
        ${errHtml("notes")}
      </div>
      ${navHtml()}
    `;
  };

  const step6Html = (): string => {
    const i = state.input;
    const surplus = i.income - i.fixedCosts - i.variableSpending - i.debtPayments;
    const savingsRate = i.income > 0 ? surplus / i.income : 0;
    const debtShare = i.income > 0 ? i.debtPayments / i.income : 0;
    const essentials = i.fixedCosts + i.variableSpending + i.debtPayments;
    const reserveMonths = essentials > 0 ? i.reserve / essentials : 0;
    const scenarioMonthly = i.scenarioMode === "parcelado" ? i.scenarioAmount / Math.max(1, i.scenarioInstallments) : i.scenarioAmount;
    const scenarioDetail = `${brl(i.scenarioAmount)} · ${SCENARIO_MODE_LABEL[i.scenarioMode]}${i.scenarioMode === "parcelado" ? ` em ${i.scenarioInstallments}x (${brl(scenarioMonthly)}/mês)` : ""}`;
    const editBtn = (n: number, label: string): string =>
      `<button class="review-edit" type="button" data-action="goto" data-goto="${n}" aria-label="Editar ${label}">${icon("edit", 14)}<span>Editar</span></button>`;
    return `
      <header class="wz-step-head">
        <p class="eyebrow">Passo 6 de 6 · Revisão</p>
        <h1 class="wz-step-title" id="wz-step-title" tabindex="-1">Tudo pronto para <em>cultivar seu mapa?</em></h1>
        <p class="wz-step-lead">Confira seus números. Se algo mudou, edite o bloco — o resto continua guardado aqui.</p>
      </header>
      <div class="review-grid">
        <article class="review-card">
          <header><h3><span>01</span> Objetivo</h3>${editBtn(1, "objetivo")}</header>
          <dl>
            <div><dt>Objetivo</dt><dd>${escapeHtml(i.goalTitle)}</dd></div>
            <div><dt>Valor-alvo</dt><dd>${brl(i.goalAmount)}</dd></div>
            <div><dt>Prazo</dt><dd>${i.goalMonths > 0 ? monthsLabel(i.goalMonths) : "Sem prazo definido"}</dd></div>
          </dl>
        </article>
        <article class="review-card">
          <header><h3><span>02</span> Renda e reserva</h3>${editBtn(2, "renda e reserva")}</header>
          <dl>
            <div><dt>Renda líquida mensal</dt><dd>${brl(i.income)}</dd></div>
            <div><dt>Guardado hoje</dt><dd>${i.reserve > 0 ? brl(i.reserve) : "Nada guardado ainda"}</dd></div>
          </dl>
        </article>
        <article class="review-card">
          <header><h3><span>03</span> Custos do mês</h3>${editBtn(3, "custos do mês")}</header>
          <dl>
            <div><dt>Custos fixos</dt><dd>${brl(i.fixedCosts)}</dd></div>
            <div><dt>Gastos do dia a dia</dt><dd>${brl(i.variableSpending)}</dd></div>
            <div><dt>Custo de vida total</dt><dd>${brl(i.fixedCosts + i.variableSpending)}</dd></div>
          </dl>
        </article>
        <article class="review-card">
          <header><h3><span>04</span> Dívidas e parcelas</h3>${editBtn(4, "dívidas e parcelas")}</header>
          <dl>
            <div><dt>Parcelas e dívidas</dt><dd>${i.debtPayments > 0 ? `${brl(i.debtPayments)} por mês` : "Nenhuma dívida informada"}</dd></div>
          </dl>
        </article>
        <article class="review-card review-card--wide">
          <header><h3><span>05</span> O teste do gasto</h3>${editBtn(5, "teste do gasto")}</header>
          <dl>
            <div><dt>O que você pensa em fazer</dt><dd>${escapeHtml(i.scenarioTitle)}</dd></div>
            <div><dt>Valor e forma</dt><dd>${escapeHtml(scenarioDetail)}</dd></div>
            ${i.notes.trim() ? `<div class="review-notes"><dt>O que mais a IA deveria saber</dt><dd>“${escapeHtml(i.notes.trim())}”</dd></div>` : ""}
          </dl>
        </article>
      </div>

      <section class="review-preview" aria-labelledby="review-preview-title">
        <header class="review-preview-head">
          <h3 id="review-preview-title">${icon("radar", 17)} Prévia do seu retrato</h3>
          <span>calculado a partir dos seus números</span>
        </header>
        <div class="review-metrics">
          <div class="review-metric ${surplus >= 0 ? "tone-good" : "tone-bad"}">
            <span>Sobra mensal estimada</span>
            <strong>${brl(surplus)}</strong>
            <small>${surplus >= 0 ? "livre por mês antes do cenário" : "o mês fecha no vermelho"}</small>
          </div>
          <div class="review-metric ${debtShare > 0.2 ? "tone-bad" : debtShare > 0.1 ? "tone-warn" : "tone-good"}">
            <span>Dívidas sobre a renda</span>
            <strong>${percent(debtShare)}</strong>
            <small>${debtShare > 0.2 ? "peso alto no orçamento" : debtShare > 0.1 ? "peso moderado" : "pouco comprometida"}</small>
          </div>
          <div class="review-metric ${savingsRate >= 0.2 ? "tone-good" : savingsRate > 0 ? "tone-warn" : "tone-bad"}">
            <span>Taxa de poupança</span>
            <strong>${savingsRate >= 0 ? percent(savingsRate, 2) : "—"}</strong>
            <small>da renda vira sobra</small>
          </div>
          <div class="review-metric ${reserveMonths >= 3 ? "tone-good" : reserveMonths >= 1 ? "tone-warn" : "tone-bad"}">
            <span>Reserva de emergência</span>
            <strong>${monthsLabel(reserveMonths)}</strong>
            <small>de custos essenciais cobertos</small>
          </div>
          <div class="review-metric tone-neutral">
            <span>${i.scenarioMode === "corte" ? "Economia mensal do cenário" : i.scenarioMode === "avista" ? "Impacto à vista do cenário" : "Custo mensal do cenário"}</span>
            <strong>${i.scenarioMode === "corte" ? `+${brl(scenarioMonthly)}` : brl(scenarioMonthly)}</strong>
            <small>${i.scenarioMode === "parcelado" ? `em ${i.scenarioInstallments}x, todo mês` : i.scenarioMode === "avista" ? "saída única, não se repete todo mês" : i.scenarioMode === "corte" ? "entra na sobra todo mês" : "de gasto recorrente todo mês"}</small>
          </div>
        </div>
      </section>

      <div class="review-privacy">
        <span class="review-privacy-icon">${icon("shield", 20)}</span>
        <div>
          <strong>Privacidade e cuidado</strong>
          <p>Ao gerar, seus números são enviados ao Google Gemini apenas para produzir esta análise; eles não ficam guardados no servidor. O histórico de mapas fica neste navegador. Não pedimos CPF, senha de banco ou número de cartão — e lembramos: isto é educação e organização financeira, não recomendação de investimento.</p>
        </div>
      </div>
      <div class="review-generate">
        ${navHtml()}
        <p class="review-generate-note">${icon("info", 14)}<span>A IA lê seus números e escreve o mapa. Se a IA ao vivo não estiver disponível, você recebe o mapa de exemplo com um aviso claro — nunca um exemplo disfarçado de análise sua.</span></p>
      </div>
    `;
  };

  function stepHtml(): string {
    switch (state.step) {
      case 1:
        return step1Html();
      case 2:
        return step2Html();
      case 3:
        return step3Html();
      case 4:
        return step4Html();
      case 5:
        return step5Html();
      default:
        return step6Html();
    }
  }

  const renderStep = (focus: "heading" | "first-error" = "heading"): void => {
    if (!bodyEl) return;
    bodyEl.innerHTML = stepHtml();
    updateChrome();
    updateAside();
    window.scrollTo({ top: 0, behavior: "auto" });
    window.requestAnimationFrame(() => {
      if (focus === "first-error") {
        const first = bodyEl.querySelector<HTMLElement>(".has-error input, .has-error textarea");
        if (first) {
          first.focus({ preventScroll: false });
          return;
        }
      }
      bodyEl.querySelector<HTMLElement>("#wz-step-title")?.focus({ preventScroll: true });
    });
  };

  /* ------------------------------ validação -------------------------------- */

  const failValidation = (errors: ErrorMap): void => {
    state.errors = errors;
    renderStep("first-error");
    const count = Object.keys(errors).length;
    announce(`${count === 1 ? "Há um campo para revisar" : `Há ${count} campos para revisar`}.`);
  };

  const goNext = (): void => {
    if (state.step >= 6) {
      generate();
      return;
    }
    const errors = validateStep(state.step, state.input);
    if (Object.keys(errors).length > 0) {
      failValidation(errors);
      return;
    }
    state.errors = {};
    state.step += 1;
    persist();
    renderStep("heading");
    announce(`Passo ${state.step} de 6: ${STEP_NAMES[state.step - 1]}.`);
  };

  const generate = (): void => {
    const { errors, firstStep } = validateAll(state.input);
    if (Object.keys(errors).length > 0) {
      state.step = firstStep || 1;
      failValidation(errors);
      showToast("Faltam alguns detalhes antes de gerar o mapa.", { tone: "default" });
      return;
    }
    const clean = sanitizeForSend(state.input);
    store.saveDraft(clean);
    ctx.startGeneration({ mode: "analyze", input: clean });
  };

  /* ------------------------------- eventos --------------------------------- */

  const onInput = (event: Event): void => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    const input = state.input;

    if (el.dataset.money) {
      const key = el.dataset.money as "goalAmount" | "income" | "reserve" | "fixedCosts" | "variableSpending" | "debtPayments" | "scenarioAmount";
      const masked = maskCurrency(el.value);
      if (el.value !== masked) el.value = masked;
      input[key] = parseCurrency(masked);
      if (key === "debtPayments") state.noDebtZero = masked === "R$ 0,00";
      clearFieldError(key);
      if (key === "scenarioAmount") updateInstallmentPreview();
      refreshChips();
    } else if (el.dataset.int) {
      const key = el.dataset.int as "goalMonths" | "scenarioInstallments";
      const digits = el.value.replace(/\D/g, "").slice(0, 3);
      if (el.value !== digits) el.value = digits;
      input[key] = digits ? parseIntSafe(digits, 0) : 0;
      clearFieldError(key);
      if (key === "scenarioInstallments") updateInstallmentPreview();
    } else if (el.dataset.text) {
      const key = el.dataset.text as "goalTitle" | "scenarioTitle" | "notes";
      input[key] = el.value;
      clearFieldError(key);
      if (key === "notes") {
        const counter = bodyEl?.querySelector<HTMLElement>("#wz-notes-count");
        if (counter) counter.textContent = `${el.value.length}/900`;
      }
      refreshChips();
    }
    persist();
    updateAside();
  };

  const updateInstallmentPreview = (): void => {
    const preview = bodyEl?.querySelector<HTMLElement>("#wz-installment-preview");
    if (!preview) return;
    const i = state.input;
    if (i.scenarioAmount > 0 && i.scenarioInstallments > 0) {
      preview.innerHTML = `Fica <strong>${escapeHtml(brl(i.scenarioAmount / i.scenarioInstallments))}</strong> por mês durante ${Math.round(i.scenarioInstallments)} ${i.scenarioInstallments === 1 ? "mês" : "meses"}.`;
    } else {
      preview.textContent = "O valor de cada parcela aparece aqui.";
    }
  };

  const refreshChips = (): void => {
    if (!bodyEl) return;
    const i = state.input;
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-action="goal-chip"]').forEach((b) => {
      const active = i.goalTitle.trim().toLowerCase() === (b.dataset.title ?? "").toLowerCase();
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-action="scenario-chip"]').forEach((b) => {
      const active = i.scenarioTitle.trim().toLowerCase() === (b.dataset.title ?? "").toLowerCase() && i.scenarioMode === b.dataset.mode;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    const noDebt = bodyEl.querySelector<HTMLButtonElement>('[data-action="no-debts"]');
    if (noDebt) {
      const active = state.noDebtZero && i.debtPayments === 0;
      noDebt.classList.toggle("is-active", active);
      noDebt.setAttribute("aria-pressed", String(active));
    }
  };

  const onChange = (event: Event): void => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement) || el.name !== "scenarioMode") return;
    const mode = el.value as ScenarioMode;
    state.input.scenarioMode = mode;
    if (mode === "parcelado" && state.input.scenarioInstallments < 2) {
      state.input.scenarioInstallments = 10;
      const instInput = bodyEl?.querySelector<HTMLInputElement>("#f-scenarioInstallments");
      if (instInput) instInput.value = "10";
    }
    const wrap = bodyEl?.querySelector<HTMLElement>('[data-field="scenarioInstallments"]');
    if (wrap) wrap.hidden = mode !== "parcelado";
    clearFieldError("scenarioInstallments");
    updateInstallmentPreview();
    refreshChips();
    persist();
    updateAside();
  };

  const onClick = (event: MouseEvent): void => {
    const skip = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a.skip-link[href^='#']") : null;
    if (skip) {
      event.preventDefault();
      const dest = document.getElementById("wz-main");
      if (dest) {
        dest.setAttribute("tabindex", "-1");
        dest.scrollIntoView({ block: "start" });
        dest.focus({ preventScroll: true });
      }
      return;
    }
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-action]") : null;
    if (!target) return;
    const action = target.dataset.action;
    if (!action) return;

    if (action === "use-example") {
      state.input = { ...EXAMPLE_INPUT };
      state.noDebtZero = false;
      state.errors = {};
      state.step = 6;
      store.saveDraft(state.input);
      renderStep("heading");
      showToast(EXAMPLE_NOTICE, { tone: "success" });
      announce("Exemplo preenchido. Revise os números e gere o mapa.");
      return;
    }
    if (action === "start-fresh") {
      state.input = { ...EMPTY_INPUT };
      state.noDebtZero = false;
      state.errors = {};
      state.step = 1;
      store.clearDraft();
      renderStep("heading");
      showToast("Raio-x zerado. Vamos começar do seu jeito.");
      return;
    }
    if (action === "exit") {
      ctx.navigate("#/");
      return;
    }
    if (action === "back") {
      if (state.step > 1) {
        state.errors = {};
        state.step -= 1;
        persist();
        renderStep("heading");
        announce(`Passo ${state.step} de 6: ${STEP_NAMES[state.step - 1]}.`);
      } else {
        ctx.navigate("#/");
      }
      return;
    }
    if (action === "goto") {
      const n = Number(target.dataset.goto);
      if (n >= 1 && n <= 5) {
        state.errors = {};
        state.step = n;
        renderStep("heading");
        announce(`Editando: ${STEP_NAMES[n - 1]}.`);
      }
      return;
    }
    if (action === "goal-chip") {
      const title = target.dataset.title ?? "";
      state.input.goalTitle = title;
      const input = bodyEl?.querySelector<HTMLInputElement>("#f-goalTitle");
      if (input) input.value = title;
      clearFieldError("goalTitle");
      refreshChips();
      persist();
      updateAside();
      return;
    }
    if (action === "scenario-chip") {
      state.input.scenarioTitle = target.dataset.title ?? "";
      const mode = (target.dataset.mode as ScenarioMode) || "avista";
      state.input.scenarioMode = mode;
      if (mode === "parcelado") {
        const suggested = Number(target.dataset.installments ?? 10);
        if (!state.input.scenarioInstallments || state.input.scenarioInstallments < 2) state.input.scenarioInstallments = suggested;
      }
      // Atualiza os campos sem perder o foco do usuário.
      const titleInput = bodyEl?.querySelector<HTMLInputElement>("#f-scenarioTitle");
      if (titleInput) titleInput.value = state.input.scenarioTitle;
      bodyEl?.querySelectorAll<HTMLInputElement>('input[name="scenarioMode"]').forEach((r) => {
        r.checked = r.value === mode;
      });
      const instWrap = bodyEl?.querySelector<HTMLElement>('[data-field="scenarioInstallments"]');
      if (instWrap) instWrap.hidden = mode !== "parcelado";
      const instInput = bodyEl?.querySelector<HTMLInputElement>("#f-scenarioInstallments");
      if (instInput && !instInput.value) instInput.value = String(state.input.scenarioInstallments || 10);
      clearFieldError("scenarioTitle");
      clearFieldError("scenarioInstallments");
      updateInstallmentPreview();
      refreshChips();
      persist();
      updateAside();
      return;
    }
    if (action === "no-debts") {
      state.input.debtPayments = 0;
      state.noDebtZero = true;
      const input = bodyEl?.querySelector<HTMLInputElement>("#f-debtPayments");
      if (input) input.value = "R$ 0,00";
      clearFieldError("debtPayments");
      refreshChips();
      persist();
      updateAside();
      return;
    }
    if (action === "installments-inc" || action === "installments-dec") {
      const current = Math.max(2, Math.round(state.input.scenarioInstallments || 10));
      const next = Math.min(360, Math.max(2, current + (action === "installments-inc" ? 1 : -1)));
      state.input.scenarioInstallments = next;
      const input = bodyEl?.querySelector<HTMLInputElement>("#f-scenarioInstallments");
      if (input) input.value = String(next);
      clearFieldError("scenarioInstallments");
      updateInstallmentPreview();
      persist();
      updateAside();
    }
  };

  const onSubmit = (event: SubmitEvent): void => {
    event.preventDefault();
    goNext();
  };

  const viewEl = root.querySelector<HTMLElement>(".wizard-view");
  viewEl?.addEventListener("input", onInput);
  viewEl?.addEventListener("change", onChange);
  viewEl?.addEventListener("click", onClick);
  formEl?.addEventListener("submit", onSubmit);

  renderStep("heading");
  if (draft && hasAnyData(draft)) {
    showToast("Recuperamos o rascunho do seu raio-x. Você pode continuar de onde parou.", { tone: "default" });
  }

  return {
    destroy(): void {
      viewEl?.removeEventListener("input", onInput);
      viewEl?.removeEventListener("change", onChange);
      viewEl?.removeEventListener("click", onClick);
      formEl?.removeEventListener("submit", onSubmit);
    },
  };
}
