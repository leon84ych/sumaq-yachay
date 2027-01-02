import {
  Component,
  ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { parseIsbn } from '../../../../shared/book-lookup/isbn';
import { CountrySelectorComponent } from '../../../../shared/country/country-selector.component';
import { LanguageSelectorComponent } from '../../../../shared/language/language-selector.component';
import { ThemaSelectorComponent } from '../../../../shared/thema/thema-selector.component';
import { ThemaService } from '../../../../shared/thema/thema.service';
import { THEMA_VERSION } from '../../../catalog/book/models/book-item.model';
import {
  MasterBook,
  MasterBookCreate,
  MasterBookFieldError,
  MasterBookFields,
  MasterBookPatch,
} from '../master-catalog.models';

export type MasterBookSave =
  { kind: 'create'; book: MasterBookCreate } | { kind: 'edit'; id: string; patch: MasterBookPatch };

function requiredText(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim() ? null : { required: true };
}

function integer(control: AbstractControl): ValidationErrors | null {
  return control.value == null || Number.isInteger(control.value) ? null : { integer: true };
}

function coverUrl(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value.trim() : '';
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? null : { url: true };
  } catch {
    return { url: true };
  }
}

function categoryLines(value: string): string[] {
  return value
    .split('\n')
    .map((category) => category.trim())
    .filter(Boolean);
}

function categories(control: AbstractControl): ValidationErrors | null {
  const lines = categoryLines(control.value ?? '');
  return lines.length <= 100 && lines.every((line) => line.length <= 255)
    ? null
    : { categories: true };
}

const MAX_THEMA_CODES = 20;

@Component({
  selector: 'app-master-book-edit',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    CountrySelectorComponent,
    LanguageSelectorComponent,
    ThemaSelectorComponent,
  ],
  templateUrl: './master-book-edit.component.html',
  styleUrl: '../backend-features.css',
})
export class MasterBookEditComponent {
  readonly book = input.required<MasterBook | null>();
  readonly saving = input.required<boolean>();
  readonly error = input.required<string>();
  readonly fieldErrors = input.required<MasterBookFieldError[]>();
  readonly save = output<MasterBookSave>();
  readonly cancel = output<void>();
  readonly openExisting = output<string>();
  readonly themaService = inject(ThemaService);
  readonly themaError = signal(false);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private initialFields: MasterBookFields | null = null;

  readonly form = new FormGroup({
    isbn: new FormControl('', {
      nonNullable: true,
      validators: [requiredText, (control) => (parseIsbn(control.value) ? null : { isbn: true })],
    }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [requiredText, Validators.maxLength(255)],
    }),
    subtitle: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
    author: new FormControl('', {
      nonNullable: true,
      validators: [requiredText, Validators.maxLength(500)],
    }),
    publisher: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(255)] }),
    language: new FormControl('', {
      nonNullable: true,
      validators: [requiredText, Validators.maxLength(100)],
    }),
    language2: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(10000)],
    }),
    year: new FormControl<number | null>(null, [integer, Validators.min(1), Validators.max(9999)]),
    firstPublishedYear: new FormControl<number | null>(null, [
      integer,
      Validators.min(1),
      Validators.max(9999),
    ]),
    country: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/^$|^[A-Z]{3}$/)],
    }),
    pages: new FormControl<number | null>(null, [integer, Validators.min(0)]),
    mainSubject: new FormControl('', { nonNullable: true }),
    additionalSubjects: new FormControl<string[]>([], { nonNullable: true }),
    qualifiers: new FormControl<string[]>([], { nonNullable: true }),
    rawCategories: new FormControl('', { nonNullable: true, validators: [categories] }),
    workKey: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(255)] }),
    coverUrl: new FormControl('', {
      nonNullable: true,
      validators: [coverUrl, Validators.maxLength(2048)],
    }),
  });

  constructor() {
    effect(() => this.heading()?.nativeElement.focus());
    effect(() => {
      const book = this.book();
      this.form.reset(
        {
          isbn: book?.isbn ?? '',
          name: book?.name ?? '',
          subtitle: book?.subtitle ?? '',
          author: book?.author ?? '',
          publisher: book?.publisher ?? '',
          language: book?.language ?? '',
          language2: book?.language2 ?? '',
          description: book?.description ?? '',
          year: book?.year ?? null,
          firstPublishedYear: book?.firstPublishedYear ?? null,
          country: book?.country ?? '',
          pages: book?.pages ?? null,
          mainSubject: book?.thema?.mainSubject ?? '',
          additionalSubjects: book?.thema?.additionalSubjects ?? [],
          qualifiers: book?.thema?.qualifiers ?? [],
          rawCategories: book?.rawCategories?.join('\n') ?? '',
          workKey: book?.workKey ?? '',
          coverUrl: book?.coverUrl ?? '',
        },
        { emitEvent: false },
      );
      this.initialFields = this.fields();
      this.themaError.set(false);
    });
  }

  /** Backend message for a field, including nested keys such as `thema.mainSubject`. */
  serverError(key: string): string {
    const path = ['mainSubject', 'additionalSubjects', 'qualifiers'].includes(key)
      ? `thema.${key}`
      : key;
    return this.fieldErrors()
      .filter(
        ({ field }) =>
          field === path ||
          field.startsWith(`${path}[`) ||
          (key === 'mainSubject' && field === 'thema'),
      )
      .map(({ message }) => message)
      .join(' ');
  }

  invalid(key: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[key];
    return (
      (control.touched && control.invalid) ||
      !!this.serverError(key) ||
      (key === 'isbn' && this.duplicate())
    );
  }

  duplicate(): boolean {
    return this.error() === 'MASTER.DUPLICATE_ISBN';
  }

  openDuplicate(): void {
    const isbn = parseIsbn(this.form.controls.isbn.value);
    if (isbn) this.openExisting.emit(isbn.value);
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const fields = this.fields();
    const initial = this.initialFields;
    const themaChanged = JSON.stringify(fields.thema) !== JSON.stringify(initial?.thema);
    const { mainSubject, additionalSubjects, qualifiers } = fields.thema;
    const hasThema = !!(mainSubject || additionalSubjects.length || qualifiers.length);
    if (hasThema && (!this.book() || themaChanged)) {
      if (
        this.themaService.state() !== 'ready' ||
        (mainSubject && !this.themaService.isValidSubject(mainSubject)) ||
        additionalSubjects.length > MAX_THEMA_CODES ||
        qualifiers.length > MAX_THEMA_CODES ||
        additionalSubjects.some((code) => !this.themaService.isValidSubject(code)) ||
        qualifiers.some((code) => !this.themaService.isValidQualifier(code))
      ) {
        this.themaError.set(true);
        return;
      }
    }
    this.themaError.set(false);
    const book = this.book();
    if (!book) {
      const isbn = parseIsbn(this.form.controls.isbn.value);
      if (!isbn) {
        this.form.controls.isbn.setErrors({ isbn: true });
        return;
      }
      // Empty optional values are omitted when creating.
      const filled = Object.fromEntries(
        Object.entries(fields).filter(
          ([key, value]) => value !== null && (key !== 'thema' || hasThema),
        ),
      ) as Omit<MasterBookCreate, 'isbn'>;
      this.save.emit({ kind: 'create', book: { isbn: isbn.value, ...filled } });
      return;
    }
    const patch: MasterBookPatch = {};
    for (const key of Object.keys(fields) as (keyof MasterBookFields)[]) {
      if (JSON.stringify(fields[key]) !== JSON.stringify(initial?.[key])) {
        Object.assign(patch, { [key]: fields[key] });
      }
    }
    this.save.emit({ kind: 'edit', id: book.id, patch });
  }

  private fields(): MasterBookFields {
    const value = this.form.getRawValue();
    const optional = (text: string) => text.trim() || null;
    return {
      name: value.name.trim(),
      subtitle: optional(value.subtitle),
      author: value.author.trim(),
      publisher: optional(value.publisher),
      language: value.language.trim(),
      language2: optional(value.language2),
      year: value.year,
      firstPublishedYear: value.firstPublishedYear,
      country: optional(value.country),
      description: optional(value.description),
      pages: value.pages ?? 0,
      thema: {
        version: THEMA_VERSION,
        mainSubject: value.mainSubject,
        additionalSubjects: value.additionalSubjects,
        qualifiers: value.qualifiers,
      },
      rawCategories: categoryLines(value.rawCategories),
      workKey: optional(value.workKey),
      coverUrl: optional(value.coverUrl),
    };
  }
}
