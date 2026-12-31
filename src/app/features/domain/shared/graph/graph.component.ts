import {
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { ECharts } from 'echarts/core';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { NodePositions, mergeArrangement } from './graph-arrangement';
import { GraphArrangementService } from './graph-arrangement.service';
import { GraphCardDialogComponent } from './graph-card-dialog.component';
import type { GraphOption } from './graph.echarts';
import { GraphEdge, GraphEdgeItem, GraphNode, GraphNodeItem, buildGraph } from './graph.elements';

/** Context of a card template: the ID of the node or edge to show. */
export interface GraphCardContext {
  $implicit: string;
}

const ZOOM_STEP = 1.25;
/** Force settings, relative to the free room per node, so they suit any chart size. */
const WIDE_FORCES = { repulsion: 6, edgeLength: 1.2, gravity: 0.3, labelWidth: 100 };
/** Phones need weaker pushes and narrower names to keep every node on screen. */
const NARROW_FORCES = { repulsion: 1.5, edgeLength: 1, gravity: 0.3, labelWidth: 72 };
const NARROW_WIDTH = 500;

/** Read-only network of nodes and edges that shows the card of the selected one in a popup. */
@Component({
  selector: 'app-graph',
  imports: [NgTemplateOutlet, TranslocoPipe, GraphCardDialogComponent],
  templateUrl: './graph.component.html',
  styleUrl: './graph.component.css',
})
export class GraphComponent {
  /** Names the saved arrangement, so every graph of a book needs its own. */
  readonly arrangementKey = input.required<string>();
  readonly nodes = input.required<readonly GraphNodeItem[]>();
  readonly edges = input.required<readonly GraphEdgeItem[]>();
  readonly nodeCard = input.required<TemplateRef<GraphCardContext>>();
  readonly edgeCard = input.required<TemplateRef<GraphCardContext>>();
  /** Translation namespace providing the `GRAPH_*` texts that name the nodes and edges. */
  readonly messagesKey = input.required<string>();
  /** Ends the name of exported images. */
  readonly exportName = input.required<string>();
  /** Hides nodes without a visible edge, e.g. while searching. */
  readonly connectedOnly = input(false);
  readonly bookTitle = input('');
  readonly bookAuthor = input('');

  readonly selectedNodeId = signal<string | null>(null);
  readonly selectedEdgeId = signal<string | null>(null);
  readonly selectedNode = computed(() =>
    this.graph().nodes.find((node) => node.id === this.selectedNodeId()),
  );
  readonly selectedEdge = computed(() =>
    this.graph().edges.find((edge) => edge.itemId === this.selectedEdgeId()),
  );

  readonly loadFailed = signal(false);
  /** Describes the item highlighted with the keyboard to screen readers. */
  readonly announcement = signal('');
  private highlighted = -1;
  readonly graph = computed(
    () => buildGraph(this.nodes(), this.edges(), this.connectedOnly()),
    // Unchanged data must not redraw the chart and discard the user's arrangement.
    { equal: (left, right) => JSON.stringify(left) === JSON.stringify(right) },
  );

  /** Nodes switched off in the legend. */
  private readonly hidden = new Set<string>();
  private readonly transloco = inject(TranslocoService);
  private echarts: typeof import('./graph.echarts') | null = null;
  private readonly arrangements = inject(GraphArrangementService);
  private readonly messages = inject(GlobalMessageService);
  /** The user's saved arrangement named by `arrangedKey`. */
  private positions: NodePositions = {};
  private readonly arrangedKey = signal<string | null>(null);

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly chart = signal<ECharts | null>(null);
  private destroyed = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.chart()?.dispose();
    });
    afterNextRender(() => void this.createGraph(destroyRef));
    effect(() => {
      const key = this.arrangementKey();
      untracked(() => void this.loadArrangement(key));
    });
    effect(() => {
      const chart = this.chart();
      this.graph();
      this.bookTitle();
      this.bookAuthor();
      if (!chart || this.arrangedKey() !== this.arrangementKey()) return;
      untracked(() => {
        this.highlighted = -1;
        this.draw();
      });
    });
  }

  zoomIn(): void {
    this.zoomBy(ZOOM_STEP);
  }

  zoomOut(): void {
    this.zoomBy(1 / ZOOM_STEP);
  }

  /** Restores the initial zoom and pan, keeping the nodes where they are. */
  fit(): void {
    this.chart()?.setOption({ series: [{ zoom: 1, center: null }] });
  }

  /** Returns to the default layout and forgets the saved arrangement. */
  resetLayout(): void {
    this.positions = {};
    this.draw();
    this.arrangements
      .clear(this.arrangementKey())
      .catch(() => this.messages.showError('Failed to reset the graph arrangement.'));
  }

  closeCard(): void {
    this.selectedNodeId.set(null);
    this.selectedEdgeId.set(null);
  }

  /** Downloads the graph as currently shown, without the node selector. */
  exportImage(type: 'png' | 'jpeg'): void {
    const chart = this.chart();
    if (!chart) return;
    this.clearHighlight();
    const container = this.container().nativeElement;
    const link = container.ownerDocument.createElement('a');
    link.href = chart.getDataURL({
      type,
      pixelRatio: 2,
      backgroundColor:
        getComputedStyle(container).getPropertyValue('--surface').trim() || '#ffffff',
      excludeComponents: ['legend'],
    });
    const extension = type === 'png' ? 'png' : 'jpg';
    link.download = `${this.bookTitle().trim() || 'book'} - ${this.exportName()}.${extension}`;
    link.click();
  }

  private draw(): void {
    const chart = this.chart();
    if (!chart || this.arrangedKey() !== this.arrangementKey()) return;
    chart.setOption(this.option(false), true);
    this.echarts?.applyPositions(chart, this.positions);
    // Once placed, nodes stay put, so dragging one does not push the others around.
    chart.setOption(this.option(true));
  }

  private async loadArrangement(key: string): Promise<void> {
    this.arrangedKey.set(null);
    // Without the saved arrangement the graph is still usable with the default layout.
    const positions = await this.arrangements.load(key).catch(() => ({}));
    if (this.arrangementKey() !== key) return;
    this.positions = positions;
    this.arrangedKey.set(key);
  }

  private saveArrangement(before: NodePositions, after: NodePositions): void {
    this.positions = mergeArrangement(this.positions, before, after);
    this.arrangements
      .save(this.arrangementKey(), this.positions)
      .catch(() => this.messages.showError('Failed to save the graph arrangement.'));
  }

  /**
   * Arrows move between nodes and edges and Enter opens the current one.
   * Space shows or hides a node, like its legend entry, and opens an edge.
   */
  onKeydown(event: KeyboardEvent): void {
    const chart = this.chart();
    const { nodes, edges } = this.graph();
    const items = [...nodes, ...edges];
    if (!chart || items.length === 0) return;

    if (event.key === 'Enter' || event.key === ' ') {
      const item = items[this.highlighted];
      if (!item) return;
      event.preventDefault();
      if ('itemId' in item) {
        if (!this.isHidden(item)) this.selectedEdgeId.set(item.itemId);
      } else if (event.key === ' ') {
        this.emphasize('downplay', this.highlighted);
        chart.dispatchAction({ type: 'legendToggleSelect', name: item.id });
        this.emphasize('highlight', this.highlighted);
        this.announce(item);
      } else if (!this.hidden.has(item.id)) {
        this.selectedNodeId.set(item.id);
      }
      return;
    }

    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const start = this.highlighted < 0 && step < 0 ? 0 : this.highlighted;
    this.clearHighlight();
    let index = start;
    // Hidden edges are not drawn, but hidden nodes can be brought back.
    do index = (index + step + items.length) % items.length;
    while ('itemId' in items[index] && this.isHidden(items[index] as GraphEdge));
    this.highlighted = index;
    this.emphasize('highlight', index);
    this.announce(items[index]);
  }

  private isHidden(edge: GraphEdge): boolean {
    return this.hidden.has(edge.source) || this.hidden.has(edge.target);
  }

  private announce(item: GraphNode | GraphEdge): void {
    if ('itemId' in item) {
      this.announcement.set(this.describe(item));
      return;
    }
    const state = this.hidden.has(item.id)
      ? ` (${this.transloco.translate('DOMAINS.GRAPH.HIDDEN')})`
      : '';
    this.announcement.set(item.name + state);
  }

  private encodeHtml(value: string): string {
    return this.echarts?.encodeHtml(value) ?? '';
  }

  private describe(edge: GraphEdge): string {
    return `${edge.sourceName} ${edge.directed ? '→' : '—'} ${edge.targetName}: ${edge.title}`;
  }

  clearHighlight(): void {
    if (this.highlighted >= 0) this.emphasize('downplay', this.highlighted);
    this.highlighted = -1;
  }

  /** `index` counts the nodes first and then the edges. */
  private emphasize(type: 'highlight' | 'downplay', index: number): void {
    // ECharts takes the index in the full data, even while the legend filters some out.
    const nodeCount = this.graph().nodes.length;
    const isNode = index < nodeCount;
    this.chart()?.dispatchAction({
      type,
      seriesIndex: 0,
      dataType: isNode ? 'node' : 'edge',
      dataIndex: isNode ? index : index - nodeCount,
    });
  }

  private zoomBy(factor: number): void {
    const chart = this.chart();
    if (!chart) return;
    chart.dispatchAction({
      type: 'graphRoam',
      seriesIndex: 0,
      zoom: factor,
      originX: chart.getWidth() / 2,
      originY: chart.getHeight() / 2,
    });
  }

  private async createGraph(destroyRef: DestroyRef): Promise<void> {
    const container = this.container().nativeElement;
    try {
      const echarts = await import('./graph.echarts');
      if (this.destroyed) return;
      this.echarts = echarts;
      const chart = echarts.init(container);
      chart.on('legendselectchanged', (event) => {
        const { selected } = event as { selected: Record<string, boolean> };
        this.hidden.clear();
        for (const [id, shown] of Object.entries(selected)) if (!shown) this.hidden.add(id);
      });
      chart.on('click', (event) => {
        const data = event.data as { id: string; itemId?: string };
        if (event.dataType === 'edge') this.selectedEdgeId.set(data.itemId!);
        else if (event.dataType === 'node') this.selectedNodeId.set(data.id);
      });
      echarts.enableNodeDragging(chart);
      let before: NodePositions = {};
      chart.getZr().on('mousedown', () => {
        before = echarts.readPositions(chart);
      });
      // Only dragged elements end a drag here; panning the view does not.
      chart.getZr().on('dragend', () => {
        // Dragging releases the node, so pin it again where it was dropped.
        chart.setOption(this.option(true));
        this.saveArrangement(before, echarts.readPositions(chart));
      });
      this.observeContainer(chart, container, destroyRef);
      this.chart.set(chart);
    } catch {
      this.loadFailed.set(true);
    }
  }

  private observeContainer(chart: ECharts, container: HTMLElement, destroyRef: DestroyRef): void {
    // The canvas cannot use CSS variables, so restyle when the theme changes.
    const theme = new MutationObserver(() => chart.setOption(this.option(true)));
    theme.observe(container.ownerDocument.documentElement, { attributeFilter: ['data-theme'] });
    destroyRef.onDestroy(() => theme.disconnect());

    if (typeof ResizeObserver === 'undefined') return;
    const size = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = container;
      if (clientWidth === chart.getWidth() && clientHeight === chart.getHeight()) return;
      chart.resize();
      // The forces depend on the size, so the nodes are placed again.
      this.draw();
    });
    size.observe(container);
    destroyRef.onDestroy(() => size.disconnect());
  }

  private option(pinned: boolean): GraphOption {
    const container = this.container().nativeElement;
    const css = getComputedStyle(container);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const text = token('--text', '#22313a');
    const surface = token('--surface', '#ffffff');
    const outline = token('--text-muted', '#627684');
    const reducedMotion = container.ownerDocument.defaultView?.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const muted = token('--text-muted', '#627684');
    const { nodes, edges } = this.graph();
    const byId = new Map(nodes.map((node) => [node.id, node]));
    // Side of the square each node would get if they were spread evenly over the plot.
    const room = Math.sqrt(
      (container.clientWidth * 0.8 * container.clientHeight * 0.66) / Math.max(nodes.length, 1),
    );
    const forces = container.clientWidth < NARROW_WIDTH ? NARROW_FORCES : WIDE_FORCES;
    const titleWidth = Math.max(container.clientWidth - 24, 0);

    return {
      title: {
        text: this.bookTitle(),
        subtext: this.bookAuthor(),
        left: 'left',
        top: 'top',
        textStyle: { color: text, width: titleWidth, overflow: 'truncate' },
        subtextStyle: { color: muted, width: titleWidth, overflow: 'truncate' },
      },
      legend: {
        type: 'scroll',
        bottom: 8,
        icon: 'circle',
        data: nodes.map((node) => node.id),
        selected: Object.fromEntries(nodes.map(({ id }) => [id, !this.hidden.has(id)])),
        formatter: (id) => byId.get(id)?.initials ?? '',
        textStyle: { color: text },
        inactiveColor: outline,
        pageTextStyle: { color: text },
        pageIconColor: text,
        pageIconInactiveColor: outline,
        tooltip: {
          show: true,
          formatter: (params) =>
            this.encodeHtml(byId.get((params as { name: string }).name)?.name ?? ''),
        },
      },
      tooltip: {
        confine: true,
        backgroundColor: surface,
        borderColor: outline,
        textStyle: { color: text },
      },
      animation: !reducedMotion,
      animationDuration: 1500,
      animationEasingUpdate: 'quinticInOut',
      series: [
        {
          type: 'graph',
          layout: 'force',
          force: {
            // Starting on a circle gives the same data the same layout every time.
            initLayout: 'circular',
            repulsion: forces.repulsion * room,
            edgeLength: forces.edgeLength * room,
            gravity: forces.gravity,
            layoutAnimation: false,
          },
          // One category per node is what lets the legend show and hide each of them.
          categories: nodes.map((node) => ({ name: node.id, itemStyle: { color: node.color } })),
          legendHoverLink: false,
          data: nodes.map((node) => ({
            id: node.id,
            name: node.label,
            category: node.id,
            symbolSize: node.size,
            fixed: pinned,
            itemStyle: { color: node.color, borderColor: outline, borderWidth: 1 },
          })),
          links: edges.map((edge) => ({
            itemId: edge.itemId,
            source: edge.source,
            target: edge.target,
            symbol: ['none', edge.directed ? 'arrow' : 'none'],
            lineStyle: { curveness: edge.curveness },
            label: { formatter: () => edge.title },
            tooltip: { formatter: () => this.encodeHtml(this.describe(edge)) },
          })),
          // Leaves room for the names, which sit below their node.
          left: '10%',
          right: '10%',
          top: '18%',
          bottom: '16%',
          preserveAspect: true,
          roam: true,
          roamTrigger: 'global',
          scaleLimit: { min: 0.3, max: 4 },
          draggable: true,
          cursor: 'pointer',
          label: {
            show: true,
            position: 'bottom',
            formatter: '{b}',
            color: text,
            width: forces.labelWidth,
            overflow: 'break',
          },
          edgeSymbolSize: 10,
          edgeLabel: {
            show: true,
            color: text,
            backgroundColor: surface,
            padding: 3,
            width: forces.labelWidth,
            overflow: 'break',
          },
          lineStyle: { color: 'source', width: 2, opacity: 0.8 },
          emphasis: { focus: 'adjacency', lineStyle: { width: 10 } },
        },
      ],
    };
  }
}
