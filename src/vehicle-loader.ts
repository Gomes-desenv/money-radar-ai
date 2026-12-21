import gsap from "gsap";

type Outcome = "ok" | "skipped";
const SEEN_KEY = "nexora-loaded";

/** Carregador guiado por tarefas reais: avança conforme cada etapa termina ou expira. */
export function createLoader(element: HTMLElement | null, reduced: () => boolean) {
  const bar = element?.querySelector<HTMLElement>(".nx-loader-bar span");
  const label = element?.querySelector<HTMLElement>(".nx-loader-step");
  const list = element?.querySelector<HTMLElement>(".nx-loader-tasks");
  const started = performance.now();
  let returning = false;
  try { returning = sessionStorage.getItem(SEEN_KEY) === "1"; } catch { /* armazenamento bloqueado */ }
  const tasks: Promise<Outcome>[] = [];
  let done = 0;

  function progress(): void {
    const ratio = tasks.length ? done / tasks.length : 1;
    if (bar) bar.style.transform = `scaleX(${ratio})`;
    element?.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
  }

  function track(name: string, work: Promise<unknown>, timeout = 2500): void {
    const item = document.createElement("li");
    item.textContent = name;
    list?.append(item);
    if (label) label.textContent = name;
    const timer = new Promise<Outcome>((resolve) => setTimeout(() => resolve("skipped"), timeout));
    const task = Promise.race([work.then((): Outcome => "ok", (): Outcome => "skipped"), timer]).then((outcome) => {
      done += 1;
      item.dataset.state = outcome;
      const pending = list?.querySelector<HTMLElement>("li:not([data-state])");
      if (label) label.textContent = pending?.textContent ?? "Pronto";
      progress();
      return outcome;
    });
    tasks.push(task);
    progress();
  }

  async function finish(onReveal: () => void = () => {}): Promise<void> {
    await Promise.all(tasks);
    try { sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* armazenamento bloqueado */ }
    if (!element) {
      onReveal();
      return;
    }
    // Primeira visita: tempo mínimo curto para a transição ser legível; visitas seguintes saem direto.
    const minimum = returning || reduced() ? 0 : 650;
    const wait = minimum - (performance.now() - started);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    element.setAttribute("aria-busy", "false");
    onReveal();
    if (reduced()) {
      element.remove();
      return;
    }
    // Em abas ocultas o rAF não roda; o temporizador garante que o carregador saia mesmo assim.
    await Promise.race([
      gsap.to(element, { opacity: 0, filter: "blur(14px)", scale: 1.04, duration: 0.5, ease: "power2.inOut" }).then(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 900)),
    ]);
    element.remove();
  }

  return { track, finish, returning };
}
