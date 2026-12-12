import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BookRecord, getBookThema, normalizeBookIsbn } from '../../models/book-item.model';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { ConfigService } from '../../../../../core/services/config/config.service';
import { LanguageSelectorComponent } from '../../../../../shared/language/language-selector.component';
import { CountrySelectorComponent } from '../../../../../shared/country/country-selector.component';
import { ThemaSelectorComponent } from '../../../../../shared/thema/thema-selector.component';
import { ThemaService } from '../../../../../shared/thema/thema.service';
import { THEMA_STANDARD_URL, THEMA_VERSION } from '../../models/book-item.model';
import { BookLookupCacheService } from '../../../../../shared/book-lookup/book-lookup-cache.service';
import { BookLookupResult } from '../../../../../shared/book-lookup/book-lookup.models';
import { parseIsbn } from '../../../../../shared/book-lookup/isbn';
import {
  ThemaSuggestion,
  ThemaSuggestionService,
} from '../../../../../shared/book-lookup/thema-suggestion.service';

@Component({
  selector: 'app-book-form-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    TranslocoPipe,
    LanguageSelectorComponent,
    CountrySelectorComponent,
    ThemaSelectorComponent,
  ],
  templateUrl: './book-form-modal.component.html', // Fixed to templateUrl path
  styleUrls: ['./book-form-modal.component.css'], // Fixed to styleUrls array path
})
export class BookFormModalComponent {
  private fb = inject(FormBuilder);
  readonly permissionService = inject(PermissionService);
  readonly configService = inject(ConfigService);
  readonly role = this.permissionService.role;
  readonly themaService = inject(ThemaService);
  private readonly lookupCache = inject(BookLookupCacheService);
  private readonly themaSuggestions = inject(ThemaSuggestionService);
  private readonly transloco = inject(TranslocoService);
  readonly themaStandardUrl = THEMA_STANDARD_URL;
  readonly themaVersion = THEMA_VERSION;

  readonly editItem = input<BookRecord | null>(null);
  readonly existingIds = input<string[]>([]);
  readonly isLoading = input(false);
  readonly error = input<string | null>(null);
  readonly registrationMode = signal<'manual' | 'url'>('manual');
  readonly isUrlMode = computed(() => !this.editItem() && this.registrationMode() === 'url');
  readonly clone = output<string>();
  readonly lookupState = signal<'idle' | 'loading' | 'success' | 'empty'>('idle');
  readonly lookupResult = signal<BookLookupResult | null>(null);
  readonly suggestions = signal<ThemaSuggestion[]>([]);
  private lastAutoLookupIsbn = '';
  private rawCategories: string[] = [];
  private initialFormStates = { manual: '', url: '' };

  readonly save = output<{
    item: Omit<BookRecord, 'updatedAt' | 'syncStatus'>;
    isEdit: boolean;
  }>();
  readonly close = output<void>();

  private readonly uniqueCatalogIdValidator = (
    control: AbstractControl,
  ): ValidationErrors | null => {
    const value = String(control.value ?? '')
      .trim()
      .toLocaleLowerCase();
    if (!value || this.editItem()) return null;
    return this.existingIds().some((id) => id.trim().toLocaleLowerCase() === value)
      ? { duplicateId: true }
      : null;
  };

  // 1. Updated FormControls to match the new schema properties
  form = this.fb.group({
    id: ['', [Validators.required, Validators.maxLength(100), this.uniqueCatalogIdValidator]],
    isbn: ['', Validators.maxLength(32)],
    name: ['', [Validators.required, Validators.maxLength(100)]],
    subtitle: [''],
    themaMainSubject: ['', Validators.required],
    themaAdditionalSubjects: [[] as string[]],
    themaQualifiers: [[] as string[]],
    author: ['', Validators.required],
    publisher: [''],
    language: ['', Validators.required],
    language2: [''],
    year: [null as number | null, [Validators.min(1), Validators.max(9999)]],
    country: ['', [Validators.pattern(/^[A-Z]{3}$/)]],
    page: [0],
    pages: [0],
    description: [''],
    workKey: [''],
    coverUrl: [''],
    source: [''],
    active: [true],
  });

  readonly urlForm = this.fb.nonNullable.group({
    sheetUrl: [
      '',
      [
        Validators.required,
        Validators.pattern(
          /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/[A-Za-z0-9_-]+(?:\/.*)?$/,
        ),
      ],
    ],
  });

  constructor() {
    effect(() => {
      const item = this.editItem();
      this.lookupState.set('idle');
      this.lookupResult.set(null);
      this.suggestions.set([]);
      this.lastAutoLookupIsbn = '';
      this.rawCategories = item?.rawCategories ?? [];
      this.registrationMode.set('manual');
      this.urlForm.reset({ sheetUrl: '' });
      if (item) {
        const thema = getBookThema(item);
        this.form.get('id')?.disable();
        // 2. Map existing payload keys to the reactive controls
        this.form.patchValue({
          id: item.id,
          isbn: normalizeBookIsbn(item.isbn),
          name: item.name,
          subtitle: item.subtitle ?? '',
          themaMainSubject: thema.mainSubject,
          themaAdditionalSubjects: thema.additionalSubjects,
          themaQualifiers: thema.qualifiers,
          author: item.author,
          publisher: item.publisher ?? '',
          language: item.language,
          language2: item.language2 ?? '',
          year: item.year ?? null,
          country: item.country ?? '',
          page: item.page ?? 0,
          pages: item.pages ?? 0,
          description: item.description || '',
          workKey: item.workKey ?? '',
          coverUrl: item.coverUrl ?? '',
          source: item.source || '',
          active: item.active,
        });
      } else {
        this.form.get('id')?.enable();
        // Reset defaults when adding a brand new item
        this.form.reset({
          id: '',
          isbn: '',
          name: '',
          subtitle: '',
          themaMainSubject: '',
          themaAdditionalSubjects: [],
          themaQualifiers: [],
          author: '',
          publisher: '',
          language: '',
          language2: '',
          year: null,
          country: '',
          page: 0,
          pages: 0,
          description: '',
          workKey: '',
          coverUrl: '',
          source: '',
          active: true,
        });
      }
      this.initialFormStates = {
        manual: JSON.stringify(this.form.getRawValue()),
        url: JSON.stringify(this.urlForm.getRawValue()),
      };
    });
  }

  onSubmit(): void {
    if (this.isLoading()) return;
    if (this.isUrlMode()) {
      this.urlForm.markAllAsTouched();
      if (this.urlForm.invalid) return;
      this.clone.emit(this.urlForm.controls.sheetUrl.value.trim());
      return;
    }
    if (this.form.invalid) return;

    const formValue = this.form.getRawValue();
    const mainSubject = formValue.themaMainSubject!.trim().toUpperCase();
    const additionalSubjects = (formValue.themaAdditionalSubjects ?? [])
      .map((code) => code.toUpperCase())
      .slice(0, 2);
    const qualifiers = (formValue.themaQualifiers ?? []).map((code) => code.toUpperCase());
    if (
      this.themaService.state() !== 'ready' ||
      !this.themaService.isValidSubject(mainSubject) ||
      additionalSubjects.some((code) => !this.themaService.isValidSubject(code)) ||
      qualifiers.some((code) => !this.themaService.isValidQualifier(code))
    ) {
      this.form.controls.themaMainSubject.setErrors({ invalidThema: true });
      this.form.controls.themaMainSubject.markAsTouched();
      return;
    }
    const existing = this.editItem();
    const nextId = String(formValue.id ?? '').trim();

    // 3. Construct payload aligning perfectly with the updated Omit contract
    const payload: Omit<BookRecord, 'updatedAt' | 'syncStatus'> = {
      id: nextId || (existing ? existing.id : 'cat-' + Date.now().toString(36)),
      isbn: formValue.isbn?.trim() ?? '',
      name: formValue.name!,
      subtitle: formValue.subtitle?.trim() || '',
      thema: {
        version: THEMA_VERSION,
        mainSubject,
        additionalSubjects,
        qualifiers,
      },
      author: formValue.author!,
      publisher: formValue.publisher?.trim() || '',
      language: formValue.language!.trim(),
      language2: formValue.language2?.trim() || '',
      year: formValue.year == null ? undefined : Number(formValue.year),
      country: formValue.country?.trim() || '',
      description: formValue.description || '',
      rawCategories: this.rawCategories,
      workKey: formValue.workKey?.trim() || '',
      coverUrl: formValue.coverUrl?.trim() || '',
      source: formValue.source || '',
      active: !!formValue.active,
      row: existing ? existing.row : 0,
      page: formValue.page ?? 0,
      pages: formValue.pages ?? 0,
      count: existing?.count ?? 0,
    };

    this.save.emit({
      item: payload,
      isEdit: !!existing,
    });
  }

  async lookupFromIsbn(): Promise<void> {
    const isbn = parseIsbn(this.form.controls.isbn.value);
    if (!isbn || isbn.value === this.lastAutoLookupIsbn) return;
    this.lastAutoLookupIsbn = isbn.value;
    await this.lookupBook(false);
  }

  async lookupBook(overwrite: boolean): Promise<void> {
    const parsed = parseIsbn(this.form.controls.isbn.value);
    if (!parsed) {
      this.lookupState.set('empty');
      return;
    }

    if (
      overwrite &&
      !window.confirm(this.transloco.translate('BOOK.MODAL.LOOKUP_OVERWRITE_CONFIRM'))
    )
      return;
    this.lookupState.set('loading');
    const result = await this.lookupCache.lookup(parsed.value);
    if (!result) {
      this.lookupState.set('empty');
      return;
    }
    this.form.controls.isbn.setValue(parsed.value);
    this.applyLookup(result, overwrite);
    this.lookupResult.set(result);
    this.rawCategories = result.rawCategories;
    await this.scoreThema();
    this.lookupState.set(
      result.sources.openLibrary || result.sources.googleBooks ? 'success' : 'empty',
    );
  }

  async scoreThema(): Promise<void> {
    const value = this.form.getRawValue();
    const text = [value.name, value.subtitle, value.description].filter(Boolean).join(' ');
    this.suggestions.set(await this.themaSuggestions.suggest(text, this.rawCategories));
  }

  selectPrimary(code: string): void {
    this.form.controls.themaMainSubject.setValue(code);
    this.form.controls.themaMainSubject.markAsDirty();
    this.form.controls.themaAdditionalSubjects.setValue(
      (this.form.controls.themaAdditionalSubjects.value ?? []).filter(
        (existing) => existing !== code,
      ),
    );
  }

  selectSecondary(code: string): void {
    const existing = this.form.controls.themaAdditionalSubjects.value ?? [];
    if (code === this.form.controls.themaMainSubject.value || existing.includes(code)) return;
    if (existing.length >= 2) return;
    this.form.controls.themaAdditionalSubjects.setValue([...existing, code]);
    this.form.controls.themaAdditionalSubjects.markAsDirty();
  }

  setRegistrationMode(mode: 'manual' | 'url'): void {
    if (!this.isLoading() && !this.editItem()) this.registrationMode.set(mode);
  }

  onBackdropClick(event: MouseEvent): void {
    if (this.isLoading()) return;
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.requestClose();
    }
  }

  requestClose(): void {
    if (this.isLoading()) return;
    if (
      (this.initialFormStates.manual !== JSON.stringify(this.form.getRawValue()) ||
        this.initialFormStates.url !== JSON.stringify(this.urlForm.getRawValue())) &&
      !window.confirm(this.transloco.translate('DOMAINS.FORM.UNSAVED_CHANGES'))
    )
      return;
    this.close.emit();
  }

  private applyLookup(result: BookLookupResult, overwrite: boolean): void {
    this.fillControl(this.form.controls.name, result.title, overwrite);
    this.fillControl(this.form.controls.subtitle, result.subtitle, overwrite);
    this.fillControl(this.form.controls.author, result.authors, overwrite);
    this.fillControl(this.form.controls.publisher, result.publisher, overwrite);
    this.fillControl(this.form.controls.year, result.publishedYear, overwrite);
    this.fillControl(this.form.controls.pages, result.pageCount, overwrite);
    this.fillControl(this.form.controls.language, result.language, overwrite);
    this.fillControl(this.form.controls.description, result.description, overwrite);
    this.fillControl(this.form.controls.workKey, result.workKey, overwrite);
    this.fillControl(this.form.controls.coverUrl, result.coverUrl, overwrite);
  }

  private fillControl(control: AbstractControl, value: unknown, overwrite: boolean): void {
    if (value == null || value === '') return;
    const empty = control.value == null || control.value === '' || control.value === 0;
    if (!overwrite && (!empty || control.dirty)) return;
    control.setValue(value, { emitEvent: false });
  }
}
