import type { DomainName } from '../../../catalog/book-detail/models/domain-sheet-config';

let lastDomainIdTimestamp = 0;

export function createDomainId(bookId: string, domain: DomainName): string {
  lastDomainIdTimestamp = Math.max(Date.now(), lastDomainIdTimestamp + 1);
  return `${bookId}_${domain}_${lastDomainIdTimestamp}`;
}

export type SyncStatus = 'synced' | 'pending' | 'error';

export const SyncStatus = {
  SYNCED: 'synced' as const,
  PENDING: 'pending' as const,
  ERROR: 'error' as const,
} as const;

export type Status = 'success' | 'error';

export const Status = {
  SUCCESS: 'success' as const,
  ERROR: 'error' as const,
} as const;

export type Role = 'admin' | 'user' | 'guest';

export const Role = {
  ADMIN: 'admin' as const,
  USER: 'user' as const,
  GUEST: 'guest' as const,
} as const;

export interface Domain extends Record<string, unknown> {
  id: string; //unique identifier for the domain entry
  bookId: string; //stores the book ID associated with this domain sheet
  bookRow: number; //row number of this book in master index
  book?: string; //catalog book name
  author?: string; //catalog book author
  tags: string[]; //list of tags associated with this domain sheet
  contributor: string; //stores the contributor of this domain sheet
  syncStatus: SyncStatus; //indicates the synchronization status of this domain sheet
  itemRow: number; //row number of this entry in domain sheet
  page?: string; //page or page range in the book
  created?: Date; //device timestamp when the entry was first created
  updated?: Date; //device timestamp of the most recent entry change
}

export interface DomainContextRaw {
  book?: string;
  author?: string;
}

export interface DomainRaw extends DomainContextRaw, FeedRawState {
  id: string;
  bookId: string;
  bookRow: number;
  itemRow: number;
  tags: string;
  contributor: string;
  syncStatus: string;
  created?: string;
  updated?: string;
}

export interface DomainPageRaw extends DomainRaw {
  page?: string | number;
}

export interface FeedState {
  affinity?: number; // indicates the interest for the item by the user
  forgotten?: number; // indicates the number of times the feed item was forgotten
  recalled?: number; // indicates the number of times the feed item was recalled
  interval?: number; // indicates the interval for the feed item in days
  easeFactor?: number; // indicates the ease factor of growth of the interval
  complexity?: number; // indicates the complexity level of the learnable item between 1 and 10
  lastSeen?: Date; // indicates the last seen date of the feed item
  lastReview?: Date; // indicates the last interaction date for the feed item
}

export interface Feed extends Domain, FeedState {}

export interface FeedRawState {
  affinity?: string | number;
  forgotten?: string | number;
  recalled?: string | number;
  interval?: string | number;
  easeFactor?: string | number;
  complexity?: string | number;
  lastSeen?: string;
  lastReview?: string;
}

export interface Learnable extends Domain {
  interval?: number; // indicates the interval for the learnable item in days
  easeFactor?: number; // indicates the ease factor of growth of the interval
  complexity?: number; // indicates the complexity level of the learnable item between 1 and 10
  repetitions?: number; // indicates the number of successfull repetitions
  lastReview?: Date; // indicates the date of the last review of the learnable item
  history?: LearnableHistory[]; // indicates the history of reviews for the learnable item
}

export function parseDomainTimestamp(value: unknown): Date | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function serializeDomainTimestamp(value: Date | undefined): string | undefined {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return undefined;
  return value.toISOString();
}

export function domainTimestampsFromRaw(
  raw: Pick<DomainRaw, 'created' | 'updated'>,
): Pick<Domain, 'created' | 'updated'> {
  const created = parseDomainTimestamp(raw.created);
  const updated = parseDomainTimestamp(raw.updated);
  return {
    ...(created ? { created } : {}),
    ...(updated ? { updated } : {}),
  };
}

export function domainTimestampsToRaw(
  record: Pick<Domain, 'created' | 'updated'>,
): Pick<DomainRaw, 'created' | 'updated'> {
  const created = serializeDomainTimestamp(record.created);
  const updated = serializeDomainTimestamp(record.updated);
  return {
    ...(created ? { created } : {}),
    ...(updated ? { updated } : {}),
  };
}

export function feedStateFromRaw(raw: FeedRawState): FeedState {
  return {
    ...optionalNumber('affinity', raw.affinity),
    ...optionalNumber('forgotten', raw.forgotten),
    ...optionalNumber('recalled', raw.recalled),
    ...optionalNumber('interval', raw.interval),
    ...optionalNumber('easeFactor', raw.easeFactor),
    ...optionalNumber('complexity', raw.complexity),
    ...optionalDate('lastSeen', raw.lastSeen),
    ...optionalDate('lastReview', raw.lastReview),
  };
}

export function feedStateToRaw(record: Record<string, unknown>): FeedRawState {
  return {
    ...finiteNumber('affinity', record['affinity']),
    ...finiteNumber('forgotten', record['forgotten']),
    ...finiteNumber('recalled', record['recalled']),
    ...finiteNumber('interval', record['interval']),
    ...finiteNumber('easeFactor', record['easeFactor']),
    ...finiteNumber('complexity', record['complexity']),
    ...isoDate('lastSeen', record['lastSeen']),
    ...isoDate('lastReview', record['lastReview']),
  };
}

function optionalNumber(key: keyof FeedState, value: unknown): Partial<FeedState> {
  if (value === '' || value == null) return {};
  const number = Number(value);
  return Number.isFinite(number) ? { [key]: number } : {};
}

function optionalDate(key: keyof FeedState, value: unknown): Partial<FeedState> {
  const date = parseDomainTimestamp(value);
  return date ? { [key]: date } : {};
}

function finiteNumber(key: keyof FeedState, value: unknown): FeedRawState {
  return typeof value === 'number' && Number.isFinite(value) ? { [key]: value } : {};
}

function isoDate(key: keyof FeedState, value: unknown): FeedRawState {
  const serialized = serializeDomainTimestamp(value instanceof Date ? value : undefined);
  return serialized ? { [key]: serialized } : {};
}

export interface LearnableHistory {
  id: string;
  learnableId: string; // references the associated learnable item
  reviewDate: Date; // indicates the date of this review in the learnable history
  outcome: 'success' | 'failure'; // indicates the outcome of this review in the learnable history
}

/**
 * Response wrapper to all request to the server
 */
export interface Response<T> {
  status: Status;
  message: string;
  email: string;
  role: Role;
  data: T;
}

export interface PaginatedResponse<T> {
  domain: string;
  page: number;
  pageSize: number;
  totalRows: number;
  totalPages: number;
  rows: T[];
}
