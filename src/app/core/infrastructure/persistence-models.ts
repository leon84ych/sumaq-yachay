import { BookRaw } from '../../features/catalog/book/models/book-item.model';

export interface PaginatedPersistenceResponse<T> {
  row?: number;
  sheetName: string;
  page: number;
  pageSize: number;
  totalRows: number;
  totalPages: number;
  rows: T[];
}

export interface SheetNamesRaw {
  sheets: Array<{ index: number; name: string; rows?: Record<string, unknown>[] }>;
}

export interface SheetInfoRaw {
  id: string;
  index: number;
  count: number;
}

export interface BookInfoRaw {
  id: BookRaw;
  sheets: SheetInfoRaw[];
}

export interface CreateDomainResponseRaw {
  row: number;
  createdSheet: string;
  status: string;
}
