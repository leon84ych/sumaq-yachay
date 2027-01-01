import { GraphChart, GraphSeriesOption } from 'echarts/charts';
import {
  DataZoomComponent,
  DataZoomComponentOption,
  GridComponent,
  GridComponentOption,
  TitleComponent,
  TitleComponentOption,
  TooltipComponent,
  TooltipComponentOption,
} from 'echarts/components';
import { ComposeOption, format, init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

// Registers only what the timeline needs; loaded lazily together with the library.
use([
  GraphChart,
  GridComponent,
  TitleComponent,
  TooltipComponent,
  DataZoomComponent,
  CanvasRenderer,
]);

export type TimelineOption = ComposeOption<
  | GraphSeriesOption
  | GridComponentOption
  | TitleComponentOption
  | TooltipComponentOption
  | DataZoomComponentOption
>;
export const encodeHtml: (value: string) => string = format.encodeHTML;
export { init };
