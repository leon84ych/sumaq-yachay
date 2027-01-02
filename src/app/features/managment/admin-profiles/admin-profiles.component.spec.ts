import { HttpErrorResponse } from '@angular/common/http';
import { Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { BeAuthApiService } from '../../../core/infrastructure/be-api/be-auth-api.service';
import { AdminAccount, AdminProfilesApiService } from './admin-profiles-api.service';
import { AdminProfileFormComponent } from './admin-profile-form/admin-profile-form.component';
import { AdminProfileSearchComponent } from './admin-profile-search/admin-profile-search.component';
import { AdminProfileViewComponent } from './admin-profile-view/admin-profile-view.component';
import { AdminProfilesComponent } from './admin-profiles.component';

describe('AdminProfilesComponent', () => {
  const accounts: AdminAccount[] = [
    { id: 'self', email: 'self@example.test', displayName: 'Admin', role: 'ADMIN' },
    { id: 'other-admin', email: 'admin@example.test', displayName: 'Other admin', role: 'ADMIN' },
    {
      id: 'user',
      email: 'user@example.test',
      displayName: 'Reader',
      role: 'USER',
      username: 'reader',
      countryCode: 'PER',
      city: 'Cusco',
      bio: 'Reader biography',
      banned: false,
      deleted: false,
    },
  ];

  async function settle(fixture: ComponentFixture<unknown>) {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }
  }

  async function setup() {
    const page = {
      items: accounts,
      currentPage: 1,
      totalItems: 60,
      totalPages: 2,
    };
    const api = {
      list: vi.fn().mockResolvedValue(page),
      search: vi.fn().mockResolvedValue(page),
      get: vi
        .fn()
        .mockImplementation(
          async (id: string) => accounts.find((account) => account.id === id) ?? accounts[2],
        ),
      updateProfile: vi.fn().mockResolvedValue(accounts[2]),
      setLibrarian: vi.fn().mockResolvedValue(undefined),
      setBanned: vi.fn().mockResolvedValue(undefined),
      setSubscription: vi.fn().mockResolvedValue(undefined),
      clearSubscription: vi.fn().mockResolvedValue(undefined),
      deactivate: vi.fn().mockResolvedValue(undefined),
    };
    await TestBed.configureTestingModule({
      imports: [
        AdminProfilesComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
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
      const element = fixture.nativeElement.querySelector(selector) as HTMLElement | null;
      if (!element) throw new Error(`Missing test element: ${selector}`);
      element.click();
      await settle(fixture);
    };
    return {
      fixture,
      api,
      child,
      click,
      search: child(AdminProfileSearchComponent),
    };
  }

  it('uses server-side filters with createdAt ascending and resets pagination on size change', async () => {
    const { api, search } = await setup();
    expect(api.search).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        sortBy: 'createdAt',
        direction: 'ASC',
        page: 1,
        pageSize: 50,
      }),
    );
    search.searchForm.patchValue({
      email: ' reader ',
      role: 'USER',
      banned: 'false',
    });
    await search.search();
    search.searchForm.patchValue({ email: 'not submitted' });
    await search.load(2);
    expect(api.search).toHaveBeenLastCalledWith(
      expect.objectContaining({
        email: 'reader',
        role: 'USER',
        banned: false,
        sortBy: 'createdAt',
        direction: 'ASC',
        page: 2,
        pageSize: 50,
      }),
    );

    search.setPageSize(100);
    expect(api.search).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, pageSize: 100 }),
    );
    search.clear();
    expect(api.search).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sortBy: 'createdAt',
        direction: 'ASC',
        page: 1,
        pageSize: 100,
      }),
    );
  });

  it('orders search fields as requested and omits sorting and exact-username controls', async () => {
    const { fixture } = await setup();
    const controls = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.form-grid .field input, .form-grid .field select',
      ) as NodeListOf<HTMLInputElement | HTMLSelectElement>,
    ).map((control) => control.id);
    expect(controls.slice(0, 5)).toEqual([
      'search-username',
      'search-email',
      'search-display-name',
      'search-role',
      'search-id',
    ]);
    expect(fixture.nativeElement.querySelector('#search-sort')).toBeNull();
    expect(fixture.nativeElement.querySelector('#search-direction')).toBeNull();
    expect(fixture.nativeElement.querySelector('#exact-username')).toBeNull();
  });

  it('uses labeled eye, pencil, and trash actions and confirms deactivation', async () => {
    const { api, click, fixture } = await setup();
    expect(
      fixture.nativeElement.querySelector('tbody tr:nth-child(1) app-icon-action-button.delete'),
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('tbody tr:nth-child(2) app-icon-action-button.delete'),
    ).toBeNull();
    const viewButton = fixture.nativeElement.querySelector(
      'tbody tr:nth-child(3) app-icon-action-button.view button',
    ) as HTMLButtonElement;
    const updateButton = fixture.nativeElement.querySelector(
      'tbody tr:nth-child(3) app-icon-action-button.update button',
    ) as HTMLButtonElement;
    expect(viewButton.querySelector('svg')).not.toBeNull();
    expect(viewButton.getAttribute('aria-label')).toBeTruthy();
    expect(updateButton.querySelector('svg')).not.toBeNull();
    expect(updateButton.getAttribute('aria-label')).toBeTruthy();

    await click('tbody tr:nth-child(3) app-icon-action-button.delete button');
    expect(api.deactivate).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="alertdialog"]')).not.toBeNull();
    await click('[role="alertdialog"] .confirm');
    expect(api.deactivate).toHaveBeenCalledWith('user');
  });

  it('recovers from an out-of-range server page by loading the last available page', async () => {
    const { api, search } = await setup();
    api.search.mockResolvedValueOnce({
      items: [],
      currentPage: 4,
      totalItems: 6,
      totalPages: 2,
    });
    api.search.mockResolvedValueOnce({
      items: [accounts[2]],
      currentPage: 2,
      totalItems: 6,
      totalPages: 2,
    });
    await search.load(4);
    expect(api.search).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 4, pageSize: 50, sortBy: 'createdAt', direction: 'ASC' }),
    );
    expect(api.search).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ page: 2, pageSize: 50, sortBy: 'createdAt', direction: 'ASC' }),
    );
    expect(search.accountPage()?.currentPage).toBe(2);
  });

  it('hides private search results after forbidden access without clearing a valid session', async () => {
    const { api, search } = await setup();
    api.search.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    search.searchForm.controls.email.setValue('reader');
    await search.search();
    expect(search.accountPage()).toBeNull();
    expect(search.error()).toBe('BACKEND_ACCESS.FORBIDDEN');
  });

  it('edits the unified account profile and preserves loaded country and city values', async () => {
    const { api, click, child } = await setup();
    await click('tbody tr:nth-child(3) app-icon-action-button.update button');
    const form = child(AdminProfileFormComponent);
    expect(form.profileForm.controls.countryCode.value).toBe('PER');
    expect(form.profileForm.controls.city.value).toBe('Cusco');
    expect(form.profileForm.contains('instagram')).toBe(false);
    await form.save();
    expect(api.updateProfile).toHaveBeenCalledWith(
      'user',
      expect.objectContaining({
        username: 'reader',
        countryCode: 'PER',
        city: 'Cusco',
      }),
    );
    expect(api.updateProfile.mock.calls[0][1]).not.toHaveProperty('instagramUsername');
  });

  it('requires confirmation for librarian role, ban, and irreversible deactivation', async () => {
    const { api, click, child, fixture } = await setup();
    await click('tbody tr:nth-child(3) app-icon-action-button.view button');
    const view = child(AdminProfileViewComponent);

    view.requestConfirmation('role');
    fixture.detectChanges();
    expect(api.setLibrarian).not.toHaveBeenCalled();
    await click('dialog .confirm');
    expect(api.setLibrarian).toHaveBeenCalledWith('user', true);

    view.requestConfirmation('ban');
    fixture.detectChanges();
    expect(api.setBanned).not.toHaveBeenCalled();
    await click('dialog .confirm');
    expect(api.setBanned).toHaveBeenCalledWith('user', true);

    view.requestConfirmation('deactivate');
    fixture.detectChanges();
    expect(api.deactivate).not.toHaveBeenCalled();
    await click('dialog .confirm');
    expect(api.deactivate).toHaveBeenCalledWith('user');
  });

  it('blocks role, ban, and deactivate for own and other administrator accounts', async () => {
    const { api, click, child, fixture } = await setup();
    await click('tbody tr:nth-child(3) app-icon-action-button.view button');
    const view = child(AdminProfileViewComponent);
    await view.load();
    view.account.set(accounts[0]);
    expect(view.canModerate()).toBe(false);
    view.requestConfirmation('role');
    view.requestConfirmation('ban');
    view.requestConfirmation('deactivate');
    expect(view.confirmation()).toBeNull();
    expect(api.setLibrarian).not.toHaveBeenCalled();
    expect(api.setBanned).not.toHaveBeenCalled();
    expect(api.deactivate).not.toHaveBeenCalled();

    view.account.set(accounts[1]);
    expect(view.canModerate()).toBe(false);
    view.requestConfirmation('role');
    expect(view.confirmation()).toBeNull();
    fixture.detectChanges();
  });

  it('sets and clears subscription dates, and retains input after validation errors', async () => {
    const { api, click, child } = await setup();
    await click('tbody tr:nth-child(3) app-icon-action-button.view button');
    const view = child(AdminProfileViewComponent);
    view.subscriptionDate.setValue('2030-12-31');
    await view.saveSubscription();
    expect(api.setSubscription).toHaveBeenCalledWith('user', '2030-12-31');

    api.setSubscription.mockRejectedValueOnce(
      new HttpErrorResponse({
        status: 400,
        error: { code: 'VALIDATION_ERROR', fields: { subscriptionExpiresOn: 'Invalid date' } },
      }),
    );
    view.subscriptionDate.setValue('2031-02-28');
    await view.saveSubscription();
    expect(view.subscriptionDate.value).toBe('2031-02-28');
    expect(view.fieldErrors()).toContainEqual({
      field: 'subscriptionExpiresOn',
      message: 'Invalid date',
    });

    view.account.set({ ...accounts[2], subscriptionExpiresOn: '2030-12-31' });
    await view.clearSubscription();
    expect(api.clearSubscription).toHaveBeenCalledWith('user');
  });
});
