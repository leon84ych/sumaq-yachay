import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { BeProfileApiService, ProfileSearchPage } from '../../../core/infrastructure/be-api/be-profile-api.service';
import { UserSearchComponent } from './user-search.component';

describe('UserSearchComponent', () => {
  async function setup() {
    const api = {
      searchProfiles: vi.fn<(query: string, page: number, pageSize: number) => Promise<ProfileSearchPage>>(),
    };
    await TestBed.configureTestingModule({
      imports: [UserSearchComponent, TranslocoTestingModule.forRoot({
        langs: { en: { USER_SEARCH: {
          TITLE: 'People',
          HELP: 'Enter a valid username.',
          EMPTY: 'No users found.',
          AUTH_ERROR: 'Sign in required by service.',
        } } },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [provideRouter([]), { provide: BeProfileApiService, useValue: api }],
    }).compileComponents();
    const fixture = TestBed.createComponent(UserSearchComponent);
    fixture.detectChanges();
    return { fixture, api };
  }

  it('validates searches and links results by username, without exposing other fields', async () => {
    const { fixture, api } = await setup();
    fixture.componentInstance.submit();
    fixture.componentInstance.search.setValue('bad?');
    fixture.componentInstance.submit();
    expect(api.searchProfiles).not.toHaveBeenCalled();

    api.searchProfiles.mockResolvedValue({
      rows: [{ username: 'reader._', bio: 'Hidden', countryCode: 'PER' }],
      page: 1, pageSize: 20, totalItems: 1, totalPages: 1,
    });
    fixture.componentInstance.search.setValue(' reader._ ');
    const submit = new Event('submit', { bubbles: true, cancelable: true });
    fixture.nativeElement.querySelector('form').dispatchEvent(submit);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(submit.defaultPrevented).toBe(true);
    expect(api.searchProfiles).toHaveBeenCalledWith('reader._', 1, 20);
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.user-result');
    expect(link.getAttribute('href')).toBe('/users/reader._');
    expect(link.textContent).toContain('@reader._');
    expect(link.textContent).not.toContain('Hidden');
    expect(link.textContent).not.toContain('PER');
  });

  it('paginates using the submitted query and retries the failed page', async () => {
    const { fixture, api } = await setup();
    const page = (number: number): ProfileSearchPage => ({
      rows: [{ username: `reader${number}` }],
      page: number, pageSize: 20, totalItems: 21, totalPages: 2,
    });
    api.searchProfiles.mockResolvedValueOnce(page(1))
      .mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }))
      .mockResolvedValueOnce(page(2));
    fixture.componentInstance.search.setValue('reader');
    fixture.componentInstance.submit();
    await fixture.whenStable();
    fixture.detectChanges();
    fixture.componentInstance.search.setValue('different');
    await fixture.componentInstance.loadPage(2);
    expect(fixture.componentInstance.error()).toBe('request');
    await fixture.componentInstance.loadPage(fixture.componentInstance.requestedPage());
    fixture.detectChanges();

    expect(api.searchProfiles).toHaveBeenLastCalledWith('reader', 2, 20);
    expect(fixture.nativeElement.querySelector('.user-result').textContent).toContain('@reader2');
  });

  it('surfaces authentication errors and empty results', async () => {
    const { fixture, api } = await setup();
    api.searchProfiles.mockRejectedValueOnce(new HttpErrorResponse({ status: 401 }))
      .mockResolvedValueOnce({ rows: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 0 });
    fixture.componentInstance.search.setValue('reader');
    fixture.componentInstance.submit();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent)
      .toContain('Sign in required by service.');
    fixture.componentInstance.submit();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No users found.');
  });

  it('does not replace newer search results with a late response', async () => {
    const { fixture, api } = await setup();
    let resolveOld!: (page: ProfileSearchPage) => void;
    api.searchProfiles.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValueOnce({
        rows: [{ username: 'new' }], page: 1, pageSize: 20, totalItems: 1, totalPages: 1,
      });
    fixture.componentInstance.search.setValue('old');
    fixture.componentInstance.submit();
    fixture.componentInstance.search.setValue('new');
    fixture.componentInstance.submit();
    await fixture.whenStable();
    resolveOld({ rows: [{ username: 'old' }], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.user-result').textContent).toContain('@new');
  });
});
