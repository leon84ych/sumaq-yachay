import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EventRecord } from '../../model/event-model';
import { BookEventChartComponent } from './book-event-chart.component';

const event = (id: string, eventOrder: number, placeId?: string) =>
  ({
    id,
    eventOrder,
    placeId,
    event: `Title ${id}`,
    color: '#ff0000',
    mainCharacterId: 'c1',
    secondaryCharacterIds: [],
  }) as unknown as EventRecord;

describe('BookEventChartComponent', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [
        BookEventChartComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    }),
  );

  function render(events: EventRecord[]) {
    const fixture = TestBed.createComponent(BookEventChartComponent);
    fixture.componentRef.setInput('events', events);
    fixture.componentRef.setInput('characters', [{ id: 'c1', name: 'Ana' }]);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('uses a single axis for one place and emits the clicked event', () => {
    const { fixture, host } = render([event('a', 1, 'p1'), event('b', 2)]);
    const selected = vi.fn();
    fixture.componentInstance.eventSelected.subscribe(selected);

    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelectorAll('.event-axis__slot')).toHaveLength(2);
    const marker = host.querySelector<HTMLButtonElement>('.chart-event')!;
    expect(marker.textContent).toContain('Ana');
    marker.click();
    expect(selected).toHaveBeenCalledWith('a');
  });

  it('emits the clicked place from the card and from both table layouts', () => {
    const { fixture, host } = render([event('a', 1, 'p1')]);
    const selected = vi.fn();
    fixture.componentInstance.placeSelected.subscribe(selected);
    fixture.componentRef.setInput('places', [{ id: 'p1', name: 'Ithaca' }]);
    const click = () => {
      fixture.detectChanges();
      host.querySelector<HTMLButtonElement>('.chart-place')!.click();
    };

    click();
    fixture.componentRef.setInput('events', [event('a', 1, 'p1'), event('b', 2, 'gone')]);
    click();
    fixture.componentInstance.orientation.set('horizontal');
    click();

    expect(selected.mock.calls).toEqual([['p1'], ['p1'], ['p1']]);
    // A place that no longer exists has no card to open.
    expect(host.querySelectorAll('.chart-place')).toHaveLength(1);
  });

  it('crosses places with time and keeps simultaneous events separate', () => {
    const { fixture, host } = render([
      event('a', 1, 'p1'),
      event('b', 1, 'p1'),
      event('c', 2, 'p2'),
      event('d', 3),
    ]);

    // Vertical: a row per moment, a column per place plus "no place".
    expect(host.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(host.querySelectorAll('thead th')).toHaveLength(4);
    expect(host.querySelector('tbody td')!.querySelectorAll('button')).toHaveLength(2);

    fixture.componentInstance.orientation.set('horizontal');
    fixture.detectChanges();
    expect(host.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(host.querySelectorAll('thead th')).toHaveLength(4);
    expect(host.querySelectorAll('.chart-event')).toHaveLength(4);
  });
});
