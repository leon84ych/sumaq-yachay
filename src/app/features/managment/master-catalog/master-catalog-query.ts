import { Params } from '@angular/router';

export const PRIMARY_FILTERS = ['search', 'isbn', 'name', 'author', 'publisher'] as const;

export const ADVANCED_FILTERS = [
  'subject',
  'subtitle',
  'language',
  'language2',
  'country',
  'workKey',
  'description',
  'year',
  'firstPublishedYear',
  'pages',
  'id',
] as const;

/** Filters only offered to librarians and admins. */
export const REVIEWER_FILTERS = [
  'contributorUsername',
  'reviewerUsername',
  'contributorId',
  'reviewerId',
  'approved',
] as const;

export const MASTER_FILTERS = [...PRIMARY_FILTERS, ...ADVANCED_FILTERS, ...REVIEWER_FILTERS];
export const NUMERIC_FILTERS: readonly MasterFilterKey[] = ['year', 'firstPublishedYear', 'pages'];
export const PAGE_SIZES = [25, 50, 100, 200] as const;
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE = 100_000;

export type MasterFilterKey = (typeof MASTER_FILTERS)[number];
export type MasterBookFilters = Partial<Record<MasterFilterKey, string>>;
export interface MasterQuery {
  page: number;
  pageSize: number;
  filters: MasterBookFilters;
}

/** Reads the URL, dropping values the backend would reject or the user may not use. */
export function parseMasterQuery(params: Params, canReview: boolean): MasterQuery {
  const filters: MasterBookFilters = {};
  for (const key of MASTER_FILTERS) {
    const value = String(params[key] ?? '').trim();
    if (!value) continue;
    if (!canReview && (REVIEWER_FILTERS as readonly string[]).includes(key)) continue;
    if (NUMERIC_FILTERS.includes(key) && !/^\d{1,9}$/.test(value)) continue;
    if (key === 'approved' && value !== 'true' && value !== 'false') continue;
    filters[key] = value;
  }
  const page = Number(params['page']);
  const pageSize = Number(params['pageSize']);
  // Preserve links to the former review queue.
  if (canReview && params['tab'] === 'review') filters.approved = 'false';
  return {
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
    pageSize: (PAGE_SIZES as readonly number[]).includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
    filters,
  };
}

export function toQueryParams(query: MasterQuery): Params {
  return {
    ...query.filters,
    ...(query.page > 1 ? { page: query.page } : {}),
    ...(query.pageSize !== DEFAULT_PAGE_SIZE ? { pageSize: query.pageSize } : {}),
  };
}
