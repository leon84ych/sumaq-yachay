import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { DomainWriteView } from '../../shared/domain-repository/domain-write-view';
import { createDomainId } from '../../shared/model/domain-shared-model';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { StudySearchService } from '../../../../core/services/search/study-search.service';
import {
  normalizeTagsFromArray,
  parseTagsFromArray,
} from '../../../../shared/tag-picker/tag-picker.mapper';
import { matchesStudySearch } from '../../../../shared/utils/study-search';
import { CharacterRecord } from '../../characters/model/characters-model';
import { PlaceRecord } from '../../places/model/places-model';
import { DomainToolbarActionsService } from '../../../catalog/book-detail/components/domain-toolbar/domain-toolbar-actions.service';
import { GraphCardDialogComponent } from '../../shared/graph/graph-card-dialog.component';
import { MapComponent } from '../../shared/map/map.component';
import { chartControlActions } from '../../shared/graph/graph-toolbar-actions';
import { ChapterFilterService } from '../../index/services/chapter-filter.service';
import { BookEventEntryCardComponent } from '../components/book-event-entry-card/book-event-entry-card.component';
import { BookEventEntryFormComponent } from '../components/book-event-entry-form/book-event-entry-form.component';
import {
  BookEventChartComponent,
  ChartOrientation,
} from '../components/book-event-chart/book-event-chart.component';
import { BookEventTimelineComponent } from '../components/book-event-timeline/book-event-timeline.component';
import { PlaceEntryCardComponent } from '../../places/components/place-entry-card/place-entry-card.component';
import {
  BOOK_EVENT_DEFAULT_COLOR,
  EventRecord,
  originEventIds,
} from '../model/event-model';
import { BookEventDataService } from '../services/book-events.service';

type EventsView = 'list' | 'chart' | 'timeline' | 'map';

const VIEW_OPTIONS: readonly { value: EventsView; label: string }[] = [
  { value: 'list', label: 'DOMAINS.BOOK_EVENTS.VIEW_LIST' },
  { value: 'chart', label: 'DOMAINS.BOOK_EVENTS.CHART' },
  { value: 'timeline', label: 'DOMAINS.BOOK_EVENTS.TIMELINE' },
  { value: 'map', label: 'DOMAINS.BOOK_EVENTS.MAP' },
];

@Component({
  selector: 'app-domain-book-events',
  imports: [
    FormsModule,
    TranslocoPipe,
    BookEventEntryFormComponent,
    BookEventEntryCardComponent,
    BookEventChartComponent,
    BookEventTimelineComponent,
    MapComponent,
    PlaceEntryCardComponent,
    GraphCardDialogComponent,
  ],
  templateUrl: './book-events.component.html',
  styleUrl: './book-events.component.css',
})
export class BookEventsComponent implements OnInit {
  readonly bookId = input.required<string>();
  readonly isAddingEntry = input(false);
  readonly closeEntry = output<void>();

  readonly rows = signal<EventRecord[]>([]);
  readonly sync = new DomainWriteView<EventRecord>('BOOK_EVENTS', this.bookId, this.rows);
  readonly characters = signal<CharacterRecord[]>([]);
  readonly places = signal<PlaceRecord[]>([]);
  readonly bookName = signal('');
  readonly bookAuthor = signal('');
  readonly bookRow = signal<number | null>(null);
  private readonly allowedTags = signal<ReadonlySet<string>>(new Set());

  readonly editingId = signal<string | null>(null);
  readonly searchTerm = inject(StudySearchService).query;
  readonly newMainCharacterId = signal('');
  readonly newSecondaryCharacterIds = signal<string[]>([]);
  readonly newPlaceId = signal('');
  readonly newFollowsEventIds = signal<string[]>([]);
  private readonly timelineView = viewChild(BookEventTimelineComponent);
  readonly newDateTimeStart = signal('');
  readonly newDateTimeEnd = signal('');
  readonly newDateLabel = signal('');
  readonly newEventOrder = signal(1);
  readonly newEvent = signal('');
  readonly newDescription = signal('');
  readonly newColor = signal(BOOK_EVENT_DEFAULT_COLOR);
  readonly newPage = signal('');
  readonly newTags = signal<string[]>([]);
  readonly optionsLoadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly submitted = signal(false);
  readonly isSaving = signal(false);

  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;
  private readonly dataService = inject(BookEventDataService);
  private readonly globalMessageService = inject(GlobalMessageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toolbarActions = inject(DomainToolbarActionsService);

  readonly view = signal<EventsView>('list');
  readonly chartOrientation = signal<ChartOrientation>('vertical');
  readonly selectedEventId = signal<string | null>(null);
  readonly selectedEvent = computed(() =>
    this.rows().find((event) => event.id === this.selectedEventId()),
  );
  /** Which of the two cards the popup of a map pin shows. */
  readonly popupCard = signal<'event' | 'place'>('event');
  /** The place offered next to the event card, which only the map popup does. */
  readonly popupPlace = computed(() =>
    this.view() === 'map'
      ? this.places().find((place) => place.id === this.selectedEvent()?.placeId)
      : undefined,
  );
  readonly mapLocations = computed(() =>
    this.filteredRows().map((event) => ({
      id: event.id,
      name: event.event,
      color: event.color,
      coordinates: this.places().find((place) => place.id === event.placeId)?.coordinates,
    })),
  );
  readonly selectedPlaceId = signal<string | null>(null);
  readonly selectedPlace = computed(() =>
    this.places().find((place) => place.id === this.selectedPlaceId()),
  );

  readonly invalidTagsDetected = computed(() => {
    const allowed = this.allowedTags();
    return parseTagsFromArray(this.newTags()).filter(
      (tag) => !allowed.has(normalizeTagsFromArray([tag])[0]),
    );
  });

  readonly isMainCharacterInvalid = computed(
    () => !this.characters().some((character) => character.id === this.newMainCharacterId()),
  );
  readonly isEventInvalid = computed(() => !this.newEvent().trim());
  readonly isDescriptionInvalid = computed(() => !this.newDescription().trim());
  readonly isFormInvalid = computed(() => {
    return (
      this.isMainCharacterInvalid() ||
      this.isEventInvalid() ||
      this.isDescriptionInvalid() ||
      this.newDescription().length > 1000 ||
      this.isEventOrderInvalid() ||
      this.invalidTagsDetected().length > 0
    );
  });
  readonly isEventOrderInvalid = computed(
    () => !Number.isFinite(this.newEventOrder()) || this.newEventOrder() < 1,
  );

  readonly hasCompleteDates = computed(
    () =>
      this.rows().length > 0 &&
      this.rows().every((row) => this.parseDate(row.dateTimeStart) !== null),
  );

  readonly orderedRows = computed(() => {
    const hasCompleteDates = this.hasCompleteDates();
    return [...this.rows()].sort((left, right) =>
      hasCompleteDates
        ? this.parseDate(left.dateTimeStart)! - this.parseDate(right.dateTimeStart)!
        : left.eventOrder - right.eventOrder,
    );
  });

  /** Events the edited one can follow: all but itself and those that come from it. */
  readonly followableEvents = computed(() => {
    const editingId = this.editingId();
    const events = this.orderedRows();
    if (!editingId) return events;
    const excluded = new Set([this.sync.original(editingId)?.id ?? editingId]);
    let size = 0;
    while (size !== excluded.size) {
      size = excluded.size;
      for (const event of events) {
        if (originEventIds(event).some((id) => excluded.has(id))) excluded.add(event.id);
      }
    }
    return events.filter((event) => !excluded.has(event.id));
  });

  private readonly chapterFilter = inject(ChapterFilterService);

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim();
    const rows = this.chapterFilter.limit(this.orderedRows());
    if (!query) {
      return rows;
    }

    const bookName = this.bookName();
    const bookAuthor = this.bookAuthor();
    return rows.filter((row) =>
      matchesStudySearch(
        query,
        [
          bookName,
          bookAuthor,
          'book events',
          'eventos',
          row.event,
          row.description,
          row.dateLabel ?? '',
          row.book,
          row.author,
          row.page,
          row.contributor,
          this.characterName(row.mainCharacterId),
          ...row.secondaryCharacterIds.map((id) => this.characterName(id)),
          row.placeId ? this.placeName(row.placeId) : '',
          ...row.tags,
        ],
        row.tags,
        {
          book: bookName || row.book,
          author: bookAuthor || row.author,
          contributor: row.contributor,
        },
      ),
    );
  });

  constructor() {
    effect(() => {
      const view = this.view();
      const timelineView = this.timelineView();
      this.toolbarActions.register('BOOK_EVENTS', [
        ...(view === 'timeline'
          ? chartControlActions(timelineView, { resettable: false })
          : []),
        {
          label: 'DOMAINS.BOOK_EVENTS.VIEW',
          select: {
            value: view,
            options: VIEW_OPTIONS,
            change: (value) => this.view.set(value as EventsView),
          },
        },
      ]);
    });
    inject(DestroyRef).onDestroy(() => this.toolbarActions.unregister('BOOK_EVENTS'));

    // Entries are only created in the standard view.
    effect(() => {
      if (this.isAddingEntry()) {
        this.view.set('list');
      }
    });

    effect(() => {
      const formOpen = this.isAddingEntry() || this.editingId() !== null;
      if (!formOpen) {
        if (this.optionsLoadState() === 'error') {
          this.optionsLoadState.set('idle');
        }
        return;
      }
      if (this.optionsLoadState() === 'ready' || this.optionsLoadState() === 'loading') {
        return;
      }
      untracked(() => void this.loadOptions());
    });

    effect(() => {
      const nextOrder = Math.max(0, ...this.rows().map((row) => row.eventOrder)) + 1;
      if (this.editingId() === null) {
        this.newEventOrder.set(nextOrder);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const book = await this.dataService.getBookRecord(this.bookId());
      this.bookName.set(book?.name ?? '');
      this.bookAuthor.set(book?.author ?? '');
      this.bookRow.set(book?.row ?? null);
      await this.refreshAllowedTags();
      this.sync.observe();
      this.sync.initialize(await this.dataService.getRecords(this.bookId()));
      await this.loadOptions();
    } catch (error) {
      this.showError(error, 'Failed to load book events.');
    }
  }

  async refreshAllowedTags(): Promise<void> {
    try {
      const tags = await this.dataService.getAllowedTags(this.bookId());
      this.allowedTags.set(new Set(normalizeTagsFromArray(tags)));
    } catch (error) {
      this.showError(error, 'Failed to load book tags.');
    }
  }

  async loadOptions(): Promise<void> {
    if (this.optionsLoadState() === 'loading' || this.optionsLoadState() === 'ready') {
      return;
    }
    this.optionsLoadState.set('loading');
    try {
      const [characters, places] = await Promise.all([
        this.dataService.getCharacters(this.bookId()),
        this.dataService.getPlaces(this.bookId()),
      ]);
      this.characters.set(characters);
      this.places.set(places);
      this.sync.observeRelated(
        'CHARACTER',
        this.characters,
        [this.newMainCharacterId],
        this.newSecondaryCharacterIds,
      );
      this.sync.observeRelated('PLACES', this.places, [this.newPlaceId]);
      this.sync.observeRelated('BOOK_EVENTS', this.rows, [], this.newFollowsEventIds);
      this.optionsLoadState.set('ready');
    } catch {
      this.optionsLoadState.set('error');
    }
  }

  characterName(id: string): string {
    return this.characters().find((character) => character.id === id)?.name ?? id;
  }

  originEventNames(event: EventRecord): string[] {
    return originEventIds(event).flatMap(
      (id) => this.rows().find((row) => row.id === id)?.event ?? [],
    );
  }

  secondaryCharacterNames(ids: string[]): string[] {
    return ids.map((id) => this.characterName(id));
  }

  placeName(id: string): string {
    return this.places().find((place) => place.id === id)?.name ?? id;
  }

  toggleSecondaryCharacter(id: string, selected: boolean): void {
    this.newSecondaryCharacterIds.update((ids) =>
      selected ? (ids.includes(id) ? ids : [...ids, id]) : ids.filter((item) => item !== id),
    );
  }

  toggleFollowedEvent(id: string, selected: boolean): void {
    this.newFollowsEventIds.update((ids) =>
      selected ? (ids.includes(id) ? ids : [...ids, id]) : ids.filter((item) => item !== id),
    );
  }

  splitTags(tags: string[]): string[] {
    return parseTagsFromArray(tags);
  }

  async deleteEntry(id: string): Promise<void> {
    if (!window.confirm(this.transloco.translate('COMMON.CONFIRM_DELETE'))) {
      return;
    }
    const record = this.rows().find((row) => row.id === id);
    if (!record) {
      return;
    }
    try {
      await this.sync.delete(record);
    } catch (error) {
      this.showError(error, 'Failed to delete book event.');
    }
  }

  editEntry(record: EventRecord): void {
    if (!this.sync.startEdit(record)) return;
    this.submitted.set(false);
    this.editingId.set(record.id);
    this.newMainCharacterId.set(record.mainCharacterId);
    this.newSecondaryCharacterIds.set([...record.secondaryCharacterIds]);
    this.newPlaceId.set(record.placeId ?? '');
    this.newFollowsEventIds.set(originEventIds(record));
    this.newDateTimeStart.set(this.toLocalDateTime(record.dateTimeStart));
    this.newDateTimeEnd.set(this.toLocalDateTime(record.dateTimeEnd));
    this.newDateLabel.set(record.dateLabel ?? '');
    this.newEventOrder.set(record.eventOrder);
    this.newEvent.set(record.event);
    this.newDescription.set(record.description);
    this.newColor.set(record.color);
    this.newPage.set(record.page ?? '');
    this.newTags.set(record.tags);
  }

  resetForm(): void {
    this.sync.clearEdit();
    this.submitted.set(false);
    this.editingId.set(null);
    this.newMainCharacterId.set('');
    this.newSecondaryCharacterIds.set([]);
    this.newPlaceId.set('');
    this.newFollowsEventIds.set([]);
    this.newDateTimeStart.set('');
    this.newDateTimeEnd.set('');
    this.newDateLabel.set('');
    this.newEvent.set('');
    this.newDescription.set('');
    this.newColor.set(BOOK_EVENT_DEFAULT_COLOR);
    this.newPage.set('');
    this.newTags.set([]);
    this.closeEntry.emit();
  }

  async saveEvent(): Promise<void> {
    if (this.isSaving()) {
      return;
    }
    this.submitted.set(true);
    if (this.isFormInvalid()) {
      return;
    }

    const editingId = this.editingId();
    const original = this.sync.original(editingId);
    if (editingId && !original) {
      this.globalMessageService.showError('The book event being edited is no longer available.');
      return;
    }

    const bookRow = this.bookRow() ?? original?.bookRow;
    if (!bookRow) {
      this.globalMessageService.showError('Book record is missing row.');
      return;
    }

    const record: EventRecord = {
      id: editingId ?? createDomainId(this.bookId(), 'BOOK_EVENTS'),
      bookId: this.bookId(),
      bookRow,
      itemRow: original?.itemRow ?? 0,
      mainCharacterId: this.newMainCharacterId(),
      secondaryCharacterIds: [...new Set(this.newSecondaryCharacterIds())],
      placeId: this.newPlaceId().trim() || undefined,
      // A link to a deleted event would hold back the Drive write forever.
      followsEventIds: this.followableEvents()
        .map(({ id }) => id)
        .filter((id) => this.newFollowsEventIds().includes(id)),
      dateTimeStart: this.toIsoDateTime(this.newDateTimeStart()) || undefined,
      dateTimeEnd: this.toIsoDateTime(this.newDateTimeEnd()) || undefined,
      dateLabel: this.newDateLabel().trim() || undefined,
      eventOrder: this.newEventOrder(),
      event: this.newEvent().trim(),
      description: this.newDescription().trim(),
      color: this.newColor(),
      book: this.bookName().trim(),
      author: this.bookAuthor().trim(),
      page: this.newPage().trim(),
      tags: normalizeTagsFromArray(this.newTags()),
      contributor: original?.contributor ?? '',
      syncStatus: 'pending',
    };

    this.isSaving.set(true);
    try {
      await this.sync.save(record, editingId);
      this.resetForm();
    } catch (error) {
      this.showError(error, 'Failed to save book event.');
    } finally {
      this.isSaving.set(false);
    }
  }

  private parseDate(value: string | undefined): number | null {
    if (!value) {
      return null;
    }
    const timestamp = new Date(value).getTime();
    return Number.isFinite(timestamp) ? timestamp : null;
  }

  private toLocalDateTime(value: string | undefined): string {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
      return '';
    }
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
  }

  private toIsoDateTime(value: string): string {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toISOString() : '';
  }

  private showError(error: unknown, fallback: string): void {
    this.globalMessageService.showError(error instanceof Error ? error.message : fallback);
  }
}
