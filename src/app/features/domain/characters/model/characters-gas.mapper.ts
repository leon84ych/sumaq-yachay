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
import { CharacterRaw, CharacterRawValues, CharacterRecord } from './characters-model';

@Injectable({ providedIn: 'root' })
export class CharacterGASMapper implements GASMapperInterface<
  CharacterRecord,
  CharacterRaw,
  CharacterRawValues
> {
  toRecord(raw: CharacterRaw): CharacterRecord {
    return {
      id: String(raw.id),
      book: raw.book ?? '',
      author: raw.author ?? '',
      bookId: raw.bookId ?? '',
      bookRow: Number(raw.bookRow ?? 0),
      itemRow: Number(raw.itemRow ?? 0),
      name: raw.name ?? '',
      roleType: raw.roleType ?? 'supporting',
      role: raw.role,
      nature: raw.nature,
      description: raw.description,
      color: raw.color,
      page: String(raw.page ?? ''),
      tags: mapTagsToArray(raw.tags),
      contributor: raw.contributor ?? '',
      syncStatus: parseSyncStatus(raw.syncStatus),
      ...domainTimestampsFromRaw(raw),
      ...feedStateFromRaw(raw),
    };
  }

  toRaw(record: CharacterRecord): CharacterRaw {
    return {
      id: record.id,
      book: record.book,
      author: record.author,
      bookId: record.bookId,
      bookRow: record.bookRow,
      itemRow: record.itemRow,
      name: record.name,
      roleType: record.roleType,
      role: record.role ?? '',
      nature: record.nature,
      description: record.description,
      color: record.color,
      page: record.page ?? '',
      tags: mapTagsToString(record.tags),
      contributor: record.contributor,
      syncStatus: record.syncStatus,
      ...domainTimestampsToRaw(record),
      ...feedStateToRaw(record),
    };
  }

  toRowValues(record: CharacterRecord): CharacterRawValues {
    return [
      record.id,
      record.itemRow,
      record.name,
      record.roleType,
      record.role ?? '',
      record.nature ?? '',
      record.description ?? '',
      record.color ?? '',
      mapTagsToString(record.tags),
      record.contributor,
      record.syncStatus,
      record.page ?? '',
    ];
  }
}
