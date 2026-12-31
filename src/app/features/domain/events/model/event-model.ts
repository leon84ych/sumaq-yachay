import { parseIdList } from '../../../../core/infrastructure/persistence-mappers';
import type { DomainPageRaw } from '../../shared/model/domain-shared-model';
import { Feed } from '../../shared/model/domain-shared-model';

export interface BookEventRaw extends DomainPageRaw {
  mainCharacterId: string;
  secondaryCharacterIds: string; // "id1|id2|id3"
  placeId?: string;
  followsEventIds?: string; // "id1|id2|id3"
  /** Former single-origin column. */
  followsEventId?: string;
  dateTimeStart?: string;
  dateTimeEnd?: string;
  dateLabel?: string;
  eventOrder: number;
  event: string;
  description: string;
  color: string;
}

export interface EventRecord extends Feed {
  mainCharacterId: string;
  secondaryCharacterIds: string[];
  placeId?: string;
  /** The events this one originates from; several events may share them. */
  followsEventIds?: string[];
  /** Single origin of records saved before several were allowed. */
  followsEventId?: string;
  dateTimeStart?: string;
  dateTimeEnd?: string;
  dateLabel?: string;
  eventOrder: number;
  event: string;
  description: string;
  color: string;
}

export function originEventIds(event: {
  followsEventIds?: string | string[];
  followsEventId?: string;
}): string[] {
  return parseIdList(event.followsEventIds || event.followsEventId);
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
  string,
  number,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export const BOOK_EVENT_DEFAULT_COLOR = '#D4A373';
