import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { CountrySelectorComponent } from '../../../../shared/country/country-selector.component';
import { LanguageSelectorComponent } from '../../../../shared/language/language-selector.component';
import { ThemaSelectorComponent } from '../../../../shared/thema/thema-selector.component';
import { ThemaService } from '../../../../shared/thema/thema.service';
import { MasterBookEditComponent } from './master-book-edit.component';
import { MasterBook } from '../master-catalog.models';

@Component({ selector: 'app-country-selector', template: '' })
class CountryStub {
  readonly inputId = input('');
  readonly value = input('');
  readonly invalid = input(false);
  readonly valueChange = output<string>();
}

@Component({ selector: 'app-language-selector', template: '' })
class LanguageStub extends CountryStub {
  readonly required = input(false);
}

@Component({ selector: 'app-thema-selector', template: '' })
class ThemaStub {
  readonly inputId = input('');
  readonly type = input('');
  readonly multiple = input(true);
  readonly value = input<string[]>([]);
  readonly excludedCodes = input<string[]>([]);
  readonly valueChange = output<string[]>();
}

const existing: MasterBook = {
  id: 'shared',
  isbn: '9780306406157',
  name: 'Book',
  subtitle: 'Old subtitle',
  author: 'Writer',
  language: 'English',
  pages: 120,
  rawCategories: [],
  thema: { version: '1.7', mainSubject: '', additionalSubjects: [], qualifiers: [] },
  userCount: 0,
  createdAt: '',
  updatedAt: '',
  version: 1,
};

describe('MasterBookEditComponent', () => {
  async function setup(book: MasterBook | null) {
    await TestBed.configureTestingModule({
      imports: [
        MasterBookEditComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        {
          provide: ThemaService,
          useValue: {
            state: signal('ready'),
            isValidSubject: (code: string) => code === 'FBA',
            isValidQualifier: (code: string) => code === '1DDU',
          },
        },
      ],
    })
      .overrideComponent(MasterBookEditComponent, {
        remove: {
          imports: [CountrySelectorComponent, LanguageSelectorComponent, ThemaSelectorComponent],
        },
        add: { imports: [CountryStub, LanguageStub, ThemaStub] },
      })
      .compileComponents();
    const fixture = TestBed.createComponent(MasterBookEditComponent);
    fixture.componentRef.setInput('book', book);
    fixture.componentRef.setInput('saving', false);
    fixture.componentRef.setInput('error', '');
    fixture.componentRef.setInput('fieldErrors', []);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  }

  it('rejects invalid ISBN and emits only shared fields for a valid create', async () => {
    const { component } = await setup(null);
    const save = vi.fn();
    component.save.subscribe(save);
    component.form.patchValue({ isbn: 'bad', name: 'Book', author: 'Writer', language: 'English' });
    component.submit();
    expect(save).not.toHaveBeenCalled();
    component.form.patchValue({ isbn: '0-306-40615-2', pages: 0 });
    component.submit();
    expect(save).toHaveBeenCalledOnce();
    const event = save.mock.calls[0][0];
    expect(event.kind).toBe('create');
    expect(event.book).toMatchObject({ isbn: '0306406152', pages: 0 });
    expect(event.book).not.toHaveProperty('page');
    expect(event.book).not.toHaveProperty('description');
    expect(event.book).not.toHaveProperty('subtitle');
    expect(event.book).not.toHaveProperty('thema');
  });

  it('sends only changed editable fields, including explicit null', async () => {
    const { fixture, component } = await setup(existing);
    const save = vi.fn();
    component.save.subscribe(save);
    component.form.patchValue({ subtitle: '' });
    const pages: HTMLInputElement = fixture.nativeElement.querySelector('#master-pages');
    pages.value = '0';
    pages.dispatchEvent(new Event('input'));
    expect(component.form.controls.pages.value).toBe(0);
    component.submit();
    expect(save).toHaveBeenCalledWith({
      kind: 'edit',
      id: 'shared',
      patch: { subtitle: null, pages: 0 },
    });
  });

  it('replaces a changed Thema object and rejects invalid classifications', async () => {
    const { component } = await setup(existing);
    const save = vi.fn();
    component.save.subscribe(save);
    component.form.patchValue({ mainSubject: 'BAD' });
    component.submit();
    expect(component.themaError()).toBe(true);
    expect(save).not.toHaveBeenCalled();
    component.form.patchValue({ mainSubject: 'FBA', qualifiers: ['1DDU'] });
    component.submit();
    expect(save).toHaveBeenCalledWith({
      kind: 'edit',
      id: 'shared',
      patch: {
        thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: ['1DDU'] },
      },
    });
  });
});
