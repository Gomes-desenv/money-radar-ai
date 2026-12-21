import { escapeHtml, brl, formatDateShort, scenarioModeLabel, formatDateLong } from "./format";
import { icon } from "./icons";
import * as store from "./store";
import { openModal, showToast } from "./ui";
import type { ModalHandle } from "./ui";
import type { StoredMap } from "./types";
import { displayInput } from "./report";

export interface MapsModalOptions {
  currentId?: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDeleted?: (id: string, wasCurrent: boolean, nextActiveId: string | null) => void;
}

function progressOf(map: StoredMap): { done: number; total: number } {
  const total = map.report.plan.length;
  let done = 0;
  for (let i = 0; i < total; i++) if (map.planDone[`p${i}`]) done++;
  return { done, total };
}

function itemHtml(map: StoredMap, currentId: string | null, confirmId: string | null): string {
  const { done, total } = progressOf(map);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const isCurrent = map.id === currentId;
  const badges: string[] = [];
  if (isCurrent) badges.push('<span class="badge badge--current">Mapa aberto</span>');
  if (map.isExample) badges.push('<span class="badge badge--example">Exemplo</span>');
  if (map.meta.mode === "demo") badges.push('<span class="badge badge--demo">Demonstração</span>');
  if (map.meta.mode === "live") badges.push('<span class="badge badge--live">IA ao vivo</span>');

  const confirming = confirmId === map.id;
  const shown = displayInput(map);
  const scenario = `${escapeHtml(shown.scenarioTitle || "Cenário")} · ${escapeHtml(brl(shown.scenarioAmount))}${
    shown.scenarioMode === "parcelado" && shown.scenarioInstallments > 1 ? ` em ${shown.scenarioInstallments}x` : ` ${scenarioModeLabel(shown.scenarioMode)}`
  }`;

  return `
    <article class="map-item${isCurrent ? " is-current" : ""}${confirming ? " is-confirming" : ""}" role="listitem">
      <button class="map-open" type="button" data-map-open="${escapeHtml(map.id)}" aria-label="Abrir mapa: ${escapeHtml(map.report.goal.centerLabel)}">
        <span class="map-item-top">
          <span class="map-badges">${badges.join("")}</span>
          <span class="map-date" title="${escapeHtml(formatDateLong(map.updatedAt || map.createdAt))}">${escapeHtml(formatDateShort(map.updatedAt || map.createdAt))}</span>
        </span>
        <strong class="map-goal">${escapeHtml(map.report.goal.centerLabel)}</strong>
        <span class="map-scenario">${icon("card", 14)}<span>${scenario}</span></span>
        <span class="map-progress">
          <span class="map-progress-track" aria-hidden="true"><span style="width:${pct}%"></span></span>
          <span class="map-progress-label">${done} de ${total} tarefas concluídas</span>
        </span>
      </button>
      ${
        confirming
          ? `<div class="map-confirm" role="group" aria-label="Confirmar exclusão">
              <span>Excluir este mapa?</span>
              <button class="btn btn--danger btn--xs" type="button" data-map-delete-confirm="${escapeHtml(map.id)}">Excluir</button>
              <button class="btn btn--ghost btn--xs" type="button" data-map-delete-cancel>Cancelar</button>
            </div>`
          : `<button class="icon-btn map-delete" type="button" data-map-delete="${escapeHtml(map.id)}" aria-label="Excluir mapa: ${escapeHtml(map.report.goal.centerLabel)}" title="Excluir mapa">${icon("trash", 18)}</button>`
      }
    </article>
  `;
}

function listHtml(maps: StoredMap[], currentId: string | null, confirmId: string | null): string {
  if (maps.length === 0) {
    return `
      <div class="maps-empty">
        <span class="maps-empty-icon">${icon("maps", 28)}</span>
        <h3>Você ainda não tem mapas salvos</h3>
        <p>Responda ao raio-x de 90 segundos e a IA monta o seu primeiro mapa de caminhos. Tudo fica salvo só neste navegador.</p>
        <button class="btn btn--primary" type="button" data-maps-new>${icon("sparkles", 17)}<span>Criar meu mapa grátis</span></button>
      </div>
    `;
  }
  return `
    <p class="maps-count-line">${maps.length} ${maps.length === 1 ? "mapa salvo" : "mapas salvos"} neste navegador · mais recentes primeiro</p>
    <div class="maps-list" role="list">
      ${maps.map((m) => itemHtml(m, currentId, confirmId)).join("")}
    </div>
    <div class="maps-modal-foot">
      <p class="maps-hint">Quer refazer com os mesmos números? Abra o mapa e toque em <strong>Reavaliar meu mapa</strong>.</p>
      <button class="btn btn--primary" type="button" data-maps-new>${icon("plus", 17)}<span>Novo teste</span></button>
    </div>
  `;
}

export function openMapsModal(opts: MapsModalOptions): void {
  const { onOpen, onNew, onDeleted } = opts;
  let currentId = opts.currentId ?? null;
  let confirmId: string | null = null;

  const modal: ModalHandle = openModal({
    label: "Meus mapas",
    content: "",
    size: "lg",
    className: "maps-modal",
  });

  const render = (): void => {
    const maps = store.listMaps();
    if (currentId && !maps.some((m) => m.id === currentId)) currentId = store.getActiveId();
    modal.setContent(
      `
        <div class="maps-modal-head">
          <p class="eyebrow">Seu histórico neste navegador</p>
          <h2 class="modal-title">Meus mapas</h2>
          <p class="modal-lead">Abra um mapa para continuar de onde parou. O progresso do plano de 30 dias fica salvo em cada um.</p>
        </div>
        ${listHtml(maps, currentId, confirmId)}
      `,
      confirmId ? "[data-map-delete-cancel]" : ".map-open",
    );
  };

  modal.contentEl.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("button") : null;
    if (!target) return;

    if (target.hasAttribute("data-maps-new")) {
      modal.close();
      onNew();
      return;
    }
    const openId = target.dataset.mapOpen;
    if (openId) {
      modal.close();
      onOpen(openId);
      return;
    }
    const delId = target.dataset.mapDelete;
    if (delId) {
      confirmId = delId;
      render();
      return;
    }
    const confirmDelId = target.dataset.mapDeleteConfirm;
    if (confirmDelId) {
      const wasCurrent = confirmDelId === currentId || confirmDelId === store.getActiveId();
      const result = store.deleteMap(confirmDelId);
      confirmId = null;
      if (wasCurrent) currentId = result.activeId;
      render();
      showToast("Mapa excluído do histórico deste navegador.");
      onDeleted?.(confirmDelId, wasCurrent, result.activeId);
      return;
    }
    if (target.hasAttribute("data-map-delete-cancel")) {
      confirmId = null;
      render();
    }
  });

  render();
}
