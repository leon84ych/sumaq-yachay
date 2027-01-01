import { GraphEdgeItem, GraphNodeItem, buildGraph } from './graph.elements';

const node = (id: string, color?: string): GraphNodeItem => ({
  id,
  name: id.toUpperCase(),
  color,
});
const edge = (
  id: string,
  sourceId: string,
  targetId: string,
  directed: boolean,
): GraphEdgeItem => ({
  id,
  sourceId,
  targetId,
  title: `title ${id}`,
  directed,
});

describe('buildGraph', () => {
  const nodes = [node('a', '#000000'), node('b'), node('alone')];

  it('keeps direction, parallel edges and isolated nodes', () => {
    const graph = buildGraph(nodes, [edge('1', 'a', 'b', true), edge('2', 'b', 'a', false)]);

    expect(graph.nodes.map((node) => node.id)).toEqual(['a', 'b', 'alone']);
    expect(graph.edges.map((edge) => [edge.source, edge.target, edge.directed])).toEqual([
      ['a', 'b', true],
      ['b', 'a', false],
    ]);
    expect(graph.nodes[0].color).toBe('#000000');
    expect(graph.nodes[1].color).toBe('#3b82f6');
  });

  it('omits edges to missing nodes and can hide unconnected nodes', () => {
    const graph = buildGraph(
      nodes,
      [edge('1', 'a', 'b', true), edge('2', 'a', 'gone', true)],
      true,
    );

    expect(graph.nodes.map((node) => node.id)).toEqual(['a', 'b']);
    expect(graph.edges.length).toBe(1);
    expect(graph.omitted).toBe(1);
  });

  it('curves edges between the same nodes so they stay apart', () => {
    const { edges } = buildGraph(nodes, [
      edge('1', 'a', 'b', true),
      edge('2', 'a', 'b', true),
      edge('3', 'b', 'a', true),
    ]);

    // Measured from a to b, whatever the direction of each edge.
    const bends = edges.map((edge) => edge.curveness * (edge.source === 'a' ? 1 : -1));
    expect(bends).toEqual([0.3, -0.3, 0.6]);
  });

  it('abbreviates names to the initials of their first and last words', () => {
    const { nodes } = buildGraph(
      [
        { id: '1', name: 'leopold paula bloom' },
        { id: '2', name: 'Émile' },
      ],
      [],
    );

    expect(nodes.map((node) => node.initials)).toEqual(['LB', 'É']);
  });
});
