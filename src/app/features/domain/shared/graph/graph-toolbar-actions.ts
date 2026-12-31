import { DomainToolbarAction } from '../../../catalog/book-detail/components/domain-toolbar/domain-toolbar-actions.service';
import { GraphComponent } from './graph.component';

const CONTROLS = [
  {
    label: 'DOMAINS.GRAPH.ZOOM_IN',
    icon: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35M11 8v6M8 11h6',
    method: 'zoomIn',
  },
  {
    label: 'DOMAINS.GRAPH.ZOOM_OUT',
    icon: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35M8 11h6',
    method: 'zoomOut',
  },
  {
    label: 'DOMAINS.GRAPH.FIT',
    icon: 'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5',
    method: 'fit',
  },
  {
    label: 'DOMAINS.GRAPH.RESET',
    icon: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
    method: 'resetLayout',
  },
] as const;

export interface ChartControls {
  zoomIn(): void;
  zoomOut(): void;
  fit(): void;
  exportImage(type: 'png' | 'jpeg'): void;
  /** Only charts whose items can be moved have a layout to reset. */
  resetLayout?(): void;
}

/** Zoom, layout and export buttons of a chart, disabled until it exists. */
export function chartControlActions(
  chart: ChartControls | undefined,
  { resettable }: { resettable: boolean },
): DomainToolbarAction[] {
  return [
    ...CONTROLS.filter(({ method }) => resettable || method !== 'resetLayout').map(
      ({ label, icon, method }) => ({
        label,
        icon,
        disabled: !chart,
        run: () => chart?.[method]?.(),
      }),
    ),
    {
      label: 'DOMAINS.GRAPH.EXPORT',
      icon: 'M12 3v12M7 10l5 5 5-5M5 21h14',
      disabled: !chart,
      options: (['png', 'jpeg'] as const).map((type) => ({
        label: `DOMAINS.GRAPH.EXPORT_${type.toUpperCase()}`,
        run: () => chart?.exportImage(type),
      })),
    },
  ];
}

/**
 * Toolbar actions of a domain with a graph view: the graph controls while it is shown,
 * and the button that switches between it and the list.
 */
export function graphToolbarActions(
  visible: boolean,
  graph: GraphComponent | undefined,
  toggle: () => void,
): DomainToolbarAction[] {
  const view = {
    label: visible ? 'DOMAINS.GRAPH.VIEW_LIST' : 'DOMAINS.GRAPH.VIEW',
    run: toggle,
  };
  if (!visible) return [view];

  return [...chartControlActions(graph, { resettable: true }), view];
}
