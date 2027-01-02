import { Component, effect, inject, input, output, signal } from '@angular/core';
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
import { LanguageSelectorComponent } from '../../../../../shared/language/language-selector.component';
import { normalizeLanguageName } from '../../../../../shared/language/language.service';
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
  readonly lookupState = signal<'idle' | 'loading' | 'success' | 'empty'>('idle');
  readonly lookupResult = signal<BookLookupResult | null>(null);
  readonly suggestions = signal<ThemaSuggestion[]>([]);
  readonly aiPromptCopied = signal(false);
  readonly aiJson = signal('');
  readonly aiImportError = signal<string | null>(null);
  private lastAutoLookupIsbn = '';
  private rawCategories: string[] = [];
  private initialFormState = '';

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
  form = this.fb.group(
    {
      id: ['', [Validators.required, Validators.maxLength(100), this.uniqueCatalogIdValidator]],
      isbn: ['', Validators.maxLength(32)],
      name: ['', [Validators.required, Validators.maxLength(255)]],
      subtitle: [''],
      themaMainSubject: [''],
      themaAdditionalSubjects: [[] as string[], Validators.maxLength(20)],
      themaQualifiers: [[] as string[], Validators.maxLength(20)],
      author: ['', Validators.required],
      publisher: [''],
      language: ['', Validators.required],
      language2: [''],
      year: [null as number | null, [Validators.min(1), Validators.max(9999)]],
      firstPublishedYear: [null as number | null, [Validators.min(1), Validators.max(9999)]],
      country: ['', [Validators.pattern(/^[A-Z]{3}$/)]],
      page: [0],
      pages: [0],
      startDate: [''],
      endDate: [''],
      description: [''],
      workKey: [''],
      coverUrl: [''],
      source: [''],
      studying: [true],
    },
    {
      validators: (control) => {
        const start = String(control.get('startDate')?.value ?? '');
        const end = String(control.get('endDate')?.value ?? '');
        return start && end && end < start ? { readingDateRange: true } : null;
      },
    },
  );

  constructor() {
    effect(() => {
      const item = this.editItem();
      this.lookupState.set('idle');
      this.lookupResult.set(null);
      this.suggestions.set([]);
      this.aiPromptCopied.set(false);
      this.aiJson.set('');
      this.aiImportError.set(null);
      this.lastAutoLookupIsbn = '';
      this.rawCategories = item?.rawCategories ?? [];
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
          firstPublishedYear: item.firstPublishedYear ?? null,
          country: item.country ?? '',
          page: item.page ?? 0,
          pages: item.pages ?? 0,
          startDate: item.startDate ?? '',
          endDate: item.endDate ?? '',
          description: item.description || '',
          workKey: item.workKey ?? '',
          coverUrl: item.coverUrl ?? '',
          source: item.source || '',
          studying: item.studying,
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
          firstPublishedYear: null,
          country: '',
          page: 0,
          pages: 0,
          startDate: '',
          endDate: '',
          description: '',
          workKey: '',
          coverUrl: '',
          source: '',
          studying: true,
        });
      }
      this.initialFormState = JSON.stringify(this.form.getRawValue());
    });
  }

  onSubmit(): void {
    if (this.isLoading()) return;
    if (this.form.invalid) return;

    const formValue = this.form.getRawValue();
    const mainSubject = formValue.themaMainSubject!.trim().toUpperCase();
    const additionalSubjects = (formValue.themaAdditionalSubjects ?? []).map((code) =>
      code.toUpperCase(),
    );
    const qualifiers = (formValue.themaQualifiers ?? []).map((code) => code.toUpperCase());
    if (
      ((mainSubject || additionalSubjects.length || qualifiers.length) &&
        this.themaService.state() !== 'ready') ||
      (mainSubject && !this.themaService.isValidSubject(mainSubject)) ||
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
      externalId: existing?.externalId,
      version: existing?.version,
      score: existing?.score,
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
      language: normalizeLanguageName(formValue.language),
      language2: normalizeLanguageName(formValue.language2),
      year: formValue.year == null ? undefined : Number(formValue.year),
      firstPublishedYear:
        formValue.firstPublishedYear == null ? undefined : Number(formValue.firstPublishedYear),
      country: formValue.country?.trim() || '',
      description: formValue.description || '',
      rawCategories: this.rawCategories,
      workKey: formValue.workKey?.trim() || '',
      coverUrl: formValue.coverUrl?.trim() || '',
      source: formValue.source || '',
      studying: !!formValue.studying,
      row: existing ? existing.row : 0,
      page: formValue.page ?? 0,
      pages: formValue.pages ?? 0,
      startDate: formValue.startDate?.trim() || undefined,
      endDate: formValue.endDate?.trim() || undefined,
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

  hasValidIsbnForAiFallback(): boolean {
    return !!parseIsbn(this.form.controls.isbn.value);
  }

  aiLookupPrompt(): string {
    const isbn = parseIsbn(this.form.controls.isbn.value)?.value ?? '';
    return [
      'Research the book identified by ISBN below and return exactly one valid JSON object.',
      'Your entire response must be only one JSON object: the verified book object described below, or exactly {"error":"not found"} when the book cannot be verified.',
      'Never return web-search summaries, source descriptions, introductions, apologies, prose, citations, or language. Any response containing non-JSON text is invalid.',
      'Do not include Markdown, comments, explanations, citations, or code fences.',
      'Use only verified bibliographic information. Omit every field whose value is unknown or empty; do not include empty strings, null values, empty arrays, bare commas, or placeholders such as "subtitle":,. A field that is present must contain a meaningful verified value.',
      'The response must parse as strict JSON. All property names and string values must use double quotes; do not use JavaScript object syntax, trailing commas, undefined, NaN, or single quotes.',
      'The country must be an ISO 3166-1 alpha-3 code. Use a valid integer for year, firstPublishedYear, and pages. Distinguish the ISBN edition publication year from the original first publication year of the work when that information is verifiable.',
      'The id is the permanent Google Drive folder name for this book. Generate it as camelCase from name, normalized to ASCII characters only: remove accents, ñ, punctuation, spaces, and non-English letters. The id must match ^[a-z][a-zA-Z0-9]*$. The application will report a collision so the user can choose another ID.',
      'For Thema, use valid Thema 1.7 codes only: at most one mainSubject, at most two additionalSubjects, and any valid qualifiers.',
      'Do not include reading progress, dates, studying status, or personal information.',
      `ISBN: ${isbn}`,
      'Allowed fields and types: id string, isbn string, name string, subtitle string, author string, publisher string, language string, language2 string, year integer, firstPublishedYear integer, country string, description string, pages integer, source string, rawCategories string array, workKey string, coverUrl string, and thema object.',
      `The isbn field, when included, must be "${isbn}". The thema object must contain version "1.7"; include mainSubject, additionalSubjects, and qualifiers only when each contains a verified value.`,
    ].join('\n\n');
  }

  async copyAiLookupPrompt(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.aiLookupPrompt());
      this.aiPromptCopied.set(true);
      this.aiImportError.set(null);
    } catch {
      this.aiImportError.set('BOOK.MODAL.AI_PROMPT_COPY_ERROR');
    }
  }

  async applyAiLookupJson(): Promise<void> {
    this.aiImportError.set(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(this.unwrapJson(this.aiJson()));
    } catch {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_INVALID');
      return;
    }
    if (this.isAiNotFoundResponse(parsed)) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_NOT_FOUND');
      return;
    }
    if (!this.applyAiBookData(parsed)) return;
    const result: BookLookupResult = {
      isbn: this.form.controls.isbn.value?.trim() ?? '',
      title: this.form.controls.name.value ?? '',
      subtitle: this.form.controls.subtitle.value ?? '',
      authors: this.form.controls.author.value ?? '',
      publisher: this.form.controls.publisher.value ?? '',
      publishedYear: this.form.controls.year.value ?? undefined,
      firstPublishedYear: this.form.controls.firstPublishedYear.value ?? undefined,
      pageCount: Number(this.form.controls.pages.value) || undefined,
      language: this.form.controls.language.value ?? '',
      description: this.form.controls.description.value ?? '',
      rawCategories: this.rawCategories,
      workKey: this.form.controls.workKey.value ?? '',
      coverUrl: this.form.controls.coverUrl.value ?? '',
      sources: { openLibrary: false, googleBooks: false },
    };
    this.lookupResult.set(result);
    await this.scoreThema();
    this.lookupState.set('success');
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
    if (existing.length >= 20) return;
    this.form.controls.themaAdditionalSubjects.setValue([...existing, code]);
    this.form.controls.themaAdditionalSubjects.markAsDirty();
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
      this.initialFormState !== JSON.stringify(this.form.getRawValue()) &&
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
    this.fillControl(this.form.controls.firstPublishedYear, result.firstPublishedYear, overwrite);
    this.fillControl(this.form.controls.pages, result.pageCount, overwrite);
    this.fillControl(this.form.controls.language, result.language, overwrite);
    this.fillControl(this.form.controls.description, result.description, overwrite);
    this.fillControl(this.form.controls.workKey, result.workKey, overwrite);
    this.fillControl(this.form.controls.coverUrl, result.coverUrl, overwrite);
  }

  private applyAiBookData(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_SHAPE_ERROR');
      return false;
    }
    const data = value as Record<string, unknown>;
    if (this.hasEmptyJsonValue(data)) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_EMPTY_FIELD_ERROR');
      return false;
    }
    const thema = data['thema'];
    if (!thema || typeof thema !== 'object' || Array.isArray(thema)) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_SHAPE_ERROR');
      return false;
    }
    const themaData = thema as Record<string, unknown>;
    const mainSubject = this.readString(themaData['mainSubject']).toUpperCase();
    const additionalSubjects = this.readStringArray(themaData['additionalSubjects']);
    const qualifiers = this.readStringArray(themaData['qualifiers']);
    if (
      themaData['version'] !== THEMA_VERSION ||
      additionalSubjects.length > 20 ||
      qualifiers.length > 20 ||
      (mainSubject && !this.themaService.isValidSubject(mainSubject)) ||
      additionalSubjects.some((code) => !this.themaService.isValidSubject(code)) ||
      qualifiers.some((code) => !this.themaService.isValidQualifier(code))
    ) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_THEMA_ERROR');
      return false;
    }
    const year = this.readOptionalInteger(data['year'], 1, 9999);
    const firstPublishedYear = this.readOptionalInteger(data['firstPublishedYear'], 1, 9999);
    const pages = this.readOptionalInteger(data['pages'], 0, Number.MAX_SAFE_INTEGER);
    const country = this.readString(data['country']).toUpperCase();
    if (
      (data['year'] !== undefined &&
        data['year'] !== null &&
        data['year'] !== '' &&
        year === undefined) ||
      (data['firstPublishedYear'] !== undefined &&
        data['firstPublishedYear'] !== null &&
        data['firstPublishedYear'] !== '' &&
        firstPublishedYear === undefined) ||
      (data['pages'] !== undefined &&
        data['pages'] !== null &&
        data['pages'] !== '' &&
        pages === undefined) ||
      (country && !/^[A-Z]{3}$/.test(country))
    ) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_VALUE_ERROR');
      return false;
    }

    const expectedIsbn = parseIsbn(this.form.controls.isbn.value)?.value;
    const importedIsbn = this.readString(data['isbn']);
    const importedId = this.readString(data['id']);
    if (!/^[a-z][a-zA-Z0-9]*$/.test(importedId)) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_ID_ERROR');
      return false;
    }
    if (
      this.existingIds().some(
        (id) => id.trim().toLocaleLowerCase() === importedId.toLocaleLowerCase(),
      )
    ) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_ID_DUPLICATE_ERROR');
      return false;
    }
    const values: Partial<ReturnType<typeof this.form.getRawValue>> = {
      id: importedId,
      isbn: importedIsbn || this.form.controls.isbn.value,
      name: this.readString(data['name']),
      subtitle: this.readString(data['subtitle']),
      author: this.readString(data['author']),
      publisher: this.readString(data['publisher']),
      language: normalizeLanguageName(this.readString(data['language'])),
      language2: normalizeLanguageName(this.readString(data['language2'])),
      year: year ?? null,
      firstPublishedYear: firstPublishedYear ?? null,
      country,
      description: this.readString(data['description']),
      pages: pages ?? 0,
      source: this.readString(data['source']),
      workKey: this.readString(data['workKey']),
      coverUrl: this.readString(data['coverUrl']),
      themaMainSubject: mainSubject,
      themaAdditionalSubjects: additionalSubjects,
      themaQualifiers: qualifiers,
    };
    if (expectedIsbn && importedIsbn && parseIsbn(importedIsbn)?.value !== expectedIsbn) {
      this.aiImportError.set('BOOK.MODAL.AI_JSON_ISBN_ERROR');
      return false;
    }
    this.form.patchValue(values);
    this.form.markAsDirty();
    this.rawCategories = this.readStringArray(data['rawCategories'], false);
    return true;
  }

  private unwrapJson(value: string): string {
    const trimmed = value.trim();
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }

  private isAiNotFoundResponse(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    return Object.keys(record).length === 1 && record['error'] === 'not found';
  }

  private hasEmptyJsonValue(value: unknown): boolean {
    if (value === null || value === undefined) return true;
    if (typeof value === 'string') return value.trim().length === 0;
    if (Array.isArray(value)) {
      return value.length === 0 || value.some((item) => this.hasEmptyJsonValue(item));
    }
    if (typeof value === 'object') {
      const values = Object.values(value as Record<string, unknown>);
      return values.length === 0 || values.some((item) => this.hasEmptyJsonValue(item));
    }
    return false;
  }

  private readString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
  }

  private readStringArray(value: unknown, uppercase = true): string[] {
    return Array.isArray(value)
      ? [
          ...new Set(
            value
              .filter((item): item is string => typeof item === 'string')
              .map((item) => {
                const normalized = item.trim();
                return uppercase ? normalized.toUpperCase() : normalized;
              })
              .filter(Boolean),
          ),
        ]
      : [];
  }

  private readOptionalInteger(
    value: unknown,
    minimum: number,
    maximum: number,
  ): number | undefined {
    if (value === '' || value === null || value === undefined) return undefined;
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : undefined;
  }

  private fillControl(control: AbstractControl, value: unknown, overwrite: boolean): void {
    if (value == null || value === '') return;
    const empty = control.value == null || control.value === '' || control.value === 0;
    if (!overwrite && (!empty || control.dirty)) return;
    control.setValue(value, { emitEvent: false });
  }
}
