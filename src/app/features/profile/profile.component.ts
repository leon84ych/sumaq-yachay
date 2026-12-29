import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Subject, Subscription, debounceTime, distinctUntilChanged, map, switchMap } from 'rxjs';
import { GlobalMessageService } from '../../core/services/global-message.service';
import {
  ImageCrop,
  ImageProcessingError,
  ImageProcessingService,
} from '../../shared/image/image-processing.service';
import {
  BeProfileApiService,
  ProfileResponse,
  ProfileUpdateRequest,
  ProfileVisibility,
} from '../../core/infrastructure/be-api/be-profile-api.service';
import { AvailabilityState, BIO_MAX_LENGTH, PROFESSION_MAX_LENGTH, ProfileForm } from './model/profile-form.model';
import colombianCities from './model/ColCities.json';
import { calculateAge } from './model/profile-date';
import { ProfileFormComponent } from './components/profile-form/profile-form.component';
import {
  ProfileSocialLink,
  ProfileViewComponent,
} from './components/profile-view/profile-view.component';

@Component({
  selector: 'app-profile',
  imports: [TranslocoPipe, RouterLink, ProfileFormComponent, ProfileViewComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css',
})
export class ProfileComponent implements OnDestroy {
  private readonly api = inject(BeProfileApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly messages = inject(GlobalMessageService);
  private readonly transloco = inject(TranslocoService);
  private readonly imageProcessor = inject(ImageProcessingService);

  readonly profile = signal<ProfileResponse | null>(null);
  readonly loading = signal(true);
  readonly unauthenticated = signal(false);
  readonly restricted = signal(false);
  readonly error = signal(false);
  readonly editing = signal(false);
  readonly saving = signal(false);
  readonly availability = signal<AvailabilityState>('idle');
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly saveError = signal('');
  readonly pictureError = signal('');
  readonly pictureLoading = signal(false);
  readonly pictureUrl = signal('');
  readonly previewUrl = signal('');
  readonly selectedImage = signal<HTMLImageElement | null>(null);
  readonly pictureCrop = signal<ImageCrop | null>(null);
  readonly isOwnProfile = signal(true);

  readonly form: ProfileForm = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(30),
        Validators.pattern(/^[A-Za-z0-9_.]+$/),
      ],
    }),
    bio: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(BIO_MAX_LENGTH)],
    }),
    profession: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(PROFESSION_MAX_LENGTH)],
    }),
    birthDate: new FormControl('', {
      nonNullable: true,
      validators: [(control) => control.value && calculateAge(control.value) === null
        ? { invalidBirthDate: true }
        : null],
    }),
    showAge: new FormControl(false, { nonNullable: true }),
    instagram: new FormControl('', { nonNullable: true, validators: [this.socialValidator] }),
    facebook: new FormControl('', { nonNullable: true, validators: [this.socialValidator] }),
    x: new FormControl('', { nonNullable: true, validators: [this.socialValidator] }),
    threads: new FormControl('', { nonNullable: true, validators: [this.socialValidator] }),
    countryCode: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/^$|^[A-Z]{3}$/)],
    }),
    city: new FormControl('', {
      nonNullable: true,
      validators: [(control) => this.validateCity(control)],
    }),
    visibility: new FormControl<ProfileVisibility>('PUBLIC', { nonNullable: true }),
  });

  readonly socialLinks = computed(() => {
    const profile = this.profile();
    if (!profile) return [];
    const accounts = profile.socialAccounts;
    return [
      this.socialLink('Facebook', 'facebook', accounts?.facebook),
      this.socialLink('Instagram', 'instagram', accounts?.instagram),
      this.socialLink('Threads', 'threads', accounts?.threads),
      this.socialLink('X', 'x', accounts?.x),
    ].filter((link): link is ProfileSocialLink => link !== null);
  });

  readonly location = computed(() => {
    const profile = this.profile();
    if (!profile) return '';
    return [profile.city?.trim(), profile.countryCode?.trim().toUpperCase()]
      .filter(Boolean)
      .join(', ');
  });

  readonly displayUsername = computed(() => {
    const username = this.profile()?.username;
    return typeof username === 'string' ? username.trim().toLowerCase() : '';
  });

  private readonly availabilityInput = new Subject<string>();
  private readonly availabilitySubscription: Subscription;
  private readonly routeSubscription: Subscription;
  private lastSaved: ProfileResponse | null = null;
  private loadVersion = 0;
  private selectionVersion = 0;
  private previewObjectUrl = '';
  private pictureObjectUrl = '';

  constructor() {
    this.availabilitySubscription = this.availabilityInput.pipe(
      debounceTime(350),
      distinctUntilChanged(),
      switchMap((username) => this.api.usernameAvailability(username)),
    ).subscribe({
      next: (result) => {
        const current = this.form.controls.username.value;
        const normalizedCurrent = typeof current === 'string' ? current.toLowerCase() : '';
        const savedUsername =
          typeof this.lastSaved?.username === 'string'
            ? this.lastSaved.username.toLowerCase()
            : '';
        this.availability.set(
          result.available || savedUsername === normalizedCurrent
            ? 'available'
            : 'unavailable',
        );
      },
      error: () => this.availability.set('idle'),
    });

    this.form.controls.username.valueChanges.subscribe((value) => {
      const normalized = typeof value === 'string' ? value.toLowerCase() : '';
      if (value !== normalized) this.form.controls.username.setValue(normalized, { emitEvent: false });
      this.checkAvailability(normalized);
    });

    this.form.controls.countryCode.valueChanges.subscribe(() => {
      this.form.controls.city.updateValueAndValidity({ onlySelf: true });
    });

    this.routeSubscription = this.route.paramMap.pipe(
      map((params) => ({ userId: params.get('userId'), username: params.get('username') })),
      distinctUntilChanged((a, b) => a.userId === b.userId && a.username === b.username),
    ).subscribe(({ userId, username }) => void this.load(userId, username));
  }

  ngOnDestroy(): void {
    this.loadVersion++;
    this.availabilitySubscription.unsubscribe();
    this.routeSubscription.unsubscribe();
    this.clearPreview();
    this.revokePicture();
  }

  async load(
    userId: string | null = this.route.snapshot.paramMap.get('userId'),
    username: string | null = this.route.snapshot.paramMap.get('username'),
  ): Promise<void> {
    const version = ++this.loadVersion;
    this.loading.set(true);
    this.error.set(false);
    this.restricted.set(false);
    this.unauthenticated.set(false);
    this.isOwnProfile.set(!userId && !username);
    this.profile.set(null);
    this.lastSaved = null;
    this.editing.set(false);
    this.clearPreview();
    this.revokePicture();
    this.pictureUrl.set('');
    this.pictureLoading.set(false);

    try {
      const profile = username
        ? await this.api.getByUsername(username)
        : userId ? await this.api.getByUserId(userId) : await this.api.getMe();
      if (version !== this.loadVersion) return;
      this.profile.set(profile);
      this.lastSaved = profile;
      if (!userId && !username) this.initializeForm(profile);
      await this.loadPicture(profile, userId, version, username);
    } catch (error) {
      if (version === this.loadVersion) this.handleLoadError(error);
    } finally {
      if (version === this.loadVersion) this.loading.set(false);
    }
  }

  startEditing(): void {
    if (!this.isOwnProfile()) return;
    this.fieldErrors.set({});
    this.saveError.set('');
    this.editing.set(true);
  }

  async save(): Promise<void> {
    if (this.saving() || this.form.invalid || this.availability() === 'checking') return;
    this.saving.set(true);
    this.fieldErrors.set({});
    this.saveError.set('');
    const value = this.form.getRawValue();
    const request: ProfileUpdateRequest = {
      username:
        typeof value.username === 'string'
          ? value.username.trim().toLowerCase().replace(/^@/, '')
          : '',
      bio: value.bio,
      profession: value.profession,
      birthDate: value.birthDate || null,
      showAge: value.showAge,
      instagramUsername: this.normalizeSocial(value.instagram),
      facebookUsername: this.normalizeSocial(value.facebook),
      xUsername: this.normalizeSocial(value.x),
      threadsUsername: this.normalizeSocial(value.threads),
      countryCode: value.countryCode || null,
      city: value.city,
      visibility: value.visibility,
    };
    try {
      const profile = await this.api.updateMe(request);
      this.profile.set(profile);
      this.lastSaved = profile;
      this.initializeForm(profile);
      this.editing.set(false);
      await this.loadPicture(profile, null);
    } catch (error) {
      this.handleSaveError(error);
    } finally {
      this.saving.set(false);
    }
  }

  cancel(): void {
    if (this.lastSaved) this.initializeForm(this.lastSaved);
    this.fieldErrors.set({});
    this.saveError.set('');
    if (!this.pictureLoading()) this.clearPreview();
    this.editing.set(false);
  }

  async onPictureSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    this.clearPreview();
    const selection = this.selectionVersion;
    this.pictureLoading.set(true);
    this.pictureError.set('');
    try {
      const image = await this.imageProcessor.read(file);
      if (selection !== this.selectionVersion) return;
      const size = Math.min(image.naturalWidth, image.naturalHeight);
      this.previewObjectUrl = URL.createObjectURL(file);
      this.selectedImage.set(image);
      this.pictureCrop.set({
        x: Math.floor((image.naturalWidth - size) / 2),
        y: Math.floor((image.naturalHeight - size) / 2),
        width: size,
        height: size,
      });
      this.previewUrl.set(this.previewObjectUrl);
    } catch (error) {
      if (selection === this.selectionVersion) this.showImageProcessingError(error);
    } finally {
      if (selection === this.selectionVersion) this.pictureLoading.set(false);
    }
  }

  cancelPicture(): void {
    if (this.pictureLoading()) return;
    this.clearPreview();
  }

  async uploadPicture(): Promise<void> {
    const image = this.selectedImage();
    const crop = this.pictureCrop();
    if (!image || !crop || this.pictureLoading()) return;
    const selection = this.selectionVersion;
    this.pictureLoading.set(true);
    this.pictureError.set('');
    try {
      const file = await this.imageProcessor.process(image, crop, {
        width: 512,
        height: 512,
        maxBytes: 1_048_576,
        fileName: 'profile.webp',
      });
      if (selection !== this.selectionVersion) return;
      const profile = await this.api.uploadPicture(file);
      if (selection !== this.selectionVersion) return;
      this.profile.set(profile);
      this.lastSaved = profile;
      this.clearPreview();
      await this.loadPicture(profile, null);
    } catch (error) {
      if (error instanceof ImageProcessingError) {
        this.showImageProcessingError(error);
      } else {
        this.pictureError.set(this.errorMessage(error, 'PROFILE.PICTURE.UPLOAD_ERROR'));
      }
    } finally {
      this.pictureLoading.set(false);
    }
  }

  async removePicture(): Promise<void> {
    if (this.pictureLoading()) return;
    this.pictureLoading.set(true);
    this.pictureError.set('');
    try {
      await this.api.removePicture();
      const current = this.profile();
      if (current) {
        const updated = { ...current, profilePictureUrl: null };
        this.profile.set(updated);
        this.lastSaved = updated;
      }
      this.revokePicture();
      this.pictureUrl.set('');
      this.clearPreview();
    } catch (error) {
      this.pictureError.set(this.errorMessage(error, 'PROFILE.PICTURE.REMOVE_ERROR'));
    } finally {
      this.pictureLoading.set(false);
    }
  }

  private initializeForm(profile: ProfileResponse): void {
    const accounts = profile.socialAccounts;
    this.form.reset({
      username: profile.username?.toLowerCase() ?? '',
      bio: profile.bio ?? '',
      profession: profile.profession ?? '',
      birthDate: profile.birthDate ?? '',
      showAge: profile.showAge === true,
      instagram: this.socialAccountForEdit(accounts?.instagram),
      facebook: this.socialAccountForEdit(accounts?.facebook),
      x: this.socialAccountForEdit(accounts?.x),
      threads: this.socialAccountForEdit(accounts?.threads),
      countryCode: profile.countryCode?.toUpperCase() ?? '',
      city: profile.city ?? '',
      visibility: profile.visibility ?? 'PUBLIC',
    });
    this.availability.set('idle');
  }

  private checkAvailability(username: string): void {
    const reserved = ['admin', 'system', 'support', 'moderator'];
    if (
      username.length < 3 ||
      username.length > 30 ||
      !/^[a-z0-9_.]+$/.test(username) ||
      reserved.includes(username)
    ) {
      this.availability.set('invalid');
      return;
    }
    const savedUsername =
      typeof this.lastSaved?.username === 'string'
        ? this.lastSaved.username.toLowerCase()
        : '';
    if (savedUsername === username) {
      this.availability.set('available');
      return;
    }
    this.availability.set('checking');
    this.availabilityInput.next(username);
  }

  private normalizeSocial(value: string): string {
    return value.trim().replace(/^@/, '').replace(/^@+/, '').toLowerCase();
  }

  private validateCity(control: AbstractControl): ValidationErrors | null {
    const city = control.value;
    if (typeof city !== 'string') return { invalidCity: true };
    if (!city) return null;
    const country = control.parent?.get('countryCode')?.value;
    if (country === 'COL') {
      return colombianCities.includes(city) ? null : { invalidCity: true };
    }
    return country === (this.lastSaved?.countryCode?.toUpperCase() ?? '') &&
      city === this.lastSaved?.city
      ? null
      : { invalidCity: true };
  }

  private socialValidator(control: AbstractControl): ValidationErrors | null {
    const value = control.value.trim();
    if (!value) return null;
    return /^[A-Za-z0-9_.]{1,30}$/.test(value.replace(/^@/, ''))
      ? null
      : { invalidSocial: true };
  }

  private socialAccountForEdit(account: string | null | undefined): string {
    const value = account?.trim() ?? '';
    return /^@[A-Za-z0-9_.]{1,30}$/.test(value) ? value.slice(1) : value;
  }

  private socialLink(
    label: string,
    platform: ProfileSocialLink['platform'],
    account: string | null | undefined,
  ): ProfileSocialLink | null {
    const username = this.socialAccountForEdit(account);
    if (!/^[A-Za-z0-9_.]{1,30}$/.test(username)) return null;
    const urls: Record<ProfileSocialLink['platform'], string> = {
      instagram: `https://instagram.com/${encodeURIComponent(username)}`,
      facebook: `https://facebook.com/${encodeURIComponent(username)}`,
      x: `https://x.com/${encodeURIComponent(username)}`,
      threads: `https://threads.com/@${encodeURIComponent(username)}`,
    };
    return { platform, label, username, url: urls[platform] };
  }

  private async loadPicture(
    profile: ProfileResponse,
    userId: string | null,
    version = this.loadVersion,
    username: string | null = null,
  ): Promise<void> {
    this.revokePicture();
    this.pictureUrl.set('');
    if (!profile.profilePictureUrl) return;
    this.pictureLoading.set(true);
    try {
      const url = username
        ? this.api.getPictureUrlByUsername(username)
        : userId
        ? this.api.getPictureUrl(userId)
        : profile.profilePictureUrl;
      const blob = await this.api.getPictureBlob(url);
      if (version !== this.loadVersion) return;
      this.pictureObjectUrl = URL.createObjectURL(blob);
      this.pictureUrl.set(this.pictureObjectUrl);
    } catch {
      if (version === this.loadVersion) this.pictureUrl.set('');
    } finally {
      if (version === this.loadVersion) this.pictureLoading.set(false);
    }
  }

  private handleLoadError(error: unknown): void {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401 && this.isOwnProfile()) this.unauthenticated.set(true);
      else if (error.status === 403 || error.status === 404) this.restricted.set(true);
      else this.error.set(true);
    } else {
      this.error.set(true);
    }
  }

  private handleSaveError(error: unknown): void {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) {
        const payload = error.error;
        const details =
          payload && typeof payload === 'object' && 'data' in payload
            ? (payload as { data?: unknown }).data
            : payload;
        if (details && typeof details === 'object') {
          const errors: Record<string, string> = {};
          for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
            if (typeof value === 'string') errors[key] = value;
          }
          this.fieldErrors.set(errors);
        }
        this.saveError.set('PROFILE.SAVE_VALIDATION_ERROR');
      } else if (
        error.status === 409 &&
        typeof error.error === 'object' &&
        error.error &&
        'code' in error.error &&
        (error.error as { code?: string }).code === 'USERNAME_UNAVAILABLE'
      ) {
        this.availability.set('unavailable');
        this.saveError.set('PROFILE.USERNAME_UNAVAILABLE');
      } else {
        this.saveError.set(this.errorMessage(error, 'PROFILE.SAVE_ERROR'));
      }
    } else {
      this.saveError.set('PROFILE.SAVE_ERROR');
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const payload = error.error;
      if (payload && typeof payload === 'object' && 'message' in payload) {
        const message = (payload as { message?: unknown }).message;
        if (typeof message === 'string' && message.trim()) return message;
      }
      if (typeof payload === 'string' && payload.trim()) return payload;
    }
    return fallback;
  }

  private showImageProcessingError(error: unknown): void {
    const code = error instanceof ImageProcessingError ? error.code : 'read';
    const key = {
      unsupported: 'PROFILE.PICTURE.TYPE_ERROR',
      read: 'PROFILE.PICTURE.READ_ERROR',
      encode: 'PROFILE.PICTURE.ENCODE_ERROR',
      size: 'PROFILE.PICTURE.SIZE_ERROR',
    }[code];
    this.messages.showError(this.transloco.translate(key));
  }

  private clearPreview(): void {
    this.selectionVersion++;
    this.revokePreview();
    this.selectedImage.set(null);
    this.pictureCrop.set(null);
    this.previewUrl.set('');
  }

  private revokePreview(): void {
    if (this.previewObjectUrl) URL.revokeObjectURL(this.previewObjectUrl);
    this.previewObjectUrl = '';
  }

  private revokePicture(): void {
    if (this.pictureObjectUrl) URL.revokeObjectURL(this.pictureObjectUrl);
    this.pictureObjectUrl = '';
  }
}
