import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app.routes';
import {
  BeProfileApiService,
  ProfileResponse,
  ProfileUpdateRequest,
} from '../../core/infrastructure/be-api/be-profile-api.service';
import { GlobalMessageService } from '../../core/services/global-message.service';
import {
  ImageProcessingError,
  ImageProcessingService,
} from '../../shared/image/image-processing.service';
import { calculateAge, localDateString } from './model/profile-date';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function setup(username?: string) {
    const savedProfile = {
      username: 'reader',
      bio: 'Original biography',
      countryCode: 'PER',
      city: 'Lima',
      visibility: 'PUBLIC' as const,
    };
    const api = {
      getMe: vi.fn<() => Promise<ProfileResponse>>().mockResolvedValue(savedProfile),
      getByUsername: vi
        .fn<(username: string) => Promise<ProfileResponse>>()
        .mockResolvedValue(savedProfile),
      updateMe: vi.fn().mockImplementation(async (values: ProfileUpdateRequest) => ({
        ...savedProfile,
        ...values,
      })),
      usernameAvailability: vi.fn().mockResolvedValue({ available: true, username: 'reader' }),
      uploadPicture: vi.fn().mockResolvedValue(savedProfile),
      getPictureUrlByUsername: vi.fn(
        (name: string) => `/api/v1/profiles/by-username/${name}/picture`,
      ),
      getPictureBlob: vi.fn().mockResolvedValue(new Blob(['picture'])),
    };
    const params = new BehaviorSubject(convertToParamMap(username ? { username } : {}));
    const imageProcessor = { read: vi.fn(), process: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [
        ProfileComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              PROFILE: {
                PRIVATE_MESSAGE: 'This profile is private.',
                AGE_YEARS: '{{age}} years old',
                BIO_HINT: 'Links may be included in this field.',
                CITY_ERROR: 'Use at most 255 characters.',
                PICTURE: { TYPE_ERROR: 'Choose a JPEG, PNG, or WebP image.' },
              },
            },
            es: {
              PROFILE: {
                PICTURE: {
                  SMALL_WARNING: 'El área seleccionada es menor que 512 × 512 píxeles.',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en', 'es'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params,
            get snapshot() {
              return { paramMap: params.value };
            },
          },
        },
        { provide: BeProfileApiService, useValue: api },
        { provide: ImageProcessingService, useValue: imageProcessor },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProfileComponent);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, api, imageProcessor, params };
  }

  it('switches between profile view and editor and restores the saved biography on cancel', async () => {
    const { fixture } = await setup();
    expect(fixture.nativeElement.querySelector('.profile-content .bio').textContent).toContain(
      'Original biography',
    );
    expect(fixture.nativeElement.querySelector('.profile-card .bio')).toBeNull();
    expect(fixture.nativeElement.querySelector('#profile-bio')).toBeNull();

    fixture.nativeElement.querySelector('.view-actions button').click();
    fixture.detectChanges();
    const bio: HTMLTextAreaElement = fixture.nativeElement.querySelector('#profile-bio');
    expect(bio.value).toBe('Original biography');
    bio.value = 'Changed biography';
    bio.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.form-actions button[type="button"]').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#profile-bio')).toBeNull();
    expect(fixture.nativeElement.querySelector('.bio').textContent).toContain('Original biography');
    fixture.nativeElement.querySelector('.view-actions button').click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#profile-bio') as HTMLTextAreaElement).value).toBe(
      'Original biography',
    );
  });

  it('supports optional usernames, unrestricted city text, and bio links without social fields', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockResolvedValue({
      username: null,
      visibility: 'PUBLIC',
    });
    await fixture.componentInstance.load();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    expect(fixture.componentInstance.form.controls.username.valid).toBe(true);
    expect(fixture.nativeElement.querySelector('[formControlName="instagram"]')).toBeNull();
    fixture.componentInstance.form.patchValue({
      city: 'A city with 255-character support',
      bio: 'Links can be shared here: https://example.test/reader',
    });
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({
        bio: 'Links can be shared here: https://example.test/reader',
        city: 'A city with 255-character support',
      }),
    );
    expect(api.updateMe.mock.calls[0][0]).not.toHaveProperty('socialAccounts');
    expect(api.updateMe.mock.calls[0][0]).not.toHaveProperty('instagramUsername');
  });

  it('accepts arbitrary city names and enforces the backend length limit', async () => {
    const { fixture, api } = await setup();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    const city: HTMLInputElement = fixture.nativeElement.querySelector('#profile-city');
    expect(city.disabled).toBe(false);
    city.value = 'Any city name';
    city.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({
        countryCode: 'PER',
        city: 'Any city name',
      }),
    );
    fixture.componentInstance.form.controls.city.setValue('x'.repeat(256));
    expect(fixture.componentInstance.form.controls.city.hasError('maxlength')).toBe(true);
    api.updateMe.mockClear();
    await fixture.componentInstance.save();
    expect(api.updateMe).not.toHaveBeenCalled();
  });

  it('clears the previous city when the country selector changes', async () => {
    const { fixture, api } = await setup();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    const country: HTMLInputElement = fixture.nativeElement.querySelector('#profile-country');
    country.value = 'COL';
    country.dispatchEvent(new Event('input'));
    country.value = 'COL';
    country.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.city.value).toBe('');
    expect(fixture.componentInstance.form.controls.city.valid).toBe(true);

    fixture.componentInstance.form.controls.city.setValue('Any city');
    country.value = 'PER';
    country.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.city.value).toBe('');
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({ countryCode: 'PER', city: '' }),
    );
  });

  it('preserves a full profile with a city not in a hardcoded list', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockResolvedValue({
      username: 'reader',
      visibility: 'PUBLIC',
      countryCode: 'COL',
      city: 'Leticia',
    });
    await fixture.componentInstance.load();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('#profile-city') as HTMLInputElement).value).toBe(
      'Leticia',
    );
    expect(fixture.componentInstance.form.controls.city.valid).toBe(true);
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({ countryCode: 'COL', city: 'Leticia' }),
    );
  });

  it('limits the biography input to 240 and rejects overlong form values', async () => {
    const { fixture, api } = await setup();
    fixture.nativeElement.querySelector('.view-actions button').click();
    fixture.detectChanges();
    const bio: HTMLTextAreaElement = fixture.nativeElement.querySelector('#profile-bio');
    expect(bio.maxLength).toBe(240);
    bio.value = 'a'.repeat(240);
    bio.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#profile-bio-count').textContent).toContain(
      '240/240',
    );
    expect(fixture.componentInstance.form.controls.bio.valid).toBe(true);

    fixture.componentInstance.form.controls.bio.setValue('a'.repeat(241));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.bio.hasError('maxlength')).toBe(true);
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    await fixture.componentInstance.save();
    expect(api.updateMe).not.toHaveBeenCalled();
  });

  it('saves a biography at the limit through the editor', async () => {
    const { fixture, api } = await setup();
    fixture.nativeElement.querySelector('.view-actions button').click();
    fixture.detectChanges();
    const bio: HTMLTextAreaElement = fixture.nativeElement.querySelector('#profile-bio');
    bio.value = 'b'.repeat(240);
    bio.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.updateMe).toHaveBeenCalledWith(expect.objectContaining({ bio: 'b'.repeat(240) }));
    expect(fixture.nativeElement.querySelector('#profile-bio')).toBeNull();
    expect(fixture.nativeElement.querySelector('.bio').textContent).toBe('b'.repeat(240));
  });

  it('loads, saves, and clears profession, birth date, and age visibility', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockResolvedValue({
      username: 'reader',
      visibility: 'PUBLIC',
      profession: 'Engineer',
      birthDate: '2000-02-29',
      showAge: true,
    });
    await fixture.componentInstance.load();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    expect(
      (fixture.nativeElement.querySelector('#profile-profession') as HTMLInputElement).value,
    ).toBe('Engineer');
    expect(
      (fixture.nativeElement.querySelector('#profile-birth-date') as HTMLInputElement).value,
    ).toBe('2000-02-29');
    expect(fixture.componentInstance.form.controls.showAge.value).toBe(true);

    fixture.componentInstance.form.patchValue({
      profession: 'Teacher',
      birthDate: '1998-06-20',
      showAge: false,
    });
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenLastCalledWith(
      expect.objectContaining({
        profession: 'Teacher',
        birthDate: '1998-06-20',
        showAge: false,
      }),
    );

    fixture.componentInstance.startEditing();
    fixture.componentInstance.form.patchValue({ profession: '', birthDate: '', showAge: false });
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenLastCalledWith(
      expect.objectContaining({
        profession: null,
        birthDate: null,
        showAge: false,
      }),
    );
  });

  it('rejects future or invalid birth dates and overlong professions', async () => {
    const { fixture, api } = await setup();
    const form = fixture.componentInstance.form;
    form.controls.profession.setValue('x'.repeat(256));
    form.controls.birthDate.setValue('2023-02-29');
    expect(form.controls.profession.hasError('maxlength')).toBe(true);
    expect(form.controls.birthDate.hasError('invalidBirthDate')).toBe(true);
    await fixture.componentInstance.save();
    expect(api.updateMe).not.toHaveBeenCalled();

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    form.controls.birthDate.setValue(localDateString(tomorrow));
    expect(form.controls.birthDate.hasError('invalidBirthDate')).toBe(true);
    form.controls.birthDate.setValue('');
    expect(form.controls.birthDate.valid).toBe(true);
  });

  it('calculates age around birthdays and validates leap days', () => {
    expect(calculateAge('2000-06-20', new Date(2025, 5, 19))).toBe(24);
    expect(calculateAge('2000-06-20', new Date(2025, 5, 20))).toBe(25);
    expect(calculateAge('2000-02-29', new Date(2025, 1, 28))).toBe(24);
    expect(calculateAge('2000-02-29', new Date(2025, 2, 1))).toBe(25);
    expect(calculateAge('2023-02-29', new Date(2025, 0, 1))).toBeNull();
    expect(calculateAge('2025-01-02', new Date(2025, 0, 1))).toBeNull();
  });

  it('shows profession and age only when allowed, without displaying birth date to visitors', async () => {
    const { fixture } = await setup('reader');
    const profile = fixture.componentInstance.profile();
    if (!profile) throw new Error('Profile did not load');
    fixture.componentInstance.profile.set({
      ...profile,
      profession: 'Teacher',
      birthDate: '2000-01-01',
      showAge: false,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profession').textContent).toBe('Teacher');
    expect(fixture.nativeElement.querySelector('.age')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('2000-01-01');

    fixture.componentInstance.profile.update((current) => current && { ...current, showAge: true });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.age').textContent).toContain(
      `${new Date().getFullYear() - 2000} years old`,
    );
    expect(fixture.nativeElement.textContent).not.toContain('2000-01-01');

    fixture.componentInstance.pictureUrl.set('blob:profile');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profession').textContent).toBe('Teacher');
    expect(fixture.nativeElement.querySelector('.age')).not.toBeNull();

    fixture.componentInstance.profile.update(
      (current) => current && { ...current, visibility: 'PRIVATE' },
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profession')).toBeNull();
    expect(fixture.nativeElement.querySelector('.age')).toBeNull();
    fixture.componentInstance.pictureUrl.set('');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profession')).toBeNull();
    expect(fixture.nativeElement.querySelector('.age')).toBeNull();
  });

  it("shows another user's profile without edit or picture controls", async () => {
    const { fixture, api } = await setup('reader');
    expect(api.getByUsername).toHaveBeenCalledWith('reader');
    expect(fixture.nativeElement.querySelector('.profile-content .bio').textContent).toContain(
      'Original biography',
    );
    expect(fixture.nativeElement.querySelector('.profile-card .bio')).toBeNull();
    expect(fixture.nativeElement.querySelector('.view-actions')).toBeNull();
    expect(fixture.nativeElement.querySelector('#profile-picture')).toBeNull();
  });

  it('routes /users/:username to the requested profile', async () => {
    const api = {
      getByUsername: vi.fn().mockResolvedValue({ username: 'reader', visibility: 'PUBLIC' }),
    };
    await TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter(routes), { provide: BeProfileApiService, useValue: api }],
    }).compileComponents();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/users/reader', ProfileComponent);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(api.getByUsername).toHaveBeenCalledWith('reader');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('@reader');
  });

  it('uses username lookup and the discoverable picture for a limited profile', async () => {
    const { fixture, api } = await setup('reader');
    const browserUrl = URL;
    vi.stubGlobal(
      'URL',
      class extends browserUrl {
        static override createObjectURL() {
          return 'blob:limited-profile';
        }
        static override revokeObjectURL() {}
      },
    );
    api.getByUsername.mockResolvedValue({
      username: 'reader',
      profilePictureUrl: '/picture',
      countryCode: 'PER',
    });
    await fixture.componentInstance.load();
    fixture.detectChanges();

    expect(api.getByUsername).toHaveBeenLastCalledWith('reader');
    expect(api.getPictureBlob).toHaveBeenCalledWith('/api/v1/profiles/by-username/reader/picture');
    expect(fixture.nativeElement.querySelector('.profile-picture').getAttribute('src')).toBe(
      'blob:limited-profile',
    );
    expect(fixture.nativeElement.textContent).toContain('This profile is private.');
    expect(fixture.nativeElement.querySelector('.location')).toBeNull();
    expect(fixture.nativeElement.querySelector('.view-actions')).toBeNull();
  });

  it.each(['PRIVATE', 'READING_CLUBS_ONLY'] as const)(
    'shows only identity for a non-public %s profile returned by the API',
    async (visibility) => {
      const { fixture, api } = await setup('reader');
      const browserUrl = URL;
      vi.stubGlobal(
        'URL',
        class extends browserUrl {
          static override createObjectURL() {
            return 'blob:private-picture';
          }
          static override revokeObjectURL() {}
        },
      );
      api.getByUsername.mockResolvedValue({
        username: 'reader',
        visibility,
        profilePictureUrl: '/picture',
        bio: 'Private biography',
        city: 'Private city',
        countryCode: 'PER',
      });
      await fixture.componentInstance.load('reader');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('h1').textContent).toContain('@reader');
      expect(fixture.nativeElement.querySelector('.profile-picture').getAttribute('src')).toBe(
        'blob:private-picture',
      );
      expect(api.getPictureBlob).toHaveBeenCalledWith(
        '/api/v1/profiles/by-username/reader/picture',
      );
      expect(fixture.nativeElement.textContent).toContain('This profile is private.');
      expect(fixture.nativeElement.querySelector('.bio')).toBeNull();
      expect(fixture.nativeElement.querySelector('.profile-content')).toBeNull();
      expect(fixture.nativeElement.querySelector('.location')).toBeNull();
      expect(fixture.nativeElement.querySelector('.social-links')).toBeNull();
      expect(fixture.nativeElement.querySelector('.view-actions')).toBeNull();
    },
  );

  it('continues to show the full private profile to its owner', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockResolvedValue({
      username: 'reader',
      bio: 'Owner biography',
      city: 'Lima',
      countryCode: 'PER',
      visibility: 'PRIVATE',
    });
    await fixture.componentInstance.load();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.bio').textContent).toContain('Owner biography');
    expect(fixture.nativeElement.querySelector('.view-actions button')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('This profile is private.');
  });

  it('keeps the restricted state when the API denies access and retries the same user', async () => {
    const { fixture, api } = await setup('reader');
    api.getByUsername.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    await fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.componentInstance.restricted()).toBe(true);
    expect(fixture.nativeElement.querySelector('.profile-card')).toBeNull();

    api.getByUsername.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }));
    await fixture.componentInstance.load();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.profile-state button').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.getByUsername).toHaveBeenLastCalledWith('reader');
    expect(api.getMe).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('@reader');
  });

  it('returns to the generic sign-in state when a profile request returns 401', async () => {
    const { fixture, api } = await setup('reader');
    api.getByUsername.mockRejectedValueOnce(new HttpErrorResponse({ status: 401 }));
    await fixture.componentInstance.load();
    fixture.detectChanges();

    expect(fixture.componentInstance.unauthenticated()).toBe(true);
    expect(fixture.componentInstance.error()).toBe(false);
    expect(fixture.nativeElement.querySelector('.profile-card')).toBeNull();
  });

  it('does not use a 404 from /me as a missing-profile creation step', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));
    await fixture.componentInstance.load();
    fixture.detectChanges();

    expect(fixture.componentInstance.error()).toBe(true);
    expect(fixture.componentInstance.restricted()).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('Create profile');
    expect(api.updateMe).not.toHaveBeenCalled();
  });

  it('still requires sign-in for the owner profile', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockRejectedValueOnce(new HttpErrorResponse({ status: 401 }));
    await fixture.componentInstance.load();
    fixture.detectChanges();

    expect(fixture.componentInstance.unauthenticated()).toBe(true);
    expect(fixture.nativeElement.querySelector('.profile-card')).toBeNull();
  });

  it('ignores a late response when navigating to another profile', async () => {
    const { fixture, api, params } = await setup('reader');
    let resolveFirst!: (profile: { username: string; visibility: 'PUBLIC' }) => void;
    api.getByUsername.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );
    params.next(convertToParamMap({ username: 'slow' }));
    api.getByUsername.mockResolvedValueOnce({ username: 'new-reader', visibility: 'PUBLIC' });
    params.next(convertToParamMap({ username: 'new' }));
    await fixture.whenStable();
    resolveFirst({ username: 'old-reader', visibility: 'PUBLIC' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('@new-reader');
    expect(fixture.componentInstance.loading()).toBe(false);
  });

  it('displays links as biography text without exposing removed social-account fields', async () => {
    const { fixture } = await setup();
    const current = fixture.componentInstance.profile();
    if (!current) throw new Error('Profile did not load');
    fixture.componentInstance.profile.set({
      ...current,
      bio: 'Read more at https://example.test/reader',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.bio').textContent).toContain(
      'Read more at https://example.test/reader',
    );
    expect(fixture.nativeElement.querySelector('.social-links')).toBeNull();
    expect(fixture.nativeElement.querySelector('[formControlName="instagram"]')).toBeNull();
  });

  it('shows an invalid image type as a global error', async () => {
    const { fixture, imageProcessor } = await setup();
    imageProcessor.read.mockRejectedValue(new ImageProcessingError('unsupported'));
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#profile-picture');
    Object.defineProperty(input, 'files', {
      value: [new File(['text'], 'profile.txt', { type: 'text/plain' })],
    });
    const event = new Event('change');
    Object.defineProperty(event, 'target', { value: input });
    await fixture.componentInstance.onPictureSelected(event);

    expect(TestBed.inject(GlobalMessageService).message()).toEqual({
      type: 'error',
      text: 'Choose a JPEG, PNG, or WebP image.',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profile-card [role="alert"]')).toBeNull();
  });

  it('warns about a small image and uploads the selected crop as processed WebP', async () => {
    const { fixture, api, imageProcessor } = await setup();
    fixture.componentInstance.startEditing();
    fixture.componentInstance.form.controls.bio.setValue('Unsaved biography');
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('es'));
    transloco.setActiveLang('es');
    const source = new Image();
    Object.defineProperties(source, {
      naturalWidth: { value: 400 },
      naturalHeight: { value: 300 },
    });
    imageProcessor.read.mockResolvedValue(source);
    const processed = new File(['processed'], 'profile.webp', { type: 'image/webp' });
    imageProcessor.process.mockResolvedValue(processed);
    const browserUrl = URL;
    vi.stubGlobal(
      'URL',
      class extends browserUrl {
        static override createObjectURL() {
          return 'blob:profile-test';
        }
        static override revokeObjectURL() {}
      },
    );
    const file = new File([new Uint8Array(1_048_577)], 'profile.jpg', { type: 'image/jpeg' });
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#profile-picture');
    Object.defineProperty(input, 'files', { value: [file] });
    const event = new Event('change');
    Object.defineProperty(event, 'target', { value: input });
    await fixture.componentInstance.onPictureSelected(event);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.crop-warning').textContent).toContain(
      'El área seleccionada es menor que 512',
    );
    expect(TestBed.inject(GlobalMessageService).message()).toBeNull();
    expect(fixture.nativeElement.querySelector('input[type="range"]')).toBeNull();
    const handle: HTMLButtonElement = fixture.nativeElement.querySelector('.crop-handle--se');
    const crop: HTMLElement = fixture.nativeElement.querySelector('.crop-outline');
    const press = (element: HTMLElement, key: string, count: number) => {
      for (let index = 0; index < count; index++) {
        element.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true }));
        fixture.detectChanges();
      }
    };
    press(handle, 'ArrowLeft', 10);
    press(crop, 'ArrowRight', 3);
    press(crop, 'ArrowDown', 4);

    await fixture.componentInstance.uploadPicture();
    expect(imageProcessor.process).toHaveBeenCalledWith(
      source,
      {
        x: 80,
        y: 40,
        width: 200,
        height: 200,
      },
      {
        width: 512,
        height: 512,
        maxBytes: 1_048_576,
        fileName: 'profile.webp',
      },
    );
    expect(api.uploadPicture).toHaveBeenCalledWith(processed);
    expect(fixture.componentInstance.previewUrl()).toBe('');
    expect(fixture.componentInstance.form.controls.bio.value).toBe('Unsaved biography');
  });

  it('cancels the crop without uploading and revokes its preview', async () => {
    const { fixture, api, imageProcessor } = await setup();
    const source = new Image();
    Object.defineProperties(source, {
      naturalWidth: { value: 800 },
      naturalHeight: { value: 600 },
    });
    imageProcessor.read.mockResolvedValue(source);
    const revoke = vi.fn();
    const browserUrl = URL;
    vi.stubGlobal(
      'URL',
      class extends browserUrl {
        static override createObjectURL() {
          return 'blob:profile-test';
        }
        static override revokeObjectURL = revoke;
      },
    );
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#profile-picture');
    Object.defineProperty(input, 'files', {
      value: [new File(['source'], 'profile.jpg', { type: 'image/jpeg' })],
    });
    const event = new Event('change');
    Object.defineProperty(event, 'target', { value: input });
    await fixture.componentInstance.onPictureSelected(event);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.crop-warning')).toBeNull();
    fixture.nativeElement.querySelector('.picture-editor .btn-secondary').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.picture-editor')).toBeNull();
    expect(fixture.componentInstance.previewUrl()).toBe('');
    expect(revoke).toHaveBeenCalledWith('blob:profile-test');
    expect(api.uploadPicture).not.toHaveBeenCalled();
  });
});
