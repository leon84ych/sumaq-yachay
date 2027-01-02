import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, combineLatest, map, of, skip, switchMap, tap } from 'rxjs';
import { BeAuthApiService } from '../../../core/infrastructure/be-api/be-auth-api.service';
import {
  backendErrorKey,
  backendFieldErrors,
} from '../../../core/infrastructure/be-api/be-feature-error';
import { BackendPage } from '../../../core/infrastructure/be-api/be-feature.models';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { MasterBookCopyService, MasterCopyResult } from './master-book-copy.service';
import {
  MasterBookEditComponent,
  MasterBookSave,
} from './master-book-edit/master-book-edit.component';
import { MasterBookResultsComponent } from './master-book-results/master-book-results.component';
import { MasterBookSearchComponent } from './master-book-search/master-book-search.component';
import { MasterBookViewComponent } from './master-book-view/master-book-view.component';
import { MasterCatalogApiService } from './master-catalog-api.service';
import {
  MAX_PAGE,
  MasterBookFilters,
  MasterQuery,
  PAGE_SIZES,
  parseMasterQuery,
  toQueryParams,
} from './master-catalog-query';
import { MasterBook, MasterBookFieldError } from './master-catalog.models';

type Screen = 'list' | 'view' | 'edit';

function errorKey(error: unknown): string {
  return error instanceof HttpErrorResponse && error.status === 403
    ? 'MASTER.FORBIDDEN'
    : backendErrorKey(error);
}

@Component({
  selector: 'app-master-catalog',
  imports: [
    RouterLink,
    TranslocoPipe,
    PaginationComponent,
    MasterBookSearchComponent,
    MasterBookResultsComponent,
    MasterBookViewComponent,
    MasterBookEditComponent,
  ],
  templateUrl: './master-catalog.component.html',
  styleUrl: './backend-features.css',
})
export class MasterCatalogComponent {
  private readonly api = inject(MasterCatalogApiService);
  private readonly copier = inject(MasterBookCopyService);
  private readonly auth = inject(BeAuthApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly params = toSignal(this.route.queryParams, {
    initialValue: this.route.snapshot.queryParams,
  });
  private viewTrigger: HTMLElement | null = null;
  private editTrigger: HTMLElement | null = null;
  private editReturn: Screen = 'list';

  readonly pageSizes = PAGE_SIZES;
  readonly canReview = computed(() => {
    const role = this.auth.session()?.role;
    return role === 'LIBRARIAN' || role === 'ADMIN';
  });
  readonly query = computed(() => parseMasterQuery(this.params(), this.canReview()), {
    equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  private readonly reloadCount = signal(0);

  readonly results = signal<BackendPage<MasterBook> | null>(null);
  readonly loading = signal(true);
  readonly listError = signal('');
  readonly listFieldErrors = signal<MasterBookFieldError[]>([]);
  readonly actionError = signal('');
  readonly message = signal<MasterCopyResult | null>(null);
  readonly copying = signal(false);
  readonly busy = signal(false);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly fieldErrors = signal<MasterBookFieldError[]>([]);
  readonly selected = signal<MasterBook | null>(null);
  readonly editing = signal<MasterBook | null>(null);
  private readonly requestedScreen = signal<Screen>('list');
  // Losing the role closes the editor.
  readonly screen = computed<Screen>(() =>
    this.requestedScreen() === 'edit' && !this.canReview() ? 'list' : this.requestedScreen(),
  );
  readonly canRemoveApproval = computed(() => {
    const book = this.selected();
    const session = this.auth.session();
    return (
      this.canReview() &&
      !!book?.reviewerId &&
      (session?.role === 'ADMIN' || book.reviewerId === session?.id)
    );
  });
  readonly needsSignIn = computed(() =>
    [this.listError(), this.actionError()].includes('BACKEND_ACCESS.AUTH'),
  );

  constructor() {
    combineLatest([toObservable(this.query), toObservable(this.reloadCount)])
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.listError.set('');
          this.listFieldErrors.set([]);
        }),
        switchMap(([query]) =>
          this.api.list(query).pipe(
            map((page) => ({ page, error: null })),
            catchError((error: unknown) => of({ page: null, error })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ page, error }) => {
        this.loading.set(false);
        this.results.set(page);
        if (error) {
          this.listError.set(errorKey(error));
          this.listFieldErrors.set(backendFieldErrors(error));
          if (error instanceof HttpErrorResponse && error.status === 403) this.reloadUser();
        }
      });
    // Browser navigation always leads back to the list.
    this.route.queryParams.pipe(skip(1), takeUntilDestroyed()).subscribe(() => {
      this.requestedScreen.set('list');
    });
  }

  applyFilters(filters: MasterBookFilters): void {
    const next = { ...this.query(), filters, page: 1 };
    // The router ignores an unchanged URL, but Search must always search.
    if (JSON.stringify(toQueryParams(next)) === JSON.stringify(toQueryParams(this.query()))) {
      this.reload();
    } else {
      this.navigate(next, true);
    }
  }

  changePage(page: number): void {
    if (page < 1 || page > MAX_PAGE) return;
    this.navigate({ ...this.query(), page });
  }

  changePageSize(pageSize: number): void {
    this.navigate({ ...this.query(), pageSize, page: 1 });
  }

  reload(): void {
    this.reloadCount.update((count) => count + 1);
  }

  signIn(): void {
    void this.auth.signIn();
  }

  view(book: MasterBook): void {
    this.viewTrigger = this.activeElement();
    this.clearNotices();
    this.selected.set(book);
    this.requestedScreen.set('view');
  }

  closeView(): void {
    this.requestedScreen.set('list');
    this.restoreFocus(this.viewTrigger);
  }

  create(): void {
    if (!this.canReview()) return;
    this.openEditor(null, this.activeElement());
  }

  /** Reloads first: the backend has no conflict detection. */
  async edit(book: MasterBook): Promise<void> {
    if (!this.canReview() || this.busy()) return;
    const trigger = this.activeElement();
    await this.run(async () => {
      const fresh = await this.api.byIsbn(book.isbn);
      this.replace(fresh);
      this.openEditor(fresh, trigger);
    });
  }

  closeEditor(): void {
    this.requestedScreen.set(this.editReturn);
    this.restoreFocus(this.editTrigger);
  }

  async openExisting(isbn: string): Promise<void> {
    await this.run(async () => {
      const book = await this.api.byIsbn(isbn);
      this.selected.set(book);
      this.requestedScreen.set('view');
    });
  }

  async save(event: MasterBookSave): Promise<void> {
    if (!this.canReview() || this.saving()) return;
    if (event.kind === 'edit' && !Object.keys(event.patch).length) {
      this.closeEditor();
      return;
    }
    this.saving.set(true);
    this.formError.set('');
    this.fieldErrors.set([]);
    this.actionError.set('');
    try {
      if (event.kind === 'create') {
        this.selected.set(await this.api.create(event.book));
        this.requestedScreen.set('view');
      } else {
        this.replace(await this.api.update(event.id, event.patch));
        this.closeEditor();
      }
      this.reload();
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 401 || status === 403 || status === 404) {
        this.fail(error);
      } else {
        this.formError.set(errorKey(error));
        this.fieldErrors.set(backendFieldErrors(error));
      }
    } finally {
      this.saving.set(false);
    }
  }

  async approve(book: MasterBook): Promise<void> {
    if (!this.canReview() || this.busy()) return;
    await this.run(async () => {
      this.replace(await this.api.approve(book.id));
      this.reload();
    });
  }

  async removeApproval(book: MasterBook): Promise<void> {
    if (!this.canRemoveApproval() || this.busy()) return;
    await this.run(async () => {
      this.replace(await this.api.removeApproval(book.id));
      this.reload();
    });
  }

  async copy(book: MasterBook): Promise<void> {
    if (this.copying()) return;
    const userId = this.auth.session()?.id;
    if (!userId) {
      this.actionError.set('BACKEND_ACCESS.AUTH');
      return;
    }
    this.copying.set(true);
    this.clearNotices();
    try {
      this.message.set(await this.copier.copy(book.id, userId));
    } catch (error) {
      this.fail(error);
    } finally {
      this.copying.set(false);
    }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.clearNotices();
    try {
      await action();
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
    }
  }

  private fail(error: unknown): void {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    if (status === 404) {
      this.actionError.set('MASTER.BOOK_NOT_FOUND');
      this.requestedScreen.set('list');
      this.reload();
      return;
    }
    this.actionError.set(errorKey(error));
    if ((status === 401 || status === 403) && this.requestedScreen() === 'edit') {
      this.closeEditor();
    }
    if (status === 403) this.reloadUser();
  }

  private reloadUser(): void {
    this.auth.refreshSession().catch((error: unknown) => {
      console.error('Could not reload the current user:', error);
    });
  }

  private openEditor(book: MasterBook | null, trigger: HTMLElement | null): void {
    this.editReturn = this.screen() === 'view' ? 'view' : 'list';
    this.editTrigger = trigger;
    this.editing.set(book);
    this.formError.set('');
    this.fieldErrors.set([]);
    this.requestedScreen.set('edit');
  }

  private replace(saved: MasterBook): void {
    if (this.selected()?.id === saved.id) this.selected.set(saved);
    this.results.update((page) =>
      page
        ? { ...page, rows: page.rows.map((book) => (book.id === saved.id ? saved : book)) }
        : page,
    );
  }

  private clearNotices(): void {
    this.actionError.set('');
    this.message.set(null);
  }

  private navigate(query: MasterQuery, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toQueryParams(query),
      replaceUrl,
    });
  }

  private activeElement(): HTMLElement | null {
    const active = this.document.activeElement;
    return active instanceof HTMLElement ? active : null;
  }

  private restoreFocus(trigger: HTMLElement | null): void {
    afterNextRender(() => trigger?.focus(), { injector: this.injector });
  }
}
