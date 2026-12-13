// @vitest-environment jsdom

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../../core/services/config/config.service';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { LanguageService } from '../../../../../shared/language/language.service';
import { ThemaService } from '../../../../../shared/thema/thema.service';
import { BookDriveMapper } from '../../models/book-drive.mapper';
import { BookRecord, serializeThema } from '../../models/book-item.model';
import { BookFormModalComponent } from './book-form-modal.component';
import { BookLookupCacheService } from '../../../../../shared/book-lookup/book-lookup-cache.service';
import { ThemaSuggestionService } from '../../../../../shared/book-lookup/thema-suggestion.service';

const book: BookRecord = {
  id: 'book-1',
  isbn: '9781234567890',
  name: 'Book',
  thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] },
  author: 'Author',
  language: 'English',
  studying: true,
  page: 1,
  pages: 100,
  count: 10,
  row: 2,
  updatedAt: '',
  syncStatus: 'synced',
};

describe('Book ISBN handling', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, es: {} },
          translocoConfig: { availableLangs: ['en', 'es'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: ConfigService, useValue: { localSampleDataEnabled: signal(false) } },
        {
          provide: PermissionService,
          useValue: { role: signal('admin'), validatePermission: () => true },
        },
        { provide: LanguageService, useValue: { languages: signal(['English']) } },
        { provide: BookLookupCacheService, useValue: { lookup: vi.fn().mockResolvedValue(null) } },
        { provide: ThemaSuggestionService, useValue: { suggest: vi.fn().mockResolvedValue([]) } },
        {
          provide: ThemaService,
          useValue: {
            state: signal('ready'),
            search: () => [],
            isValidSubject: (code: string) => code === 'FBA',
            isValidQualifier: () => true,
            description: (code: string) => code,
            path: () => [],
            reloadLanguage: vi.fn(),
          },
        },
      ],
    });
  });

  it('normalizes numeric and missing server ISBNs without changing string ISBNs', () => {
    const mapper = new BookDriveMapper();
    expect(
      mapper.toRecord({ ...book, thema: serializeThema(book.thema), isbn: 9781234567890 }).isbn,
    ).toBe('9781234567890');
    expect(
      mapper.toRecord({ ...book, thema: serializeThema(book.thema), isbn: ' 00123 ' }).isbn,
    ).toBe(' 00123 ');
    expect(mapper.toRecord({ ...book, thema: serializeThema(book.thema), isbn: null }).isbn).toBe(
      '',
    );
    const invalidBook = JSON.parse(JSON.stringify({ ...book, isbn: {} }));
    expect(() => mapper.toRecord(invalidBook)).toThrow('Invalid book ISBN');
  });

  it('normalizes publication year and localized country names', () => {
    const mapper = new BookDriveMapper();
    const record = mapper.toRecord({
      ...book,
      thema: serializeThema(book.thema),
      year: '1922',
      country: 'Spain',
    });
    expect(record.year).toBe(1922);
    expect(record.country).toBe('ESP');
  });

  it('saves a page edit for a cached numeric ISBN without losing the ISBN', () => {
    const legacyBook: BookRecord = JSON.parse(JSON.stringify({ ...book, isbn: 9781234567890 }));
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('editItem', legacyBook);
    fixture.detectChanges();
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);

    const page: HTMLInputElement = fixture.nativeElement.querySelector('#page');
    page.value = '25';
    page.dispatchEvent(new Event('input'));
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith({
      isEdit: true,
      item: expect.objectContaining({ id: 'book-1', isbn: '9781234567890', page: '25', row: 2 }),
    });
  });

  it('saves year and country as an alpha-3 code', () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('editItem', { ...book, year: 1922, country: 'ESP' });
    fixture.detectChanges();
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);

    const countryInput: HTMLInputElement = fixture.nativeElement.querySelector('#country');
    expect(countryInput.value).toBe('ESP — Spain');
    fixture.componentInstance.onSubmit();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ year: 1922, country: 'ESP' }),
      }),
    );
  });

  it('loads and saves reading dates and rejects an invalid range', () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('editItem', {
      ...book,
      startDate: '2026-01-05',
      endDate: '2026-02-20',
    });
    fixture.detectChanges();
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);

    expect(fixture.componentInstance.form.controls.startDate.value).toBe('2026-01-05');
    fixture.componentInstance.form.controls.endDate.setValue('2025-12-31');
    expect(fixture.componentInstance.form.hasError('readingDateRange')).toBe(true);
    fixture.componentInstance.onSubmit();
    expect(save).not.toHaveBeenCalled();

    fixture.componentInstance.form.controls.endDate.setValue('2026-02-20');
    fixture.componentInstance.onSubmit();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({
          startDate: '2026-01-05',
          endDate: '2026-02-20',
        }),
      }),
    );
  });

  it('shows country suggestions in the configured language and permits a custom code', () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('editItem', { ...book, country: 'ESP' });
    TestBed.inject(TranslocoService).setActiveLang('es');
    fixture.detectChanges();

    const countryInput: HTMLInputElement = fixture.nativeElement.querySelector('#country');
    expect(countryInput.value).toBe('ESP — España');

    countryInput.value = 'xzz';
    countryInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.country.value).toBe('XZZ');
  });

  it('retains leading zeroes and trims a text ISBN on save', () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('editItem', { ...book, isbn: ' 00123 ' });
    fixture.detectChanges();
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);
    fixture.componentInstance.onSubmit();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ isbn: '00123' }),
      }),
    );
  });

  it('keeps manual entry usable when lookup returns no metadata', async () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.isbn.setValue('9780306406157');

    await fixture.componentInstance.lookupBook(false);

    expect(fixture.componentInstance.form.controls.isbn.value).toBe('9780306406157');
    expect(fixture.componentInstance.lookupState()).toBe('empty');
  });

  it('fills untouched fields and preserves manual edits', async () => {
    const lookup = {
      isbn: '9780306406157',
      title: 'Lookup title',
      subtitle: 'Lookup subtitle',
      authors: 'Lookup author',
      publisher: 'Lookup publisher',
      publishedYear: 2000,
      pageCount: 220,
      language: 'English',
      description: 'Lookup description',
      rawCategories: ['Fiction'],
      workKey: '/works/OL1W',
      coverUrl: 'https://example.test/cover.jpg',
      sources: { openLibrary: true, googleBooks: true },
    };
    TestBed.inject(BookLookupCacheService).lookup = vi.fn().mockResolvedValue(lookup);
    TestBed.inject(ThemaSuggestionService).suggest = vi
      .fn()
      .mockResolvedValue([{ code: 'FBA', label: 'Modern fiction', score: 8 }]);
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.isbn.setValue('9780306406157');
    fixture.componentInstance.form.controls.author.setValue('Manual author');
    fixture.componentInstance.form.controls.author.markAsDirty();

    await fixture.componentInstance.lookupBook(false);

    expect(fixture.componentInstance.form.controls.name.value).toBe('Lookup title');
    expect(fixture.componentInstance.form.controls.author.value).toBe('Manual author');
    expect(fixture.componentInstance.form.controls.themaMainSubject.value).toBe('');
    expect(fixture.componentInstance.suggestions().map((item) => item.code)).toEqual(['FBA']);
  });

  it('rejects an existing catalog ID without treating the edited ID as a duplicate', () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('existingIds', ['Book-1', 'book-2']);
    fixture.detectChanges();

    fixture.componentInstance.form.controls.id.setValue(' book-1 ');
    expect(fixture.componentInstance.form.controls.id.hasError('duplicateId')).toBe(true);

    fixture.componentRef.setInput('editItem', book);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.id.hasError('duplicateId')).toBe(false);
  });
});
