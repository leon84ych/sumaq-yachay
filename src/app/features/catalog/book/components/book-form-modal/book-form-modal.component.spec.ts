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

  it('preserves backend metadata when editing a book', () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('editItem', {
      ...book,
      externalId: 'original-id',
      version: 3,
      score: 8,
    });
    fixture.detectChanges();
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);
    fixture.componentInstance.onSubmit();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ externalId: 'original-id', version: 3, score: 8 }),
      }),
    );
  });

  it('saves an unclassified book and preserves more than two additional subjects', () => {
    vi.spyOn(TestBed.inject(ThemaService), 'isValidSubject').mockReturnValue(true);
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('editItem', {
      ...book,
      thema: {
        version: '1.7',
        mainSubject: '',
        additionalSubjects: ['FBA', 'FBB', 'FBC'],
        qualifiers: [],
      },
    });
    fixture.detectChanges();
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);
    fixture.componentInstance.onSubmit();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({
          thema: {
            version: '1.7',
            mainSubject: '',
            additionalSubjects: ['FBA', 'FBB', 'FBC'],
            qualifiers: [],
          },
        }),
      }),
    );
    fixture.componentInstance.form.controls.themaAdditionalSubjects.setValue(
      Array.from({ length: 21 }, (_, index) => `F${index}`),
    );
    expect(fixture.componentInstance.form.controls.themaAdditionalSubjects.invalid).toBe(true);
    fixture.componentInstance.onSubmit();
    expect(save).toHaveBeenCalledTimes(1);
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
      firstPublishedYear: 1984,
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

  it('imports validated book JSON after an unsuccessful ISBN lookup', async () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.isbn.setValue('9780306406157');
    fixture.componentInstance.lookupState.set('empty');
    fixture.componentInstance.aiJson.set(
      JSON.stringify({
        id: 'aiBook',
        isbn: '9780306406157',
        name: 'AI title',
        subtitle: 'AI subtitle',
        author: 'AI author',
        publisher: 'AI publisher',
        language: 'English',
        year: 2025,
        firstPublishedYear: 1883,
        country: 'USA',
        description: 'Verified description',
        pages: 320,
        rawCategories: ['Science'],
        workKey: '/works/OL1W',
        coverUrl: 'https://example.test/cover.jpg',
        thema: {
          version: '1.7',
          mainSubject: 'FBA',
        },
      }),
    );

    await fixture.componentInstance.applyAiLookupJson();

    expect(fixture.componentInstance.aiImportError()).toBeNull();
    expect(fixture.componentInstance.form.controls.name.value).toBe('AI title');
    expect(fixture.componentInstance.form.controls.themaMainSubject.value).toBe('FBA');
    expect(fixture.componentInstance.lookupState()).toBe('success');
    expect(fixture.componentInstance.form.controls.firstPublishedYear.value).toBe(1883);
  });

  it('rejects AI JSON with an ISBN mismatch or invalid Thema code', async () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.isbn.setValue('9780306406157');
    fixture.componentInstance.aiJson.set(
      JSON.stringify({
        id: 'validBook',
        isbn: '9780306406157',
        thema: {
          version: '1.7',
          mainSubject: 'INVALID',
        },
      }),
    );

    await fixture.componentInstance.applyAiLookupJson();
    expect(fixture.componentInstance.aiImportError()).toBe('BOOK.MODAL.AI_JSON_THEMA_ERROR');

    fixture.componentInstance.aiJson.set(
      JSON.stringify({
        id: 'anotherValidBook',
        isbn: '9783161484100',
        thema: { version: '1.7', mainSubject: 'FBA' },
      }),
    );
    await fixture.componentInstance.applyAiLookupJson();
    expect(fixture.componentInstance.aiImportError()).toBe('BOOK.MODAL.AI_JSON_ISBN_ERROR');
  });

  it('rejects non-ASCII or duplicate AI-generated book IDs', async () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('existingIds', ['cienAnosDeSoledad']);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.isbn.setValue('9780306406157');
    fixture.componentInstance.aiJson.set(
      JSON.stringify({
        id: 'cienAñosDeSoledad',
        isbn: '9780306406157',
        thema: { version: '1.7', mainSubject: 'FBA' },
      }),
    );

    await fixture.componentInstance.applyAiLookupJson();
    expect(fixture.componentInstance.aiImportError()).toBe('BOOK.MODAL.AI_JSON_ID_ERROR');

    fixture.componentInstance.aiJson.set(
      JSON.stringify({
        id: 'cienAnosDeSoledad',
        isbn: '9780306406157',
        thema: { version: '1.7', mainSubject: 'FBA' },
      }),
    );
    await fixture.componentInstance.applyAiLookupJson();
    expect(fixture.componentInstance.aiImportError()).toBe('BOOK.MODAL.AI_JSON_ID_DUPLICATE_ERROR');
  });

  it('instructs AI to omit empty values and IDs remain private to the catalog', () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentInstance.form.controls.isbn.setValue('9780306406157');

    const prompt = fixture.componentInstance.aiLookupPrompt();

    expect(prompt).toContain('Omit every field whose value is unknown or empty');
    expect(prompt).toContain('bare commas');
    expect(prompt).toContain('exactly {"error":"not found"}');
    expect(prompt).toContain(
      'Never return web-search summaries, source descriptions, introductions, apologies, prose, citations, or language.',
    );
    expect(prompt).not.toContain('Existing book ids');
  });

  it('rejects AI JSON that contains explicit empty values', async () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentInstance.aiJson.set(
      JSON.stringify({
        id: 'validBook',
        name: 'Valid title',
        subtitle: '',
        thema: { version: '1.7', mainSubject: 'FBA' },
      }),
    );

    await fixture.componentInstance.applyAiLookupJson();

    expect(fixture.componentInstance.aiImportError()).toBe('BOOK.MODAL.AI_JSON_EMPTY_FIELD_ERROR');
  });

  it('shows an explicit not-found error from the AI', async () => {
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentInstance.aiJson.set('{"error":"not found"}');

    await fixture.componentInstance.applyAiLookupJson();

    expect(fixture.componentInstance.aiImportError()).toBe('BOOK.MODAL.AI_JSON_NOT_FOUND');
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
