export interface BackendPage<T> {
  rows: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}
