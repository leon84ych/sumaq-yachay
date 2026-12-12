// @vitest-environment jsdom

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../../core/services/config/config.service';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { LanguageService } from '../../../../../shared/language/language.service';
import { ThemaService } from '../../../../../shared/thema/thema.service';
import { BookGASMapper } from '../../models/book-gas.mapper';
import { BookRecord, serializeThema } from '../../models/book-item.model';
import { BookFormModalComponent } from './book-form-modal.component';

const book: BookRecord = {
  id: 'book-1',
  isbn: '9781234567890',
  name: 'Book',
  thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] },
  author: 'Author',
  language: 'English',
  active: true,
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
      imports: [TranslocoTestingModule.forRoot({
        langs: { en: {}, es: {} },
        translocoConfig: { availableLangs: ['en', 'es'], defaultLang: 'en' },
      })],
      providers: [
        { provide: ConfigService, useValue: { localSampleDataEnabled: signal(false) } },
        { provide: PermissionService, useValue: { role: signal('admin'), validatePermission: () => true } },
        { provide: LanguageService, useValue: { languages: signal(['English']) } },
        { provide: ThemaService, useValue: {
          state: signal('ready'),
          search: () => [],
          isValidSubject: (code: string) => code === 'FBA',
          isValidQualifier: () => true,
          description: (code: string) => code,
          path: () => [],
          reloadLanguage: vi.fn(),
        } },
      ],
    });
  });

  it('normalizes numeric and missing server ISBNs without changing string ISBNs', () => {
    const mapper = new BookGASMapper();
    expect(mapper.toRecord({ ...book, thema: serializeThema(book.thema), isbn: 9781234567890 }).isbn).toBe('9781234567890');
    expect(mapper.toRecord({ ...book, thema: serializeThema(book.thema), isbn: ' 00123 ' }).isbn).toBe(' 00123 ');
    expect(mapper.toRecord({ ...book, thema: serializeThema(book.thema), isbn: null }).isbn).toBe('');
    const invalidBook = JSON.parse(JSON.stringify({ ...book, isbn: {} }));
    expect(() => mapper.toRecord(invalidBook)).toThrow('Invalid book ISBN');
  });

  it('normalizes publication year and localized country names', () => {
    const mapper = new BookGASMapper();
    const record = mapper.toRecord({ ...book, thema: serializeThema(book.thema), year: '1922', country: 'Spain' });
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
    fixture.nativeElement.querySelector('form').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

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
    expect(save).toHaveBeenCalledWith(expect.objectContaining({
      item: expect.objectContaining({ year: 1922, country: 'ESP' }),
    }));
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
    expect(save).toHaveBeenCalledWith(expect.objectContaining({
      item: expect.objectContaining({ isbn: '00123' }),
    }));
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
