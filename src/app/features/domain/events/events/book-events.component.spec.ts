import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { DomainToolbarActionsService } from '../../../catalog/book-detail/components/domain-toolbar/domain-toolbar-actions.service';
import { AllDomainWriteSyncService } from '../../shared/domain-repository/all-domain-write-sync.service';
import { BookEventChartComponent } from '../components/book-event-chart/book-event-chart.component';
import { BookEventTimelineComponent } from '../components/book-event-timeline/book-event-timeline.component';
import { BookEventDataService } from '../services/book-events.service';
import { BookEventsComponent } from './book-events.component';

describe('BookEventsComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        {
          provide: BookEventDataService,
          useValue: {
            getBookRecord: async () => ({ row: 8, name: 'Book One', author: 'Author One' }),
            getAllowedTags: async () => [],
            getCharacters: async () => [{ id: 'c1', name: 'Alice' }],
            getPlaces: async () => [
              { id: 'p1', name: 'Ithaca', type: 'city', nature: 'real', color: '#000', tags: [] },
            ],
            getRecords: async () => [
              {
                id: 'e1',
                bookId: 'book-1',
                mainCharacterId: 'c1',
                secondaryCharacterIds: [],
                placeId: 'p1',
                eventOrder: 1,
                event: 'The arrival',
                description: 'Alice arrives.',
                color: '#D4A373',
                tags: [],
                syncStatus: 'synced',
              },
            ],
          },
        },
        {
          provide: AllDomainWriteSyncService,
          useValue: {
            resolveId: (_domain: string, _book: string, id: string) => id,
            watchRecords: () => ({ unsubscribe: vi.fn() }),
            watchWrites: () => ({ unsubscribe: vi.fn() }),
          },
        },
        { provide: GlobalMessageService, useValue: { showError: vi.fn() } },
        { provide: LocalDBService, useValue: {} },
      ],
    });
    TestBed.inject(PermissionService).setRole('admin');
  });

  it('does not offer an event or its descendants as the one it follows', async () => {
    const fixture = TestBed.createComponent(BookEventsComponent);
    fixture.componentRef.setInput('bookId', 'book-1');
    const component = fixture.componentInstance;
    await component.ngOnInit();
    const root = component.rows()[0];
    component.rows.set([
      root,
      { ...root, id: 'e2', eventOrder: 2, followsEventIds: ['e1'] },
      // e3 descends from e2 through its second origin, saved next to a legacy single one.
      { ...root, id: 'e3', eventOrder: 3, followsEventIds: ['e4', 'e2'] },
      { ...root, id: 'e4', eventOrder: 4, followsEventId: 'e1' },
    ]);
    const offered = () => component.followableEvents().map((event) => event.id);

    expect(offered()).toEqual(['e1', 'e2', 'e3', 'e4']);
    component.editingId.set('e2');
    expect(offered()).toEqual(['e1', 'e4']);
    expect(component.originEventNames(component.rows()[2])).toEqual([root.event, root.event]);
  });

  it('offers zoom and export, but no layout reset, while the timeline is shown', async () => {
    const register = vi.spyOn(TestBed.inject(DomainToolbarActionsService), 'register');
    const fixture = TestBed.createComponent(BookEventsComponent);
    fixture.componentRef.setInput('bookId', 'book-1');
    const component = fixture.componentInstance;
    await component.ngOnInit();
    const labels = () =>
      [register.mock.lastCall![1]].flat().map((action) => action.label.split('.').pop());
    fixture.detectChanges();
    expect(labels()).toEqual(['VIEW']);

    const select = () => [register.mock.lastCall![1]].flat().at(-1)!.select!;
    expect(select().options.map((option) => option.value)).toEqual([
      'list',
      'chart',
      'timeline',
      'map',
    ]);

    select().change('timeline');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(labels()).toEqual(['ZOOM_IN', 'ZOOM_OUT', 'FIT', 'EXPORT', 'VIEW']);
    expect(select().value).toBe('timeline');

    // The entry form's tag picker reads the local tags, and its overlay the current message.
    Object.assign(TestBed.inject(GlobalMessageService), { message: () => null });
    Object.assign(TestBed.inject(LocalDBService), {
      indexedDB: { tags: { where: () => ({ equals: () => ({ toArray: async () => [] }) }) } },
    });
    fixture.componentRef.setInput('isAddingEntry', true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(select().value).toBe('list');
  });

  it('opens the event and place cards from the timeline', async () => {
    const fixture = TestBed.createComponent(BookEventsComponent);
    fixture.componentRef.setInput('bookId', 'book-1');
    const component = fixture.componentInstance;
    await component.ngOnInit();
    component.view.set('timeline');
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const timeline: BookEventTimelineComponent = fixture.debugElement.query(
      By.directive(BookEventTimelineComponent),
    ).componentInstance;
    const popup = () => element.querySelector('app-graph-card-dialog');
    const close = () => {
      popup()!.querySelector<HTMLButtonElement>('dialog > button')!.click();
      fixture.detectChanges();
    };

    timeline.onChartClick({ componentType: 'series', dataType: 'node', data: { id: 'e1' } });
    fixture.detectChanges();
    expect(popup()?.querySelector('app-book-event-entry-card')?.textContent).toContain('Alice');
    close();

    timeline.onChartClick({ componentType: 'yAxis', value: 'p1' });
    fixture.detectChanges();
    expect(popup()?.querySelector('app-place-entry-card')?.textContent).toContain('Ithaca');
    expect(popup()?.querySelector('.domain-edit-button, .domain-delete-button')).toBeNull();
  });

  it('switches between the event and place cards of a map pin', async () => {
    Object.assign(TestBed.inject(BookEventDataService), {
      getPlaces: async () => [
        {
          id: 'p1',
          name: 'Ithaca',
          type: 'city',
          nature: 'real',
          coordinates: '38.36, 20.71',
          color: '#000',
          tags: [],
        },
      ],
    });
    const fixture = TestBed.createComponent(BookEventsComponent);
    fixture.componentRef.setInput('bookId', 'book-1');
    const component = fixture.componentInstance;
    await component.ngOnInit();
    component.view.set('map');
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const popup = () => element.querySelector('app-graph-card-dialog');
    const pin = () => element.querySelector<HTMLElement>('.leaflet-marker-icon')!;
    const toggle = (index: number) => {
      popup()!.querySelectorAll<HTMLButtonElement>('.popup-card-switch button')[index].click();
      fixture.detectChanges();
    };

    expect(pin().title).toBe('The arrival');
    pin().click();
    fixture.detectChanges();
    expect(popup()?.querySelector('app-book-event-entry-card')?.textContent).toContain('Alice');

    toggle(1);
    expect(popup()?.querySelector('app-book-event-entry-card')).toBeNull();
    expect(popup()?.querySelector('app-place-entry-card')?.textContent).toContain('Ithaca');
    toggle(0);
    expect(popup()?.querySelector('app-book-event-entry-card')).not.toBeNull();

    // A newly picked pin starts on the event again.
    toggle(1);
    popup()!.querySelector<HTMLButtonElement>('dialog > button')!.click();
    fixture.detectChanges();
    pin().click();
    fixture.detectChanges();
    expect(popup()?.querySelector('app-book-event-entry-card')).not.toBeNull();
  });

  it('shows the read-only event card in a popup over the chart', async () => {
    const fixture = TestBed.createComponent(BookEventsComponent);
    fixture.componentRef.setInput('bookId', 'book-1');
    const component = fixture.componentInstance;
    await component.ngOnInit();
    component.view.set('chart');
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const popup = () => element.querySelector('app-graph-card-dialog');

    element.querySelector<HTMLButtonElement>('.chart-event')!.click();
    fixture.detectChanges();

    expect(component.view()).toBe('chart');
    expect(fixture.debugElement.query(By.directive(BookEventChartComponent))).not.toBeNull();
    expect(popup()?.querySelector('app-book-event-entry-card')?.textContent).toContain('Alice');
    expect(popup()?.querySelector('.domain-edit-button, .domain-delete-button')).toBeNull();

    popup()!.querySelector<HTMLButtonElement>('dialog > button')!.click();
    fixture.detectChanges();
    expect(popup()).toBeNull();
  });
});
