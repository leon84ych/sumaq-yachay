import { GraphChart, GraphSeriesOption } from 'echarts/charts';
import {
  LegendScrollComponent,
  LegendComponentOption,
  TitleComponent,
  TitleComponentOption,
  TooltipComponent,
  TooltipComponentOption,
} from 'echarts/components';
import { ComposeOption, ECharts, format, init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import type { NodePositions } from './graph-arrangement';

// Registers only what the graph needs; loaded lazily together with the library.
use([GraphChart, LegendScrollComponent, TitleComponent, TooltipComponent, CanvasRenderer]);

export type GraphOption = ComposeOption<
  GraphSeriesOption | LegendComponentOption | TitleComponentOption | TooltipComponentOption
>;
/** Tooltips are HTML, so names typed by the user must be escaped. */
export const encodeHtml: (value: string) => string = format.encodeHTML;
export { init };

interface ForceLayout {
  step(done?: (stopped: boolean) => void): void;
  deferred?: boolean;
}

interface ForceSeries {
  forceLayout?: ForceLayout;
  preservedPoints?: Record<string, number[]>;
}

function graphSeries(chart: ECharts): ForceSeries {
  // The public API does not expose the force layout or node positions.
  const { getModel } = chart as unknown as {
    getModel(): { getSeriesByIndex(index: number): ForceSeries };
  };
  return getModel.call(chart).getSeriesByIndex(0);
}

export function readPositions(chart: ECharts): NodePositions {
  const width = chart.getWidth();
  const height = chart.getHeight();
  return Object.fromEntries(
    Object.entries(graphSeries(chart).preservedPoints ?? {}).map(([id, [x, y]]) => [
      id,
      [x / width, y / height],
    ]),
  );
}

/** Takes effect on the next update of the chart. */
export function applyPositions(chart: ECharts, positions: NodePositions): void {
  for (const [id, point] of Object.entries(graphSeries(chart).preservedPoints ?? {})) {
    const position = positions[id];
    if (!position) continue;
    point[0] = position[0] * chart.getWidth();
    point[1] = position[1] * chart.getHeight();
  }
}

/**
 * On every pointer move ECharts runs a force step, which redraws the dragged node at its
 * old position, and only then saves the new one. Running the step after the save lets
 * pinned nodes be dragged.
 */
export function enableNodeDragging(chart: ECharts): void {
  let pending: (() => void) | undefined;

  chart.getZr().on('mousedown', () => {
    pending = undefined;
    const force = graphSeries(chart).forceLayout;
    if (!force || force.deferred) return;
    const step = force.step;
    force.step = (done) => (pending = () => step(done));
    force.deferred = true;
  });
  // Fires after the node's own drag handler.
  chart.getZr().on('drag', () => {
    const run = pending;
    pending = undefined;
    run?.();
  });
}
