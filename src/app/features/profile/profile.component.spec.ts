import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app.routes';
import { BeProfileApiService, ProfileResponse, ProfileUpdateRequest } from '../../core/infrastructure/be-api/be-profile-api.service';
import { GlobalMessageService } from '../../core/services/global-message.service';
import { ImageProcessingError, ImageProcessingService } from '../../shared/image/image-processing.service';
import { calculateAge, localDateString } from './model/profile-date';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function setup(userId?: string, username?: string) {
    const savedProfile = {
      username: 'reader',
      bio: 'Original biography',
      countryCode: 'PER',
      city: 'Lima',
      visibility: 'PUBLIC' as const,
    };
    const api = {
      getMe: vi.fn<() => Promise<ProfileResponse>>().mockResolvedValue(savedProfile),
      getByUserId: vi.fn<(userId: string) => Promise<ProfileResponse>>().mockResolvedValue(savedProfile),
      getByUsername: vi.fn<(username: string) => Promise<ProfileResponse>>().mockResolvedValue(savedProfile),
      updateMe: vi.fn().mockImplementation(async (values: ProfileUpdateRequest) => ({
        ...savedProfile,
        ...values,
        socialAccounts: {
          instagram: values.instagramUsername,
          facebook: values.facebookUsername,
          x: values.xUsername,
          threads: values.threadsUsername,
        },
      })),
      usernameAvailability: vi.fn().mockResolvedValue({ available: true, username: 'reader' }),
      uploadPicture: vi.fn().mockResolvedValue(savedProfile),
      getPictureUrl: vi.fn((id: string) => `/api/v1/profiles/${id}/picture`),
      getPictureUrlByUsername: vi.fn((name: string) => `/api/v1/profiles/by-username/${name}/picture`),
      getPictureBlob: vi.fn().mockResolvedValue(new Blob(['picture'])),
    };
    const params = new BehaviorSubject(convertToParamMap(username ? { username } : userId ? { userId } : {}));
    const imageProcessor = { read: vi.fn(), process: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [
        ProfileComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { PROFILE: {
              PRIVATE_MESSAGE: 'This profile is private.',
              AGE_YEARS: '{{age}} years old',
              SOCIAL_INVALID: 'Enter a username or clear this field.',
              CITY_ERROR: 'Choose a city from the suggestions, or clear this field.',
              CITY_HINT: 'Choose a city from the suggestions.',
              CITY_UNAVAILABLE: 'City selection is not available for this country.',
              PICTURE: { TYPE_ERROR: 'Choose a JPEG, PNG, or WebP image.' },
            } },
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
          useValue: { paramMap: params, get snapshot() { return { paramMap: params.value }; } },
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
    expect(fixture.nativeElement.querySelector('.profile-content .bio').textContent)
      .toContain('Original biography');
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
    expect((fixture.nativeElement.querySelector('#profile-bio') as HTMLTextAreaElement).value)
      .toBe('Original biography');
  });

  it('prefills social accounts from the response and preserves them on save and re-edit', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockResolvedValue({
      username: 'reader',
      visibility: 'PUBLIC',
      socialAccounts: {
        instagram: '@reader.ig',
        facebook: 'reader.fb',
        x: 'reader_x',
        threads: 'reader.threads',
      },
    });
    await fixture.componentInstance.load();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    for (const [platform, expected] of Object.entries({
      instagram: 'reader.ig',
      facebook: 'reader.fb',
      x: 'reader_x',
      threads: 'reader.threads',
    })) {
      expect((fixture.nativeElement.querySelector(`#profile-${platform}`) as HTMLInputElement).value)
        .toBe(expected);
    }

    fixture.componentInstance.form.controls.threads.setValue('@Updated.Threads');
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenLastCalledWith(expect.objectContaining({
      instagramUsername: 'reader.ig',
      facebookUsername: 'reader.fb',
      xUsername: 'reader_x',
      threadsUsername: 'updated.threads',
    }));
    fixture.componentInstance.startEditing();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#profile-threads') as HTMLInputElement).value)
      .toBe('updated.threads');
    expect(fixture.componentInstance.socialLinks()).toHaveLength(4);
  });

  it('allows an existing social account to be deliberately cleared', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockResolvedValue({
      username: 'reader',
      visibility: 'PUBLIC',
      socialAccounts: { instagram: 'reader.ig' },
    });
    await fixture.componentInstance.load();
    fixture.componentInstance.startEditing();
    fixture.componentInstance.form.controls.instagram.setValue('');
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenLastCalledWith(expect.objectContaining({ instagramUsername: '' }));
  });

  it('preserves invalid account values and blocks saving until they are corrected or cleared', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockResolvedValue({
      username: 'reader',
      visibility: 'PUBLIC',
      socialAccounts: {
        instagram: 'https://instagram.com/p/post123',
        facebook: 'https://facebook.com/profile.php?id=123',
        x: 'https://x.com.evil.example/reader',
        threads: '@',
      },
    });
    await fixture.componentInstance.load();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    expect(fixture.componentInstance.form.controls.instagram.value).toBe('https://instagram.com/p/post123');
    expect(fixture.componentInstance.form.controls.facebook.value).toBe('https://facebook.com/profile.php?id=123');
    expect(fixture.componentInstance.form.controls.threads.value).toBe('@');
    expect(fixture.componentInstance.form.controls.threads.invalid).toBe(true);
    expect(fixture.nativeElement.querySelector('#profile-x').getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#profile-x-error').textContent)
      .toContain('Enter a username or clear this field.');
    await fixture.componentInstance.save();
    expect(api.updateMe).not.toHaveBeenCalled();

    fixture.componentInstance.form.patchValue({ instagram: 'reader', facebook: '', x: '', threads: '' });
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(expect.objectContaining({
      instagramUsername: 'reader', facebookUsername: '', xUsername: '',
    }));
  });

  it('suggests only the specified Colombian cities and saves only a valid selection', async () => {
    const { fixture, api } = await setup();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    const country: HTMLInputElement = fixture.nativeElement.querySelector('#profile-country');
    country.value = 'COL';
    country.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const city: HTMLInputElement = fixture.nativeElement.querySelector('#profile-city');
    expect(city.value).toBe('');
    expect(city.disabled).toBe(false);
    const options: HTMLOptionElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('#colombian-cities option'),
    );
    expect(options.map((option) => option.value)).toEqual([
      'Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Soacha', 'Cúcuta',
      'Soledad', 'Bucaramanga', 'Bello', 'Valledupar', 'Villavicencio', 'Santa Marta',
      'Ibagué', 'Montería', 'Pereira', 'Manizales', 'Pasto', 'Neiva', 'Palmira',
    ]);

    city.value = 'Not a listed city';
    city.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(city.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#profile-city-error').textContent)
      .toContain('Choose a city from the suggestions');
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    await fixture.componentInstance.save();
    expect(api.updateMe).not.toHaveBeenCalled();

    city.value = 'Bogotá';
    city.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(expect.objectContaining({
      countryCode: 'COL', city: 'Bogotá',
    }));
  });

  it('preserves existing cities for unsupported countries but prevents new ones', async () => {
    const { fixture, api } = await setup();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    const city: HTMLInputElement = fixture.nativeElement.querySelector('#profile-city');
    expect(city.disabled).toBe(true);
    expect(city.value).toBe('Lima');
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(expect.objectContaining({
      countryCode: 'PER', city: 'Lima',
    }));

    fixture.componentInstance.startEditing();
    fixture.componentInstance.form.controls.city.setValue('Another city');
    expect(fixture.componentInstance.form.controls.city.hasError('invalidCity')).toBe(true);
    api.updateMe.mockClear();
    await fixture.componentInstance.save();
    expect(api.updateMe).not.toHaveBeenCalled();
  });

  it('clears the previous city on a country change and revalidates it on programmatic changes', async () => {
    const { fixture, api } = await setup();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    const country: HTMLInputElement = fixture.nativeElement.querySelector('#profile-country');
    country.value = 'COL';
    country.dispatchEvent(new Event('input'));
    fixture.componentInstance.form.controls.city.setValue('Cali');
    fixture.componentInstance.form.controls.countryCode.setValue('PER');
    expect(fixture.componentInstance.form.controls.city.hasError('invalidCity')).toBe(true);
    await fixture.componentInstance.save();
    expect(api.updateMe).not.toHaveBeenCalled();

    country.value = 'COL';
    country.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.city.value).toBe('');
    expect(fixture.componentInstance.form.controls.city.valid).toBe(true);

    fixture.componentInstance.form.controls.city.setValue('Medellín');
    country.value = 'PER';
    country.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.city.value).toBe('');
    expect((fixture.nativeElement.querySelector('#profile-city') as HTMLInputElement).disabled)
      .toBe(true);
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(expect.objectContaining({ countryCode: 'PER', city: '' }));
  });

  it('requires an existing unlisted Colombian city to be corrected or cleared', async () => {
    const { fixture, api } = await setup();
    api.getMe.mockResolvedValue({
      username: 'reader', visibility: 'PUBLIC', countryCode: 'COL', city: 'Leticia',
    });
    await fixture.componentInstance.load();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('#profile-city') as HTMLInputElement).value)
      .toBe('Leticia');
    expect(fixture.componentInstance.form.controls.city.hasError('invalidCity')).toBe(true);
    await fixture.componentInstance.save();
    expect(api.updateMe).not.toHaveBeenCalled();

    fixture.componentInstance.form.controls.city.setValue('');
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenCalledWith(expect.objectContaining({ countryCode: 'COL', city: '' }));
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
    expect(fixture.nativeElement.querySelector('#profile-bio-count').textContent).toContain('240/240');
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
      username: 'reader', visibility: 'PUBLIC', profession: 'Engineer',
      birthDate: '2000-02-29', showAge: true,
    });
    await fixture.componentInstance.load();
    fixture.componentInstance.startEditing();
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('#profile-profession') as HTMLInputElement).value)
      .toBe('Engineer');
    expect((fixture.nativeElement.querySelector('#profile-birth-date') as HTMLInputElement).value)
      .toBe('2000-02-29');
    expect(fixture.componentInstance.form.controls.showAge.value).toBe(true);

    fixture.componentInstance.form.patchValue({
      profession: 'Teacher', birthDate: '1998-06-20', showAge: false,
    });
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenLastCalledWith(expect.objectContaining({
      profession: 'Teacher', birthDate: '1998-06-20', showAge: false,
    }));

    fixture.componentInstance.startEditing();
    fixture.componentInstance.form.patchValue({ profession: '', birthDate: '', showAge: false });
    await fixture.componentInstance.save();
    expect(api.updateMe).toHaveBeenLastCalledWith(expect.objectContaining({
      profession: '', birthDate: null, showAge: false,
    }));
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
    const { fixture } = await setup('user-123');
    const profile = fixture.componentInstance.profile();
    if (!profile) throw new Error('Profile did not load');
    fixture.componentInstance.profile.set({
      ...profile, profession: 'Teacher', birthDate: '2000-01-01', showAge: false,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profession').textContent).toBe('Teacher');
    expect(fixture.nativeElement.querySelector('.age')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('2000-01-01');

    fixture.componentInstance.profile.update((current) => current && { ...current, showAge: true });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.age').textContent)
      .toContain(`${new Date().getFullYear() - 2000} years old`);
    expect(fixture.nativeElement.textContent).not.toContain('2000-01-01');

    fixture.componentInstance.pictureUrl.set('blob:profile');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profession').textContent).toBe('Teacher');
    expect(fixture.nativeElement.querySelector('.age')).not.toBeNull();

    fixture.componentInstance.profile.update((current) => current && { ...current, visibility: 'PRIVATE' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profession')).toBeNull();
    expect(fixture.nativeElement.querySelector('.age')).toBeNull();
    fixture.componentInstance.pictureUrl.set('');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profession')).toBeNull();
    expect(fixture.nativeElement.querySelector('.age')).toBeNull();
  });

  it("shows another user's profile without edit or picture controls", async () => {
    const { fixture, api } = await setup('user-123');
    expect(api.getByUserId).toHaveBeenCalledWith('user-123');
    expect(fixture.nativeElement.querySelector('.profile-content .bio').textContent)
      .toContain('Original biography');
    expect(fixture.nativeElement.querySelector('.profile-card .bio')).toBeNull();
    expect(fixture.nativeElement.querySelector('.view-actions')).toBeNull();
    expect(fixture.nativeElement.querySelector('#profile-picture')).toBeNull();
  });

  it('routes /up/:userId to the requested profile', async () => {
    const api = {
      getByUserId: vi.fn().mockResolvedValue({ username: 'reader', visibility: 'PUBLIC' }),
    };
    await TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [provideRouter(routes), { provide: BeProfileApiService, useValue: api }],
    }).compileComponents();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/up/user-123', ProfileComponent);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(api.getByUserId).toHaveBeenCalledWith('user-123');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('@reader');
  });

  it('uses username lookup and the discoverable picture for a limited profile', async () => {
    const { fixture, api } = await setup(undefined, 'reader');
    const browserUrl = URL;
    vi.stubGlobal('URL', class extends browserUrl {
      static override createObjectURL() { return 'blob:limited-profile'; }
      static override revokeObjectURL() {}
    });
    api.getByUsername.mockResolvedValue({
      username: 'reader',
      profilePictureUrl: '/picture',
      countryCode: 'PER',
    });
    await fixture.componentInstance.load();
    fixture.detectChanges();

    expect(api.getByUsername).toHaveBeenLastCalledWith('reader');
    expect(api.getByUserId).not.toHaveBeenCalled();
    expect(api.getPictureBlob).toHaveBeenCalledWith('/api/v1/profiles/by-username/reader/picture');
    expect(fixture.nativeElement.querySelector('.profile-picture').getAttribute('src'))
      .toBe('blob:limited-profile');
    expect(fixture.nativeElement.textContent).toContain('This profile is private.');
    expect(fixture.nativeElement.querySelector('.location')).toBeNull();
    expect(fixture.nativeElement.querySelector('.view-actions')).toBeNull();
  });

  it.each(['PRIVATE', 'READING_CLUBS_ONLY'] as const)(
    'shows only identity for a non-public %s profile returned by the API',
    async (visibility) => {
      const { fixture, api } = await setup('user-123');
      const browserUrl = URL;
      vi.stubGlobal('URL', class extends browserUrl {
        static override createObjectURL() { return 'blob:private-picture'; }
        static override revokeObjectURL() {}
      });
      api.getByUserId.mockResolvedValue({
        username: 'reader',
        visibility,
        profilePictureUrl: '/picture',
        bio: 'Private biography',
        city: 'Private city',
        countryCode: 'PER',
        socialAccounts: { instagram: 'reader' },
      });
      await fixture.componentInstance.load('user-123');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('h1').textContent).toContain('@reader');
      expect(fixture.nativeElement.querySelector('.profile-picture').getAttribute('src'))
        .toBe('blob:private-picture');
      expect(api.getPictureBlob).toHaveBeenCalledWith('/api/v1/profiles/user-123/picture');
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
    const { fixture, api } = await setup('user-123');
    api.getByUserId.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    await fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.componentInstance.restricted()).toBe(true);
    expect(fixture.nativeElement.querySelector('.profile-card')).toBeNull();

    api.getByUserId.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }));
    await fixture.componentInstance.load();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.profile-state button').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.getByUserId).toHaveBeenLastCalledWith('user-123');
    expect(api.getMe).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('@reader');
  });

  it('shows an error rather than requiring sign-in when a public profile request returns 401', async () => {
    const { fixture, api } = await setup('user-123');
    api.getByUserId.mockRejectedValueOnce(new HttpErrorResponse({ status: 401 }));
    await fixture.componentInstance.load();
    fixture.detectChanges();

    expect(fixture.componentInstance.unauthenticated()).toBe(false);
    expect(fixture.componentInstance.error()).toBe(true);
    expect(fixture.nativeElement.querySelector('.profile-card')).toBeNull();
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
    const { fixture, api, params } = await setup('user-123');
    let resolveFirst!: (profile: { username: string; visibility: 'PUBLIC' }) => void;
    api.getByUserId.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }));
    params.next(convertToParamMap({ userId: 'slow' }));
    api.getByUserId.mockResolvedValueOnce({ username: 'new-reader', visibility: 'PUBLIC' });
    params.next(convertToParamMap({ userId: 'new' }));
    await fixture.whenStable();
    resolveFirst({ username: 'old-reader', visibility: 'PUBLIC' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('@new-reader');
    expect(fixture.componentInstance.loading()).toBe(false);
  });

  it('renders social links in an alphabetically ordered list', async () => {
    const { fixture } = await setup();
    const current = fixture.componentInstance.profile();
    if (!current) throw new Error('Profile did not load');
    fixture.componentInstance.profile.set({
      ...current,
      socialAccounts: {
        instagram: '@reader.ig',
        facebook: 'reader.fb',
        x: 'reader_x',
        threads: 'reader.threads',
      },
    });
    fixture.detectChanges();

    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('.social-links a'));
    expect(links).toHaveLength(4);
    expect(fixture.nativeElement.querySelectorAll('.social-links ul > li > a')).toHaveLength(4);
    expect(links.map((link) => link.querySelector('.social-username')?.textContent?.trim())).toEqual([
      '@reader.fb', '@reader.ig', '@reader.threads', '@reader_x',
    ]);
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      'Facebook: @reader.fb', 'Instagram: @reader.ig', 'Threads: @reader.threads', 'X: @reader_x',
    ]);
    expect(links.map((link) => link.href)).toEqual([
      'https://facebook.com/reader.fb',
      'https://instagram.com/reader.ig',
      'https://threads.com/@reader.threads',
      'https://x.com/reader_x',
    ]);
    for (const link of links) {
      expect(link.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.textContent).not.toContain('https://');
    }
  });

  it('generates social links for a public profile returned by username', async () => {
    const { fixture, api } = await setup(undefined, 'reader');
    api.getByUsername.mockResolvedValue({
      username: 'reader',
      visibility: 'PUBLIC',
      socialAccounts: { threads: 'reader.threads' },
    });
    await fixture.componentInstance.load(null, 'reader');
    fixture.detectChanges();

    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.social-links a');
    expect(link.href).toBe('https://threads.com/@reader.threads');
    expect(link.textContent).toContain('@reader.threads');
  });

  it('does not generate links for invalid or missing account values', async () => {
    const { fixture } = await setup();
    const current = fixture.componentInstance.profile();
    if (!current) throw new Error('Profile did not load');
    fixture.componentInstance.profile.set({
      ...current,
      socialAccounts: {
        instagram: 'https://instagram.com/p/post123',
        x: 'https://x.com.evil.example/user',
        facebook: null,
        threads: '',
      },
    });
    fixture.detectChanges();

    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('.social-links a'));
    expect(links).toHaveLength(0);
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
    vi.stubGlobal('URL', class extends browserUrl {
      static override createObjectURL() { return 'blob:profile-test'; }
      static override revokeObjectURL() {}
    });
    const file = new File([new Uint8Array(1_048_577)], 'profile.jpg', { type: 'image/jpeg' });
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#profile-picture');
    Object.defineProperty(input, 'files', { value: [file] });
    const event = new Event('change');
    Object.defineProperty(event, 'target', { value: input });
    await fixture.componentInstance.onPictureSelected(event);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.crop-warning').textContent)
      .toContain('El área seleccionada es menor que 512');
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
    expect(imageProcessor.process).toHaveBeenCalledWith(source, {
      x: 80, y: 40, width: 200, height: 200,
    }, {
      width: 512, height: 512, maxBytes: 1_048_576, fileName: 'profile.webp',
    });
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
    vi.stubGlobal('URL', class extends browserUrl {
      static override createObjectURL() { return 'blob:profile-test'; }
      static override revokeObjectURL = revoke;
    });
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
