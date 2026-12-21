import { ApiError, submitLead } from "./api";
import { escapeHtml } from "./format";
import { icon } from "./icons";
import * as store from "./store";
import { openModal, showToast, isValidEmail } from "./ui";
import type { ModalHandle } from "./ui";

export interface ProModalOptions {
  goal?: string;
  onActivated?: () => void;
  onDeactivated?: () => void;
}

export const PRO_FEATURES: Array<{ title: string; detail: string }> = [
  { title: "Até 10 mapas por mês (uso justo)", detail: "Um mapa para cada decisão: celular, carro, viagem, mudança de emprego — sem análise desperdiçada." },
  { title: "Aprofundamento de todos os caminhos", detail: "Riscos, detalhes e ações de cada rota, não só do melhor caminho." },
  { title: "Plano de 30 dias completo", detail: "Todas as tarefas das 4 semanas, com progresso salvo e comemoração." },
  { title: "Comparação detalhada das 4 rotas", detail: "Notas, resultados e riscos lado a lado para decidir com clareza." },
  { title: "Exportar e copiar resumo", detail: "Leve o mapa impresso, em PDF ou em texto para conversar com quem você confia." },
];

const PRIVACY_NOTE =
  "Usamos seu e-mail apenas para avisar quando o Pro de verdade abrir. Sem spam; você pode pedir para sair quando quiser. Os dados financeiros do seu raio-x não entram nesse cadastro.";

function proBadge(): string {
  return `<span class="pro-chip">${icon("sparkles", 14)}<span>Money Radar <strong>Pro</strong></span></span>`;
}

interface OfferState {
  error?: string;
  errorField?: "email" | "consent" | "server";
  email?: string;
  consent?: boolean;
}

function offerHtml(goal: string, state: OfferState = {}): string {
  const { error = "", errorField, email = "", consent = false } = state;
  const emailError = errorField === "email" ? error : "";
  const consentError = errorField === "consent" ? error : "";
  const serverError = errorField === "server" ? error : "";
  const describedBy = ["pro-privacy-note", emailError ? "pro-email-error" : ""].filter(Boolean).join(" ");
  return `
    <div class="pro-modal-head">
      ${proBadge()}
      <h2 class="modal-title" id="pro-modal-title">Veja seu mapa até o fim</h2>
      <p class="modal-lead">O plano grátis mostra o mapa e o diagnóstico principal. O Pro transforma o caminho em rotina — e libera o aprofundamento de todas as rotas.</p>
      <p class="pro-modal-goal"><span>Preço previsto</span><strong>R$ 19,90/mês quando o Pro abrir · nesta versão não há cobrança real</strong></p>
    </div>
    ${goal ? `<p class="pro-modal-goal"><span>Objetivo deste mapa</span><strong>${escapeHtml(goal)}</strong></p>` : ""}
    <ul class="pro-modal-list">
      ${PRO_FEATURES.map((f) => `<li>${icon("check", 16)}<div><strong>${escapeHtml(f.title)}</strong><span>${escapeHtml(f.detail)}</span></div></li>`).join("")}
    </ul>
    <form class="pro-form" id="pro-form" novalidate>
      ${
        serverError
          ? `<div class="pro-server-error" role="alert">${icon("alert", 18)}<div><strong>Não foi possível registrar agora.</strong><span>${escapeHtml(serverError)}</span></div></div>`
          : ""
      }
      <label class="field-label" for="pro-email">Quer garantir sua vaga quando o Pro abrir?</label>
      <div class="pro-form-row">
        <div class="input-wrap">
          <input class="input" id="pro-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="voce@email.com" value="${escapeHtml(email)}" aria-describedby="${describedBy}" ${emailError ? 'aria-invalid="true"' : ""} ${errorField !== "consent" ? "data-autofocus" : ""} />
        </div>
        <button class="btn btn--primary" type="submit" data-pro-submit>
          <span class="btn-label">Quero minha vaga</span>${icon("arrow-right", 18)}
        </button>
      </div>
      ${emailError ? `<p class="field-error" id="pro-email-error" role="alert">${escapeHtml(emailError)}</p>` : ""}
      <label class="consent-check${consentError ? " has-error" : ""}" for="pro-consent">
        <input type="checkbox" id="pro-consent" name="consent" ${consent ? "checked" : ""} ${consentError ? `aria-invalid="true" aria-describedby="pro-consent-error"` : ""} />
        <span class="consent-box" aria-hidden="true">${icon("check", 13)}</span>
        <span class="consent-text">Quero receber o aviso de abertura do Pro no meu e-mail. Sem spam; posso pedir para sair quando quiser.</span>
      </label>
      ${consentError ? `<p class="field-error" id="pro-consent-error" role="alert">${escapeHtml(consentError)}</p>` : ""}
      <p class="pro-fineprint" id="pro-privacy-note">${PRIVACY_NOTE} Nesta versão não há cobrança real: nenhum pagamento será feito.</p>
    </form>
    <div class="pro-divider"><span>ou explore por dentro agora</span></div>
    <div class="pro-demo-row">
      <div>
        <strong>Ativar demonstração Pro</strong>
        <span>Libera todos os recursos só neste navegador. Nenhum pagamento é feito e nenhum e-mail é enviado.</span>
      </div>
      <button class="btn btn--outline" type="button" data-pro-action="activate">${icon("unlock", 17)}<span>Ativar demonstração</span></button>
    </div>
  `;
}

function successHtml(email: string, alreadyRegistered: boolean): string {
  return `
    <div class="pro-modal-head pro-modal-head--center">
      ${proBadge()}
      <span class="pro-success-icon">${icon("check", 26)}</span>
      <h2 class="modal-title">${alreadyRegistered ? "Você já está na lista!" : "Interesse registrado!"}</h2>
      <p class="modal-lead">${
        alreadyRegistered
          ? `O e-mail <strong>${escapeHtml(email)}</strong> já estava na nossa lista de interesse do Pro — está tudo certo.`
          : `Anotamos <strong>${escapeHtml(email)}</strong> na lista de interesse do Pro.`
      } Nesta versão ainda não existe cobrança: nenhum pagamento será feito.</p>
    </div>
    <div class="pro-success-actions">
      <button class="btn btn--primary btn--lg" type="button" data-pro-action="activate" data-autofocus>${icon("unlock", 18)}<span>Ativar demonstração Pro e explorar tudo</span></button>
      <button class="btn btn--ghost" type="button" data-pro-action="close">Agora não</button>
    </div>
    <p class="pro-fineprint pro-fineprint--center">Seu e-mail será usado só para avisar quando o Pro abrir. A demonstração Pro fica salva apenas neste navegador e pode ser desativada quando você quiser.</p>
  `;
}

function activeHtml(): string {
  return `
    <div class="pro-modal-head pro-modal-head--center">
      ${proBadge()}
      <span class="pro-success-icon pro-success-icon--teal">${icon("unlock", 26)}</span>
      <h2 class="modal-title">Modo Pro de demonstração ativo</h2>
      <p class="modal-lead">Todos os recursos Pro estão liberados neste navegador: aprofundamento de todas as rotas, plano completo, comparação detalhada e exportação. Nenhuma cobrança foi feita.</p>
    </div>
    <div class="pro-success-actions">
      <button class="btn btn--primary btn--lg" type="button" data-pro-action="close" data-autofocus>Continuar explorando</button>
      <button class="btn btn--ghost" type="button" data-pro-action="deactivate">Desativar modo Pro</button>
    </div>
    <p class="pro-fineprint pro-fineprint--center">Quando o Pro de verdade existir, ele custará R$ 19,90/mês. Até lá, esta é uma prévia local e gratuita.</p>
  `;
}

export function activateProDemo(onActivated?: () => void): void {
  store.setProDemo(true);
  showToast("Modo Pro de demonstração ativado. Nenhuma cobrança foi feita.", { tone: "success" });
  onActivated?.();
}

export function deactivateProDemo(onDeactivated?: () => void): void {
  store.setProDemo(false);
  showToast("Modo Pro de demonstração desativado. Seus mapas continuam salvos.", { tone: "default" });
  onDeactivated?.();
}

export function openProModal(opts: ProModalOptions = {}): void {
  const { goal = "", onActivated, onDeactivated } = opts;

  if (store.isProDemo()) {
    const modal = openModal({
      label: "Money Radar AI Pro",
      content: activeHtml(),
      size: "md",
      className: "pro-modal",
    });
    modal.contentEl.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-pro-action]") : null;
      if (!target) return;
      const action = target.dataset.proAction;
      if (action === "close") modal.close();
      if (action === "deactivate") {
        modal.close();
        deactivateProDemo(() => onDeactivated?.());
      }
    });
    return;
  }

  let submitting = false;
  const modal: ModalHandle = openModal({
    label: "Money Radar AI Pro",
    content: offerHtml(goal),
    size: "md",
    className: "pro-modal",
    initialFocus: "#pro-email",
  });

  const renderOffer = (state: OfferState, focusSelector?: string): void => {
    modal.setContent(offerHtml(goal, state), focusSelector);
  };

  const setBusy = (busy: boolean): void => {
    submitting = busy;
    const button = modal.contentEl.querySelector<HTMLButtonElement>("[data-pro-submit]");
    if (!button) return;
    button.disabled = busy;
    button.classList.toggle("is-loading", busy);
    const label = button.querySelector<HTMLElement>(".btn-label");
    if (label) label.textContent = busy ? "Enviando…" : "Quero minha vaga";
  };

  const submit = async (): Promise<void> => {
    if (submitting || !modal.isOpen()) return;
    const emailInput = modal.contentEl.querySelector<HTMLInputElement>("#pro-email");
    const consentInput = modal.contentEl.querySelector<HTMLInputElement>("#pro-consent");
    const email = (emailInput?.value ?? "").trim();
    const consent = consentInput?.checked === true;

    if (!isValidEmail(email)) {
      renderOffer(
        {
          email,
          consent,
          error: "Confira o e-mail: parece faltar algo, como nome@dominio.com.",
          errorField: "email",
        },
        "#pro-email",
      );
      return;
    }
    if (!consent) {
      renderOffer(
        {
          email,
          consent: false,
          error: "Para registrar seu e-mail, marque a caixinha de consentimento acima. Ela fica desmarcada de propósito.",
          errorField: "consent",
        },
        "#pro-consent",
      );
      return;
    }

    setBusy(true);
    try {
      const result = await submitLead({ email, source: "pro-modal", interest: "pro", consent: true });
      if (!modal.isOpen()) return;
      submitting = false;
      modal.setContent(successHtml(email, result.alreadyRegistered), "[data-pro-action='activate']");
    } catch (error) {
      if (!modal.isOpen()) return;
      submitting = false;
      const message =
        error instanceof ApiError
          ? error.message
          : "Não conseguimos registrar seu e-mail agora. Tente novamente em instantes.";
      renderOffer({ email, consent: true, error: message, errorField: "server" }, "[data-pro-submit]");
    }
  };

  modal.contentEl.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-pro-action]") : null;
    if (!target) return;
    const action = target.dataset.proAction;
    if (action === "activate") {
      modal.close();
      activateProDemo(() => onActivated?.());
    } else if (action === "close") {
      modal.close();
    }
  });

  modal.contentEl.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.id !== "pro-form") return;
    event.preventDefault();
    void submit();
  });
}

/** Re-renderiza telas que dependem do estado Pro (dispara evento global). */
export function notifyProChange(): void {
  window.dispatchEvent(new CustomEvent("moneyradar:pro-change"));
}
