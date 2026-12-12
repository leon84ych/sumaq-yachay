import { Injectable } from '@angular/core';
import { GASMapperInterface } from '../../../../core/infrastructure/gas/gas-mapper-interface';
import {
  parseIdList,
  parseSyncStatus,
  serializeIdList,
} from '../../../../core/infrastructure/gas/gas-utils-mappers.mapper';
import { mapTagsToArray, mapTagsToString } from '../../../../shared/tag-picker/tag-picker.mapper';
import {
  domainTimestampsFromRaw,
  domainTimestampsToRaw,
  feedStateFromRaw,
  feedStateToRaw,
} from '../../shared/model/domain-shared-model';
import {
  BOOK_EVENT_DEFAULT_COLOR,
  BookEventRaw,
  BookEventRawValues,
  EventRecord,
} from './event-model';

@Injectable({ providedIn: 'root' })
export class BookEventGASMapper implements GASMapperInterface<
  EventRecord,
  BookEventRaw,
  BookEventRawValues
> {
  toRecord(raw: BookEventRaw): EventRecord {
    const secondaryCharacterIds = parseIdList(raw.secondaryCharacterIds);

    return {
      id: String(raw.id),
      bookId: raw.bookId ?? '',
      bookRow: Number(raw.bookRow ?? 0),
      itemRow: Number(raw.itemRow ?? 0),
      mainCharacterId: raw.mainCharacterId ?? '',
      secondaryCharacterIds,
      placeId: this.optionalString(raw.placeId),
      dateTimeStart: this.optionalString(raw.dateTimeStart),
      dateTimeEnd: this.optionalString(raw.dateTimeEnd),
      dateLabel: this.optionalString(raw.dateLabel),
      eventOrder: Number(raw.eventOrder ?? 0),
      event: raw.event ?? '',
      description: raw.description ?? '',
      color: raw.color ?? BOOK_EVENT_DEFAULT_COLOR,
      book: raw.book ?? '',
      author: raw.author ?? '',
      page: String(raw.page ?? ''),
      tags: mapTagsToArray(raw.tags),
      contributor: raw.contributor ?? '',
      syncStatus: parseSyncStatus(raw.syncStatus),
      ...domainTimestampsFromRaw(raw),
      ...feedStateFromRaw(raw),
    };
  }

  toRaw(record: EventRecord): BookEventRaw {
    return {
      id: record.id,
      bookId: record.bookId,
      bookRow: record.bookRow,
      itemRow: record.itemRow,
      mainCharacterId: record.mainCharacterId,
      secondaryCharacterIds: serializeIdList(record.secondaryCharacterIds),
      placeId: record.placeId,
      dateTimeStart: record.dateTimeStart,
      dateTimeEnd: record.dateTimeEnd,
      dateLabel: record.dateLabel,
      eventOrder: record.eventOrder,
      event: record.event,
      description: record.description,
      color: record.color,
      book: record.book,
      author: record.author,
      page: record.page,
      tags: mapTagsToString(record.tags),
      contributor: record.contributor,
      syncStatus: record.syncStatus,
      ...domainTimestampsToRaw(record),
      ...feedStateToRaw(record),
    };
  }

  toRowValues(record: EventRecord): BookEventRawValues {
    return [
      record.id,
      record.itemRow,
      record.mainCharacterId,
      serializeIdList(record.secondaryCharacterIds),
      record.placeId ?? '',
      record.dateTimeStart ?? '',
      record.dateTimeEnd ?? '',
      record.dateLabel ?? '',
      record.eventOrder,
      record.event,
      record.description,
      record.color,
      record.book ?? '',
      record.contributor,
      record.syncStatus,
      record.page ?? '',
    ];
  }

  private optionalString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }
}
