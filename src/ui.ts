import { icon } from "./icons";

/* ------------------------------------------------------------------ */
/* Seletores e utilidades                                              */
/* ------------------------------------------------------------------ */

export function qs<T extends Element>(selector: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(selector);
}

export function qsa<T extends Element>(selector: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isMobileViewport(): boolean {
  return !window.matchMedia("(min-width: 1024px)").matches;
}

export function scrollToId(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

export interface ToastOptions {
  tone?: "default" | "success" | "error";
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

let toastRegion: HTMLElement | null = null;
const toastTimers = new WeakMap<HTMLElement, number>();

function ensureToastRegion(): HTMLElement {
  if (toastRegion && toastRegion.isConnected) return toastRegion;
  toastRegion = document.createElement("div");
  toastRegion.className = "toast-region";
  toastRegion.setAttribute("aria-live", "polite");
  toastRegion.setAttribute("aria-atomic", "false");
  document.body.appendChild(toastRegion);
  return toastRegion;
}

function dismissToast(el: HTMLElement): void {
  const timer = toastTimers.get(el);
  if (timer) window.clearTimeout(timer);
  el.classList.add("is-leaving");
  window.setTimeout(() => el.remove(), 240);
}

export function showToast(message: string, opts: ToastOptions = {}): void {
  const { tone = "default", actionLabel, onAction, duration } = opts;
  const region = ensureToastRegion();
  while (region.children.length >= 3) {
    const first = region.firstElementChild as HTMLElement | null;
    if (first) first.remove();
    else break;
  }
  const el = document.createElement("div");
  el.className = `toast toast--${tone}`;
  el.setAttribute("role", tone === "error" ? "alert" : "status");
  const iconName = tone === "success" ? "check-circle" : tone === "error" ? "alert" : "info";
  el.innerHTML = `${icon(iconName, 18)}<span class="toast-text"></span>`;
  const textEl = el.querySelector<HTMLElement>(".toast-text");
  if (textEl) textEl.textContent = message;
  if (actionLabel && onAction) {
    const action = document.createElement("button");
    action.type = "button";
    action.className = "toast-action";
    action.textContent = actionLabel;
    action.addEventListener("click", () => {
      onAction();
      dismissToast(el);
    });
    el.appendChild(action);
  }
  region.appendChild(el);
  const ms = duration ?? (actionLabel ? 8000 : 4600);
  if (ms > 0) {
    toastTimers.set(
      el,
      window.setTimeout(() => dismissToast(el), ms),
    );
  }
}

/* ------------------------------------------------------------------ */
/* Modais acessíveis (foco preso, Esc, backdrop)                       */
/* ------------------------------------------------------------------ */

export interface ModalOptions {
  label: string;
  content: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  initialFocus?: string;
  onClose?: () => void;
}

export interface ModalHandle {
  dialog: HTMLElement;
  contentEl: HTMLElement;
  setContent: (html: string, focusSelector?: string) => void;
  close: () => void;
  isOpen: () => boolean;
}

interface ActiveModal {
  close: () => void;
}

let activeModal: ActiveModal | null = null;

function focusableIn(root: HTMLElement): HTMLElement[] {
  const selector = [
    "a[href]",
    "button:not([disabled])",
    'input:not([disabled]):not([type="hidden"])',
    "select:not([disabled])",
    "textarea:not([disabled])",
    '[tabindex]:not([tabindex="-1"])',
    '[contenteditable="true"]',
  ].join(",");
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.getClientRects().length > 0 && el.getAttribute("aria-hidden") !== "true",
  );
}

export function closeActiveModal(): void {
  activeModal?.close();
}

export function openModal(opts: ModalOptions): ModalHandle {
  if (activeModal) activeModal.close();
  const { label, content, size = "md", className = "", initialFocus, onClose } = opts;
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  const dialog = document.createElement("div");
  dialog.className = `modal modal--${size}${className ? ` ${className}` : ""}`;
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", label);
  dialog.tabIndex = -1;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "modal-close";
  closeBtn.setAttribute("aria-label", "Fechar");
  closeBtn.innerHTML = icon("close", 20);

  const contentEl = document.createElement("div");
  contentEl.className = "modal-content";
  contentEl.innerHTML = content;

  dialog.append(closeBtn, contentEl);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  document.documentElement.classList.add("is-modal-open");

  let closed = false;
  let lastFocusInside: HTMLElement | null = null;

  const focusFirst = (selector?: string): void => {
    const target =
      (selector ? (contentEl.querySelector<HTMLElement>(selector) ?? dialog.querySelector<HTMLElement>(selector)) : null) ??
      contentEl.querySelector<HTMLElement>("[data-autofocus]") ??
      dialog;
    window.setTimeout(() => {
      if (!closed) target.focus({ preventScroll: true });
    }, 30);
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (closed) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      handle.close();
      return;
    }
    if (event.key !== "Tab") return;
    const items = focusableIn(dialog);
    if (items.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || active === dialog || !dialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    } else if (!dialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  const onFocusIn = (event: FocusEvent): void => {
    if (closed) return;
    const target = event.target;
    if (target instanceof Node && dialog.contains(target)) {
      lastFocusInside = target instanceof HTMLElement ? target : null;
      return;
    }
    // Mantém o foco dentro do diálogo.
    const items = focusableIn(dialog);
    (items[0] ?? dialog).focus({ preventScroll: true });
  };

  const onBackdropClick = (event: MouseEvent): void => {
    if (event.target === backdrop) handle.close();
  };

  const handle: ModalHandle = {
    dialog,
    contentEl,
    isOpen: () => !closed && backdrop.isConnected,
    setContent: (html: string, focusSelector?: string) => {
      contentEl.innerHTML = html;
      contentEl.scrollTop = 0;
      lastFocusInside = null;
      focusFirst(focusSelector);
    },
    close: () => {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKeydown, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.documentElement.classList.remove("is-modal-open");
      backdrop.classList.add("is-leaving");
      window.setTimeout(() => backdrop.remove(), 180);
      if (activeModal === handle) activeModal = null;
      const restore = previousFocus ?? lastFocusInside;
      if (restore && restore.isConnected) {
        window.setTimeout(() => restore.focus({ preventScroll: true }), 20);
      }
      onClose?.();
    },
  };

  closeBtn.addEventListener("click", () => handle.close());
  backdrop.addEventListener("mousedown", onBackdropClick);
  document.addEventListener("keydown", onKeydown, true);
  document.addEventListener("focusin", onFocusIn, true);
  activeModal = handle;

  requestAnimationFrame(() => backdrop.classList.add("is-open"));
  focusFirst(initialFocus);
  return handle;
}

/* ------------------------------------------------------------------ */
/* Área de transferência                                               */
/* ------------------------------------------------------------------ */

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* tenta o fallback abaixo */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    area.style.pointerEvents = "none";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Valida e-mail de forma gentil (não bloqueia domínios válidos pouco comuns). */
export function isValidEmail(value: string): boolean {
  const v = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254;
}
