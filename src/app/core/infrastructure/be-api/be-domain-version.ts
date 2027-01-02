export interface BackendDomainVersion {
  bookId: string;
  domain: string;
  id: string;
  contentVersion: number;
  feedVersion: number;
}

const versions = new WeakMap<object, BackendDomainVersion>();

export function backendDomainVersionKey(bookId: string, domain: string, id: string): string {
  return `backend-domain-version:${JSON.stringify([bookId, domain, id])}`;
}

export function attachBackendVersion<T extends object>(
  record: T,
  version: BackendDomainVersion,
): T {
  versions.set(record, version);
  return record;
}

export function copyBackendVersion<T extends object>(record: T, source: object): T {
  const version = versions.get(source);
  if (version) versions.set(record, version);
  return record;
}

export function getBackendVersion(record: object): BackendDomainVersion | undefined {
  return versions.get(record);
}
