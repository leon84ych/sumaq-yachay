import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Injector, OnDestroy, afterNextRender, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { BeAuthApiService } from '../../core/infrastructure/be-api/be-auth-api.service';
import { BeBookApiService } from '../../core/infrastructure/be-api/be-book-api.service';
import { backendErrorKey, backendFieldErrors } from '../../core/infrastructure/be-api/be-feature-error';
import { BackendPage } from '../../core/infrastructure/be-api/be-feature.models';
import { parseIsbn } from '../../shared/book-lookup/isbn';
import { BookService } from '../catalog/book/services/book.service';
import { BookDriveMapper } from '../catalog/book/models/book-drive.mapper';
import { MasterBookFormComponent, MasterBookSave } from './master-book-form.component';
import { MasterCatalogApiService } from './master-catalog-api.service';
import { MasterBook } from './master-catalog.models';

@Component({
  selector: 'app-master-catalog',
  imports: [ReactiveFormsModule, TranslocoPipe, MasterBookFormComponent],
  templateUrl: './master-catalog.component.html',
  styleUrl: './backend-features.css',
})
export class MasterCatalogComponent implements OnDestroy {
  private readonly api = inject(MasterCatalogApiService);
  private readonly books = inject(BookService);
  private readonly backendBooks = inject(BeBookApiService);
  private readonly bookMapper = inject(BookDriveMapper);
  private readonly auth = inject(BeAuthApiService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private editorTrigger: HTMLElement | null = null;
  private requestVersion = 0;
  readonly canEdit = computed(() => {
    const role = this.auth.session()?.role;
    return role === 'LIBRARIAN' || role === 'ADMIN';
  });
  readonly search = new FormControl('', { nonNullable: true });
  readonly subject = new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^[A-Za-z0-9]*$/)] });
  readonly isbn = new FormControl('', { nonNullable: true });
  readonly isbnInvalid = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly copying = signal<string | null>(null);
  readonly error = signal('');
  readonly formError = signal('');
  readonly fieldErrors = signal<{ field: string; message: string }[]>([]);
  readonly copyMessage = signal('');
  readonly results = signal<BackendPage<MasterBook> | null>(null);
  readonly mode = signal<'list' | 'isbn'>('list');
  readonly editorOpen = signal(false);
  readonly editing = signal<MasterBook | null>(null);
  private submittedSearch = '';
  private submittedSubject = '';

  constructor() {
    void this.loadPage(1);
  }

  ngOnDestroy(): void {
    this.requestVersion++;
  }

  searchBooks(): void {
    this.subject.markAsTouched();
    if (this.subject.invalid) return;
    this.submittedSearch = this.search.value.trim();
    this.submittedSubject = this.subject.value.trim().toUpperCase();
    void this.loadPage(1);
  }

  async loadPage(page: number): Promise<void> {
    if (page < 1 || page > 100_000) return;
    const version = ++this.requestVersion;
    this.mode.set('list');
    this.loading.set(true);
    this.error.set('');
    this.results.set(null);
    try {
      const result = await this.api.list(page, 50, this.submittedSearch, this.submittedSubject);
      if (version === this.requestVersion) this.results.set(result);
    } catch (error) {
      if (version === this.requestVersion) this.error.set(backendErrorKey(error));
    } finally {
      if (version === this.requestVersion) this.loading.set(false);
    }
  }

  async lookup(): Promise<void> {
    const parsed = parseIsbn(this.isbn.value);
    this.isbnInvalid.set(!parsed);
    if (!parsed) return;
    const version = ++this.requestVersion;
    this.loading.set(true);
    this.mode.set('isbn');
    this.error.set('');
    this.results.set(null);
    try {
      const book = await this.api.byIsbn(parsed.value);
      if (version === this.requestVersion) {
        this.results.set({ rows: [book], page: 1, pageSize: 1, totalItems: 1, totalPages: 1 });
      }
    } catch (error) {
      if (version === this.requestVersion) this.error.set(backendErrorKey(error));
    } finally {
      if (version === this.requestVersion) this.loading.set(false);
    }
  }

  async copy(book: MasterBook): Promise<void> {
    if (this.copying()) return;
    const userId = this.auth.session()?.id;
    if (!userId) {
      this.error.set('BACKEND_ACCESS.AUTH');
      return;
    }
    this.copying.set(book.id);
    this.error.set('');
    this.copyMessage.set('');
    try {
      const personalBook = await this.api.copy(book.id);
      if (this.auth.session()?.id !== userId) {
        this.copyMessage.set('MASTER.COPY_SESSION_CHANGED');
        return;
      }
      try {
        const record = this.bookMapper.toRecord(this.backendBooks.normalize(personalBook));
        await this.books.cacheBackendCopy(record);
        this.copyMessage.set(
          this.auth.session()?.id === userId ? 'MASTER.COPY_SUCCESS' : 'MASTER.COPY_SESSION_CHANGED',
        );
      } catch (error) {
        console.error('The personal book was created but could not be cached:', error);
        try {
          await this.books.mergeFromRemote();
          if (this.auth.session()?.id !== userId) {
            this.copyMessage.set('MASTER.COPY_SESSION_CHANGED');
          } else if (personalBook.id && this.books.items().some((item) => item.id === personalBook.id)) {
            this.copyMessage.set('MASTER.COPY_SUCCESS');
          } else {
            this.copyMessage.set('MASTER.COPY_CACHE_ERROR');
          }
        } catch (refreshError) {
          console.error('Could not refresh the personal catalog:', refreshError);
          this.copyMessage.set('MASTER.COPY_CACHE_ERROR');
        }
      }
    } catch (error) {
      this.error.set(backendErrorKey(error));
    } finally {
      this.copying.set(null);
    }
  }

  openEditor(book: MasterBook | null): void {
    if (!this.canEdit()) return;
    this.editorTrigger = this.document.activeElement instanceof HTMLElement
      ? this.document.activeElement
      : null;
    this.editing.set(book);
    this.formError.set('');
    this.fieldErrors.set([]);
    this.editorOpen.set(true);
  }

  closeEditor(): void {
    this.editorOpen.set(false);
    const trigger = this.editorTrigger;
    afterNextRender(() => trigger?.focus(), { injector: this.injector });
  }

  async save(event: MasterBookSave): Promise<void> {
    if (!this.canEdit() || this.saving()) return;
    if (event.kind === 'edit' && !Object.keys(event.patch).length) {
      this.closeEditor();
      return;
    }
    this.saving.set(true);
    this.formError.set('');
    this.fieldErrors.set([]);
    this.error.set('');
    try {
      const saved = event.kind === 'create'
        ? await this.api.create(event.book)
        : await this.api.update(event.id, event.patch);
      if (event.kind === 'create') {
        this.requestVersion++;
        this.loading.set(false);
        this.mode.set('isbn');
        this.results.set({ rows: [saved], page: 1, pageSize: 1, totalItems: 1, totalPages: 1 });
      } else {
        this.results.update((page) => page
          ? { ...page, rows: page.rows.map((book) => book.id === saved.id ? saved : book) }
          : page);
      }
      this.closeEditor();
    } catch (error) {
      this.formError.set(backendErrorKey(error));
      this.fieldErrors.set(backendFieldErrors(error));
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        this.error.set(backendErrorKey(error));
        this.closeEditor();
      }
    } finally {
      this.saving.set(false);
    }
  }
}
