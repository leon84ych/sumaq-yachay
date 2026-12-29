import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { BeAuthApiService } from '../../core/infrastructure/be-api/be-auth-api.service';
import { BeBookApiService } from '../../core/infrastructure/be-api/be-book-api.service';
import { BookDriveMapper } from '../catalog/book/models/book-drive.mapper';
import { BookService } from '../catalog/book/services/book.service';
import { MasterCatalogApiService } from './master-catalog-api.service';
import { MasterCatalogComponent } from './master-catalog.component';
import { MasterBook } from './master-catalog.models';

const book: MasterBook = {
  id: 'shared-1', isbn: '9780306406157', name: 'Shared book', subtitle: null,
  author: 'Writer', publisher: 'Publisher', language: 'English', language2: null,
  year: 2000, firstPublishedYear: null, country: null,
  thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] },
  pages: 250, rawCategories: null, workKey: null, coverUrl: null, userCount: 0,
  createdAt: '', updatedAt: '', version: 1,
};
const page = { rows: [book], page: 1, pageSize: 50, totalItems: 51, totalPages: 2 };

describe('MasterCatalogComponent', () => {
  async function setup(role = 'USER') {
    const session = signal({ id: 'current', role });
    const api = {
      list: vi.fn().mockResolvedValue(page),
      byIsbn: vi.fn().mockResolvedValue(book),
      copy: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    };
    const books = {
      cacheBackendCopy: vi.fn().mockResolvedValue(undefined),
      mergeFromRemote: vi.fn().mockResolvedValue(undefined),
      items: signal<{ id: string }[]>([]),
    };
    const normalize = vi.fn((raw: unknown) => raw);
    const toRecord = vi.fn((raw: unknown) => raw);
    await TestBed.configureTestingModule({
      imports: [MasterCatalogComponent, TranslocoTestingModule.forRoot({
        langs: { en: { MASTER: { TITLE: 'Shared catalog', USERS: 'Users with a copy', EMPTY: 'No books' } } },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [
        { provide: BeAuthApiService, useValue: { session } },
        { provide: MasterCatalogApiService, useValue: api },
        { provide: BookService, useValue: books },
        { provide: BeBookApiService, useValue: { normalize } },
        { provide: BookDriveMapper, useValue: { toRecord } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MasterCatalogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, api, books, session, normalize, toRecord };
  }

  it('browses, searches, paginates, and shows pages and zero distinct users', async () => {
    const { fixture, component, api } = await setup();
    expect(api.list).toHaveBeenCalledWith(1, 50, '', '');
    expect(fixture.nativeElement.textContent).toContain('250');
    expect(fixture.nativeElement.textContent).toContain('Users with a copy');
    expect(fixture.nativeElement.textContent).toContain('0');
    component.search.setValue(' writer ');
    component.subject.setValue('fba');
    component.searchBooks();
    await fixture.whenStable();
    expect(api.list).toHaveBeenLastCalledWith(1, 50, 'writer', 'FBA');
    await component.loadPage(2);
    expect(api.list).toHaveBeenLastCalledWith(2, 50, 'writer', 'FBA');
  });

  it('shows empty results, validates ISBN, and reports missing and failed lookups', async () => {
    const { component, api } = await setup();
    api.list.mockResolvedValueOnce({ ...page, rows: [], totalItems: 0, totalPages: 0 });
    await component.loadPage(1);
    expect(component.results()?.rows).toEqual([]);
    component.isbn.setValue('invalid');
    await component.lookup();
    expect(component.isbnInvalid()).toBe(true);
    expect(api.byIsbn).not.toHaveBeenCalled();
    component.isbn.setValue('0-306-40615-2');
    api.byIsbn.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));
    await component.lookup();
    expect(api.byIsbn).toHaveBeenCalledWith('0306406152');
    expect(component.error()).toBe('BACKEND_ACCESS.NOT_FOUND');
    api.byIsbn.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }));
    await component.lookup();
    expect(component.error()).toBe('BACKEND_ACCESS.ERROR');
  });

  it('uses the returned personal copy once and prevents double submission', async () => {
    const { component, api, books, normalize, toRecord } = await setup();
    let finish!: (value: object) => void;
    api.copy.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const first = component.copy(book);
    await component.copy(book);
    expect(api.copy).toHaveBeenCalledOnce();
    const personal = { id: 'personal', row: 5 };
    finish(personal);
    await first;
    expect(normalize).toHaveBeenCalledWith(personal);
    expect(toRecord).toHaveBeenCalledWith(personal);
    expect(books.cacheBackendCopy).toHaveBeenCalledWith(personal);
    expect(component.copyMessage()).toBe('MASTER.COPY_SUCCESS');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('distinguishes a created copy from a local cache failure', async () => {
    const { component, api, books } = await setup();
    api.copy.mockResolvedValueOnce({ id: 'personal', row: 5 });
    books.cacheBackendCopy.mockRejectedValueOnce(new Error('IndexedDB unavailable'));
    await component.copy(book);
    expect(component.copyMessage()).toBe('MASTER.COPY_CACHE_ERROR');
    expect(component.error()).toBe('');
    expect(books.mergeFromRemote).toHaveBeenCalledOnce();
  });

  it('refreshes the personal catalog if the returned copy cannot be cached directly', async () => {
    const { component, api, books } = await setup();
    api.copy.mockResolvedValueOnce({ id: 'personal', row: 0 });
    books.cacheBackendCopy.mockRejectedValueOnce(new Error('Missing row'));
    books.mergeFromRemote.mockImplementationOnce(async () => books.items.set([{ id: 'personal' }]));
    await component.copy(book);
    expect(component.copyMessage()).toBe('MASTER.COPY_SUCCESS');
    expect(api.copy).toHaveBeenCalledOnce();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('does not cache a personal copy after switching accounts', async () => {
    const { component, api, books, session } = await setup();
    let finish!: (value: object) => void;
    api.copy.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const copy = component.copy(book);
    session.set({ id: 'other', role: 'USER' });
    finish({ id: 'personal', row: 5 });
    await copy;
    expect(books.cacheBackendCopy).not.toHaveBeenCalled();
    expect(component.copyMessage()).toBe('MASTER.COPY_SESSION_CHANGED');
  });

  it('keeps ordinary users out of editing and reports server-side revocation', async () => {
    const { component, api, session } = await setup();
    component.openEditor(book);
    expect(component.editorOpen()).toBe(false);
    session.set({ id: 'current', role: 'LIBRARIAN' });
    component.openEditor(book);
    expect(component.editorOpen()).toBe(true);
    api.update.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    await component.save({ kind: 'edit', id: book.id, patch: { pages: 12 } });
    expect(component.error()).toBe('BACKEND_ACCESS.FORBIDDEN');
    expect(component.editorOpen()).toBe(false);
  });

  it('shows duplicate and field errors without treating the request as successful', async () => {
    const { component, api } = await setup('ADMIN');
    component.openEditor(null);
    api.create.mockRejectedValueOnce(new HttpErrorResponse({
      status: 409, error: { code: 'DUPLICATE_ISBN', fields: { isbn: 'Duplicate' } },
    }));
    await component.save({
      kind: 'create',
      book: {
        isbn: '0306406152', name: 'Book', author: 'Writer', language: 'English',
        subtitle: null, publisher: null, language2: null, year: null, firstPublishedYear: null,
        country: null, thema: null, pages: null, rawCategories: null, workKey: null, coverUrl: null,
      },
    });
    expect(component.formError()).toBe('MASTER.DUPLICATE_ISBN');
    expect(component.fieldErrors()).toEqual([{ field: 'isbn', message: 'Duplicate' }]);
    expect(component.editorOpen()).toBe(true);
  });

  it('shows the backend canonical ISBN after creating a book', async () => {
    const { component, api } = await setup('LIBRARIAN');
    const payload = {
      isbn: '0306406152', name: 'Shared book', author: 'Writer', language: 'English',
      subtitle: null, publisher: null, language2: null, year: null, firstPublishedYear: null,
      country: null, thema: null, pages: null, rawCategories: null, workKey: null, coverUrl: null,
    };
    api.create.mockResolvedValueOnce(book);
    component.openEditor(null);
    await component.save({ kind: 'create', book: payload });
    expect(api.create).toHaveBeenCalledWith(payload);
    expect(component.results()?.rows[0].isbn).toBe('9780306406157');
    expect(component.editorOpen()).toBe(false);
  });
});
