import type { DomainPageRaw } from '../../shared/model/domain-shared-model';
import { Domain } from '../../shared/model/domain-shared-model';

export const NOTE_TYPES = ['Idea', 'Critic', 'Guess'] as const;
export type NoteType = string;

export const NOTES_TEXT_MAX_LENGTH = 4000;

export interface NoteRaw extends DomainPageRaw {
  title: string;
  type: string;
  text: string;
  color: string;
}

export interface NoteRecord extends Domain {
  title: string;
  type: NoteType;
  text: string;
  color: string;
}

export type NoteRawValues = [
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
  string,
  string,
];