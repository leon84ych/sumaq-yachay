// @vitest-environment jsdom

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../../core/services/config/config.service';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { LanguageService } from '../../../../../shared/language/language.service';
import { BookGASMapper } from '../../models/book-gas.mapper';
import { BookRecord } from '../../models/book-item.model';
import { BookFormModalComponent } from './book-form-modal.component';

const book: BookRecord = {
  id: 'book-1',
  isbn: '9781234567890',
  name: 'Book',
  subject: 'Subject',
  topic: 'Topic',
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
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [
        { provide: ConfigService, useValue: { localSampleDataEnabled: signal(false) } },
        { provide: PermissionService, useValue: { role: signal('admin'), validatePermission: () => true } },
        { provide: LanguageService, useValue: { languages: signal(['English']) } },
      ],
    });
  });

  it('normalizes numeric and missing server ISBNs without changing string ISBNs', () => {
    const mapper = new BookGASMapper();
    expect(mapper.toRecord({ ...book, isbn: 9781234567890 }).isbn).toBe('9781234567890');
    expect(mapper.toRecord({ ...book, isbn: ' 00123 ' }).isbn).toBe(' 00123 ');
    expect(mapper.toRecord({ ...book, isbn: null }).isbn).toBe('');
    const invalidBook = JSON.parse(JSON.stringify({ ...book, isbn: {} }));
    expect(() => mapper.toRecord(invalidBook)).toThrow('Invalid book ISBN');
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
});
