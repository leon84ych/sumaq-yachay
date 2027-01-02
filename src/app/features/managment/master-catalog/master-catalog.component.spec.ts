// @vitest-environment jsdom
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BeAuthApiService } from '../../../core/infrastructure/be-api/be-auth-api.service';
import { BeBookApiService } from '../../../core/infrastructure/be-api/be-book-api.service';
import { ThemaService } from '../../../shared/thema/thema.service';
import { BookDriveMapper } from '../../catalog/book/models/book-drive.mapper';
import { BookService } from '../../catalog/book/services/book.service';
import { MasterCatalogApiService } from './master-catalog-api.service';
import { MasterCatalogComponent } from './master-catalog.component';
import { MasterBook } from './master-catalog.models';

const book: MasterBook = {
  id: 'shared-1',
  isbn: '9780306406157',
  name: 'Shared book',
  author: 'Writer',
  language: 'English',
  thema: { version: '1.7', mainSubject: '', additionalSubjects: [], qualifiers: [] },
  pages: 250,
  rawCategories: [],
  userCount: 0,
  createdAt: '',
  updatedAt: '',
  version: 1,
};
const page = { rows: [book], page: 1, pageSize: 50, totalItems: 120, totalPages: 3 };

describe('MasterCatalogComponent', () => {
  async function setup(role = 'USER', url = '/master-catalog') {
    const session = signal<{ id: string; role: string } | null>({ id: 'current', role });
    const auth = { session, refreshSession: vi.fn().mockResolvedValue(null), signIn: vi.fn() };
    const api = {
      list: vi.fn(() => of(page)),
      byIsbn: vi.fn().mockResolvedValue(book),
      copy: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      approve: vi.fn(),
      removeApproval: vi.fn(),
    };
    const books = {
      cacheBackendCopy: vi.fn().mockResolvedValue(undefined),
      mergeFromRemote: vi.fn().mockResolvedValue(undefined),
      items: signal<{ id: string }[]>([]),
    };
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'master-catalog', component: MasterCatalogComponent }]),
        { provide: BeAuthApiService, useValue: auth },
        { provide: MasterCatalogApiService, useValue: api },
        { provide: BookService, useValue: books },
        { provide: BeBookApiService, useValue: { normalize: (raw: unknown) => raw } },
        { provide: BookDriveMapper, useValue: { toRecord: (raw: unknown) => raw } },
        {
          provide: ThemaService,
          useValue: { state: signal('ready'), search: () => [], path: () => [] },
        },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(url, MasterCatalogComponent);
    const settle = async () => {
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    await settle();
    const element = () => harness.routeNativeElement!;
    const query = <T extends HTMLElement>(selector: string) => element().querySelector<T>(selector);
    return { harness, component, api, auth, books, session, settle, element, query };
  }

  it('restores filters and paging from the URL and ignores values it cannot use', async () => {
    const { api, query } = await setup(
      'USER',
      '/master-catalog?name=Dune&page=2&pageSize=100&year=abc&approved=false&tab=review',
    );
    expect(api.list).toHaveBeenLastCalledWith({
      page: 2,
      pageSize: 100,
      filters: { name: 'Dune' },
    });
    expect(query<HTMLInputElement>('#master-filter-name')!.value).toBe('Dune');
  });

  it('searches only on submit, converts ISBN-10 and returns to page 1 in the URL', async () => {
    const { api, query, settle } = await setup('USER', '/master-catalog?page=3');
    api.list.mockClear();
    const type = (selector: string, value: string) => {
      const input = query<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = () => query<HTMLButtonElement>('button.search')!.click();
    type('#master-filter-isbn', '0-306-40615-2');
    type('#master-filter-author', 'Herbert ');
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(api.list).not.toHaveBeenCalled();

    submit();
    await settle();
    const filters = { isbn: '9780306406157', author: 'Herbert' };
    expect(api.list.mock.calls).toEqual([[{ page: 1, pageSize: 50, filters }]]);
    expect(TestBed.inject(Router).url).toBe('/master-catalog?isbn=9780306406157&author=Herbert');

    submit();
    await settle();
    expect(api.list).toHaveBeenCalledTimes(2);

    query<HTMLButtonElement>('button.clear')!.click();
    await settle();
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ filters: {} }));
    expect(query<HTMLInputElement>('#master-filter-author')!.value).toBe('');
  });

  it('groups the specified filters under advanced search without losing their values', async () => {
    const { api, query, settle } = await setup('LIBRARIAN');
    const details = query<HTMLDetailsElement>('details.advanced-search')!;
    expect(details.open).toBe(false);
    for (const key of [
      'subtitle',
      'language',
      'language2',
      'country',
      'workKey',
      'description',
      'year',
      'firstPublishedYear',
      'pages',
      'id',
      'contributorUsername',
      'reviewerUsername',
      'contributorId',
      'reviewerId',
      'approved',
    ]) {
      expect(details.querySelector(`#master-filter-${key}`)).not.toBeNull();
    }
    for (const key of ['search', 'isbn', 'name', 'author', 'publisher', 'subject']) {
      expect(query(`#master-filter-${key}`)?.closest('details')).toBeNull();
    }
    details.open = true;
    const subtitle = query<HTMLInputElement>('#master-filter-subtitle')!;
    subtitle.value = ' Messiah ';
    subtitle.dispatchEvent(new Event('input'));
    details.open = false;
    query<HTMLButtonElement>('button.search')!.click();
    await settle();
    expect(api.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ filters: { subtitle: 'Messiah' } }),
    );
    query<HTMLButtonElement>('button.clear')!.click();
    await settle();
    expect(subtitle.value).toBe('');
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ filters: {} }));
  });

  it('lists books in a table with labelled icon actions and no sort controls', async () => {
    const { query, element } = await setup('LIBRARIAN');
    expect(query('tbody th[scope="row"]')!.textContent).toContain('Shared book');
    expect(
      element().querySelectorAll('tbody app-icon-action-button button[aria-label]'),
    ).toHaveLength(3);
    expect(query('thead button')).toBeNull();
  });

  it('hides review controls from regular users', async () => {
    const { component, query, settle, element } = await setup();
    expect(query('.tabs')).toBeNull();
    expect(query('.badge')).toBeNull();
    expect(query('.create')).toBeNull();
    expect(query('#master-filter-approved')).toBeNull();
    expect(query('#master-filter-reviewerUsername')).toBeNull();
    component.view(book);
    await settle();
    expect(element().querySelector('app-master-book-view .approve')).toBeNull();
    expect(query('.contributor')).toBeNull();
    expect(query('app-master-book-view .copy')).not.toBeNull();
  });

  it('filters review status on search and lets a librarian approve a pending book', async () => {
    const { component, api, query, settle } = await setup(
      'LIBRARIAN',
      '/master-catalog?name=Dune&page=2',
    );
    expect(query('.tabs')).toBeNull();
    const review = query<HTMLSelectElement>('#master-filter-approved')!;
    expect(review.closest('details.advanced-search')).not.toBeNull();
    review.value = 'false';
    review.dispatchEvent(new Event('change'));
    query<HTMLButtonElement>('button.search')!.click();
    await settle();
    expect(api.list).toHaveBeenLastCalledWith({
      page: 1,
      pageSize: 50,
      filters: { name: 'Dune', approved: 'false' },
    });
    expect(TestBed.inject(Router).url).toBe('/master-catalog?name=Dune&approved=false');
    component.view(book);
    await settle();
    expect(query('.remove-approval')).toBeNull();
    api.approve.mockResolvedValue({ ...book, reviewerId: 'current' });
    query<HTMLButtonElement>('.approve')!.click();
    await settle();
    expect(api.approve).toHaveBeenCalledWith('shared-1');
    expect(query('.approve')).toBeNull();
    expect(query('.remove-approval')).not.toBeNull();
  });

  it('restores legacy review queue links as the pending review filter', async () => {
    const { api, query, settle } = await setup('ADMIN', '/master-catalog?tab=review&name=Dune');
    expect(query<HTMLSelectElement>('#master-filter-approved')!.value).toBe('false');
    expect(api.list).toHaveBeenLastCalledWith({
      page: 1,
      pageSize: 50,
      filters: { name: 'Dune', approved: 'false' },
    });
    const review = query<HTMLSelectElement>('#master-filter-approved')!;
    review.value = 'true';
    review.dispatchEvent(new Event('change'));
    query<HTMLButtonElement>('button.search')!.click();
    await settle();
    expect(api.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ filters: { name: 'Dune', approved: 'true' } }),
    );
    expect(TestBed.inject(Router).url).toBe('/master-catalog?name=Dune&approved=true');
    query<HTMLButtonElement>('button.clear')!.click();
    await settle();
    expect(review.value).toBe('');
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ filters: {} }));
  });

  it('allows removing an approval only for its reviewer or an admin, after confirmation', async () => {
    const reviewed = { ...book, reviewerId: 'someone-else' };
    const { component, api, session, query, settle } = await setup('LIBRARIAN');
    component.view(reviewed);
    await settle();
    expect(query('.remove-approval')).toBeNull();
    session.set({ id: 'current', role: 'ADMIN' });
    await settle();
    query<HTMLButtonElement>('.remove-approval')!.click();
    await settle();
    expect(api.removeApproval).not.toHaveBeenCalled();
    api.removeApproval.mockResolvedValue(book);
    query<HTMLButtonElement>('dialog .confirm')!.click();
    await settle();
    expect(api.removeApproval).toHaveBeenCalledWith('shared-1');
  });

  it('reloads the book before editing', async () => {
    const { component, api, query, settle } = await setup('LIBRARIAN');
    api.byIsbn.mockResolvedValueOnce({ ...book, name: 'Fresh title' });
    await component.edit(book);
    await settle();
    expect(api.byIsbn).toHaveBeenCalledWith(book.isbn);
    expect(query<HTMLInputElement>('#master-name')!.value).toBe('Fresh title');
  });

  it('refreshes the list when a book is gone', async () => {
    const { component, api, settle } = await setup('LIBRARIAN');
    api.list.mockClear();
    api.approve.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));
    component.view(book);
    await component.approve(book);
    await settle();
    expect(component.actionError()).toBe('MASTER.BOOK_NOT_FOUND');
    expect(component.screen()).toBe('list');
    expect(api.list).toHaveBeenCalledOnce();
  });

  it('closes the editor and reloads the user on 403', async () => {
    const { component, api, auth } = await setup('LIBRARIAN');
    await component.edit(book);
    api.update.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    await component.save({ kind: 'edit', id: book.id, patch: { pages: 12 } });
    expect(component.actionError()).toBe('MASTER.FORBIDDEN');
    expect(component.screen()).toBe('list');
    expect(auth.refreshSession).toHaveBeenCalled();
  });

  it('offers to open the existing book for a duplicate ISBN', async () => {
    const { component, api, query, settle } = await setup('ADMIN');
    component.create();
    await settle();
    const isbn = query<HTMLInputElement>('#master-isbn')!;
    isbn.value = '9780306406157';
    isbn.dispatchEvent(new Event('input'));
    api.create.mockRejectedValueOnce(
      new HttpErrorResponse({ status: 409, error: { code: 'DUPLICATE_ISBN' } }),
    );
    await component.save({
      kind: 'create',
      book: { isbn: '9780306406157', name: 'Book', author: 'Writer', language: 'English' },
    });
    await settle();
    expect(isbn.getAttribute('aria-invalid')).toBe('true');
    query<HTMLButtonElement>('.open-existing')!.click();
    await settle();
    expect(component.screen()).toBe('view');
    expect(api.byIsbn).toHaveBeenCalledWith('9780306406157');
  });

  it('offers sign in when the session expires', async () => {
    const { component, api, auth, query, settle } = await setup();
    api.list.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 401 })));
    component.reload();
    await settle();
    query<HTMLButtonElement>('.sign-in')!.click();
    expect(auth.signIn).toHaveBeenCalled();
  });

  it('links to the new personal book and prevents a double submission', async () => {
    const { component, api, books, query, settle } = await setup();
    let finish!: (value: object) => void;
    api.copy.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const first = component.copy(book);
    await component.copy(book);
    expect(api.copy).toHaveBeenCalledOnce();
    finish({ id: 'personal', row: 5 });
    await first;
    await settle();
    expect(books.cacheBackendCopy).toHaveBeenCalledWith({ id: 'personal', row: 5 });
    expect(query('.copy-link')!.getAttribute('href')).toBe('/catalog/personal');
  });

  it('distinguishes a created copy from a local cache failure', async () => {
    const { component, api, books } = await setup();
    api.copy.mockResolvedValue({ id: 'personal', row: 0 });
    books.cacheBackendCopy.mockRejectedValue(new Error('IndexedDB unavailable'));
    await component.copy(book);
    expect(component.message()).toEqual({ messageKey: 'MASTER.COPY_CACHE_ERROR' });
    books.mergeFromRemote.mockImplementationOnce(async () => books.items.set([{ id: 'personal' }]));
    await component.copy(book);
    expect(component.message()?.messageKey).toBe('MASTER.COPY_SUCCESS');
  });

  it('does not cache a personal copy after switching accounts', async () => {
    const { component, api, books, session } = await setup();
    let finish!: (value: object) => void;
    api.copy.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const copy = component.copy(book);
    session.set({ id: 'other', role: 'USER' });
    finish({ id: 'personal', row: 5 });
    await copy;
    expect(books.cacheBackendCopy).not.toHaveBeenCalled();
    expect(component.message()?.messageKey).toBe('MASTER.COPY_SESSION_CHANGED');
  });
});
