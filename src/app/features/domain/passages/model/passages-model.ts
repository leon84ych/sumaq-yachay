import type { DomainPageRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

/**
 * Raw representation of a passage as returned by the Drive backend
 */
export interface PassageRaw extends DomainPageRaw {
  title: string;
  passageText: string;
}

/**
 * Specific record model for domain passages
 */
export interface PassageRecord extends Feed {
  title: string;
  passageText: string;
}

export type PassageRawValues = [
  string, //id
  number, //itemRow
  string, //title
  string, //passageText
  string, //book
  string, //author
  string, //page
  string, //tags
  string, //contributor
  string, //syncStatus
];

export const PASSAGE_TEXT_MAX_LENGTH = 5000;
