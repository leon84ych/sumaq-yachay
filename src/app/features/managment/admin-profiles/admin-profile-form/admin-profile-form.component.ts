import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  afterNextRender,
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
import { backendFieldErrors } from '../../../../core/infrastructure/be-api/be-feature-error';
import { CountrySelectorComponent } from '../../../../shared/country/country-selector.component';
import { calculateAge } from '../../../profile/model/profile-date';
import { adminErrorKey, adminServerMessage } from '../admin-error';
import {
  AdminAccount,
  AdminAccountProfileUpdate,
  AdminProfilesApiService,
} from '../admin-profiles-api.service';

function birthDateValidator(control: AbstractControl<string>): ValidationErrors | null {
  if (!control.value) return null;
  const todayUtc = new Date().toISOString().slice(0, 10);
  return control.value <= todayUtc &&
    calculateAge(control.value, new Date(`${todayUtc}T12:00:00`)) !== null
    ? null
    : { birthDate: true };
}

@Component({
  selector: 'app-admin-profile-form',
  imports: [ReactiveFormsModule, TranslocoPipe, CountrySelectorComponent],
  templateUrl: './admin-profile-form.component.html',
  styleUrl: '../../master-catalog/backend-features.css',
})
export class AdminProfileFormComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminProfilesApiService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private requestVersion = 0;
  private destroyed = false;

  readonly accountId = input.required<string>();
  readonly saved = output<string>();
  readonly cancelled = output<void>();

  readonly account = signal<AdminAccount | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly serverMessage = signal('');
  readonly fieldErrors = signal<{ field: string; message: string }[]>([]);
  readonly maxBirthDate = new Date().toISOString().slice(0, 10);

  readonly profileForm = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/^$|^[A-Za-z0-9_.]{3,30}$/)],
    }),
    bio: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(240)] }),
    countryCode: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/^$|^[A-Za-z]{3}$/)],
    }),
    city: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(255)] }),
    profession: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(255)],
    }),
    birthDate: new FormControl('', { nonNullable: true, validators: [birthDateValidator] }),
    showAge: new FormControl(false, { nonNullable: true }),
    visibility: new FormControl<'PUBLIC' | 'PRIVATE' | 'READING_CLUBS_ONLY'>('PRIVATE', {
      nonNullable: true,
    }),
  });

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
  }

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.requestVersion++;
  }

  async load(): Promise<void> {
    const version = ++this.requestVersion;
    this.loading.set(true);
    this.error.set('');
    this.serverMessage.set('');
    this.fieldErrors.set([]);
    try {
      const account = await this.api.get(this.accountId());
      if (version !== this.requestVersion) return;
      this.account.set(account);
      this.profileForm.reset({
        username: account.username ?? '',
        bio: account.bio ?? '',
        countryCode: account.countryCode ?? '',
        city: account.city ?? '',
        profession: account.profession ?? '',
        birthDate: account.birthDate ?? '',
        showAge: account.showAge === true,
        visibility: account.visibility ?? 'PRIVATE',
      });
    } catch (error) {
      if (version === this.requestVersion) this.error.set(adminErrorKey(error));
    } finally {
      if (version === this.requestVersion) this.loading.set(false);
    }
  }

  invalid(name: keyof typeof this.profileForm.controls): boolean {
    const control = this.profileForm.controls[name];
    return control.invalid && control.touched;
  }

  serverFieldError(name: string): string {
    return this.fieldErrors().find((fieldError) => fieldError.field === name)?.message ?? '';
  }

  changeCountry(country: string): void {
    this.profileForm.controls.countryCode.setValue(country);
  }

  async save(): Promise<void> {
    const account = this.account();
    if (!account || this.loading() || this.saving()) return;
    this.profileForm.markAllAsTouched();
    if (this.profileForm.invalid) return;

    this.saving.set(true);
    this.error.set('');
    this.serverMessage.set('');
    this.fieldErrors.set([]);
    const value = this.profileForm.getRawValue();
    const username = value.username.trim().toLowerCase();
    const request: AdminAccountProfileUpdate = {
      ...(username ? { username } : {}),
      bio: value.bio,
      countryCode: value.countryCode.trim().toUpperCase() || null,
      city: value.city.trim(),
      profession: value.profession.trim() || null,
      birthDate: value.birthDate || null,
      showAge: value.showAge,
      visibility: value.visibility,
    };
    try {
      await this.api.updateProfile(account.id, request);
      if (!this.destroyed) this.saved.emit(account.id);
    } catch (error) {
      this.fieldErrors.set(backendFieldErrors(error));
      this.error.set(adminErrorKey(error));
      this.serverMessage.set(adminServerMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
