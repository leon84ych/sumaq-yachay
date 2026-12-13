import type { DomainPageRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

export const QUOTE_TEXT_MAX_LENGTH = 400;
export const QUOTE_ANALYSIS_MAX_LENGTH = 600;
export const QUOTE_TITLE_MAX_LENGTH = 120;

/**
 * Raw representation of a quote as returned by the Drive backend
 */
export interface QuoteRaw extends DomainPageRaw {
  title?: string;
  quote: string;
  analysis: string;
}

/**
 * Specific record model for domain quotes
 */
export interface QuoteRecord extends Feed {
  title?: string;
  quote: string;
  analysis: string;
}

export type QuoteRawValues = [
  string, //id
  number, //itemRow
  string, //title
  string, //quote
  string, //analysis
  string, //book
  string, //author
  string, //page
  string, //tags
  string, //contributor
  string, //syncStatus
];
