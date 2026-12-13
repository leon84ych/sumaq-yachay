import { Role, Status, SyncStatus } from '../../features/domain/shared/model/domain-shared-model';

export function parseResponseRole(value: unknown): Role {
  const roles: Role[] = ['admin', 'user', 'guest'];
  return roles.includes(value as Role) ? (value as Role) : 'guest';
}

export function parseResponseStatus(value: unknown): Status {
  const statuses: Status[] = ['success', 'error'];
  return statuses.includes(value as Status) ? (value as Status) : 'error';
}

export function mapStatus(status: string): Status {
  if (status === Status.SUCCESS || status === Status.ERROR) return status;
  throw new Error(`Unexpected persistence response status: ${status}`);
}

export function mapRole(role: string): Role {
  if (role === Role.ADMIN || role === Role.USER || role === Role.GUEST) return role;
  throw new Error(`Unexpected persistence response role: ${role}`);
}

export function parseSyncStatus(value: unknown): SyncStatus {
  const statuses: SyncStatus[] = ['synced', 'pending', 'error'];
  return statuses.includes(value as SyncStatus) ? (value as SyncStatus) : 'pending';
}

export const ID_LIST_SEPARATOR = '|';

export function parseIdList(value: unknown): string[] {
  const tokens = Array.isArray(value)
    ? value.map((id) => String(id ?? ''))
    : typeof value === 'string'
      ? value.split(ID_LIST_SEPARATOR)
      : [];
  const ids = tokens.map((id) => id.trim()).filter((id) => id && !id.startsWith('[Ljava.'));
  return [...new Set(ids)];
}

export function serializeIdList(ids: readonly string[] | null | undefined): string {
  return parseIdList(ids ?? []).join(ID_LIST_SEPARATOR);
}
