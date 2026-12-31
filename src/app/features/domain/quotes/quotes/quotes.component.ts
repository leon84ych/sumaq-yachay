import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { DomainWriteView } from '../../shared/domain-repository/domain-write-view';
import { createDomainId } from '../../shared/model/domain-shared-model';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { StudySearchService } from '../../../../core/services/search/study-search.service';
import { matchesStudySearch } from '../../../../shared/utils/study-search';
import {
  normalizeTagsFromArray,
  parseTagsFromArray,
} from '../../../../shared/tag-picker/tag-picker.mapper';
import { ChapterFilterService } from '../../index/services/chapter-filter.service';
import { QuoteEntryCardComponent } from '../components/quote-entry-card/quote-entry-card.component';
import { QuoteEntryFormComponent } from '../components/quote-entry-form/quote-entry-form.component';
import {
  QUOTE_ANALYSIS_MAX_LENGTH,
  QUOTE_TEXT_MAX_LENGTH,
  QUOTE_TITLE_MAX_LENGTH,
  QuoteRecord,
} from '../model/quotes-model';
import { QuoteDataService } from '../services/quotes.service';

@Component({
  selector: 'app-domain-quotes',
  imports: [FormsModule, TranslocoPipe, QuoteEntryFormComponent, QuoteEntryCardComponent],
  templateUrl: './quotes.component.html',
  styleUrls: ['./quotes.component.css'],
})
export class QuotesComponent implements OnInit {
  /** Domain components only receive the book ID and manage their own entries. */
  readonly bookId = input.required<string>();
  readonly isAddingEntry = input<boolean>(false);
  readonly closeEntry = output<void>();

  // Unfiltered local source of truth for this book.
  readonly rows = signal<QuoteRecord[]>([]);
  readonly sync = new DomainWriteView<QuoteRecord>('QUOTES', this.bookId, this.rows);
  readonly bookName = signal('');
  readonly bookAuthor = signal('');
  readonly bookRow = signal<number | null>(null);
  private readonly allowedTags = signal<ReadonlySet<string>>(new Set());

  readonly newQuote = signal('');
  readonly newTitle = signal('');
  readonly newAnalysis = signal('');
  readonly newPage = signal('');
  readonly newTags = signal<string[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly searchTerm = inject(StudySearchService).query;
  readonly quoteMaxLength = QUOTE_TEXT_MAX_LENGTH;
  readonly titleMaxLength = QUOTE_TITLE_MAX_LENGTH;
  readonly titleCharactersRemaining = computed(() => this.titleMaxLength - this.newTitle().length);
  readonly isTitleTooLong = computed(() => this.newTitle().length > this.titleMaxLength);
  readonly quoteCharactersRemaining = computed(() => this.quoteMaxLength - this.newQuote().length);
  readonly isQuoteTooLong = computed(() => this.newQuote().length > this.quoteMaxLength);
  readonly analysisMaxLength = QUOTE_ANALYSIS_MAX_LENGTH;
  readonly analysisCharactersRemaining = computed(
    () => this.analysisMaxLength - this.newAnalysis().length,
  );
  readonly isAnalysisTooLong = computed(() => this.newAnalysis().length > this.analysisMaxLength);

  private readonly quoteDataService = inject(QuoteDataService);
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
      !this.newQuote().trim() ||
      this.isTitleTooLong() ||
      this.isQuoteTooLong() ||
      this.isAnalysisTooLong() ||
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
            'quotes',
            'citas',
            row.quote,
            row.title ?? '',
            row.analysis,
            row.author,
            row.book,
            row.page,
            row.contributor,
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
    // Opening the form must see the latest INDEX tags.
    effect(() => {
      if (this.isAddingEntry()) {
        untracked(() => void this.refreshAllowedTags());
      }
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const book = await this.quoteDataService.getBookRecord(this.bookId());
      this.bookName.set(book?.name ?? '');
      this.bookAuthor.set(book?.author ?? '');
      this.bookRow.set(book?.row ?? null);

      await this.refreshAllowedTags();
      this.sync.observe();
      this.sync.initialize(await this.quoteDataService.getRecords(this.bookId()));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load quotes.';
      this.globalMessageService.showError(message);
    }
  }

  async refreshAllowedTags(): Promise<void> {
    try {
      const tags = await this.quoteDataService.getAllowedTags(this.bookId());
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
      const message = error instanceof Error ? error.message : 'Failed to delete quote.';
      this.globalMessageService.showError(message);
    }
  }

  editEntry(row: QuoteRecord): void {
    if (!this.sync.startEdit(row)) return;
    this.submitted.set(false);
    this.editingId.set(row.id);
    this.newQuote.set(row.quote);
    this.newTitle.set(row.title ?? '');
    this.newAnalysis.set(row.analysis);

    this.newPage.set(row.page ?? '');
    this.newTags.set(row.tags);
    void this.refreshAllowedTags();
  }

  resetForm(): void {
    this.sync.clearEdit();
    this.submitted.set(false);
    this.editingId.set(null);
    this.newQuote.set('');
    this.newTitle.set('');
    this.newAnalysis.set('');

    this.newPage.set('');
    this.newTags.set([]);
    this.closeEntry.emit();
  }

  async saveQuote(): Promise<void> {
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
      this.globalMessageService.showError('The quote being edited is no longer available.');
      return;
    }

    const bookRow = this.bookRow() ?? original?.bookRow;
    if (!bookRow) {
      this.globalMessageService.showError('Book record is missing row.');
      return;
    }

    const record: QuoteRecord = {
      id: editingId ?? createDomainId(this.bookId(), 'QUOTES'),
      bookId: this.bookId(),
      bookRow,
      itemRow: original?.itemRow ?? 0,
      title: this.newTitle().trim() || undefined,
      quote: this.newQuote().trim(),
      analysis: this.newAnalysis().trim(),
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
      const message = error instanceof Error ? error.message : 'Failed to save quote.';
      this.globalMessageService.showError(message);
    } finally {
      this.isSaving.set(false);
    }
  }
}
