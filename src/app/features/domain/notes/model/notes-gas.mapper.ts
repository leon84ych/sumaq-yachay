import { Injectable } from '@angular/core';
import { GASMapperInterface } from '../../../../core/infrastructure/gas/gas-mapper-interface';
import { parseSyncStatus } from '../../../../core/infrastructure/gas/gas-utils-mappers.mapper';
import { mapTagsToArray, mapTagsToString } from '../../../../shared/tag-picker/tag-picker.mapper';
import {
  domainTimestampsFromRaw,
  domainTimestampsToRaw,
} from '../../shared/model/domain-shared-model';
import { NOTE_TYPES, NoteRaw, NoteRawValues, NoteRecord } from './notes-model';

@Injectable({ providedIn: 'root' })
export class NoteGASMapper implements GASMapperInterface<NoteRecord, NoteRaw, NoteRawValues> {
  toRecord(raw: NoteRaw): NoteRecord {
    const type = NOTE_TYPES.find((candidate) => candidate === raw.type) ?? 'Idea';
    return {
      id: String(raw.id),
      bookId: raw.bookId,
      bookRow: Number(raw.bookRow ?? 0),
      itemRow: Number(raw.itemRow ?? 0),
      title: raw.title ?? '',
      type,
      text: raw.text ?? '',
      color: raw.color ?? '',
      page: raw.page === 0 ? '' : String(raw.page ?? ''),
      book: raw.book ?? '',
      author: raw.author ?? '',
      tags: mapTagsToArray(raw.tags),
      contributor: raw.contributor ?? '',
      syncStatus: parseSyncStatus(raw.syncStatus),
      ...domainTimestampsFromRaw(raw),
    };
  }

  toRaw(record: NoteRecord): NoteRaw {
    return {
      id: record.id,
      bookId: record.bookId,
      bookRow: record.bookRow,
      itemRow: record.itemRow,
      title: record.title,
      type: record.type,
      text: record.text,
      color: record.color,
      page: record.page,
      book: record.book,
      author: record.author,
      tags: mapTagsToString(record.tags),
      contributor: record.contributor,
      syncStatus: record.syncStatus,
      ...domainTimestampsToRaw(record),
    };
  }

  toRowValues(record: NoteRecord): NoteRawValues {
    const raw = this.toRaw(record);
    return [
      raw.id,
      raw.title,
      raw.type,
      raw.text,
      raw.color,
      String(raw.page ?? ''),
      raw.tags,
      raw.contributor,
      raw.syncStatus,
      raw.book ?? '',
      raw.author ?? '',
      raw.created ?? '',
      raw.updated ?? '',
    ];
  }
}