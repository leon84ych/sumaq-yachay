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
import { DomainToolbarActionsService } from '../../../catalog/book-detail/components/domain-toolbar/domain-toolbar-actions.service';
import { ConceptEntryCardComponent } from '../../concepts/components/concept-entry-card/concept-entry-card.component';
import { ConceptRecord } from '../../concepts/model/concepts-model';
import { ChapterFilterService } from '../../index/services/chapter-filter.service';
import { graphToolbarActions } from '../../shared/graph/graph-toolbar-actions';
import { GraphComponent } from '../../shared/graph/graph.component';
import { AssociationEntryCardComponent } from '../components/association-entry-card/association-entry-card.component';
import { AssociationEntryFormComponent } from '../components/association-entry-form/association-entry-form.component';
import {
  ASSOCIATION_DEFAULT_COLOR,
  AssociationRecord,
  getAssociationTypeSuggestions,
} from '../model/associations-model';
import { AssociationDataService } from '../services/associations.service';

/** Concepts have no color of their own, so these tell their nodes apart. */
const CONCEPT_COLORS = [
  '#3b82f6',
  '#d97706',
  '#16a34a',
  '#db2777',
  '#8b5cf6',
  '#0891b2',
  '#dc2626',
  '#65a30d',
];

@Component({
  selector: 'app-domain-associations',
  imports: [
    FormsModule,
    TranslocoPipe,
    AssociationEntryFormComponent,
    AssociationEntryCardComponent,
    GraphComponent,
    ConceptEntryCardComponent,
  ],
  templateUrl: './associations.component.html',
  styleUrl: './associations.component.css',
})
export class AssociationsComponent implements OnInit {
  readonly bookId = input.required<string>();
  readonly isAddingEntry = input(false);
  readonly closeEntry = output<void>();

  readonly rows = signal<AssociationRecord[]>([]);
  readonly sync = new DomainWriteView<AssociationRecord>('ASSOCIATIONS', this.bookId, this.rows);
  readonly concepts = signal<ConceptRecord[]>([]);
  readonly bookName = signal('');
  readonly bookAuthor = signal('');
  readonly bookRow = signal<number | null>(null);
  private readonly allowedTags = signal<ReadonlySet<string>>(new Set());

  readonly editingId = signal<string | null>(null);
  readonly searchTerm = inject(StudySearchService).query;
  readonly newSourceConceptId = signal('');
  readonly newTargetConceptId = signal('');
  readonly newRelationType = signal('');
  readonly newDirected = signal(true);
  readonly newDescription = signal('');
  readonly newColor = signal(ASSOCIATION_DEFAULT_COLOR);
  readonly newPage = signal('');
  readonly newTags = signal<string[]>([]);
  readonly optionsLoadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly submitted = signal(false);
  readonly isSaving = signal(false);

  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;
  private readonly associationDataService = inject(AssociationDataService);
  private readonly globalMessageService = inject(GlobalMessageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toolbarActions = inject(DomainToolbarActionsService);

  readonly showGraph = signal(false);
  private readonly graphView = viewChild(GraphComponent);

  readonly invalidTagsDetected = computed(() => {
    const allowed = this.allowedTags();
    return parseTagsFromArray(this.newTags()).filter(
      (tag) => !allowed.has(normalizeTagsFromArray([tag])[0]),
    );
  });

  readonly relationTypeSuggestions = computed(() => getAssociationTypeSuggestions(this.rows()));
  readonly isSourceConceptInvalid = computed(
    () => !this.concepts().some((concept) => concept.id === this.newSourceConceptId()),
  );
  readonly isTargetConceptInvalid = computed(
    () => !this.concepts().some((concept) => concept.id === this.newTargetConceptId()),
  );
  readonly isSameConceptInvalid = computed(
    () => !!this.newSourceConceptId() && this.newSourceConceptId() === this.newTargetConceptId(),
  );
  readonly isRelationTypeInvalid = computed(() => !this.newRelationType().trim());
  readonly isDescriptionInvalid = computed(() => !this.newDescription().trim());

  readonly isFormInvalid = computed(() => {
    return (
      this.isSourceConceptInvalid() ||
      this.isTargetConceptInvalid() ||
      this.isSameConceptInvalid() ||
      this.isRelationTypeInvalid() ||
      this.isDescriptionInvalid() ||
      this.newDescription().length > 1000 ||
      this.invalidTagsDetected().length > 0
    );
  });

  private readonly chapterFilter = inject(ChapterFilterService);

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim();
    const bookName = this.bookName();
    const bookAuthor = this.bookAuthor();

    return this.chapterFilter.limit(this.rows()).filter(
      (association) =>
        !query ||
        matchesStudySearch(
          query,
          [
            bookName,
            bookAuthor,
            'associations',
            'asociaciones',
            this.conceptName(association.sourceConceptId),
            this.conceptName(association.targetConceptId),
            association.relationType,
            association.description,
            association.book,
            association.author,
            association.page,
            association.contributor,
            ...association.tags,
          ],
          association.tags,
          {
            book: bookName || association.book,
            author: bookAuthor || association.author,
            contributor: association.contributor,
          },
        ),
    );
  });

  readonly graphNodes = computed(() =>
    this.concepts().map((concept, index) => ({
      id: concept.id,
      name: concept.term,
      color: CONCEPT_COLORS[index % CONCEPT_COLORS.length],
    })),
  );
  readonly graphEdges = computed(() =>
    this.filteredRows().map((association) => ({
      id: association.id,
      sourceId: association.sourceConceptId,
      targetId: association.targetConceptId,
      title: association.relationType,
      directed: association.directed,
    })),
  );

  constructor() {
    effect(() => {
      this.toolbarActions.register(
        'ASSOCIATIONS',
        graphToolbarActions(this.showGraph(), this.graphView(), () => this.toggleGraph()),
      );
    });
    inject(DestroyRef).onDestroy(() => this.toolbarActions.unregister('ASSOCIATIONS'));

    // Entries are only created in the standard view.
    effect(() => {
      if (this.isAddingEntry()) this.showGraph.set(false);
    });

    effect(() => {
      const formOpen = this.isAddingEntry() || this.editingId() !== null;
      if (!formOpen) {
        if (this.optionsLoadState() === 'error' && !this.showGraph()) {
          this.optionsLoadState.set('idle');
        }
        return;
      }

      if (this.optionsLoadState() === 'ready' || this.optionsLoadState() === 'loading') {
        return;
      }

      untracked(() => void this.loadConceptOptions());
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const book = await this.associationDataService.getBookRecord(this.bookId());
      this.bookName.set(book?.name ?? '');
      this.bookAuthor.set(book?.author ?? '');
      this.bookRow.set(book?.row ?? null);
      await this.refreshAllowedTags();
      this.sync.observe();
      this.sync.initialize(await this.associationDataService.getRecords(this.bookId()));
      await this.loadConceptOptions();
    } catch (error) {
      this.showError(error, 'Failed to load associations.');
    }
  }

  async refreshAllowedTags(): Promise<void> {
    try {
      const tags = await this.associationDataService.getAllowedTags(this.bookId());
      this.allowedTags.set(new Set(normalizeTagsFromArray(tags)));
    } catch (error) {
      this.showError(error, 'Failed to load book tags.');
    }
  }

  toggleGraph(): void {
    this.showGraph.update((visible) => !visible);
    if (this.showGraph()) void this.loadConceptOptions();
  }

  findConcept(id: string): ConceptRecord | undefined {
    return this.concepts().find((concept) => concept.id === id);
  }

  findAssociation(id: string): AssociationRecord | undefined {
    return this.rows().find((association) => association.id === id);
  }

  conceptName(id: string): string {
    return this.findConcept(id)?.term ?? id;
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
      this.showError(error, 'Failed to delete concept association.');
    }
  }

  editEntry(record: AssociationRecord): void {
    if (!this.sync.startEdit(record)) return;
    this.submitted.set(false);
    this.editingId.set(record.id);
    this.newSourceConceptId.set(record.sourceConceptId);
    this.newTargetConceptId.set(record.targetConceptId);
    this.newRelationType.set(record.relationType);
    this.newDirected.set(record.directed);
    this.newDescription.set(record.description);
    this.newColor.set(record.color);
    this.newPage.set(record.page ?? '');
    this.newTags.set(record.tags);
    void this.refreshAllowedTags();
  }

  resetForm(): void {
    this.sync.clearEdit();
    this.submitted.set(false);
    this.editingId.set(null);
    this.newSourceConceptId.set('');
    this.newTargetConceptId.set('');
    this.newRelationType.set('');
    this.newDirected.set(true);
    this.newDescription.set('');
    this.newColor.set(ASSOCIATION_DEFAULT_COLOR);
    this.newPage.set('');
    this.newTags.set([]);
    this.closeEntry.emit();
  }

  async saveAssociation(): Promise<void> {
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
      this.globalMessageService.showError('The association being edited is no longer available.');
      return;
    }

    const bookRow = this.bookRow() ?? original?.bookRow;
    if (!bookRow) {
      this.globalMessageService.showError('Book record is missing row.');
      return;
    }

    const record: AssociationRecord = {
      id: editingId ?? createDomainId(this.bookId(), 'ASSOCIATIONS'),
      bookId: this.bookId(),
      bookRow,
      itemRow: original?.itemRow ?? 0,
      sourceConceptId: this.newSourceConceptId(),
      targetConceptId: this.newTargetConceptId(),
      relationType: this.newRelationType().trim(),
      directed: this.newDirected(),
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
      this.showError(error, 'Failed to save association.');
    } finally {
      this.isSaving.set(false);
    }
  }

  private async loadConceptOptions(): Promise<void> {
    if (this.optionsLoadState() === 'loading' || this.optionsLoadState() === 'ready') {
      return;
    }
    this.optionsLoadState.set('loading');
    try {
      this.concepts.set(await this.associationDataService.getConcepts(this.bookId()));
      this.sync.observeRelated('CONCEPTS', this.concepts, [
        this.newSourceConceptId,
        this.newTargetConceptId,
      ]);
      this.optionsLoadState.set('ready');
    } catch {
      this.optionsLoadState.set('error');
    }
  }

  private showError(error: unknown, fallback: string): void {
    this.globalMessageService.showError(error instanceof Error ? error.message : fallback);
  }
}
