import { HttpErrorResponse } from '@angular/common/http';
import { Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { BeAuthApiService } from '../../core/infrastructure/be-api/be-auth-api.service';
import { AdminProfileFormComponent } from './admin-profile-form/admin-profile-form.component';
import { AdminProfileSearchComponent } from './admin-profile-search/admin-profile-search.component';
import { AdminProfile, AdminProfilesApiService } from './admin-profiles-api.service';
import { AdminProfilesComponent } from './admin-profiles.component';

describe('AdminProfilesComponent', () => {
  const rows: AdminProfile[] = [
    { id: 'self', email: 'self@example.test', displayName: null, role: 'ADMIN' },
    { id: 'other-admin', email: 'admin@example.test', displayName: null, role: 'ADMIN' },
    { id: 'user', email: 'user@example.test', displayName: 'Reader', role: 'USER' },
  ];

  async function settle(fixture: ComponentFixture<unknown>) {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }
  }

  async function setup() {
    const api = {
      list: vi.fn().mockResolvedValue({ items: rows, currentPage: 1, totalItems: 60, totalPages: 2 }),
      get: vi.fn().mockResolvedValue(rows[2]),
      getProfile: vi.fn().mockRejectedValue(new HttpErrorResponse({ status: 404 })),
      search: vi.fn().mockResolvedValue({
        items: [{ userId: 'user', username: 'reader' }],
        currentPage: 1,
        totalItems: 80,
        totalPages: 2,
      }),
      byUsername: vi.fn(),
      createProfile: vi.fn().mockResolvedValue({ userId: 'user' }),
      updateProfile: vi.fn().mockResolvedValue({ userId: 'user' }),
      setLibrarian: vi.fn(),
      deactivate: vi.fn().mockResolvedValue(undefined),
    };
    await TestBed.configureTestingModule({
      imports: [AdminProfilesComponent, TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [
        { provide: BeAuthApiService, useValue: { session: signal({ id: 'self', role: 'ADMIN' }) } },
        { provide: AdminProfilesApiService, useValue: api },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AdminProfilesComponent);
    fixture.detectChanges();
    await settle(fixture);
    const child = <T>(type: Type<T>): T =>
      fixture.debugElement.query(By.directive(type)).componentInstance;
    const click = async (selector: string) => {
      (fixture.nativeElement.querySelector(selector) as HTMLElement).click();
      await settle(fixture);
    };
    return { fixture, api, child, click, search: child(AdminProfileSearchComponent) };
  }

  it('keeps applied filters across pages, resets to page 1 on size change and clears', async () => {
    const { api, search } = await setup();
    search.searchForm.patchValue({ email: ' reader ', role: 'USER' });
    await search.search();
    search.searchForm.patchValue({ email: 'not searched' });
    await search.loadProfiles(2);
    expect(api.search).toHaveBeenLastCalledWith(
      expect.objectContaining({ email: 'reader', role: 'USER', page: 2, pageSize: 50 }),
    );
    search.setProfilePageSize(25);
    expect(api.search).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 25 }));
    search.clear();
    expect(api.search).toHaveBeenLastCalledWith(
      expect.objectContaining({
        email: undefined,
        role: undefined,
        page: 1,
        sortBy: 'providerSubject',
        direction: 'ASC',
      }),
    );
  });

  it('searches only by username when it is filled', async () => {
    const { api, search, fixture } = await setup();
    const searches = api.search.mock.calls.length;
    api.byUsername.mockResolvedValueOnce({ userId: 'user', username: 'exact.name' });
    search.searchForm.patchValue({ username: ' exact.name ', email: 'ignored' });
    await search.search();
    await settle(fixture);
    expect(api.byUsername).toHaveBeenCalledWith('exact.name');
    expect(api.search.mock.calls.length).toBe(searches);
    expect(fixture.nativeElement.querySelector('tbody th').textContent).toContain('exact.name');

    api.byUsername.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));
    await search.search();
    expect(search.profilePage()?.items).toEqual([]);
    expect(search.error()).toBe('');
  });

  it('confirms before deactivating from a profile row and refreshes', async () => {
    const { api, click, fixture } = await setup();
    await click('tbody .danger');
    expect(fixture.nativeElement.querySelector('dialog[open]')).not.toBeNull();
    expect(api.deactivate).not.toHaveBeenCalled();
    await click('dialog .cancel');
    expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
    expect(api.deactivate).not.toHaveBeenCalled();

    const searches = api.search.mock.calls.length;
    await click('tbody .danger');
    await click('dialog .confirm');
    expect(api.deactivate).toHaveBeenCalledWith('user');
    expect(api.search.mock.calls.length).toBe(searches + 1);
  });

  it('protects admin accounts and confirms role changes', async () => {
    const { api, search, click, fixture } = await setup();
    search.setMode('accounts');
    await settle(fixture);
    expect(rows.map((row) => search.eligible(row))).toEqual([false, false, true]);
    expect(fixture.nativeElement.querySelectorAll('tbody .danger').length).toBe(1);

    api.setLibrarian.mockResolvedValueOnce({ ...rows[2], role: 'LIBRARIAN' });
    await click('tbody .role');
    expect(api.setLibrarian).not.toHaveBeenCalled();
    await click('dialog .confirm');
    expect(api.setLibrarian).toHaveBeenCalledWith('user', true);
    expect(search.accountPage()?.items[2].role).toBe('LIBRARIAN');
  });

  it('hides results after a 403', async () => {
    const { api, search } = await setup();
    api.search.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    await search.loadProfiles(1);
    expect(search.profilePage()).toBeNull();
    expect(search.error()).toBe('BACKEND_ACCESS.FORBIDDEN');
  });

  it('creates from the Create button only for an account without a profile', async () => {
    const { api, click, child, fixture } = await setup();
    await click('.create');
    const form = child(AdminProfileFormComponent);
    api.getProfile.mockResolvedValueOnce({ userId: 'user' });
    await form.loadTarget('user');
    await form.save();
    expect(form.blocked()).toBe(true);
    expect(api.createProfile).not.toHaveBeenCalled();

    await form.loadTarget('user');
    form.changeCountry('COL');
    form.profileForm.patchValue({ instagram: '@one.name', city: 'Unknown' });
    await form.save();
    expect(api.createProfile).not.toHaveBeenCalled();
    form.profileForm.patchValue({ city: 'Bogotá' });
    await form.save();
    await settle(fixture);
    expect(api.createProfile).toHaveBeenCalledWith(
      'user',
      expect.objectContaining({ instagramUsername: 'one.name', countryCode: 'COL', city: 'Bogotá' }),
    );
    expect(fixture.nativeElement.querySelector('app-admin-profile-view')).not.toBeNull();
  });

  it('prefills an update and preserves an existing unlisted city', async () => {
    const { api, click, child } = await setup();
    api.getProfile.mockResolvedValue({
      userId: 'user',
      username: 'reader',
      countryCode: 'PER',
      city: 'Cusco',
      socialAccounts: { threads: 'thread.name' },
    });
    await click('tbody .update');
    await child(AdminProfileFormComponent).save();
    expect(api.updateProfile).toHaveBeenCalledWith(
      'user',
      expect.objectContaining({
        username: 'reader',
        threadsUsername: 'thread.name',
        countryCode: 'PER',
        city: 'Cusco',
      }),
    );
  });

  it('offers creation from the view only after a profile 404', async () => {
    const { api, click, fixture } = await setup();
    await click('tbody .view');
    expect(api.getProfile).toHaveBeenCalledWith('user');
    expect(fixture.nativeElement.querySelector('app-admin-profile-view .edit')).not.toBeNull();
    await click('.back');

    api.getProfile.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }));
    await click('tbody .view');
    expect(fixture.nativeElement.querySelector('app-admin-profile-view .edit')).toBeNull();
  });
});
