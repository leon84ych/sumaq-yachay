import type { DomainContextRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

export interface BookEventRaw extends DomainContextRaw {
  id: string;
  bookId: string;
  bookRow: number;
  itemRow: number;
  mainCharacterId: string;
  secondaryCharacterIds: string; // "id1|id2|id3"
  placeId?: string;
  dateTimeStart?: string;
  dateTimeEnd?: string;
  dateLabel?: string;
  eventOrder: number;
  event: string;
  description: string;
  color: string;
  page?: string | number;
  tags: string;
  contributor: string;
  syncStatus: string;
}

export interface EventRecord extends Feed {
  mainCharacterId: string;
  secondaryCharacterIds: string[];
  placeId?: string;
  dateTimeStart?: string;
  dateTimeEnd?: string;
  dateLabel?: string;
  eventOrder: number;
  event: string;
  description: string;
  color: string;
}

export type BookEventRawValues = [
  string,
  number,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  string,
  string,
  string,
  string,
  string,
  string,
];

export const BOOK_EVENT_DEFAULT_COLOR = '#D4A373';
