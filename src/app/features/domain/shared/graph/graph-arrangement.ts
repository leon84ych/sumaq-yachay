/** Node positions by node ID, as fractions of the chart's width and height. */
export type NodePositions = Record<string, [number, number]>;

/** A user's arrangement of one book's graph. It stays on this device. */
export interface GraphArrangement {
  /** The graph's arrangement key; it starts with the book ID. */
  bookId: string;
  positions: NodePositions;
}

/**
 * Adds a drag to the saved arrangement. Nodes that did not move keep what was saved,
 * because a search draws fewer nodes and places the unsaved ones differently.
 */
export function mergeArrangement(
  saved: NodePositions,
  before: NodePositions,
  after: NodePositions,
): NodePositions {
  const moved = Object.entries(after).filter(
    ([id, [x, y]]) => before[id]?.[0] !== x || before[id]?.[1] !== y,
  );
  return { ...after, ...saved, ...Object.fromEntries(moved) };
}
