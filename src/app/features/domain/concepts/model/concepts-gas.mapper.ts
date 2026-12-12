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
import { ConceptRaw, ConceptRawValues, ConceptRecord } from './concepts-model';

@Injectable({
  providedIn: 'root',
})
export class ConceptGASMapper implements GASMapperInterface<
  ConceptRecord,
  ConceptRaw,
  ConceptRawValues
> {
  toRecord(raw: ConceptRaw): ConceptRecord {
    return {
      id: String(raw.id),
      book: raw.book ?? '',
      author: raw.author ?? '',
      bookId: raw.bookId,
      bookRow: Number(raw.bookRow ?? 0),
      itemRow: Number(raw.itemRow ?? 0),
      term: raw.term ?? '',
      definition: raw.definition ?? '',
      category: raw.category ?? '',
      page: String(raw.page ?? ''),
      tags: mapTagsToArray(raw.tags),
      syncStatus: parseSyncStatus(raw.syncStatus),
      contributor: raw.contributor ?? '',
      ...domainTimestampsFromRaw(raw),
      ...feedStateFromRaw(raw),
    };
  }

  toRaw(record: ConceptRecord): ConceptRaw {
    return {
      id: record.id,
      book: record.book,
      author: record.author,
      bookId: record.bookId,
      bookRow: record.bookRow,
      itemRow: record.itemRow,
      term: record.term,
      definition: record.definition,
      category: record.category,
      page: record.page ?? '',
      tags: mapTagsToString(record.tags),
      syncStatus: record.syncStatus,
      contributor: record.contributor,
      ...domainTimestampsToRaw(record),
      ...feedStateToRaw(record),
    };
  }

  toRowValues(record: ConceptRecord): ConceptRawValues {
    return [
      record.id,
      record.itemRow,
      record.term,
      record.definition,
      record.category,
      mapTagsToString(record.tags),
      record.contributor,
      record.syncStatus,
      record.page ?? '',
    ];
  }
}
