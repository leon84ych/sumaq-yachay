import type { DomainPageRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

export const CONCEPT_DEFINITION_MAX_LENGTH = 600;

/**
 * Raw representation of a concept as returned by the Drive backend
 */
export interface ConceptRaw extends DomainPageRaw {
  term: string;
  definition: string;
  category: string;
}

/**
 * Specific record model for domain concepts
 */
export interface ConceptRecord extends Feed {
  term: string;
  definition: string;
  category: string;
}

export type ConceptRawValues = [
  string, //id
  number, //itemRow
  string, //term
  string, //definition
  string, //category
  string, //tags
  string, //contributor
  string, //syncStatus
  string, //page
];
