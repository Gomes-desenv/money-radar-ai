import type { StoredMap, UserInput } from "./types";
import { redactSensitive } from "./format";

const PREFIX = "moneyradar.v1.";
const KEYS = {
  maps: `${PREFIX}maps`,
  active: `${PREFIX}active`,
  pro: `${PREFIX}pro`,
  draft: `${PREFIX}draft`,
};

/** Fallback em memória para quando o localStorage está indisponível (modo privado rígido, testes etc.). */
const memory = new Map<string, string>();
/** Chaves cuja última gravação no localStorage falhou (cota cheia): a memória vira a fonte da verdade. */
const failedWrites = new Set<string>();

function read(key: string): string | null {
  if (failedWrites.has(key)) return memory.get(key) ?? null;
  try {
    const value = window.localStorage.getItem(key);
    return value !== null ? value : memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string | null): void {
  if (value === null) {
    memory.delete(key);
    failedWrites.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignorado */
    }
    return;
  }
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
    failedWrites.delete(key);
  } catch {
    // Cota cheia ou armazenamento bloqueado: mantém em memória e avisa a interface.
    failedWrites.add(key);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("moneyradar:storage-full"));
  }
}

/** Nunca persiste CPF, cartão, telefone ou e-mail digitados nas observações. */
function safeInput(input: UserInput): UserInput {
  return { ...input, notes: redactSensitive(input.notes ?? "") };
}

function safeMap(map: StoredMap): StoredMap {
  return { ...map, input: safeInput(map.input) };
}

function parse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function isStoredMap(value: unknown): value is StoredMap {
  if (!value || typeof value !== "object") return false;
  const m = value as Partial<StoredMap>;
  return Boolean(
    typeof m.id === "string" &&
      m.report &&
      typeof m.report === "object" &&
      Array.isArray(m.report.routes) &&
      m.report.routes.length >= 4 &&
      m.input &&
      typeof m.input === "object" &&
      m.meta &&
      typeof m.meta === "object",
  );
}

export function listMaps(): StoredMap[] {
  const raw = parse<unknown[]>(read(KEYS.maps), []);
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter(isStoredMap).map((m) => ({ ...m, planDone: m.planDone && typeof m.planDone === "object" ? m.planDone : {} }));
  return valid.sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
}

function persistMaps(maps: StoredMap[]): void {
  write(KEYS.maps, JSON.stringify(maps));
}

export function getMap(id: string | null | undefined): StoredMap | null {
  if (!id) return null;
  return listMaps().find((m) => m.id === id) ?? null;
}

export function getActiveId(): string | null {
  return read(KEYS.active);
}

export function setActiveId(id: string | null): void {
  write(KEYS.active, id);
}

export function getActiveMap(): StoredMap | null {
  const id = getActiveId();
  const direct = getMap(id);
  if (direct) return direct;
  const maps = listMaps();
  return maps[0] ?? null;
}

/** Salva (ou substitui) um mapa e o torna o mapa ativo. */
export function saveMap(map: StoredMap): void {
  const maps = listMaps().filter((m) => m.id !== map.id);
  maps.unshift(safeMap(map));
  persistMaps(maps);
  setActiveId(map.id);
}

/** Atualiza um mapa existente sem alterar a data de criação. */
export function updateMap(map: StoredMap): StoredMap {
  const updated: StoredMap = safeMap({ ...map, updatedAt: new Date().toISOString() });
  const maps = listMaps().map((m) => (m.id === updated.id ? updated : m));
  if (!maps.some((m) => m.id === updated.id)) maps.unshift(updated);
  persistMaps(maps);
  return updated;
}

export function deleteMap(id: string): { maps: StoredMap[]; activeId: string | null } {
  const maps = listMaps().filter((m) => m.id !== id);
  persistMaps(maps);
  let activeId = getActiveId();
  if (activeId === id) {
    activeId = maps[0]?.id ?? null;
    setActiveId(activeId);
  }
  return { maps, activeId };
}

/** Reaproveita o registro de exemplo existente ou cria um novo. */
export function saveExampleMap(map: StoredMap): StoredMap {
  const existing = listMaps().find((m) => m.isExample);
  if (existing) {
    const merged: StoredMap = {
      ...existing,
      input: map.input,
      report: map.report,
      meta: map.meta,
      updatedAt: new Date().toISOString(),
      planDone: Object.fromEntries(
        Object.entries(existing.planDone ?? {}).filter(([k, v]) => v && Number(k.replace("p", "")) < map.report.plan.length),
      ),
    };
    saveMap(merged);
    return merged;
  }
  saveMap(map);
  return map;
}

export function isProDemo(): boolean {
  return read(KEYS.pro) === "1";
}

export function setProDemo(on: boolean): void {
  write(KEYS.pro, on ? "1" : null);
}

export function getDraft(): Partial<UserInput> | null {
  const draft = parse<Partial<UserInput> | null>(read(KEYS.draft), null);
  if (!draft || typeof draft !== "object") return null;
  // Rascunhos antigos ou digitados antes desta versão também são limpos ao serem lidos.
  if (typeof draft.notes === "string") {
    const clean = redactSensitive(draft.notes);
    if (clean !== draft.notes) {
      draft.notes = clean;
      write(KEYS.draft, JSON.stringify(draft));
    }
  }
  return draft;
}

export function saveDraft(input: UserInput): void {
  write(KEYS.draft, JSON.stringify(safeInput(input)));
}

/** Apaga todos os dados locais do app (mapas, rascunho, progresso e modo Pro demonstrativo). */
export function clearAllData(): void {
  for (const key of Object.values(KEYS)) write(key, null);
}

export function clearDraft(): void {
  write(KEYS.draft, null);
}
