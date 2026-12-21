export type PageType = "overview" | "source" | "entity" | "concept" | "synthesis" | "query" | "index" | "log" | "other";

export interface GraphNode {
  id: string;
  path: string;
  title: string;
  type: PageType;
  summary: string;
  tags: string[];
  degree: number;
  sourceCount: number;
  layout?: { x: number; y: number };
  terminal?: boolean;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  mutual: boolean;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  generatedAt: string;
}

export interface VersionGraphStatus {
  nodes: Record<string, "added" | "removed" | "changed">;
  edges: Record<string, "added" | "removed">;
}
