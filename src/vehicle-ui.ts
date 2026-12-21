/** Menu suspenso acessível: setas/Home/End navegam, Esc e clique fora fecham. */
export function createDropdown(toggle: HTMLButtonElement, menu: HTMLElement, onOpen: (items: HTMLElement[]) => void, signal: AbortSignal) {
  const items = () => Array.from(menu.querySelectorAll<HTMLElement>("[role=menuitem]"));
  toggle.setAttribute("aria-haspopup", "menu");
  toggle.setAttribute("aria-expanded", "false");
  menu.setAttribute("role", "menu");
  menu.hidden = true;

  function close(focusToggle = false): void {
    if (menu.hidden) return;
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (focusToggle) toggle.focus();
  }

  function open(focusIndex = 0): void {
    const list = items();
    if (!list.length) return;
    for (const other of document.querySelectorAll<HTMLElement>("[data-dropdown-menu]")) {
      if (other !== menu && !other.hidden) other.dispatchEvent(new Event("dropdown-close"));
    }
    menu.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    onOpen(list);
    list.at(focusIndex)?.focus();
  }

  menu.dataset.dropdownMenu = "";
  menu.addEventListener("dropdown-close", () => close(), { signal });
  toggle.addEventListener("click", () => (menu.hidden ? open() : close()), { signal });
  toggle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    open(event.key === "ArrowDown" ? 0 : -1);
  }, { signal });
  menu.addEventListener("keydown", (event) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const moves: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: list.length - 1 };
    if (event.key in moves) {
      event.preventDefault();
      list[(moves[event.key] + list.length) % list.length]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") {
      close();
    }
  }, { signal });
  menu.addEventListener("click", (event) => {
    if ((event.target as Element).closest("[role=menuitem]")) close();
  }, { signal });
  document.addEventListener("pointerdown", (event) => {
    if (!menu.contains(event.target as Node) && !toggle.contains(event.target as Node)) close();
  }, { signal });

  return { open, close };
}
