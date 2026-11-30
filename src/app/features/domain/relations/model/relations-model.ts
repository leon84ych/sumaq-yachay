import type { DomainContextRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

export interface RelationRaw extends DomainContextRaw {
  id: string;
  bookId: string;
  bookRow: number;
  itemRow: number;
  sourceCharacterId: string;
  targetCharacterId: string;
  relationType: string;
  directed: boolean | string;
  description: string;
  color: string;
  page?: string | number;
  tags: string;
  contributor: string;
  syncStatus: string;
}

export interface RelationRecord extends Feed {
  sourceCharacterId: string;
  targetCharacterId: string;
  relationType: string;
  directed: boolean;
  description: string;
  color: string;
}

export type RelationRawValues = [
  string,
  number,
  string,
  string,
  string,
  boolean,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export const RELATION_DEFAULT_COLOR = '#D4A373';

export function getRelationTypeSuggestions(
  relations: readonly Pick<RelationRecord, 'relationType'>[],
): string[] {
  return [...new Set(relations.map((relation) => relation.relationType.trim()).filter(Boolean))];
}
