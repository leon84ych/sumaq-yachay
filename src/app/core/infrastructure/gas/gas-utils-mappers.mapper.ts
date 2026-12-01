import { Response, Role, Status, SyncStatus } from "../../../features/domain/shared/model/domain-shared-model";
import { GASResponseRaw } from "./gas-model.model";


//-----------------RESPONSE MAPPERS---------------------------

export function getResponse(responseRaw: GASResponseRaw<any>):Response<any> {
  
  return {
    ...responseRaw,
    status: parseResponseStatus(responseRaw.status),
    role: parseResponseRole(responseRaw.role)
  } as Response<any>; 
}


/**
 * 
 * @param value The retrieved value for Role
 * @returns Valid role or guest if none 
 */
export function parseResponseRole(value: unknown): Role {
  const validRoles: Role[] = ['admin', 'user', 'guest'];
  return validRoles.includes(value as Role) 
    ? (value as Role) 
    : 'guest'; 
}


/**
 * 
 * @param value The retrieved value for Status
 * @returns Valid status or 'error' if none
 */
export function parseResponseStatus(value: unknown): Status {
  const validStatuses: Status[] = ['success', 'error'];
  return validStatuses.includes(value as Status) 
    ? (value as Status) 
    : 'error';
}


export function mapStatus(status: string): Status {
    if (status === Status.SUCCESS || status === Status.ERROR) {
        return status;
    }
    throw new Error(`Unexpected book response status: ${status}`);
}

export function mapRole(role: string): Role {
    if (role === Role.ADMIN || role === Role.USER || role === Role.GUEST) {
        return role;
    }
    throw new Error(`Unexpected book response role: ${role}`);
}


/**
 * 
 * @param value retrieved value for Status
 * @returns Valid status or pending if none 
 */
export function parseSyncStatus(value: unknown): SyncStatus {
  const validStatuses: SyncStatus[] = ['synced', 'pending', 'error'];
  return validStatuses.includes(value as SyncStatus) 
    ? (value as SyncStatus) 
    : 'pending';
}


//-----------------ID LIST MAPPERS---------------------------

export const ID_LIST_SEPARATOR = '|';

/**
 * Parses a GAS id list cell ("id1|id2|id3") into an array of ids.
 * Arrays are accepted for legacy rows; corrupted Java array dumps ("[Ljava.lang.Object;@...") are dropped.
 */
export function parseIdList(value: unknown): string[] {
  const tokens = Array.isArray(value)
    ? value.map((id) => String(id ?? ''))
    : typeof value === 'string'
      ? value.split(ID_LIST_SEPARATOR)
      : [];
  const ids = tokens
    .map((id) => id.trim())
    .filter((id) => id && !id.startsWith('[Ljava.'));
  return [...new Set(ids)];
}

/** Serializes ids into a GAS id list cell ("id1|id2|id3"). */
export function serializeIdList(ids: readonly string[] | null | undefined): string {
  return parseIdList(ids ?? []).join(ID_LIST_SEPARATOR);
}

