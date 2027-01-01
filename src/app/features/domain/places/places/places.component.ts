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
import { GraphCardDialogComponent } from '../../shared/graph/graph-card-dialog.component';
import { ChapterFilterService } from '../../index/services/chapter-filter.service';
import { PlaceEntryCardComponent } from '../components/place-entry-card/place-entry-card.component';
import { PlaceEntryFormComponent } from '../components/place-entry-form/place-entry-form.component';
import { MapComponent } from '../../shared/map/map.component';
import {
  PLACE_DEFAULT_COLOR,
  PLACE_DESCRIPTION_MAX_LENGTH,
  PLACE_NATURES,
  PLACE_TYPES,
  PlaceNature,
  PlaceRecord,
  PlaceType,
} from '../model/places-model';
import { PlaceDataService } from '../services/places.service';
import { DomainToolbarActionsService } from '../../../catalog/book-detail/components/domain-toolbar/domain-toolbar-actions.service';

@Component({
  selector: 'app-domain-places',
  imports: [
    FormsModule,
    TranslocoPipe,
    PlaceEntryFormComponent,
    PlaceEntryCardComponent,
    MapComponent,
    GraphCardDialogComponent,
  ],
  templateUrl: './places.component.html',
  styleUrl: './places.component.css',
})
export class PlacesComponent implements OnInit {
  private readonly toolbarActions = inject(DomainToolbarActionsService);
  readonly bookId = input.required<string>();
  readonly isAddingEntry = input(false);
  readonly closeEntry = output<void>();

  readonly rows = signal<PlaceRecord[]>([]);
  readonly sync = new DomainWriteView<PlaceRecord>('PLACES', this.bookId, this.rows);
  readonly bookName = signal('');
  readonly bookAuthor = signal('');
  readonly bookRow = signal<number | null>(null);
  private readonly allowedTags = signal<ReadonlySet<string>>(new Set());

  readonly placeTypes = PLACE_TYPES;
  readonly placeNatures = PLACE_NATURES;
  readonly searchTerm = inject(StudySearchService).query;
  readonly showMap = signal(false);
  readonly selectedPlaceId = signal<string | null>(null);
  readonly selectedPlace = computed(() =>
    this.rows().find((place) => place.id === this.selectedPlaceId()),
  );
  readonly newTags = signal<string[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly isSaving = signal(false);

  readonly newName = signal('');
  readonly newType = signal<PlaceType>('city');
  readonly newNature = signal<PlaceNature>('real');
  readonly newCoordinates = signal('');
  readonly newColor = signal(PLACE_DEFAULT_COLOR);
  readonly newDescription = signal('');
  readonly newPage = signal('');
  readonly descriptionMaxLength = PLACE_DESCRIPTION_MAX_LENGTH;
  readonly descriptionCharactersRemaining = computed(
    () => this.descriptionMaxLength - this.newDescription().length,
  );
  readonly isDescriptionTooLong = computed(
    () => this.newDescription().length > this.descriptionMaxLength,
  );

  private readonly placeDataService = inject(PlaceDataService);
  private readonly globalMessageService = inject(GlobalMessageService);
  private readonly transloco = inject(TranslocoService);
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;

  readonly invalidTagsDetected = computed(() => {
    const allowed = this.allowedTags();
    return parseTagsFromArray(this.newTags()).filter(
      (tag) => !allowed.has(normalizeTagsFromArray([tag])[0]),
    );
  });

  readonly isFormInvalid = computed(
    () =>
      !this.newName().trim() ||
      this.isDescriptionTooLong() ||
      this.invalidTagsDetected().length > 0,
  );

  private readonly chapterFilter = inject(ChapterFilterService);

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim();
    const bookName = this.bookName();
    const bookAuthor = this.bookAuthor();

    return this.chapterFilter.limit(this.rows()).filter(
      (row) =>
        !query ||
        matchesStudySearch(
          query,
          [
            bookName,
            bookAuthor,
            'places',
            'lugares',
            row.name,
            row.type,
            row.nature,
            row.coordinates ?? '',
            row.color,
            row.description ?? '',
            row.contributor,
            ...row.tags,
          ],
          row.tags,
          { book: bookName, author: bookAuthor, contributor: row.contributor },
        ),
    );
  });

  constructor() {
    effect(() => {
      const visible = this.showMap();
      this.toolbarActions.register('PLACES', {
        label: visible ? 'DOMAINS.PLACES.VIEW_LIST' : 'DOMAINS.PLACES.VIEW_MAP',
        pressed: visible,
        run: () => this.showMap.update((current) => !current),
      });
    });
    inject(DestroyRef).onDestroy(() => this.toolbarActions.unregister('PLACES'));
    effect(() => {
      if (this.isAddingEntry()) {
        untracked(() => void this.refreshAllowedTags());
      }
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const book = await this.placeDataService.getBookRecord(this.bookId());
      this.bookName.set(book?.name ?? '');
      this.bookAuthor.set(book?.author ?? '');
      this.bookRow.set(book?.row ?? null);
      await this.refreshAllowedTags();
      this.sync.observe();
      this.sync.initialize(await this.placeDataService.getRecords(this.bookId()));
    } catch (error) {
      this.showError(error, 'Failed to load places.');
    }
  }

  async refreshAllowedTags(): Promise<void> {
    try {
      const tags = await this.placeDataService.getAllowedTags(this.bookId());
      this.allowedTags.set(new Set(normalizeTagsFromArray(tags)));
    } catch (error) {
      this.showError(error, 'Failed to load book tags.');
    }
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
      this.showError(error, 'Failed to delete place.');
    }
  }

  editEntry(record: PlaceRecord): void {
    if (!this.sync.startEdit(record)) return;
    this.submitted.set(false);
    this.editingId.set(record.id);
    this.newName.set(record.name);
    this.newType.set(record.type);
    this.newNature.set(record.nature);
    this.newCoordinates.set(record.coordinates ?? '');
    this.newColor.set(record.color);
    this.newDescription.set(record.description ?? '');
    this.newPage.set(record.page ?? '');
    this.newTags.set(record.tags);
    void this.refreshAllowedTags();
  }

  resetForm(): void {
    this.sync.clearEdit();
    this.submitted.set(false);
    this.editingId.set(null);
    this.newName.set('');
    this.newType.set('city');
    this.newNature.set('real');
    this.newCoordinates.set('');
    this.newColor.set(PLACE_DEFAULT_COLOR);
    this.newDescription.set('');
    this.newPage.set('');
    this.newTags.set([]);
    this.closeEntry.emit();
  }

  async saveEntry(): Promise<void> {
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
      this.globalMessageService.showError('The place being edited is no longer available.');
      return;
    }

    const bookRow = this.bookRow() ?? original?.bookRow;
    if (!bookRow) {
      this.globalMessageService.showError('Book record is missing row.');
      return;
    }

    const record: PlaceRecord = {
      id: editingId ?? createDomainId(this.bookId(), 'PLACES'),
      bookId: this.bookId(),
      bookRow,
      itemRow: original?.itemRow ?? 0,
      name: this.newName().trim(),
      type: this.newType(),
      nature: this.newNature(),
      coordinates: this.newCoordinates().trim() || undefined,
      color: this.newColor(),
      description: this.newDescription().trim() || undefined,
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
      this.showError(error, 'Failed to save place.');
    } finally {
      this.isSaving.set(false);
    }
  }

  private showError(error: unknown, fallback: string): void {
    this.globalMessageService.showError(error instanceof Error ? error.message : fallback);
  }
}
