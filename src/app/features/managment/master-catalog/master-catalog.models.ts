import { BookThema } from '../../catalog/book/models/book-item.model';

export interface MasterBook {
  id: string;
  isbn: string;
  name: string;
  subtitle?: string;
  author: string;
  publisher?: string;
  language: string;
  language2?: string;
  year?: number;
  firstPublishedYear?: number;
  country?: string;
  thema: BookThema;
  description?: string;
  /** 0 means unknown. */
  pages: number;
  rawCategories: string[];
  workKey?: string;
  coverUrl?: string;
  userCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
  contributorId?: string;
  contributorUsername?: string;
  /** Absent while the book is unreviewed. */
  reviewerId?: string;
  reviewerUsername?: string;
}

/** Editable values; `null` clears an optional field. */
export interface MasterBookFields {
  name: string;
  subtitle: string | null;
  author: string;
  publisher: string | null;
  language: string;
  language2: string | null;
  year: number | null;
  firstPublishedYear: number | null;
  country: string | null;
  thema: BookThema;
  description: string | null;
  pages: number;
  rawCategories: string[];
  workKey: string | null;
  coverUrl: string | null;
}

type RequiredField = 'name' | 'author' | 'language';

export type MasterBookCreate = { isbn: string } & Pick<MasterBookFields, RequiredField> &
  Partial<Omit<MasterBookFields, RequiredField>>;

export type MasterBookPatch = Partial<MasterBookFields>;

export interface MasterBookFieldError {
  field: string;
  message: string;
}
