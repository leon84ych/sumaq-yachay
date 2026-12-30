import {
  Component,
  ElementRef,
  Injector,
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
import { backendFieldErrors } from '../../../core/infrastructure/be-api/be-feature-error';
import {
  ProfileResponse,
  ProfileVisibility,
} from '../../../core/infrastructure/be-api/be-profile-api.service';
import { CountrySelectorComponent } from '../../../shared/country/country-selector.component';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import colombianCities from '../../profile/model/ColCities.json';
import { calculateAge } from '../../profile/model/profile-date';
import { adminErrorKey, isStatus } from '../admin-error';
import {
  AdminProfile,
  AdminProfileItemPage,
  AdminProfileWrite,
  AdminProfilesApiService,
} from '../admin-profiles-api.service';

function birthDateValidator(control: AbstractControl<string>): ValidationErrors | null {
  if (!control.value) return null;
  const todayUtc = new Date().toISOString().slice(0, 10);
  return calculateAge(control.value, new Date(`${todayUtc}T12:00:00`)) === null
    ? { birthDate: true }
    : null;
}

@Component({
  selector: 'app-admin-profile-form',
  imports: [ReactiveFormsModule, TranslocoPipe, CountrySelectorComponent, PaginationComponent],
  templateUrl: './admin-profile-form.component.html',
  styleUrl: '../../master-catalog/backend-features.css',
})
export class AdminProfileFormComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminProfilesApiService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private accountsVersion = 0;
  private targetVersion = 0;
  private destroyed = false;

  /** Account to edit; null lets the admin pick the account that gets a new profile. */
  readonly userId = input<string | null>(null);
  readonly saved = output<{ userId: string; created: boolean }>();
  readonly cancelled = output<void>();

  readonly accounts = signal<AdminProfileItemPage | null>(null);
  readonly accountPageSize = signal(50);
  readonly account = signal<AdminProfile | null>(null);
  readonly profile = signal<ProfileResponse | null>(null);
  readonly ready = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly fieldErrors = signal<{ field: string; message: string }[]>([]);
  readonly colombianCities = colombianCities;

  readonly profileForm = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^[A-Za-z0-9_.]{3,30}$/)] }),
    bio: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(240)] }),
    instagram: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^@?[A-Za-z0-9_.]{1,30}$/)] }),
    facebook: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^@?[A-Za-z0-9.]{1,50}$/)] }),
    x: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^@?[A-Za-z0-9_]{1,15}$/)] }),
    threads: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^@?[A-Za-z0-9_.]{1,30}$/)] }),
    countryCode: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^[A-Z]{3}$/)] }),
    city: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(255), (control) => this.cityValidator(control)],
    }),
    profession: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(255)] }),
    birthDate: new FormControl('', { nonNullable: true, validators: [birthDateValidator] }),
    showAge: new FormControl(false, { nonNullable: true }),
    visibility: new FormControl<ProfileVisibility>('PRIVATE', { nonNullable: true }),
  });

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
  }

  ngOnInit(): void {
    const userId = this.userId();
    if (userId) void this.loadTarget(userId);
    else void this.loadAccounts(1);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  async loadAccounts(page: number): Promise<void> {
    const version = ++this.accountsVersion;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.api.list(page, this.accountPageSize());
      if (version === this.accountsVersion) this.accounts.set(result);
    } catch (error) {
      if (version === this.accountsVersion) this.error.set(adminErrorKey(error));
    } finally {
      if (version === this.accountsVersion) this.loading.set(false);
    }
  }

  setAccountPageSize(size: number): void {
    this.accountPageSize.set(size);
    void this.loadAccounts(1);
  }

  selectAccount(event: Event): void {
    const userId = (event.target as HTMLSelectElement).value;
    if (userId) {
      void this.loadTarget(userId);
      return;
    }
    this.targetVersion++;
    this.account.set(null);
    this.profile.set(null);
    this.ready.set(false);
    this.loading.set(false);
  }

  async loadTarget(userId: string): Promise<void> {
    const version = ++this.targetVersion;
    this.loading.set(true);
    this.ready.set(false);
    this.error.set('');
    this.fieldErrors.set([]);
    this.account.set(null);
    this.profile.set(null);
    try {
      const account = await this.api.get(userId);
      if (version !== this.targetVersion) return;
      this.account.set(account);
      let profile: ProfileResponse | null = null;
      try {
        profile = await this.api.getProfile(userId);
      } catch (error) {
        if (!isStatus(error, 404)) throw error;
      }
      if (version !== this.targetVersion) return;
      this.profile.set(profile);
      // With the picker, typed values are kept while switching between accounts.
      if (this.userId()) this.fill(profile);
      this.profileForm.controls.city.updateValueAndValidity();
      this.ready.set(true);
    } catch (error) {
      if (version === this.targetVersion) {
        this.account.set(null);
        this.error.set(adminErrorKey(error));
      }
    } finally {
      if (version === this.targetVersion) this.loading.set(false);
    }
  }

  /** The account picker only creates; an existing profile must be updated from its row. */
  blocked(): boolean {
    return !this.userId() && !!this.profile();
  }

  invalid(name: keyof typeof this.profileForm.controls): boolean {
    const control = this.profileForm.controls[name];
    return control.invalid && control.touched;
  }

  changeCountry(country: string): void {
    const { countryCode, city } = this.profileForm.controls;
    if (country !== countryCode.value) {
      countryCode.setValue(country);
      countryCode.markAsTouched();
      city.setValue('');
    }
  }

  async save(): Promise<void> {
    const account = this.account();
    if (!account || !this.ready() || this.blocked() || this.saving()) return;
    this.profileForm.markAllAsTouched();
    if (this.profileForm.invalid) {
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        { injector: this.injector },
      );
      return;
    }
    const updating = !!this.profile();
    this.saving.set(true);
    this.error.set('');
    this.fieldErrors.set([]);
    try {
      const payload = this.payload(updating);
      await (updating
        ? this.api.updateProfile(account.id, payload)
        : this.api.createProfile(account.id, payload));
      if (!this.destroyed) this.saved.emit({ userId: account.id, created: !updating });
    } catch (error) {
      if (isStatus(error, 401, 403)) {
        this.profileForm.reset();
        this.account.set(null);
        this.accounts.set(null);
        this.ready.set(false);
      }
      this.fieldErrors.set(backendFieldErrors(error));
      this.error.set(adminErrorKey(error));
    } finally {
      this.saving.set(false);
    }
  }

  private payload(updating: boolean): AdminProfileWrite {
    const value = this.profileForm.getRawValue();
    const social = (text: string) => text.trim().replace(/^@/, '') || null;
    const username = value.username.trim();
    return {
      ...(updating
        ? { username: username || null }
        : username ? { username: username.toLowerCase() } : {}),
      bio: value.bio,
      instagramUsername: social(value.instagram),
      facebookUsername: social(value.facebook),
      xUsername: social(value.x),
      threadsUsername: social(value.threads),
      countryCode: value.countryCode.trim() || null,
      city: value.city.trim(),
      profession: value.profession.trim() || null,
      birthDate: value.birthDate || null,
      showAge: value.showAge,
      visibility: value.visibility,
    };
  }

  private fill(profile: ProfileResponse | null): void {
    const social = profile?.socialAccounts ?? {};
    this.profileForm.reset({
      username: profile?.username ?? '',
      bio: profile?.bio ?? '',
      instagram: social.instagram ?? '',
      facebook: social.facebook ?? '',
      x: social.x ?? '',
      threads: social.threads ?? '',
      countryCode: profile?.countryCode ?? '',
      city: profile?.city ?? '',
      profession: profile?.profession ?? '',
      birthDate: profile?.birthDate ?? '',
      showAge: profile?.showAge ?? false,
      visibility: profile?.visibility ?? 'PRIVATE',
    });
  }

  // Same rule as the user's own profile: only listed Colombian cities, or the saved one.
  private cityValidator(control: AbstractControl<string>): ValidationErrors | null {
    const city = control.value;
    if (!city) return null;
    const country = control.parent?.get('countryCode')?.value ?? '';
    const saved = this.profile();
    if (saved && city === saved.city && country === (saved.countryCode ?? '')) return null;
    return country === 'COL' && colombianCities.includes(city) ? null : { invalidCity: true };
  }
}
