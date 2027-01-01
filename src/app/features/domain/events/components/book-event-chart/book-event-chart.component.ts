import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, model, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CharacterRecord } from '../../../characters/model/characters-model';
import { PlaceRecord } from '../../../places/model/places-model';
import { BOOK_EVENT_DEFAULT_COLOR, EventRecord } from '../../model/event-model';

export type ChartOrientation = 'vertical' | 'horizontal';

/** Read-only chronological view of the events it receives, in the order received. */
@Component({
  selector: 'app-book-event-chart',
  imports: [DatePipe, NgTemplateOutlet, TranslocoPipe],
  templateUrl: './book-event-chart.component.html',
  styleUrl: './book-event-chart.component.css',
})
export class BookEventChartComponent {
  readonly events = input.required<EventRecord[]>();
  readonly characters = input<CharacterRecord[]>([]);
  readonly places = input<PlaceRecord[]>([]);
  /** Whether events are ordered by start date; otherwise by event order. */
  readonly orderedByDate = input(false);
  readonly orientation = model<ChartOrientation>('vertical');
  readonly eventSelected = output<string>();
  readonly placeSelected = output<string>();

  readonly defaultColor = BOOK_EVENT_DEFAULT_COLOR;
  readonly orientations: readonly ChartOrientation[] = ['vertical', 'horizontal'];

  private readonly characterNames = computed(
    () => new Map(this.characters().map((character) => [character.id, character.name])),
  );
  private readonly placeNames = computed(
    () => new Map(this.places().map((place) => [place.id, place.name])),
  );

  /** Events that happen at the same moment share a slot. */
  readonly slots = computed(() => {
    const slots = new Map<number, EventRecord[]>();
    for (const event of this.events()) {
      const key = this.orderedByDate()
        ? new Date(event.dateTimeStart!).getTime()
        : event.eventOrder;
      slots.set(key, [...(slots.get(key) ?? []), event]);
    }
    return [...slots].map(([key, events]) => ({ key, events }));
  });

  /** Place ids for the place axis; empty when a single time axis is enough. */
  readonly lanes = computed(() => {
    const ids = [...new Set(this.events().map((event) => event.placeId ?? ''))];
    const placeIds = ids.filter(Boolean);
    if (placeIds.length < 2) return [];
    return ids.includes('') ? [...placeIds, ''] : placeIds;
  });

  placeName(id: string | undefined): string {
    return id ? (this.placeNames().get(id) ?? id) : '';
  }

  /** Whether there is a place card to show; missing places are only named. */
  hasPlace(id: string | undefined): boolean {
    return !!id && this.placeNames().has(id);
  }

  participants(event: EventRecord): string {
    return [event.mainCharacterId, ...event.secondaryCharacterIds]
      .filter(Boolean)
      .map((id) => this.characterNames().get(id) ?? id)
      .join(', ');
  }

  eventsAt(events: EventRecord[], placeId: string): EventRecord[] {
    return events.filter((event) => (event.placeId ?? '') === placeId);
  }
}
