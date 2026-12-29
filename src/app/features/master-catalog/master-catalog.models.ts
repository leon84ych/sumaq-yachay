import { BookThema } from '../catalog/book/models/book-item.model';

export interface MasterBook {
  id: string;
  isbn: string;
  name: string;
  subtitle: string | null;
  author: string;
  publisher: string | null;
  language: string;
  language2: string | null;
  year: number | null;
  firstPublishedYear: number | null;
  country: string | null;
  thema: BookThema | null;
  pages: number | null;
  rawCategories: string[] | null;
  workKey: string | null;
  coverUrl: string | null;
  userCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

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
  thema: BookThema | null;
  pages: number | null;
  rawCategories: string[] | null;
  workKey: string | null;
  coverUrl: string | null;
}

export interface MasterBookCreate extends MasterBookFields {
  isbn: string;
}

export type MasterBookPatch = Partial<MasterBookFields>;
