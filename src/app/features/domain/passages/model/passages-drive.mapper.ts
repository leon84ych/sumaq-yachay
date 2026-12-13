import { Injectable } from '@angular/core';
import { PersistenceMapper } from '../../../../core/infrastructure/persistence-mapper';
import { parseSyncStatus } from '../../../../core/infrastructure/persistence-mappers';
import { mapTagsToArray, mapTagsToString } from '../../../../shared/tag-picker/tag-picker.mapper';
import {
  domainTimestampsFromRaw,
  domainTimestampsToRaw,
  feedStateFromRaw,
  feedStateToRaw,
} from '../../shared/model/domain-shared-model';
import { PassageRaw, PassageRawValues, PassageRecord } from './passages-model';

@Injectable({
  providedIn: 'root',
})
export class PassageDriveMapper implements PersistenceMapper<
  PassageRecord,
  PassageRaw,
  PassageRawValues
> {
  toRecord(raw: PassageRaw): PassageRecord {
    return {
      id: String(raw.id),
      bookId: raw.bookId,
      bookRow: Number(raw.bookRow ?? 0),
      itemRow: Number(raw.itemRow ?? 0),
      title: raw.title ?? '',
      passageText: raw.passageText ?? '',
      book: raw.book ?? '',
      author: raw.author ?? '',
      // Drive returns 0/empty for passages without a page.
      page: raw.page === 0 ? '' : String(raw.page ?? ''),
      tags: mapTagsToArray(raw.tags),
      syncStatus: parseSyncStatus(raw.syncStatus),
      contributor: raw.contributor ?? '',
      ...domainTimestampsFromRaw(raw),
      ...feedStateFromRaw(raw),
    };
  }

  toRaw(record: PassageRecord): PassageRaw {
    return {
      id: record.id,
      bookId: record.bookId,
      bookRow: record.bookRow,
      itemRow: record.itemRow,
      title: record.title,
      passageText: record.passageText,
      book: record.book,
      author: record.author,
      page: record.page,
      tags: mapTagsToString(record.tags),
      syncStatus: record.syncStatus,
      contributor: record.contributor,
      ...domainTimestampsToRaw(record),
      ...feedStateToRaw(record),
    };
  }

  toRowValues(record: PassageRecord): PassageRawValues {
    return [
      record.id,
      record.itemRow,
      record.title,
      record.passageText,
      record.book ?? '',
      record.author ?? '',
      record.page ?? '',
      mapTagsToString(record.tags),
      record.contributor,
      record.syncStatus,
    ];
  }
}
