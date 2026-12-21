import type { UserInput } from "./types";

export interface GenerationTask {
  mode: "analyze" | "example";
  input: UserInput;
}

export interface ViewHandle {
  destroy(): void;
}

export interface AppContext {
  navigate(hash: string): void;
  replace(hash: string): void;
  /** Define o mapa ativo, renderiza o workspace (se necessário) e atualiza o hash. */
  openMap(id: string): void;
  /** Guarda a tarefa em memória e abre a tela de geração. */
  startGeneration(task: GenerationTask): void;
  /** Abre o wizard com os dados fornecidos (reavaliar). */
  reassess(input: UserInput): void;
  /** Abre o wizard do zero (limpa rascunho). */
  newTest(): void;
  /** Abre o modal "Meus mapas". */
  showMaps(currentId?: string | null): void;
}
