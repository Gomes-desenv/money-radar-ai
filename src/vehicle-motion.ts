import gsap from "gsap";
import type { createStarfield } from "./vehicle-stars";

export function createVehicleMotion(root: HTMLElement, toggle: HTMLButtonElement, onReduced: (reduced: boolean) => void) {
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const blueprint = root.querySelector<HTMLElement>(".vehicle-blueprint");
  const sky = blueprint?.querySelector<HTMLElement>(".blueprint-stars");
  const light = root.querySelector<HTMLElement>(".nx-cursor-light");
  const active = new Set<gsap.core.Animation>();
  const listeners = new AbortController();
  const signal = listeners.signal;
  let paused = false;
  let disposed = false;
  let stars: ReturnType<typeof createStarfield>;
  let requestedStars = false;
  let screenTimeline: gsap.core.Timeline | null = null;
  let resolveStars: (state: string) => void = () => {};
  const starsReady = new Promise<string>((resolve) => { resolveStars = resolve; });
  const reduced = () => paused || preference.matches;
  const lightX = light ? gsap.quickTo(light, "x", { duration: 0.55, ease: "power3.out" }) : null;
  const lightY = light ? gsap.quickTo(light, "y", { duration: 0.55, ease: "power3.out" }) : null;

  function keep<T extends gsap.core.Animation>(animation: T): T {
    active.add(animation);
    // Encadeia em vez de substituir os callbacks definidos na própria animação.
    for (const type of ["onComplete", "onInterrupt"] as const) {
      const original = animation.eventCallback(type);
      animation.eventCallback(type, function (this: unknown, ...args: unknown[]) {
        active.delete(animation);
        original?.apply(this, args);
      });
    }
    return animation;
  }

  function enter(targets: Element[], from: gsap.TweenVars, to: gsap.TweenVars = {}): void {
    if (reduced() || !targets.length) return;
    keep(gsap.fromTo(targets, from, { duration: 0.38, ease: "power2.out", overwrite: "auto", clearProps: "transform,opacity,filter,strokeDashoffset", ...to }));
  }

  /** Troca de tela com desfoque: a saída esmaece e a entrada surge com blur → nítido. */
  function screen(from: HTMLElement | null, to: HTMLElement, onSwap: () => void): void {
    screenTimeline?.progress(1);
    if (reduced() || !from || from === to) {
      onSwap();
      return;
    }
    const timeline = gsap.timeline();
    const staggered = Array.from(to.querySelectorAll("[data-stagger] > *"));
    timeline.to(from, { opacity: 0, y: -8, filter: "blur(8px)", duration: 0.2, ease: "power1.in" })
      .add(() => { gsap.set(from, { clearProps: "opacity,transform,filter" }); onSwap(); })
      .fromTo(to, { opacity: 0, y: 14, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.42, ease: "power3.out", clearProps: "opacity,transform,filter" });
    if (staggered.length) timeline.fromTo(staggered, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.035, clearProps: "opacity,transform" }, "<0.08");
    screenTimeline = keep(timeline);
    // Sem rAF (aba oculta) a linha do tempo não avança; conclui a troca mesmo assim.
    setTimeout(() => { if (timeline.isActive() || timeline.progress() < 1) timeline.progress(1); }, 900);
  }

  function setAccent(color: string): void {
    if (reduced()) {
      root.style.setProperty("--vehicle-accent", color);
      return;
    }
    keep(gsap.to(root, { "--vehicle-accent": color, duration: 0.6, ease: "power2.out" }));
  }

  function openDialog(dialog: HTMLDialogElement): void {
    dialog.showModal();
    enter([dialog], { opacity: 0, scale: 0.94, y: 12, filter: "blur(8px)" }, { opacity: 1, scale: 1, y: 0, filter: "blur(0px)", duration: 0.34, ease: "back.out(1.6)" });
    enter(Array.from(dialog.querySelectorAll(":scope > *")), { opacity: 0, y: 6 }, { opacity: 1, y: 0, stagger: 0.04, delay: 0.08 });
  }

  function closeDialog(dialog: HTMLDialogElement): void {
    if (!dialog.open) return;
    if (reduced()) {
      dialog.close();
      return;
    }
    const tween = keep(gsap.to(dialog, { opacity: 0, scale: 0.96, filter: "blur(6px)", duration: 0.18, ease: "power1.in", onComplete: () => {
      dialog.close();
      gsap.set(dialog, { clearProps: "opacity,transform,filter" });
    } }));
    setTimeout(() => { if (tween.progress() < 1) tween.progress(1); }, 400);
  }

  function sync(): void {
    const off = reduced();
    root.dataset.motion = off ? "off" : "on";
    toggle.setAttribute("aria-pressed", String(off));
    toggle.disabled = preference.matches;
    onReduced(off);
    if (off) {
      for (const animation of active) animation.progress(1);
      active.clear();
      gsap.set(Array.from(root.querySelectorAll("[data-magnetic], .vehicle-blueprint")), { clearProps: "transform" });
      root.dataset.cursor = "off";
    }
    stars?.setEnabled(!off);
    if (off && !requestedStars) resolveStars("desativado");
    if (!off && sky && !requestedStars) {
      requestedStars = true;
      void import("./vehicle-stars").then(({ createStarfield }) => {
        if (disposed || reduced()) { requestedStars = false; resolveStars("desativado"); return; }
        stars = createStarfield(sky);
        stars?.setEnabled(true);
        resolveStars(stars ? "webgl2" : "estático");
      }).catch((error: unknown) => {
        console.warn("Nexora: fundo 3D indisponível; usando a prévia estática.", error);
        resolveStars("estático");
      });
    }
  }

  toggle.addEventListener("click", () => { paused = !paused; sync(); }, { signal });
  preference.addEventListener("change", sync, { signal });

  root.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const target = event.target as Element | null;
    // Borda iluminada que acompanha o cursor dentro do painel.
    const glow = target?.closest<HTMLElement>(".nx-glow");
    if (glow) {
      const rect = glow.getBoundingClientRect();
      glow.style.setProperty("--gx", `${event.clientX - rect.left}px`);
      glow.style.setProperty("--gy", `${event.clientY - rect.top}px`);
    }
    if (reduced() || !finePointer.matches) return;
    root.dataset.cursor = "on";
    lightX?.(event.clientX);
    lightY?.(event.clientY);
    // Botões magnéticos puxam levemente em direção ao cursor.
    const magnet = target?.closest<HTMLElement>("[data-magnetic]");
    if (magnet) {
      const rect = magnet.getBoundingClientRect();
      gsap.to(magnet, { x: (event.clientX - rect.left - rect.width / 2) * 0.22, y: (event.clientY - rect.top - rect.height / 2) * 0.3, duration: 0.3, ease: "power2.out" });
    }
  }, { signal });
  root.addEventListener("pointerout", (event) => {
    const magnet = (event.target as Element | null)?.closest<HTMLElement>("[data-magnetic]");
    if (!magnet || magnet.contains(event.relatedTarget as Node | null)) return;
    gsap.to(magnet, { x: 0, y: 0, duration: 0.6, ease: "elastic.out(1, 0.4)" });
  }, { signal });
  document.documentElement.addEventListener("pointerleave", () => { root.dataset.cursor = "off"; }, { signal });

  blueprint?.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || reduced()) return;
    const rect = blueprint.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    stars?.aim(x, y);
    gsap.to(blueprint, { rotateY: x * 8, rotateX: -y * 8, transformPerspective: 900, duration: 0.5, ease: "power2.out" });
  }, { signal });
  blueprint?.addEventListener("pointerleave", () => {
    stars?.aim(0, 0);
    if (!reduced()) gsap.to(blueprint, { rotateX: 0, rotateY: 0, duration: 0.7, ease: "power3.out" });
  }, { signal });

  sync();

  function intro(): void {
    enter(Array.from(root.querySelectorAll(".vehicle-topbar > *")), { opacity: 0, y: -8 }, { opacity: 1, y: 0, stagger: 0.05 });
    enter(Array.from(root.querySelectorAll(".vehicle-intro-copy > *, .vehicle-blueprint")), { opacity: 0, y: 16, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", stagger: 0.07, duration: 0.6 });
    if (blueprint) {
      enter(Array.from(blueprint.querySelectorAll(".blueprint-links path")), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, stagger: 0.05, delay: 0.2 });
      enter(Array.from(blueprint.querySelectorAll("svg circle:not(.blueprint-grid circle)")), { opacity: 0 }, { opacity: 1, duration: 0.45, stagger: 0.02, delay: 0.3 });
    }
  }

  return {
    enter,
    screen,
    setAccent,
    openDialog,
    closeDialog,
    intro,
    starsReady,
    reduced,
    dispose() {
      disposed = true;
      listeners.abort();
      for (const animation of active) animation.revert();
      stars?.dispose();
    },
  };
}
