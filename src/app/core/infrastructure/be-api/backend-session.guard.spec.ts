import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { GlobalMessageService } from '../../services/global-message.service';
import { BeAuthApiService } from './be-auth-api.service';
import { backendSessionGuard } from './backend-session.guard';

@Component({ template: '' })
class Page {}

describe('backendSessionGuard', () => {
  function setup(role: string | null, enabled = true) {
    const auth = {
      enabled,
      refreshSession: vi.fn().mockResolvedValue(role ? { id: 'user-1', role } : null),
    };
    const messages = { showError: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'catalog', component: Page },
          { path: 'master', component: Page, canActivate: [backendSessionGuard] },
          {
            path: 'admin',
            component: Page,
            canActivate: [backendSessionGuard],
            data: { adminOnly: true },
          },
        ]),
        { provide: BeAuthApiService, useValue: auth },
        { provide: GlobalMessageService, useValue: messages },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      ],
    });
    return { router: TestBed.inject(Router), auth, messages };
  }

  it('allows authenticated users to browse but blocks them from admin', async () => {
    const { router, messages } = setup('USER');
    await router.navigateByUrl('/master');
    expect(router.url).toBe('/master');
    await router.navigateByUrl('/admin');
    expect(router.url).toBe('/catalog');
    expect(messages.showError).toHaveBeenLastCalledWith('BACKEND_ACCESS.FORBIDDEN');
  });

  it('allows only an authenticated backend admin into admin', async () => {
    const { router } = setup('ADMIN');
    await router.navigateByUrl('/admin');
    expect(router.url).toBe('/admin');
  });

  it('reports an expired session or an unavailable backend', async () => {
    const { router, messages, auth } = setup(null);
    await router.navigateByUrl('/master');
    expect(messages.showError).toHaveBeenLastCalledWith('BACKEND_ACCESS.AUTH');
    auth.refreshSession.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }));
    await router.navigateByUrl('/master');
    expect(messages.showError).toHaveBeenLastCalledWith('BACKEND_ACCESS.ERROR');
  });

  it('blocks an Admin screen after the backend rejects the session with 401 or 403', async () => {
    const { router, messages, auth } = setup('ADMIN');
    await router.navigateByUrl('/admin');
    expect(router.url).toBe('/admin');

    await router.navigateByUrl('/catalog');
    auth.refreshSession.mockResolvedValueOnce(null);
    await router.navigateByUrl('/admin');
    expect(router.url).toBe('/catalog');
    expect(messages.showError).toHaveBeenLastCalledWith('BACKEND_ACCESS.AUTH');

    auth.refreshSession.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    await router.navigateByUrl('/admin');
    expect(router.url).toBe('/catalog');
    expect(messages.showError).toHaveBeenLastCalledWith('BACKEND_ACCESS.FORBIDDEN');
  });

  it('does not use a local role when the backend is not configured', async () => {
    const { router, messages, auth } = setup('ADMIN', false);
    await router.navigateByUrl('/admin');
    expect(router.url).toBe('/catalog');
    expect(auth.refreshSession).not.toHaveBeenCalled();
    expect(messages.showError).toHaveBeenCalledWith('BACKEND_ACCESS.UNAVAILABLE');
  });
});
