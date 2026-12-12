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
import { AssociationRaw, AssociationRawValues, AssociationRecord } from './associations-model';

@Injectable({ providedIn: 'root' })
export class AssociationGASMapper implements GASMapperInterface<
  AssociationRecord,
  AssociationRaw,
  AssociationRawValues
> {
  toRecord(raw: AssociationRaw): AssociationRecord {
    return {
      id: String(raw.id),
      bookId: raw.bookId ?? '',
      bookRow: Number(raw.bookRow ?? 0),
      itemRow: Number(raw.itemRow ?? 0),
      sourceConceptId: raw.sourceConceptId ?? '',
      targetConceptId: raw.targetConceptId ?? '',
      relationType: raw.relationType ?? '',
      directed: raw.directed === true || String(raw.directed).toLowerCase() === 'true',
      description: raw.description ?? '',
      color: raw.color ?? '#735D78',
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

  toRaw(record: AssociationRecord): AssociationRaw {
    return {
      id: record.id,
      bookId: record.bookId,
      bookRow: record.bookRow,
      itemRow: record.itemRow,
      sourceConceptId: record.sourceConceptId,
      targetConceptId: record.targetConceptId,
      relationType: record.relationType,
      directed: record.directed,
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

  toRowValues(record: AssociationRecord): AssociationRawValues {
    return [
      record.id,
      record.itemRow,
      record.sourceConceptId,
      record.targetConceptId,
      record.relationType,
      record.directed,
      record.description,
      record.color,
      record.book ?? '',
      record.author ?? '',
      record.page ?? '',
      mapTagsToString(record.tags),
      record.contributor,
      record.syncStatus,
    ];
  }
}
