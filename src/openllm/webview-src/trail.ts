export interface TrailEdge {
  id: string;
  source: string;
  target: string;
}

/** Arestas do caminho mais curto entre uma raiz (nó sem entrada) e o alvo. */
export function trailTo(edges: readonly TrailEdge[], target: string | null): Set<string> {
  const trail = new Set<string>();
  if (!target) return trail;
  const incoming = new Set(edges.map(({ target: t }) => t));
  const outgoing = new Map<string, TrailEdge[]>();
  for (const edge of edges) {
    const list = outgoing.get(edge.source);
    if (list) list.push(edge);
    else outgoing.set(edge.source, [edge]);
  }
  const via = new Map<string, TrailEdge | null>();
  const queue: string[] = [];
  for (const source of outgoing.keys()) {
    if (!incoming.has(source)) {
      via.set(source, null);
      queue.push(source);
    }
  }
  for (let i = 0; i < queue.length && !via.has(target); i++) {
    for (const edge of outgoing.get(queue[i]) ?? []) {
      if (via.has(edge.target)) continue;
      via.set(edge.target, edge);
      queue.push(edge.target);
    }
  }
  for (let edge = via.get(target); edge; edge = via.get(edge.source)) trail.add(edge.id);
  return trail;
}

/** Raízes e seus vizinhos diretos: os pontos que sempre merecem rótulo. */
export function primaryNodes(edges: readonly TrailEdge[]): Set<string> {
  const incoming = new Set(edges.map(({ target }) => target));
  const primary = new Set<string>();
  for (const { source, target } of edges) {
    if (!incoming.has(source)) primary.add(source).add(target);
  }
  return primary;
}
