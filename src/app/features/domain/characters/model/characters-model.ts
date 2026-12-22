import type { DomainPageRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

export const CHARACTER_ROLE_TYPES = [
  'protagonist',
  'antagonist',
  'supporting',
  'historical',
  'mythical',
] as const;

export const CHARACTER_NATURES = ['historical', 'fictitious', 'inspired'] as const;

export type CharacterRoleType = (typeof CHARACTER_ROLE_TYPES)[number];
export type CharacterNature = (typeof CHARACTER_NATURES)[number];

export interface CharacterRaw extends DomainPageRaw {
  name: string;
  roleType: CharacterRoleType;
  role?: string;
  nature?: CharacterNature;
  description?: string;
  color?: string;
}

export interface CharacterRecord extends Feed {
  name: string;
  roleType: CharacterRoleType;
  role?: string;
  nature?: CharacterNature;
  description?: string;
  color?: string;
}

export type CharacterRawValues = [
  string,
  number,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];
