import type { DomainContextRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

export const GLOSSARY_PARTS_OF_SPEECH = [
  'Noun',
  'Adjective',
  'Verb',
  'Adverb',
  'Phrase',
  'Other',
] as const;

export type GlossaryPartOfSpeech = (typeof GLOSSARY_PARTS_OF_SPEECH)[number];

export interface GlossaryRaw extends DomainContextRaw {
  id: string;
  bookId: string;
  bookRow: number;
  itemRow: number;
  term: string;
  language: string;
  definition: string;
  partOfSpeech?: string;
  etymology?: string;
  synonyms?: string;
  contextSentence?: string;
  page?: string | number;
  tags: string;
  contributor: string;
  syncStatus: string;
}

export interface GlossaryRecord extends Feed {
  term: string;
  language: string;
  definition: string;
  partOfSpeech?: GlossaryPartOfSpeech;
  etymology?: string;
  synonyms?: string;
  contextSentence?: string;
}

export type GlossaryRawValues = [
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
  string,
];
