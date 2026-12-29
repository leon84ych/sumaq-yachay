import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { BeAuthApiService } from '../../core/infrastructure/be-api/be-auth-api.service';
import { AdminProfile, AdminProfilesApiService } from './admin-profiles-api.service';
import { AdminProfilesComponent } from './admin-profiles.component';

describe('AdminProfilesComponent', () => {
  async function setup() {
    const session = signal({ id: 'self', role: 'ADMIN' });
    const rows: AdminProfile[] = [
      { id: 'self', email: 'self@example.test', displayName: null, role: 'ADMIN' },
      { id: 'other-admin', email: 'admin@example.test', displayName: null, role: 'ADMIN' },
      { id: 'user', email: 'user@example.test', displayName: 'Reader', role: 'USER' },
    ];
    const api = {
      list: vi.fn().mockResolvedValue({ rows, page: 1, pageSize: 50, totalItems: 60, totalPages: 2 }),
      get: vi.fn().mockResolvedValue(rows[2]),
      setLibrarian: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [AdminProfilesComponent, TranslocoTestingModule.forRoot({
        langs: { en: { ADMIN: { TITLE: 'Account roles' } } },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [
        { provide: BeAuthApiService, useValue: { session } },
        { provide: AdminProfilesApiService, useValue: api },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AdminProfilesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, api, session, rows };
  }

  it('lists and views accounts, paginates, and protects admins', async () => {
    const { component, api, rows } = await setup();
    expect(component.eligible(rows[0])).toBe(false);
    expect(component.eligible(rows[1])).toBe(false);
    expect(component.eligible(rows[2])).toBe(true);
    await component.view(rows[2]);
    expect(api.get).toHaveBeenCalledWith('user');
    expect(component.selected()?.role).toBe('USER');
    await component.load(2);
    expect(api.list).toHaveBeenLastCalledWith(2, 50);
  });

  it('requires confirmation and updates the displayed role from grant and revoke responses', async () => {
    const { component, api, rows } = await setup();
    const librarian = { ...rows[2], role: 'LIBRARIAN' as const };
    api.setLibrarian.mockResolvedValueOnce(librarian).mockResolvedValueOnce(rows[2]);
    component.requestChange(rows[2]);
    expect(api.setLibrarian).not.toHaveBeenCalled();
    await component.confirmChange();
    expect(api.setLibrarian).toHaveBeenLastCalledWith('user', true);
    expect(component.page()?.rows[2].role).toBe('LIBRARIAN');
    component.requestChange(librarian);
    await component.confirmChange();
    expect(api.setLibrarian).toHaveBeenLastCalledWith('user', false);
    expect(component.page()?.rows[2].role).toBe('USER');
  });

  it('hides account data and reports a 403 after permissions are revoked', async () => {
    const { component, api, rows } = await setup();
    api.setLibrarian.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    component.requestChange(rows[2]);
    await component.confirmChange();
    expect(component.page()).toBeNull();
    expect(component.error()).toBe('BACKEND_ACCESS.FORBIDDEN');
  });

  it('reports a missing account when viewing its role', async () => {
    const { component, api, rows } = await setup();
    api.get.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));
    await component.view(rows[2]);
    expect(component.selected()).toBeNull();
    expect(component.error()).toBe('BACKEND_ACCESS.NOT_FOUND');
  });

  it('does not submit a pending change after the current role changes', async () => {
    const { component, api, rows, session } = await setup();
    component.requestChange(rows[2]);
    session.set({ id: 'self', role: 'USER' });
    await component.confirmChange();
    expect(api.setLibrarian).not.toHaveBeenCalled();
  });
});
