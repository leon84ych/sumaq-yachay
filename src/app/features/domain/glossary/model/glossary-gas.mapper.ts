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
import { GlossaryRaw, GlossaryRawValues, GlossaryRecord } from './glossary-model';

@Injectable({ providedIn: 'root' })
export class GlossaryGASMapper implements GASMapperInterface<
  GlossaryRecord,
  GlossaryRaw,
  GlossaryRawValues
> {
  toRecord(raw: GlossaryRaw): GlossaryRecord {
    return {
      id: String(raw.id),
      book: raw.book ?? '',
      author: raw.author ?? '',
      bookId: raw.bookId ?? '',
      bookRow: Number(raw.bookRow ?? 0),
      itemRow: Number(raw.itemRow ?? 0),
      term: raw.term ?? '',
      language: raw.language ?? '',
      definition: raw.definition ?? '',
      partOfSpeech: raw.partOfSpeech as GlossaryRecord['partOfSpeech'],
      etymology: raw.etymology,
      synonyms: raw.synonyms,
      antonyms: raw.antonyms,
      contextSentence: raw.contextSentence,
      page:
        raw.page === undefined || raw.page === null || raw.page === ''
          ? undefined
          : String(raw.page),
      tags: mapTagsToArray(raw.tags),
      contributor: raw.contributor ?? '',
      syncStatus: parseSyncStatus(raw.syncStatus),
      ...domainTimestampsFromRaw(raw),
      ...feedStateFromRaw(raw),
    };
  }

  toRaw(record: GlossaryRecord): GlossaryRaw {
    return {
      id: record.id,
      book: record.book,
      author: record.author,
      bookId: record.bookId,
      bookRow: record.bookRow,
      itemRow: record.itemRow,
      term: record.term,
      language: record.language,
      definition: record.definition,
      partOfSpeech: record.partOfSpeech,
      etymology: record.etymology,
      synonyms: record.synonyms,
      antonyms: record.antonyms ?? '',
      contextSentence: record.contextSentence,
      page: record.page,
      tags: mapTagsToString(record.tags),
      contributor: record.contributor,
      syncStatus: record.syncStatus,
      ...domainTimestampsToRaw(record),
      ...feedStateToRaw(record),
    };
  }

  toRowValues(record: GlossaryRecord): GlossaryRawValues {
    return [
      record.id,
      record.itemRow,
      record.term,
      record.language,
      record.definition,
      record.partOfSpeech ?? '',
      record.etymology ?? '',
      record.synonyms ?? '',
      record.antonyms ?? '',
      record.contextSentence ?? '',
      record.page ?? '',
      mapTagsToString(record.tags),
      record.contributor,
      record.syncStatus,
    ];
  }
}
