import { HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { BeFeatureApiService } from '../../../core/infrastructure/be-api/be-feature-api.service';
import { AdminProfilesApiService } from './admin-profiles-api.service';

describe('AdminProfilesApiService', () => {
  const setup = () => {
    const api = {
      request: vi.fn(),
      requestNoContent: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [AdminProfilesApiService, { provide: BeFeatureApiService, useValue: api }],
    });
    return { service: TestBed.inject(AdminProfilesApiService), api };
  };

  it('uses the unified paginated account response and preserves false-valued filters', async () => {
    const { service, api } = setup();
    const accountPage = {
      items: [{ id: 'account-1', role: 'USER', banned: false }],
      currentPage: 2,
      totalItems: 51,
      totalPages: 2,
    };
    api.request.mockResolvedValue(accountPage);

    await expect(service.list(2, 50)).resolves.toEqual(accountPage);
    expect(api.request).toHaveBeenLastCalledWith(
      'GET',
      '/api/v1/admin/profiles',
      null,
      new HttpParams().set('page', 2).set('pageSize', 50),
    );

    await service.search({
      id: ' account-1 ',
      banned: false,
      subscriptionExpiresOn: '2030-12-31',
      username: 'read',
      sortBy: 'lastLoginAt',
      direction: 'DESC',
      page: 1,
      pageSize: 100,
    });
    const params = api.request.mock.calls[1][3] as HttpParams;
    expect(api.request.mock.calls[1][1]).toBe('/api/v1/admin/profiles/search');
    expect(params.get('id')).toBe('account-1');
    expect(params.get('banned')).toBe('false');
    expect(params.get('subscriptionExpiresOn')).toBe('2030-12-31');
    expect(params.get('username')).toBe('read');
    expect(params.get('direction')).toBe('DESC');
    expect(params.get('pageSize')).toBe('100');
  });

  it('encodes account IDs and updates the existing account only', async () => {
    const { service, api } = setup();
    await service.get('account/id');
    expect(api.request).toHaveBeenLastCalledWith('GET', '/api/v1/admin/profiles/account%2Fid');
    await service.updateProfile('account/id', {
      username: 'reader',
      bio: 'Links may be included.',
      countryCode: 'PER',
      city: 'Cusco',
      profession: null,
      birthDate: null,
      showAge: false,
      visibility: 'PRIVATE',
    });
    expect(api.request).toHaveBeenLastCalledWith(
      'PUT',
      '/api/v1/admin/profiles/account%2Fid',
      expect.objectContaining({ username: 'reader', showAge: false }),
    );
  });

  it('maps separate role, ban, subscription, and soft-deactivation operations', async () => {
    const { service, api } = setup();
    await service.setLibrarian('id', true);
    expect(api.requestNoContent).toHaveBeenLastCalledWith(
      'PUT',
      '/api/v1/admin/profiles/id/librarian',
    );
    await service.setLibrarian('id', false);
    expect(api.requestNoContent).toHaveBeenLastCalledWith(
      'DELETE',
      '/api/v1/admin/profiles/id/librarian',
    );
    await service.setBanned('id', true);
    expect(api.requestNoContent).toHaveBeenLastCalledWith('PUT', '/api/v1/admin/profiles/id/ban');
    await service.setBanned('id', false);
    expect(api.requestNoContent).toHaveBeenLastCalledWith(
      'DELETE',
      '/api/v1/admin/profiles/id/ban',
    );
    await service.setSubscription('id', '2030-12-31');
    expect(api.requestNoContent).toHaveBeenLastCalledWith(
      'PUT',
      '/api/v1/admin/profiles/id/subscription',
      { subscriptionExpiresOn: '2030-12-31' },
    );
    await service.clearSubscription('id');
    expect(api.requestNoContent).toHaveBeenLastCalledWith(
      'DELETE',
      '/api/v1/admin/profiles/id/subscription',
    );
    await service.deactivate('id');
    expect(api.requestNoContent).toHaveBeenLastCalledWith('DELETE', '/api/v1/admin/profiles/id');
  });
});
