import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { BookRecord, getBookThema, normalizeBookIsbn } from '../../models/book-item.model';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { ConfigService } from '../../../../../core/services/config/config.service';
import { LanguageSelectorComponent } from '../../../../../shared/language/language-selector.component';
import { CountrySelectorComponent } from '../../../../../shared/country/country-selector.component';
import { ThemaSelectorComponent } from '../../../../../shared/thema/thema-selector.component';
import { ThemaService } from '../../../../../shared/thema/thema.service';
import { THEMA_STANDARD_URL, THEMA_VERSION } from '../../models/book-item.model';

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
  readonly themaStandardUrl = THEMA_STANDARD_URL;
  readonly themaVersion = THEMA_VERSION;

  readonly editItem = input<BookRecord | null>(null);
  readonly existingIds = input<string[]>([]);
  readonly isLoading = input(false);
  readonly error = input<string | null>(null);
  readonly registrationMode = signal<'manual' | 'url'>('manual');
  readonly isUrlMode = computed(() => !this.editItem() && this.registrationMode() === 'url');
  readonly clone = output<string>();

  readonly save = output<{
    item: Omit<BookRecord, 'updatedAt' | 'syncStatus'>;
    isEdit: boolean;
  }>();
  readonly close = output<void>();

  private readonly uniqueCatalogIdValidator = (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim().toLocaleLowerCase();
    if (!value || this.editItem()) return null;
    return this.existingIds().some(id => id.trim().toLocaleLowerCase() === value)
      ? { duplicateId: true }
      : null;
  };

  // 1. Updated FormControls to match the new schema properties
  form = this.fb.group({
    id: ['', [Validators.required, Validators.maxLength(100), this.uniqueCatalogIdValidator]],
    isbn: ['', Validators.maxLength(32)],
    name: ['', [Validators.required, Validators.maxLength(100)]],
    themaMainSubject: ['', Validators.required],
    themaAdditionalSubjects: [[] as string[]],
    themaQualifiers: [[] as string[]],
    author: ['', Validators.required],
    language: ['', Validators.required],
    language2: [''],
    year: [null as number | null, [Validators.min(1), Validators.max(9999)]],
    country: ['', [Validators.pattern(/^[A-Z]{3}$/)]],
    page: [0],
    pages: [0],
    description: [''],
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
          themaMainSubject: thema.mainSubject,
          themaAdditionalSubjects: thema.additionalSubjects,
          themaQualifiers: thema.qualifiers,
          author: item.author,
          language: item.language,
          language2: item.language2 ?? '',
          year: item.year ?? null,
          country: item.country ?? '',
          page: item.page ?? 0,
          pages: item.pages ?? 0,
          description: item.description || '',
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
          themaMainSubject: '',
          themaAdditionalSubjects: [],
          themaQualifiers: [],
          author: '',
          language: '',
          language2: '',
          year: null,
          country: '',
          page: 0,
          pages: 0,
          description: '',
          source: '',
          active: true,
        });
      }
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
    const additionalSubjects = (formValue.themaAdditionalSubjects ?? []).map(code => code.toUpperCase());
    const qualifiers = (formValue.themaQualifiers ?? []).map(code => code.toUpperCase());
    if (
      this.themaService.state() !== 'ready' ||
      !this.themaService.isValidSubject(mainSubject) ||
      additionalSubjects.some(code => !this.themaService.isValidSubject(code)) ||
      qualifiers.some(code => !this.themaService.isValidQualifier(code))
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
      thema: {
        version: THEMA_VERSION,
        mainSubject,
        additionalSubjects,
        qualifiers,
      },
      author: formValue.author!,
      language: formValue.language!.trim(),
      language2: formValue.language2?.trim() || '',
      year: formValue.year == null ? undefined : Number(formValue.year),
      country: formValue.country?.trim() || '',
      description: formValue.description || '',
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

  setRegistrationMode(mode: 'manual' | 'url'): void {
    if (!this.isLoading() && !this.editItem()) this.registrationMode.set(mode);
  }

  onBackdropClick(event: MouseEvent): void {
    if (this.isLoading()) return;
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.close.emit();
    }
  }
}
