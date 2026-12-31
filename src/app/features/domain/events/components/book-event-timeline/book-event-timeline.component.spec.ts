import { describe, expect, it } from 'vitest';
import type { PlaceRecord } from '../../../places/model/places-model';
import type { EventRecord } from '../../model/event-model';
import { NO_PLACE_LANE, buildTimelineOption } from './book-event-timeline.option';

const event = (id: string, overrides: Partial<EventRecord> = {}) =>
  ({ id, event: `Event ${id}`, eventOrder: 1, color: '#000000', ...overrides }) as EventRecord;

const build = (events: EventRecord[], orderedByDate: boolean) => {
  const option = buildTimelineOption(
    { events, places: [{ id: 'p1', name: 'Ithaca' } as PlaceRecord], orderedByDate },
    { text: '#000', muted: '#666', surface: '#fff', border: '#ccc', primary: '#06c' },
    { width: 800, animation: false, noPlaceLabel: 'No place', encodeHtml: (value) => value },
  );
  const series = (option.series as { data: { value: unknown[] }[]; links: unknown[] }[])[0];
  return {
    x: option.xAxis as { type: string },
    y: option.yAxis as { data: string[]; axisLabel: { formatter: (lane: string) => string } },
    series,
  };
};

describe('buildTimelineOption', () => {
  it('places events one after another on their places when dates are missing', () => {
    const { x, y, series } = build(
      [
        event('e1'),
        event('e2', { placeId: 'p1', eventOrder: 2 }),
        event('e3', { placeId: 'p1', eventOrder: 3 }),
      ],
      false,
    );

    expect(x.type).toBe('category');
    expect(y.data).toEqual(['p1', NO_PLACE_LANE]);
    expect(y.data.map(y.axisLabel.formatter)).toEqual(['Ithaca', 'No place']);
    expect(series.data.map((node) => node.value)).toEqual([
      ['1', NO_PLACE_LANE],
      ['2', 'p1'],
      ['3', 'p1'],
    ]);
    expect(series.links).toEqual([
      { source: 0, target: 1 },
      { source: 1, target: 2 },
    ]);
  });

  it('branches from an event to the ones that follow it, in any place', () => {
    const { series } = build(
      [
        event('e1'),
        event('e2', { followsEventIds: ['e1'], placeId: 'p1', eventOrder: 2 }),
        event('e3', { followsEventId: 'e1', eventOrder: 3 }),
        event('e4', { followsEventIds: ['hidden'], eventOrder: 4 }),
        event('e5', { followsEventIds: ['e1', 'e3'], placeId: 'p1', eventOrder: 5 }),
      ],
      false,
    );

    expect(series.links).toEqual([
      { source: 0, target: 1 },
      { source: 0, target: 2, lineStyle: { curveness: -0.3 } },
      { source: 0, target: 4, lineStyle: { curveness: -0.3 } },
      { source: 2, target: 4, lineStyle: { curveness: -0.3 } },
    ]);
  });

  it('puts events with the same order in one column, on separate rows of a place', () => {
    const { y, series } = build(
      [
        event('e1', { placeId: 'p1' }),
        event('e2', { placeId: 'p1', eventOrder: 2 }),
        event('e3', { placeId: 'p1', eventOrder: 2 }),
      ],
      false,
    );
    const [first, second, third] = series.data.map((node) => node.value);

    expect([first[0], second[0], third[0]]).toEqual(['1', '2', '2']);
    expect(second[1]).toBe('p1');
    expect(third[1]).not.toBe('p1');
    expect(y.data).toEqual(['p1', third[1]]);
    expect(y.data.map(y.axisLabel.formatter)).toEqual(['Ithaca', '']);
    expect(series.links).toEqual([
      { source: 0, target: 1 },
      { source: 0, target: 2 },
    ]);
  });

  it('uses a time scale when events have dates', () => {
    const { x, series } = build(
      [event('e1', { placeId: 'p1', dateTimeStart: '1850-03-01T00:00:00.000Z' })],
      true,
    );

    expect(x.type).toBe('time');
    expect(series.data[0].value).toEqual([Date.UTC(1850, 2, 1), 'p1']);
  });
});
