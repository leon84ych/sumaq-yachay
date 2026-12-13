// @vitest-environment jsdom

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../../core/services/config/config.service';
import { LanguageService } from '../../../../../shared/language/language.service';
import { ThemaService } from '../../../../../shared/thema/thema.service';
import { BookFormModalComponent } from './book-form-modal.component';

describe('book language suggestions', () => {
  it('offers shared languages and accepts a new one', () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: ConfigService, useValue: { localSampleDataEnabled: signal(true) } },
        {
          provide: LanguageService,
          useValue: { languages: signal(['English', 'Japanese', 'Japonés', 'Quechua']) },
        },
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
    const fixture = TestBed.createComponent(BookFormModalComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    const languageInput = fixture.nativeElement.querySelector('#language') as HTMLInputElement;
    languageInput.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    const options = [
      ...fixture.nativeElement.querySelectorAll('[role="option"]'),
    ] as HTMLButtonElement[];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      'English',
      'Japanese',
      'Quechua',
    ]);
    options[1].click();
    expect(component.form.controls.language.value).toBe('Japanese');
    fixture.nativeElement.querySelector('#language2').dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    const secondOptions = [
      ...fixture.nativeElement.querySelectorAll('[role="option"]'),
    ] as HTMLButtonElement[];
    secondOptions.find((option) => option.textContent?.trim() === 'Quechua')?.click();
    expect(component.form.controls.language2.value).toBe('Quechua');
    fixture.nativeElement.querySelector('#country').dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    const countryOptions = [
      ...fixture.nativeElement.querySelectorAll('#country-options [role="option"]'),
    ] as HTMLButtonElement[];
    countryOptions.find((option) => option.textContent?.includes('ESP — Spain'))?.click();
    const save = vi.fn();
    component.save.subscribe(save);
    component.form.patchValue({
      id: 'book',
      name: 'Book',
      author: 'Author',
      themaMainSubject: 'FBA',
      language: 'Aymara',
      year: 1922,
    });
    component.onSubmit();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({
          language: 'Aymara',
          language2: 'Quechua',
          year: 1922,
          country: 'ESP',
        }),
      }),
    );
  });

  it('preloads and lists book languages in Spanish', () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { es: {} },
          translocoConfig: { availableLangs: ['es'], defaultLang: 'es' },
        }),
      ],
      providers: [
        { provide: ConfigService, useValue: { localSampleDataEnabled: signal(true) } },
        {
          provide: LanguageService,
          useValue: { languages: signal(['English', 'Inglés', 'Spanish', 'Español']) },
        },
        {
          provide: ThemaService,
          useValue: {
            state: signal('ready'),
            search: () => [],
            isValidSubject: () => true,
            isValidQualifier: () => true,
            description: (code: string) => code,
            path: () => [],
            reloadLanguage: vi.fn(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BookFormModalComponent);
    fixture.componentRef.setInput('editItem', {
      language: 'Spanish',
      language2: 'English',
    });
    fixture.detectChanges();

    const language = fixture.nativeElement.querySelector('#language') as HTMLInputElement;
    const secondary = fixture.nativeElement.querySelector('#language2') as HTMLInputElement;
    expect(language.value).toBe('Español');
    expect(secondary.value).toBe('Inglés');

    language.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    const options = [
      ...fixture.nativeElement.querySelectorAll('#language-options [role="option"]'),
    ];
    expect(options.map((option) => option.textContent?.trim())).toEqual(['Inglés', 'Español']);
  });
});
