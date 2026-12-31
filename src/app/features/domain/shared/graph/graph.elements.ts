const NODE_DEFAULT_COLOR = '#3b82f6';
const MAX_LABEL_LENGTH = 48;
/** Curve of the Les Misérables example the chart is based on. */
const CURVENESS = 0.3;

/** A node to draw. */
export interface GraphNodeItem {
  id: string;
  name: string;
  color?: string;
}

/** An edge to draw between two nodes. */
export interface GraphEdgeItem {
  id: string;
  sourceId: string;
  targetId: string;
  title: string;
  directed: boolean;
}

export interface GraphNode {
  id: string;
  name: string;
  label: string;
  initials: string;
  color: string;
  /** Grows with the number of edges. */
  size: number;
}

export interface GraphEdge {
  id: string;
  /** The ID of the drawn item; `id` is prefixed so it cannot clash with a node's. */
  itemId: string;
  source: string;
  target: string;
  sourceName: string;
  targetName: string;
  title: string;
  directed: boolean;
  curveness: number;
}

export interface GraphModel {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Edges that cannot be drawn because one of their nodes is missing. */
  omitted: number;
}

export function buildGraph(
  nodes: readonly GraphNodeItem[],
  edges: readonly GraphEdgeItem[],
  connectedOnly = false,
): GraphModel {
  const names = new Map(nodes.map((node) => [node.id, node.name]));
  const drawable = edges.filter((edge) => names.has(edge.sourceId) && names.has(edge.targetId));
  const degrees = new Map<string, number>();
  for (const edge of drawable) {
    for (const id of [edge.sourceId, edge.targetId]) {
      degrees.set(id, (degrees.get(id) ?? 0) + 1);
    }
  }
  const shown = nodes.filter((node) => !connectedOnly || degrees.has(node.id));
  const parallels = new Map<string, number>();

  return {
    nodes: shown.map((node) => ({
      id: node.id,
      name: node.name,
      label:
        node.name.length > MAX_LABEL_LENGTH
          ? `${node.name.slice(0, MAX_LABEL_LENGTH - 1)}…`
          : node.name,
      initials: initials(node.name),
      color: hexColor(node.color, NODE_DEFAULT_COLOR),
      size: 24 + 5 * Math.min(degrees.get(node.id) ?? 0, 6),
    })),
    edges: drawable.map((edge) => {
      const { sourceId: source, targetId: target } = edge;
      const pair = [source, target].sort().join('|');
      const index = parallels.get(pair) ?? 0;
      parallels.set(pair, index + 1);
      // Edges between the same two nodes alternate sides and curve further out.
      // A curve is relative to the edge's direction, hence the flip for reversed ones.
      const side = (index % 2 ? -1 : 1) * (source < target ? 1 : -1);
      return {
        id: `edge:${edge.id}`,
        itemId: edge.id,
        source,
        target,
        sourceName: names.get(source)!,
        targetName: names.get(target)!,
        title: edge.title,
        directed: edge.directed,
        curveness: CURVENESS * (Math.floor(index / 2) + 1) * side,
      };
    }),
    omitted: edges.length - drawable.length,
  };
}

/** First letters of the first and last words of the name. */
function initials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return ends.map((word) => Array.from(word!)[0].toLocaleUpperCase()).join('');
}

function hexColor(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}
