import { Component, computed, effect, inject, input, OnInit, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { StudySearchService } from '../../../../core/services/search/study-search.service';
import { normalizeTagsFromArray, parseTagsFromArray } from '../../../../shared/tag-picker/tag-picker.mapper';
import { matchesStudySearch } from '../../../../shared/utils/study-search';
import { DomainWriteView } from '../../shared/domain-repository/domain-write-view';
import { createDomainId } from '../../shared/model/domain-shared-model';
import { NOTE_TYPES, NoteRecord, NoteType } from '../model/notes-model';
import { NoteDataService } from '../services/notes.service';
import { NotesEntryCardComponent } from '../components/notes-entry-card/notes-entry-card.component';
import { NotesEntryFormComponent } from '../components/notes-entry-form/notes-entry-form.component';

@Component({
  selector: 'app-domain-notes',
  imports: [
    FormsModule,
    TranslocoPipe,
    NotesEntryCardComponent,
    NotesEntryFormComponent,
  ],
  templateUrl: './notes.component.html',
  styleUrl: './notes.component.css',
})
export class NotesComponent implements OnInit {
  readonly bookId = input.required<string>();
  readonly isAddingEntry = input(false);
  readonly closeEntry = output<void>();

  readonly rows = signal<NoteRecord[]>([]);
  readonly sync = new DomainWriteView<NoteRecord>('NOTES', this.bookId, this.rows);
  readonly bookName = signal('');
  readonly bookAuthor = signal('');
  readonly bookRow = signal<number | null>(null);
  readonly allowedTags = signal<ReadonlySet<string>>(new Set());
  readonly noteTypes = NOTE_TYPES;
  readonly newTitle = signal('');
  readonly newType = signal<NoteType>('Idea');
  readonly newText = signal('');
  readonly newColor = signal('#52796f');
  readonly newTags = signal<string[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly searchTerm = inject(StudySearchService).query;
  readonly maxTextLength = 1000;
  readonly charactersRemaining = computed(() => this.maxTextLength - this.newText().length);
  readonly titleSuggestions = computed(() =>
    [...new Set(this.rows().map((row) => row.title.trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b),
    ),
  );
  readonly sharedTypeColor = computed(
    () => this.rows().find((row) => row.type === this.newType())?.color || '',
  );
  readonly showColorPicker = computed(() => !this.sharedTypeColor());
  readonly effectiveColor = computed(() => this.sharedTypeColor() || this.newColor());
  readonly invalidTagsDetected = computed(() =>
    parseTagsFromArray(this.newTags()).filter(
      (tag) => !this.allowedTags().has(normalizeTagsFromArray([tag])[0]),
    ),
  );
  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim();
    return this.rows().filter(
      (row) =>
        !query ||
        matchesStudySearch(
          query,
          [
            this.bookName(),
            this.bookAuthor(),
            'notes',
            'notas',
            row.title,
            row.type,
            row.text,
            row.book,
            row.author,
            row.contributor,
            ...row.tags,
          ],
          row.tags,
          {
            book: this.bookName() || row.book,
            author: this.bookAuthor() || row.author,
            contributor: row.contributor,
          },
        ),
    );
  });

  private readonly data = inject(NoteDataService);
  private readonly messages = inject(GlobalMessageService);
  private readonly transloco = inject(TranslocoService);
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;

  constructor() {
    effect(() => {
      if (this.isAddingEntry()) untracked(() => void this.refreshAllowedTags());
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const book = await this.data.getBookRecord(this.bookId());
      this.bookName.set(book?.name ?? '');
      this.bookAuthor.set(book?.author ?? '');
      this.bookRow.set(book?.row ?? null);
      await this.refreshAllowedTags();
      this.sync.observe();
      this.sync.initialize(await this.data.getRecords(this.bookId()));
    } catch (error) {
      this.messages.showError(error instanceof Error ? error.message : 'Failed to load notes.');
    }
  }

  async refreshAllowedTags(): Promise<void> {
    try {
      this.allowedTags.set(new Set(normalizeTagsFromArray(await this.data.getAllowedTags(this.bookId()))));
    } catch (error) {
      this.messages.showError(error instanceof Error ? error.message : 'Failed to load book tags.');
    }
  }

  editEntry(row: NoteRecord): void {
    if (!this.sync.startEdit(row)) return;
    this.submitted.set(false);
    this.editingId.set(row.id);
    this.newTitle.set(row.title);
    this.newType.set(row.type);
    this.newText.set(row.text);
    this.newColor.set(row.color || '#52796f');
    this.newTags.set(row.tags);
    void this.refreshAllowedTags();
  }

  resetForm(): void {
    this.sync.clearEdit();
    this.submitted.set(false);
    this.editingId.set(null);
    this.newTitle.set('');
    this.newType.set('Idea');
    this.newText.set('');
    this.newColor.set('#52796f');
    this.newTags.set([]);
    this.closeEntry.emit();
  }

  async deleteEntry(row: NoteRecord): Promise<void> {
    if (!window.confirm(this.transloco.translate('COMMON.CONFIRM_DELETE'))) return;
    try {
      await this.sync.delete(row);
    } catch (error) {
      this.messages.showError(error instanceof Error ? error.message : 'Failed to delete note.');
    }
  }

  async saveNote(): Promise<void> {
    if (this.isSaving()) return;
    this.submitted.set(true);
    if (
      !this.newTitle().trim() || !this.newText().trim() ||
      this.newText().length > this.maxTextLength || this.invalidTagsDetected().length
    ) return;

    const editingId = this.editingId();
    const original = this.sync.original(editingId);
    if (editingId && !original) {
      this.messages.showError('The note being edited is no longer available.');
      return;
    }
    const bookRow = this.bookRow() ?? original?.bookRow;
    if (!bookRow) {
      this.messages.showError('Book record is missing row.');
      return;
    }

    const record: NoteRecord = {
      id: editingId ?? createDomainId(this.bookId(), 'NOTES'),
      bookId: this.bookId(),
      bookRow,
      itemRow: original?.itemRow ?? 0,
      title: this.newTitle().trim(),
      type: this.newType(),
      text: this.newText().trim(),
      color: this.effectiveColor(),
      page: original?.page,
      book: this.bookName(),
      author: this.bookAuthor(),
      tags: normalizeTagsFromArray(this.newTags()),
      contributor: original?.contributor ?? '',
      syncStatus: 'pending',
    };

    this.isSaving.set(true);
    try {
      await this.sync.save(record, editingId);
      this.resetForm();
    } catch (error) {
      this.messages.showError(error instanceof Error ? error.message : 'Failed to save note.');
    } finally {
      this.isSaving.set(false);
    }
  }
}