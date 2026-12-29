import { describe, expect, it } from 'vitest';
import { PermissionService } from './permission.service';

describe('PermissionService', () => {
  it('defaults to guest and denies operations', () => {
    const service = new PermissionService();

    expect(service.role()).toBe('guest');
    expect(service.validatePermission(service.role(), 'GET_CATALOG')).toBe(false);
    expect(service.validatePermission(service.role(), 'GET_PAGINATED_ROWS')).toBe(false);
    expect(service.validatePermission(service.role(), 'CREATE_ROW')).toBe(false);
  });

  it('normalizes the legacy admin role to user', () => {
    const service = new PermissionService();
    service.setRole('admin');

    expect(service.role()).toBe('user');
    expect(service.validatePermission(service.role(), 'CREATE_BOOK')).toBe(true);
    expect(service.validatePermission(service.role(), 'UPDATE_BOOK')).toBe(true);
    expect(service.validatePermission(service.role(), 'CREATE_DOMAIN')).toBe(true);
    expect(service.validatePermission(service.role(), 'DELETE_DOMAIN')).toBe(true);
    expect(service.validatePermission(service.role(), 'CREATE_ROW')).toBe(true);
    expect(service.validatePermission(service.role(), 'DELETE_ROW')).toBe(true);
    expect(service.validatePermission(service.role(), 'DELETE_BOOK')).toBe(true);
  });

  it('allows user to perform all supported operations', () => {
    const service = new PermissionService();
    service.setRole('user');

    expect(service.validatePermission(service.role(), 'GET_SHEETS_NAMES')).toBe(true);
    expect(service.validatePermission(service.role(), 'CREATE_BOOK')).toBe(true);
    expect(service.validatePermission(service.role(), 'UPDATE_BOOK')).toBe(true);
    expect(service.validatePermission(service.role(), 'DELETE_BOOK')).toBe(true);
    expect(service.validatePermission(service.role(), 'CREATE_ROW')).toBe(true);
    expect(service.validatePermission(service.role(), 'DELETE_ROW')).toBe(true);
  });

  it('preserves personal catalog permissions for backend librarians', () => {
    const service = new PermissionService();
    service.setRole('LIBRARIAN');
    expect(service.role()).toBe('user');
    expect(service.validatePermission(service.role(), 'CREATE_BOOK')).toBe(true);
  });

  it('falls back to guest for an unknown backend role or operation', () => {
    const service = new PermissionService();
    service.setRole('owner');

    expect(service.role()).toBe('guest');
    expect(service.validatePermission(service.role(), 'UNKNOWN_OPERATION')).toBe(false);
  });
});
