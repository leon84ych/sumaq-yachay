import { Injectable } from '@angular/core';
import { GASMapperInterface } from '../../../../core/infrastructure/gas/gas-mapper-interface';
import { parseSyncStatus } from '../../../../core/infrastructure/gas/gas-utils-mappers.mapper';
import { mapTagsToArray, mapTagsToString } from '../../../../shared/tag-picker/tag-picker.mapper';
import {
  domainTimestampsFromRaw,
  domainTimestampsToRaw,
  feedStateFromRaw,
  feedStateToRaw,
} from '../../shared/model/domain-shared-model';
import { PLACE_DEFAULT_COLOR, PlaceRaw, PlaceRawValues, PlaceRecord } from './places-model';

@Injectable({ providedIn: 'root' })
export class PlaceGASMapper implements GASMapperInterface<PlaceRecord, PlaceRaw, PlaceRawValues> {
  toRecord(raw: PlaceRaw): PlaceRecord {
    return {
      id: String(raw.id),
      book: raw.book ?? '',
      author: raw.author ?? '',
      bookId: raw.bookId ?? '',
      bookRow: Number(raw.bookRow ?? 0),
      itemRow: Number(raw.itemRow ?? 0),
      name: raw.name ?? '',
      type: raw.type ?? 'city',
      nature: raw.nature ?? 'real',
      coordinates: raw.coordinates,
      color: raw.color || PLACE_DEFAULT_COLOR,
      description: raw.description,
      source: raw.source,
      page: String(raw.page ?? ''),
      tags: mapTagsToArray(raw.tags),
      contributor: raw.contributor ?? '',
      syncStatus: parseSyncStatus(raw.syncStatus),
      ...domainTimestampsFromRaw(raw),
      ...feedStateFromRaw(raw),
    };
  }

  toRaw(record: PlaceRecord): PlaceRaw {
    return {
      id: record.id,
      book: record.book,
      author: record.author,
      bookId: record.bookId,
      bookRow: record.bookRow,
      itemRow: record.itemRow,
      name: record.name,
      type: record.type,
      nature: record.nature,
      coordinates: record.coordinates,
      color: record.color,
      description: record.description,
      source: record.source,
      page: record.page ?? '',
      tags: mapTagsToString(record.tags),
      contributor: record.contributor,
      syncStatus: record.syncStatus,
      ...domainTimestampsToRaw(record),
      ...feedStateToRaw(record),
    };
  }

  toRowValues(record: PlaceRecord): PlaceRawValues {
    return [
      record.id,
      record.itemRow,
      record.name,
      record.type,
      record.nature,
      record.coordinates ?? '',
      record.color,
      record.description ?? '',
      record.source ?? '',
      mapTagsToString(record.tags),
      record.contributor,
      record.syncStatus,
      record.page ?? '',
    ];
  }
}
