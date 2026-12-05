import type { DomainPageRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

export const CONCEPT_DEFINITION_MAX_LENGTH = 600;

/**
 * Raw representation of a concept as returned by the GAS backend
 */
export interface ConceptRaw extends DomainPageRaw {
  term: string;
  definition: string;
  category: string;
  source: string;
}

/**
 * Specific record model for domain concepts
 */
export interface ConceptRecord extends Feed {
  term: string;
  definition: string;
  category: string;
  source: string;
}

export type ConceptRawValues = [
  string, //id
  number, //itemRow
  string, //term
  string, //definition
  string, //category
  string, //source
  string, //tags
  string, //contributor
  string, //syncStatus
  string, //page
];

export const CONCEPT_NODE_CATEGORIES = [
  'theory-model',
  'phenomenon-process',
  'principle-axiom',
  'paradigm-school',
  'technical-construct',
  'other',
] as const;

export type ConceptNodeCategory = (typeof CONCEPT_NODE_CATEGORIES)[number];

export function isConceptNodeCategory(category: string | undefined): boolean {
  return CONCEPT_NODE_CATEGORIES.includes(category as ConceptNodeCategory);
}
