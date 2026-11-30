import type { DomainContextRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

/**
 * Raw representation of a quote as returned by the GAS backend
 */
export interface QuoteRaw extends DomainContextRaw {
  id: string;
  bookId: string;
  bookRow: number;
  itemRow: number;
  quote: string;
  analysis: string;
  page?: string | number;
  tags: string;
  syncStatus: string;
  contributor: string;
}

/**
 * Specific record model for domain quotes
 */
export interface QuoteRecord extends Feed {
  quote: string;
  analysis: string;
}

export type QuoteRawValues = [
  string, //id
  number, //itemRow
  string, //quote
  string, //analysis
  string, //book
  string, //author
  string, //page
  string, //tags
  string, //contributor
  string, //syncStatus
];
