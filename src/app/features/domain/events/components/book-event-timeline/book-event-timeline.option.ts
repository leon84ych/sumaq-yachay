import type { PlaceRecord } from '../../../places/model/places-model';
import { BOOK_EVENT_DEFAULT_COLOR, EventRecord, originEventIds } from '../../model/event-model';
import type { TimelineOption } from './book-event-timeline.echarts';

export const NO_PLACE_LANE = 'no-place';
const SYMBOL_SIZE = 28;
/** Separates a place from the number of each extra row it needs. */
const ROW_SEPARATOR = '\u0000';
/** Columns shown at once when events are placed by their order. */
const VISIBLE_COLUMNS = 8;
const NARROW_VISIBLE_COLUMNS = 3;
const NARROW_WIDTH = 500;

export interface TimelineData {
  events: readonly EventRecord[];
  places: readonly PlaceRecord[];
  /** Whether events are ordered by start date, which puts them on a time scale. */
  orderedByDate: boolean;
  bookTitle?: string;
  bookAuthor?: string;
}

export interface TimelineTheme {
  text: string;
  muted: string;
  surface: string;
  border: string;
  primary: string;
}

export interface TimelineContext {
  width: number;
  animation: boolean;
  noPlaceLabel: string;
  encodeHtml: (value: string) => string;
}

export function laneOf(event: EventRecord): string {
  return event.placeId || NO_PLACE_LANE;
}

/** Places of the events, in order of appearance, with events without a place last. */
export function timelineLanes(events: readonly EventRecord[]): string[] {
  const lanes = [...new Set(events.map(laneOf))];
  return lanes.sort((a, b) => Number(a === NO_PLACE_LANE) - Number(b === NO_PLACE_LANE));
}

function columnOf(event: EventRecord, orderedByDate: boolean): number {
  return orderedByDate ? new Date(event.dateTimeStart!).getTime() : event.eventOrder;
}

/**
 * Position of each event and the rows of the place axis. Simultaneous events of
 * a place get a row each, so they share the column without covering each other.
 */
export function timelineLayout(events: readonly EventRecord[], orderedByDate: boolean) {
  const taken = new Map<string, number>();
  const sizes = new Map<string, number>();
  const points = events.map((event) => {
    const column = columnOf(event, orderedByDate);
    const lane = laneOf(event);
    const spot = `${column}${ROW_SEPARATOR}${lane}`;
    const repeated = taken.get(spot) ?? 0;
    taken.set(spot, repeated + 1);
    sizes.set(lane, Math.max(sizes.get(lane) ?? 0, repeated + 1));
    return { column, row: repeated ? `${lane}${ROW_SEPARATOR}${repeated}` : lane };
  });
  const rows = timelineLanes(events).flatMap((lane) =>
    Array.from({ length: sizes.get(lane)! }, (_, index) =>
      index ? `${lane}${ROW_SEPARATOR}${index}` : lane,
    ),
  );
  return { points, rows };
}

/**
 * Arrows from each event to the ones that follow it. Events without any such
 * reference are chained one column after another instead.
 */
function timelineLinks(events: readonly EventRecord[], columns: readonly number[]) {
  const sorted = [...new Set(columns)].sort((a, b) => a - b);
  const steps = columns.map((column) => sorted.indexOf(column));
  const origins = events.map(originEventIds);
  if (!origins.some((ids) => ids.length > 0)) {
    return steps.flatMap((step, target) =>
      steps.flatMap((previous, source) => (previous === step - 1 ? [{ source, target }] : [])),
    );
  }
  const indexes = new Map(events.map((event, index) => [event.id, index]));
  return origins.flatMap((ids, target) =>
    ids.flatMap((id) => {
      const source = indexes.get(id);
      if (source === undefined) return [];
      // A straight arrow over other events can run through them and read as a chain.
      const skips = Math.abs(steps[target] - steps[source]) > 1;
      return [{ source, target, ...(skips ? { lineStyle: { curveness: -0.3 } } : {}) }];
    }),
  );
}

export function buildTimelineOption(
  { events, places, orderedByDate, bookTitle = '', bookAuthor = '' }: TimelineData,
  theme: TimelineTheme,
  { width, animation, noPlaceLabel, encodeHtml }: TimelineContext,
): TimelineOption {
  const names = new Map(places.map((place) => [place.id, place.name]));
  const laneName = (lane: string) =>
    lane === NO_PLACE_LANE ? noPlaceLabel : (names.get(lane) ?? lane);
  const narrow = width < NARROW_WIDTH;
  const visible = narrow ? NARROW_VISIBLE_COLUMNS : VISIBLE_COLUMNS;
  const { points, rows } = timelineLayout(events, orderedByDate);
  const columns = points.map((point) => point.column);
  const orders = [...new Set(columns)].sort((a, b) => a - b).map(String);
  const axisStyle = {
    axisLine: { lineStyle: { color: theme.muted } },
    splitLine: { show: true, lineStyle: { color: theme.border } },
  };

  const data = events.map((event, index) => {
    const { column, row } = points[index];
    return {
      id: event.id,
      name: event.event,
      value: [orderedByDate ? column : String(column), row],
      itemStyle: { color: event.color || BOOK_EVENT_DEFAULT_COLOR, borderColor: theme.muted },
    };
  });

  return {
    animation,
    title: {
      text: bookTitle,
      subtext: bookAuthor,
      left: 'left',
      top: 'top',
      textStyle: { color: theme.text, width: Math.max(width - 24, 0), overflow: 'truncate' },
      subtextStyle: { color: theme.muted, width: Math.max(width - 24, 0), overflow: 'truncate' },
    },
    grid: { left: 8, right: 24, top: 64, bottom: 56 },
    tooltip: {
      confine: true,
      backgroundColor: theme.surface,
      borderColor: theme.muted,
      textStyle: { color: theme.text },
      formatter: (params) => {
        const { dataType, dataIndex } = params as { dataType?: string; dataIndex: number };
        const event = dataType === 'node' ? events[dataIndex] : undefined;
        if (!event) return '';
        const date =
          event.dateLabel ||
          (orderedByDate ? new Date(event.dateTimeStart!).toLocaleDateString() : '');
        return [event.event, date, laneName(laneOf(event))]
          .filter(Boolean)
          .map(encodeHtml)
          .join('<br>');
      },
    },
    xAxis: {
      ...axisStyle,
      // The time scale picks its own unit: centuries, years, months or days.
      ...(orderedByDate
        ? {
            type: 'time',
            boundaryGap: ['8%', '8%'],
            axisLabel: { color: theme.text, hideOverlap: true },
          }
        : {
            type: 'category',
            data: orders,
            axisLabel: { color: theme.text },
          }),
    },
    yAxis: {
      ...axisStyle,
      type: 'category',
      inverse: true,
      data: rows,
      // Lines only separate places, not the rows within one. On this inverted axis
      // ECharts draws line i below row i, and a spare last line over another one.
      splitLine: {
        show: true,
        interval: 0,
        showMaxLine: false,
        lineStyle: {
          color: rows.map((_, index) =>
            rows[index + 1]?.includes(ROW_SEPARATOR) ? 'transparent' : theme.border,
          ),
        },
      },
      // Makes the place names clickable.
      triggerEvent: true,
      axisLabel: {
        color: theme.primary,
        fontWeight: 'bold',
        width: narrow ? 72 : 140,
        overflow: 'break',
        interval: 0,
        formatter: (row: string) => (row.includes(ROW_SEPARATOR) ? '' : laneName(row)),
      },
    },
    dataZoom: (['inside', 'slider'] as const).map((type) => ({
      type,
      xAxisIndex: 0,
      ...(orderedByDate ? {} : { startValue: 0, endValue: Math.min(visible, orders.length) - 1 }),
      // When every column fits, the wheel keeps scrolling the page.
      ...(type === 'inside'
        ? { zoomOnMouseWheel: orderedByDate || orders.length > visible }
        : { bottom: 8, textStyle: { color: theme.text } }),
    })),
    series: [
      {
        type: 'graph',
        layout: 'none',
        coordinateSystem: 'cartesian2d',
        symbolSize: SYMBOL_SIZE,
        cursor: 'pointer',
        label: {
          show: true,
          position: 'top',
          formatter: '{b}',
          color: theme.text,
          width: narrow ? 80 : 120,
          overflow: 'break',
        },
        labelLayout: { hideOverlap: true },
        edgeSymbol: ['circle', 'arrow'],
        edgeSymbolSize: [4, 10],
        data,
        links: timelineLinks(events, columns),
        lineStyle: { color: theme.muted },
      },
    ],
  };
}
