import { Injectable } from '@angular/core';
import Dexie, { Table } from 'dexie';
import { IndexRecord } from '../../features/domain/index/model/index-model';
import { QuoteRecord } from '../../features/domain/quotes/model/quotes-model';
import { ConceptRecord } from '../../features/domain/concepts/model/concepts-model';
import { PassageRecord } from '../../features/domain/passages/model/passages-model';
import { CharacterRecord } from '../../features/domain/characters/model/characters-model';
import { GlossaryRecord } from '../../features/domain/glossary/model/glossary-model';
import { PlaceRecord } from '../../features/domain/places/model/places-model';
import { RelationRecord } from '../../features/domain/relations/model/relations-model';
import { QuestionRecord } from '../../features/domain/questions/model/questions-model';
import { AssociationRecord } from '../../features/domain/associations/model/associations-model';
import { EventRecord } from '../../features/domain/events/model/event-model';
import { NoteRecord } from '../../features/domain/notes/model/notes-model';
import { BookRecord } from '../../features/catalog/book/models/book-item.model';
import { TagRecord } from '../tag-picker/tag-picker.model';
import {
  QuestionAttempt,
  QuestionQuizSession,
} from '../../features/domain/questions/model/question-attempt.model';
import {
  getLocalSampleDomainData,
  LOCAL_SAMPLE_BOOKS,
  LOCAL_SAMPLE_DOMAIN_TABLES,
  normalizeSampleDomainRow,
} from '../../core/services/storage/local-sample-data';
import { Domain } from '../../features/domain/shared/model/domain-shared-model';
import type { ThemaStandard } from '../thema/thema.service';
import { normalizeThema } from '../../features/catalog/book/models/book-item.model';
import type { BookLookupCacheEntry } from '../book-lookup/book-lookup.models';

export interface PendingDomainWrite {
  domain: string;
  bookId: string;
  id: string;
  operation: 'create' | 'update' | 'delete';
  state: 'queued' | 'sending' | 'uncertain';
  revision: number;
  record: Domain;
  lastError?: string;
  retryAt?: number;
  attempts?: number;
  needsItemRow?: boolean;
  ownerEmail?: string;
  createMayExist?: boolean;
  deleteAfterCreate?: boolean;
}

const VERSION_ONE_STORES = {
  books:
    'id, row, subject, topic, name, author, description, source, studying, syncStatus, updatedAt',
  indexes: '[bookId+id], bookId, id, row, book, author, *tags',
  tags: '[bookId+id], bookId, id, row, name, scope, subject, topic, book, author',
  quotes: '[bookId+id], bookId, id, bookRow, itemRow, author, *tags',
  concepts: '[bookId+id], bookId, id, bookRow, itemRow, category, *tags',
  passages: '[bookId+id], bookId, id, bookRow, itemRow, author, *tags',
  characters: '[bookId+id], bookId, id, bookRow, itemRow, role, nature, *tags',
  glossary: '[bookId+id], bookId, id, bookRow, itemRow, term, partOfSpeech, *tags',
  places: '[bookId+id], bookId, id, bookRow, itemRow, name, type, nature, *tags',
  relations:
    '[bookId+id], bookId, id, bookRow, itemRow, sourceCharacterId, targetCharacterId, *tags',
  associations:
    '[bookId+id], bookId, id, bookRow, itemRow, sourceConceptId, targetConceptId, *tags',
  bookEvents:
    '[bookId+id], bookId, id, bookRow, itemRow, eventOrder, mainCharacterId, placeId, *tags',
  questions: '[bookId+id], bookId, id, bookRow, itemRow, type, sourceDomain, *tags',
} as const;

function migrateCharacterRole(record: Record<string, unknown>): void {
  if (record['roleType'] === undefined && record['role'] !== undefined) {
    record['roleType'] = record['role'];
    delete record['role'];
  }
}

function migrateCharacterSource(record: Record<string, unknown>): void {
  if (record['role'] === undefined && record['source'] !== undefined) {
    record['role'] = record['source'];
    delete record['source'];
  }
}

export class IndexedDB extends Dexie {
  books!: Table<BookRecord, string>;
  indexes!: Table<IndexRecord, [string, string]>;
  quotes!: Table<QuoteRecord, [string, string]>;
  concepts!: Table<ConceptRecord, [string, string]>;
  passages!: Table<PassageRecord, [string, string]>;
  characters!: Table<CharacterRecord, [string, string]>;
  glossary!: Table<GlossaryRecord, [string, string]>;
  places!: Table<PlaceRecord, [string, string]>;
  relations!: Table<RelationRecord, [string, string]>;
  associations!: Table<AssociationRecord, [string, string]>;
  bookEvents!: Table<EventRecord, [string, string]>;
  questions!: Table<QuestionRecord, [string, string]>;
  notes!: Table<NoteRecord, [string, string]>;
  questionAttempts!: Table<QuestionAttempt, number>;
  quizSessions!: Table<QuestionQuizSession, string>;
  tags!: Table<TagRecord, string>;
  metadata!: Table<
    {
      key: string;
      lastBookRow?: number;
      targetId?: string;
      leaseOwner?: string;
      leaseExpiresAt?: number;
    },
    string
  >;
  languages!: Table<{ key: string; name: string }, string>;
  conceptCategories!: Table<{ bookId: string; key: string; name: string }, [string, string]>;
  pendingDomainWrites!: Table<PendingDomainWrite, [string, string, string]>;
  themaStandards!: Table<ThemaStandard, string>;
  bookLookupCache!: Table<BookLookupCacheEntry, string>;

  constructor(databaseName = 'LocalDB') {
    super(databaseName);
    this.version(1).stores(VERSION_ONE_STORES);
    this.version(2).stores({
      questionAttempts: '++id, questionId, bookId, bookRow, timestamp, type',
    });
    this.version(3).stores({ metadata: 'key' });
    this.version(4).stores({ languages: 'key' });
    this.version(5).stores({ pendingDomainWrites: '[domain+bookId+id], [domain+state], bookId' });
    this.version(6).stores({
      notes: '[bookId+id], bookId, id, bookRow, itemRow, title, type, *tags',
    });
    this.version(7)
      .stores({
        characters: '[bookId+id], bookId, id, bookRow, itemRow, roleType, nature, *tags',
      })
      .upgrade(async (transaction) => {
        await transaction.table('characters').toCollection().modify(migrateCharacterRole);
        await transaction
          .table<PendingDomainWrite>('pendingDomainWrites')
          .toCollection()
          .modify((write) => {
            if (write.domain === 'CHARACTER') migrateCharacterRole(write.record);
          });
      });
    this.version(8)
      .stores({})
      .upgrade(async (transaction) => {
        await transaction.table('characters').toCollection().modify(migrateCharacterSource);
        await transaction
          .table<PendingDomainWrite>('pendingDomainWrites')
          .toCollection()
          .modify((write) => {
            if (write.domain === 'CHARACTER') migrateCharacterSource(write.record);
          });
      });
    this.version(9).stores({ conceptCategories: '[bookId+key], bookId' });
    this.version(10)
      .stores({})
      .upgrade(async (transaction) => {
        await transaction
          .table('indexes')
          .toCollection()
          .filter((record: IndexRecord) => !record.name)
          .delete();
        await transaction
          .table<PendingDomainWrite>('pendingDomainWrites')
          .toCollection()
          .filter((write) => write.domain === 'INDEX')
          .delete();
      });
    this.version(11).stores({ themaStandards: 'id, version, language' });
    this.version(12)
      .stores({})
      .upgrade(async (transaction) => {
        await transaction
          .table('books')
          .toCollection()
          .modify((record) => {
            if (!record['thema']) record['thema'] = normalizeThema(undefined);
          });
      });
    this.version(13).stores({ bookLookupCache: 'isbn, cachedAt' });
    this.version(14)
      .stores({
        questionAttempts: '++id, questionId, bookId, bookRow, sessionId, timestamp, type',
        quizSessions: 'id, batchId, bookId, startedAt, status, completedAt',
      })
      .upgrade(async (transaction) => {
        await transaction
          .table<QuestionAttempt>('questionAttempts')
          .toCollection()
          .modify((attempt) => {
            if (!attempt.sessionId) attempt.sessionId = `legacy-${attempt.bookId}-${attempt.id}`;
          });
        this.version(15)
          .stores({
            books: 'id, row, name, author, description, source, studying, syncStatus, updatedAt',
          })
          .upgrade(async (transaction) => {
            await transaction
              .table<BookRecord>('books')
              .toCollection()
              .modify((book) => {
                if (typeof book.studying !== 'boolean') book.studying = true;
                delete (book as BookRecord & { active?: boolean }).active;
              });
          });
      });
  }
}

@Injectable({ providedIn: 'root' })
export class LocalDBService {
  readonly indexedDB = new IndexedDB();
  private sampleSeedPromise: Promise<void> | null = null;

  seedLocalSampleData(): Promise<void> {
    if (!this.sampleSeedPromise) {
      this.sampleSeedPromise = this.seedSamples().finally(() => {
        this.sampleSeedPromise = null;
      });
    }
    return this.sampleSeedPromise;
  }

  private async seedSamples(): Promise<void> {
    const db = this.indexedDB;
    if (await db.metadata.get('sample-data-seeded')) {
      await this.markSamplesSynced();
      return;
    }
    const data = await Promise.all(
      LOCAL_SAMPLE_BOOKS.map((book) => getLocalSampleDomainData(book.id)),
    );
    await db.transaction('rw', db.tables, async () => {
      if (await db.metadata.get('sample-data-seeded')) return;
      for (const [bookIndex, book] of LOCAL_SAMPLE_BOOKS.entries()) {
        const count = Object.values(data[bookIndex]).reduce(
          (total, rows) => total + rows.length,
          0,
        );
        const existingBook = await db.books.get(book.id);
        if (existingBook) await db.books.put({ ...existingBook, count });
        else await db.books.add({ ...book, count });
        for (const [domain, rows] of Object.entries(data[bookIndex])) {
          const tableName = LOCAL_SAMPLE_DOMAIN_TABLES[domain];
          if (!tableName || rows.length === 0) continue;
          const table = db.table<Record<string, unknown>, [string, string]>(tableName);
          const records = rows.map((row, index) => {
            const normalized = normalizeSampleDomainRow(row);
            if (domain === 'CHARACTER') {
              migrateCharacterRole(normalized);
              migrateCharacterSource(normalized);
            }
            return {
              ...normalized,
              id: `${book.id}-${String(row['id'])}`,
              bookId: book.id,
              bookRow: book.row,
              itemRow: index + 2,
              ...(domain === 'INDEX' && row['parentId']
                ? { parentId: `${book.id}-${String(row['parentId'])}` }
                : {}),
              ...(domain === 'QUESTIONS'
                ? { options: row['options'] ?? [], aiGenerated: row['aiGenerated'] ?? false }
                : {}),
            };
          });
          const existing = await table.bulkGet(records.map((record) => [book.id, record.id]));
          await table.bulkAdd(records.filter((_, index) => !existing[index]));
        }
      }
      const books = await db.books.toArray();
      await db.metadata.put({
        key: 'sample-data-seeded',
        lastBookRow: Math.max(0, ...books.map((book) => book.row)),
      });
    });
  }

  private async markSamplesSynced(): Promise<void> {
    const db = this.indexedDB;
    const tableNames = [...new Set(Object.values(LOCAL_SAMPLE_DOMAIN_TABLES))];
    await db.transaction(
      'rw',
      [db.books, ...tableNames.map((name) => db.table(name))],
      async () => {
        await db.books.toCollection().modify({ syncStatus: 'synced' });
        for (const tableName of tableNames) {
          await db.table(tableName).toCollection().modify({ syncStatus: 'synced' });
        }
      },
    );
  }

  async getBooks(): Promise<BookRecord[]> {
    return this.indexedDB.books.toArray();
  }

  async clearAllTables(): Promise<void> {
    const tables = this.indexedDB.tables;
    await this.indexedDB.transaction('rw', tables, async () => {
      for (const table of tables) {
        await table.clear();
      }
    });
  }
}
