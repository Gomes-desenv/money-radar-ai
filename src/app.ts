import type { AppContext, GenerationTask, ViewHandle } from "./context";
import { EXAMPLE_INPUT } from "./sample";
import { mountLanding } from "./landing";
import { mountWizard } from "./wizard";
import { mountGeneration } from "./generation";
import { mountWorkspace } from "./workspace";
import { openMapsModal } from "./maps-modal";
import * as store from "./store";
import { closeActiveModal, showToast } from "./ui";

type RouteName = "landing" | "wizard" | "generation" | "map" | "unknown";

function parseHash(): { route: RouteName; param?: string } {
  const raw = window.location.hash.replace(/^#\/?/, "").replace(/\/+$/, "");
  const clean = raw.split("?")[0];
  if (clean === "") return { route: "landing" };
  if (clean === "raio-x") return { route: "wizard" };
  if (clean === "gerando") return { route: "generation", param: "analyze" };
  if (clean === "gerando/exemplo") return { route: "generation", param: "example" };
  if (clean === "mapa") return { route: "map" };
  return { route: "unknown" };
}

let currentHandle: ViewHandle | null = null;
let pendingTask: GenerationTask | null = null;
let rendering = false;

function appRoot(): HTMLElement {
  const el = document.getElementById("app");
  if (!el) throw new Error("Elemento #app não encontrado.");
  return el;
}

function render(): void {
  if (rendering) return;
  rendering = true;
  try {
    closeActiveModal();
    if (currentHandle) {
      try {
        currentHandle.destroy();
      } catch {
        /* um erro em uma tela não pode travar a navegação */
      }
      currentHandle = null;
    }

    const root = appRoot();
    root.className = "";
    const { route, param } = parseHash();
    document.documentElement.dataset.route = route;

    if (route === "unknown") {
      window.location.replace("#/");
      return;
    }

    if (route === "generation") {
      let task: GenerationTask | null = null;
      if (param === "example") {
        task = { mode: "example", input: { ...EXAMPLE_INPUT } };
      } else if (pendingTask) {
        task = pendingTask;
        pendingTask = null;
      }
      if (!task) {
        // Recarregou a página no meio da geração: volta para o mapa salvo ou para a landing.
        const active = store.getActiveMap();
        window.location.replace(active ? "#/mapa" : "#/");
        return;
      }
      window.scrollTo(0, 0);
      currentHandle = mountGeneration(root, ctx, task);
      return;
    }

    if (route === "map") {
      const active = store.getActiveMap();
      if (!active) {
        showToast("Crie seu primeiro mapa para ver o mapa vivo.", { tone: "default" });
        window.location.replace("#/");
        return;
      }
      window.scrollTo(0, 0);
      currentHandle = mountWorkspace(root, ctx, active.id);
      if (!currentHandle) {
        window.location.replace("#/");
        return;
      }
      return;
    }

    window.scrollTo(0, 0);
    if (route === "wizard") {
      currentHandle = mountWizard(root, ctx);
    } else {
      currentHandle = mountLanding(root, ctx);
    }
  } finally {
    rendering = false;
  }
}

const ctx: AppContext = {
  navigate(hash: string): void {
    if (window.location.hash === hash) {
      render();
    } else {
      window.location.hash = hash;
    }
  },
  replace(hash: string): void {
    if (window.location.hash === hash) {
      render();
    } else {
      window.location.replace(hash);
    }
  },
  openMap(id: string): void {
    const existing = store.getMap(id);
    if (!existing) {
      showToast("Esse mapa não está mais salvo neste navegador.");
      return;
    }
    store.setActiveId(id);
    const { route } = parseHash();
    if (route === "map") {
      render();
    } else if (route === "generation") {
      window.location.replace("#/mapa");
    } else {
      window.location.hash = "#/mapa";
    }
  },
  startGeneration(task: GenerationTask): void {
    pendingTask = task;
    if (window.location.hash === "#/gerando") {
      render();
    } else {
      window.location.hash = "#/gerando";
    }
  },
  reassess(input): void {
    store.saveDraft(input);
    ctx.navigate("#/raio-x");
  },
  newTest(): void {
    store.clearDraft();
    ctx.navigate("#/raio-x");
  },
  showMaps(currentId?: string | null): void {
    openMapsModal({
      currentId: currentId ?? store.getActiveId(),
      onOpen: (id) => ctx.openMap(id),
      onNew: () => ctx.newTest(),
      onDeleted: (_id, wasCurrent) => {
        document.querySelectorAll<HTMLElement>("[data-maps-count]").forEach((el) => {
          el.textContent = String(store.listMaps().length);
        });
        const { route } = parseHash();
        const activeNow = store.getActiveMap();
        if (route === "map" && !activeNow) {
          showToast("Você excluiu o último mapa salvo. Crie um novo para continuar.");
          ctx.navigate("#/");
        } else if (route === "map" && wasCurrent && activeNow) {
          ctx.openMap(activeNow.id);
        }
      },
    });
  },
};

export function startApp(): void {
  document.documentElement.classList.add("js");
  window.addEventListener("hashchange", () => {
    // Âncoras internas (skip links, #secao) não são rotas: não podem destruir a tela atual.
    const hash = window.location.hash;
    if (hash && !hash.startsWith("#/")) return;
    render();
  });
  let lastStorageWarning = 0;
  window.addEventListener("moneyradar:storage-full", () => {
    const now = Date.now();
    if (now - lastStorageWarning < 5000) return;
    lastStorageWarning = now;
    showToast("O armazenamento deste navegador está cheio. Exclua mapas antigos em Meus mapas para continuar salvando.", { tone: "default" });
  });
  const boot = document.getElementById("boot");
  render();
  if (boot) {
    boot.classList.add("is-hidden");
    window.setTimeout(() => boot.remove(), 320);
  }
}
