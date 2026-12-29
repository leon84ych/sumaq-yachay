import { Injectable, signal } from '@angular/core';

export type UserRole = 'user' | 'guest';

const OPERATION_ROLE_MAP = new Map<string, readonly UserRole[]>([
  ['GET_CATALOG', ['user']],
  ['GET_SHEETS_NAMES', ['user']],
  ['GET_PAGINATED_ROWS', ['user']],
  ['GET_HEALTH', ['user']],
  ['CREATE_BOOK', ['user']],
  ['UPDATE_BOOK', ['user']],
  ['DELETE_BOOK', ['user']],
  ['CREATE_DOMAIN', ['user']],
  ['DELETE_DOMAIN', ['user']],
  ['CREATE_ROW', ['user']], //TODO update, add UPDATE_ROW
  ['DELETE_ROW', ['user']],
]);

const USER_ROLES = new Set<UserRole>(['user', 'guest']);

@Injectable({ providedIn: 'root' })
export class PermissionService {
  readonly role = signal<UserRole>('guest');

  setRole(role: unknown): void {
    const normalizedRole = typeof role === 'string' ? role.toLowerCase() : '';
    if (normalizedRole === 'admin' || normalizedRole === 'librarian') {
      this.role.set('user');
      return;
    }
    this.role.set(
      USER_ROLES.has(normalizedRole as UserRole) ? (normalizedRole as UserRole) : 'guest',
    );
  }

  validatePermission(role: string, operation: string): boolean {
    const allowedRoles = OPERATION_ROLE_MAP.get(operation.toUpperCase());
    return allowedRoles?.includes(role.toLowerCase() as UserRole) ?? false;
  }
}
