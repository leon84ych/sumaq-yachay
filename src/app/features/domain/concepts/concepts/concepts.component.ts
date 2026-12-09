import {
  Component,
  OnInit,
  computed,
  DestroyRef,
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
import { ConceptEntryCardComponent } from '../components/concept-entry-card/concept-entry-card.component';
import { ConceptEntryFormComponent } from '../components/concept-entry-form/concept-entry-form.component';
import {
  CONCEPT_DEFINITION_MAX_LENGTH,
  ConceptRecord,
} from '../model/concepts-model';
import { ConceptCategoryService } from '../services/concept-category.service';
import { ConceptDataService } from '../services/concepts.service';

@Component({
  selector: 'app-domain-concepts',
  imports: [FormsModule, TranslocoPipe, ConceptEntryFormComponent, ConceptEntryCardComponent],
  templateUrl: './concepts.component.html',
  styleUrls: ['./concepts.component.css'],
})
export class ConceptsComponent implements OnInit {
  /** Domain components only receive the book ID and manage their own entries. */
  readonly bookId = input.required<string>();
  readonly isAddingEntry = input<boolean>(false);
  readonly closeEntry = output<void>();

  // Unfiltered local source of truth for this book.
  readonly rows = signal<ConceptRecord[]>([]);
  readonly sync = new DomainWriteView<ConceptRecord>('CONCEPTS', this.bookId, this.rows);
  readonly bookName = signal('');
  readonly bookAuthor = signal('');
  readonly bookRow = signal<number | null>(null);
  private readonly allowedTags = signal<ReadonlySet<string>>(new Set());

  private readonly availableCategories = signal<string[]>([]);
  readonly nodeCategories = computed(() => {
    const categories = this.availableCategories();
    const selected = this.newCategory();
    return selected && !categories.includes(selected)
      ? [...categories, selected].sort((left, right) => left.localeCompare(right))
      : categories;
  });
  readonly newTerm = signal('');
  readonly newDefinition = signal('');
  readonly newCategory = signal<string | null>('');
  readonly customCategory = signal('');
  readonly newSource = signal('');
  readonly newPage = signal('');
  readonly newTags = signal<string[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly searchTerm = inject(StudySearchService).query;
  readonly definitionMaxLength = CONCEPT_DEFINITION_MAX_LENGTH;
  readonly definitionCharactersRemaining = computed(
    () => this.definitionMaxLength - this.newDefinition().length,
  );
  readonly isDefinitionTooLong = computed(
    () => this.newDefinition().length > this.definitionMaxLength,
  );

  private readonly conceptDataService = inject(ConceptDataService);
  private readonly categoryService = inject(ConceptCategoryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly globalMessageService = inject(GlobalMessageService);
  private readonly transloco = inject(TranslocoService);
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;

  /** Tags typed in the form that are not part of the book's INDEX taxonomy. */
  readonly invalidTagsDetected = computed<string[]>(() => {
    const allowed = this.allowedTags();
    return parseTagsFromArray(this.newTags()).filter(
      (tag) => !allowed.has(normalizeTagsFromArray([tag])[0]),
    );
  });

  readonly isFormInvalid = computed<boolean>(
    () =>
      !this.newTerm().trim() ||
      !this.newDefinition().trim() ||
      this.isDefinitionTooLong() ||
      this.invalidTagsDetected().length > 0,
  );

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim();
    const bookName = this.bookName();
    const bookAuthor = this.bookAuthor();

    return this.rows().filter(
      (row) =>
        !query ||
        matchesStudySearch(
          query,
          [
            bookName,
            bookAuthor,
            'concepts',
            'conceptos',
            row.term,
            row.definition,
            row.category,
            row.source,
            row.contributor,
            ...row.tags,
          ],
          row.tags,
          { book: bookName, author: bookAuthor, contributor: row.contributor },
        ),
    );
  });

  constructor() {
    // Opening the form must see the latest INDEX tags.
    effect(() => {
      if (this.isAddingEntry()) {
        untracked(() => void this.refreshAllowedTags());
      }
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const book = await this.conceptDataService.getBookRecord(this.bookId());
      this.bookName.set(book?.name ?? '');
      this.bookAuthor.set(book?.author ?? '');
      this.bookRow.set(book?.row ?? null);
      this.newSource.set(this.bookName());

      await this.refreshAllowedTags();
      const subscription = this.categoryService.watch(
        this.bookId(),
        (categories) => this.availableCategories.set(categories),
        (error) => this.globalMessageService.showError(
          error instanceof Error ? error.message : 'Failed to load concept categories.',
        ),
      );
      this.destroyRef.onDestroy(() => subscription.unsubscribe());
      this.sync.observe();
      this.sync.initialize(await this.conceptDataService.getRecords(this.bookId()));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load concepts.';
      this.globalMessageService.showError(message);
    }
  }

  async refreshAllowedTags(): Promise<void> {
    try {
      const tags = await this.conceptDataService.getAllowedTags(this.bookId());
      this.allowedTags.set(new Set(normalizeTagsFromArray(tags)));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load book tags.';
      this.globalMessageService.showError(message);
    }
  }

  async deleteEntry(id: string): Promise<void> {
    if (!window.confirm(this.transloco.translate('COMMON.CONFIRM_DELETE'))) {
      return;
    }

    const row = this.rows().find((item) => item.id === id);
    if (!row) {
      return;
    }

    try {
      await this.sync.delete(row);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete concept.';
      this.globalMessageService.showError(message);
    }
  }

  editEntry(row: ConceptRecord): void {
    if (!this.sync.startEdit(row)) return;
    this.submitted.set(false);
    this.editingId.set(row.id);
    this.newTerm.set(row.term);
    this.newDefinition.set(row.definition);
    this.newCategory.set(row.category);
    this.customCategory.set('');
    this.newSource.set(row.source);
    this.newPage.set(row.page ?? '');
    this.newTags.set(row.tags);
    void this.refreshAllowedTags();
  }

  resetForm(): void {
    this.sync.clearEdit();
    this.submitted.set(false);
    this.editingId.set(null);
    this.newTerm.set('');
    this.newDefinition.set('');
    this.newCategory.set('');
    this.customCategory.set('');
    this.newSource.set(this.bookName());
    this.newPage.set('');
    this.newTags.set([]);
    this.closeEntry.emit();
  }

  async saveConcept(): Promise<void> {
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
      this.globalMessageService.showError('The concept being edited is no longer available.');
      return;
    }

    const bookRow = this.bookRow() ?? original?.bookRow;
    if (!bookRow) {
      this.globalMessageService.showError('Book record is missing row.');
      return;
    }

    const selectedCategory = this.newCategory();
    const record: ConceptRecord = {
      id: editingId ?? createDomainId(this.bookId(), 'CONCEPTS'),
      bookId: this.bookId(),
      bookRow,
      itemRow: original?.itemRow ?? 0,
      term: this.newTerm().trim(),
      definition: this.newDefinition().trim(),
      category: selectedCategory === null ? this.customCategory().trim() : selectedCategory.trim(),
      source: this.newSource().trim() || this.bookName().trim(),
      page: this.newPage().trim(),
      tags: normalizeTagsFromArray(this.newTags()),
      contributor: original?.contributor ?? '',
      syncStatus: 'pending',
    };

    this.isSaving.set(true);
    try {
      await this.sync.save(record, editingId);
      this.resetForm();
      try {
        await this.categoryService.remember(this.bookId(), record.category);
      } catch (error) {
        this.globalMessageService.showError(
          `Concept saved, but its category could not be stored.${error instanceof Error ? ` ${error.message}` : ''}`,
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save concept.';
      this.globalMessageService.showError(message);
    } finally {
      this.isSaving.set(false);
    }
  }
}
