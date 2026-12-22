import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { ConceptDriveMapper } from '../model/concepts-drive.mapper';
import { ConceptRaw, ConceptRecord } from '../model/concepts-model';
import { ConceptDriveRepository } from './concepts-drive-repository';
import { ConceptRepository } from './concepts-repository';
import { ConceptQueryService } from './concepts-query.service';

const storageKey = (bookId: string, id: string): string => `${bookId}|${id}`;

class FakeConceptsTable {
  readonly rows = new Map<string, ConceptRecord>();

  async bulkGet(keys: [string, string][]): Promise<(ConceptRecord | undefined)[]> {
    return keys.map(([bookId, id]) => this.rows.get(storageKey(bookId, id)));
  }

  async put(record: ConceptRecord): Promise<void> {
    this.rows.set(storageKey(record.bookId, record.id), { ...record });
  }

  async bulkPut(records: ConceptRecord[]): Promise<void> {
    for (const record of records) {
      await this.put(record);
    }
  }

  async delete([bookId, id]: [string, string]): Promise<void> {
    this.rows.delete(storageKey(bookId, id));
  }

  where(field: string) {
    return {
      equals: (value: string) => {
        const matching = () => [...this.rows.values()].filter((row) => row[field] === value);
        return {
          toArray: async () => matching(),
          filter: (predicate: (row: ConceptRecord) => boolean) => ({
            toArray: async () => matching().filter(predicate),
            delete: async () => {
              for (const row of matching().filter(predicate)) {
                this.rows.delete(storageKey(row.bookId, row.id));
              }
            },
          }),
        };
      },
    };
  }
}

const record: ConceptRecord = {
  id: 'temp-1',
  bookId: 'book-1',
  bookRow: 7,
  itemRow: 0,
  term: 'Term',
  definition: 'Definition',
  category: '',
  tags: ['#one'],
  syncStatus: 'pending',
  contributor: '',
};

describe('ConceptRepository', () => {
  const concepts = new FakeConceptsTable();
  const driveRepository = {
    getDomain: vi.fn(),
    addDomainItem: vi.fn(),
    updateDomainItem: vi.fn(),
    deleteDomainItem: vi.fn(),
  };
  const books = {
    get: async () => ({ name: record.book ?? '', author: record.author ?? '' }),
    where: () => ({ equals: () => ({ first: async () => ({ id: 'book-1', row: 7 }) }) }),
  };
  let repository: ConceptRepository;
  let query: ConceptQueryService;

  beforeEach(() => {
    concepts.rows.clear();
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ConceptDriveRepository, useValue: driveRepository },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              concepts,
              books,
              tags: {},
              transaction: (_mode: string, _table: unknown, work: () => Promise<void>) => work(),
            },
          },
        },
      ],
    });
    repository = TestBed.inject(ConceptRepository);
    query = TestBed.inject(ConceptQueryService);
  });

  it('persists fetched rows, filling bookRow from the fetch argument and bookId from the book', async () => {
    const raw: ConceptRaw = {
      ...new ConceptDriveMapper().toRaw({ ...record, id: 'c-1', itemRow: 15 }),
      bookId: '',
      bookRow: undefined as unknown as number,
    };
    driveRepository.getDomain.mockResolvedValue([raw]);

    const result = await repository.getDomain(7);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'c-1', bookId: 'book-1', bookRow: 7, itemRow: 15 });
    expect(await query.getConceptsByBookId('book-1')).toHaveLength(1);
    expect(await query.getConceptsByBookId('other-book')).toHaveLength(0);
  });

  it('preserves feed state when refreshing a locally shown row', async () => {
    const lastSeen = new Date('2026-01-02T03:04:05.000Z');
    const lastReview = new Date('2026-01-03T03:04:05.000Z');
    await concepts.put({
      ...record,
      id: 'c-1',
      lastSeen,
      lastReview,
      interval: 8,
      forgotten: 2,
      recalled: 3,
    });
    const raw = new ConceptDriveMapper().toRaw({ ...record, id: 'c-1' });
    driveRepository.getDomain.mockResolvedValue([raw]);

    const [refreshed] = await repository.getDomain(7);

    expect(refreshed.lastSeen).toEqual(lastSeen);
    expect(refreshed).toMatchObject({
      lastSeen,
      lastReview,
      interval: 8,
      forgotten: 2,
      recalled: 3,
    });
    expect(concepts.rows.get(storageKey('book-1', 'c-1'))).toMatchObject({
      lastSeen,
      lastReview,
      interval: 8,
      forgotten: 2,
      recalled: 3,
    });
  });

  it('keeps edits and deletions made while a server refresh is in flight', async () => {
    const original = { ...record, id: 'existing', syncStatus: 'synced' as const };
    const deleted = { ...original, id: 'deleted' };
    await concepts.put(original);
    await concepts.put(deleted);
    let finish!: (raws: ConceptRaw[]) => void;
    driveRepository.getDomain.mockReturnValue(
      new Promise<ConceptRaw[]>((resolve) => {
        finish = resolve;
      }),
    );
    const refresh = repository.getDomain(7);
    await vi.waitFor(() => expect(driveRepository.getDomain).toHaveBeenCalledOnce());
    await concepts.put({ ...original, term: 'Local edit', syncStatus: 'pending' });
    await concepts.delete(['book-1', 'deleted']);
    finish([new ConceptDriveMapper().toRaw(original), new ConceptDriveMapper().toRaw(deleted)]);

    expect(await refresh).toEqual([
      expect.objectContaining({ id: 'existing', term: 'Local edit' }),
    ]);
    expect(concepts.rows.get(storageKey('book-1', 'deleted'))).toBeUndefined();
  });

  it('overwrites unsynced edits and removes local-only rows while keeping study progress', async () => {
    const lastSeen = new Date('2026-01-02T03:04:05.000Z');
    const serverRow = { ...record, id: 'c-1', term: 'Server', syncStatus: 'synced' as const };
    await concepts.put({
      ...serverRow,
      term: 'Local edit',
      syncStatus: 'pending',
      lastSeen,
      interval: 8,
    });
    await concepts.put({ ...record, id: 'local-only', syncStatus: 'error' });
    await concepts.put({ ...record, id: 'removed-on-server', syncStatus: 'synced' });
    driveRepository.getDomain.mockResolvedValue([new ConceptDriveMapper().toRaw(serverRow)]);

    await repository.overwriteFromServer(7, 1);

    expect([...concepts.rows.keys()]).toEqual([storageKey('book-1', 'c-1')]);
    expect(concepts.rows.get(storageKey('book-1', 'c-1'))).toMatchObject({
      term: 'Server',
      syncStatus: 'synced',
      lastSeen,
      interval: 8,
    });
  });

  it('restores unsynced rows when the overwrite download fails', async () => {
    await concepts.put({ ...record, id: 'c-1', term: 'Local edit', syncStatus: 'pending' });
    driveRepository.getDomain.mockRejectedValue(new Error('offline'));

    await expect(repository.overwriteFromServer(7, 1)).rejects.toThrow('offline');

    expect(concepts.rows.get(storageKey('book-1', 'c-1'))).toMatchObject({
      term: 'Local edit',
      syncStatus: 'pending',
    });
  });

  it('writes pending first, then replaces the temporary id with the Drive id on create', async () => {
    driveRepository.addDomainItem.mockImplementation(async () => {
      expect(concepts.rows.get(storageKey('book-1', 'temp-1'))?.syncStatus).toBe('pending');
      return { ...record, id: 'drive-id', syncStatus: 'synced' };
    });

    const saved = await repository.addDomainItem(record);

    expect(saved.id).toBe('drive-id');
    expect(concepts.rows.has(storageKey('book-1', 'temp-1'))).toBe(false);
    expect(concepts.rows.get(storageKey('book-1', 'drive-id'))?.syncStatus).toBe('synced');
  });

  it('keeps an error record when create fails', async () => {
    driveRepository.addDomainItem.mockRejectedValue(new Error('boom'));

    await expect(repository.addDomainItem(record)).rejects.toThrow('boom');

    expect(concepts.rows.get(storageKey('book-1', 'temp-1'))?.syncStatus).toBe('error');
  });

  it('stores the synced result on update and marks error on failure', async () => {
    const existing = { ...record, id: 'c-1', itemRow: 15 };
    driveRepository.updateDomainItem.mockResolvedValueOnce({ ...existing, syncStatus: 'synced' });

    await repository.updateDomainItem(existing);
    expect(concepts.rows.get(storageKey('book-1', 'c-1'))?.syncStatus).toBe('synced');

    driveRepository.updateDomainItem.mockRejectedValueOnce(new Error('boom'));
    await expect(repository.updateDomainItem(existing)).rejects.toThrow('boom');
    expect(concepts.rows.get(storageKey('book-1', 'c-1'))?.syncStatus).toBe('error');
  });

  it('deletes locally only after Drive succeeds', async () => {
    const existing = { ...record, id: 'c-1', itemRow: 15, syncStatus: 'synced' as const };
    await concepts.put(existing);

    driveRepository.deleteDomainItem.mockRejectedValueOnce(new Error('boom'));
    await expect(repository.deleteDomainItem(existing)).rejects.toThrow('boom');
    expect(concepts.rows.has(storageKey('book-1', 'c-1'))).toBe(true);

    driveRepository.deleteDomainItem.mockResolvedValueOnce(undefined);
    await repository.deleteDomainItem(existing);
    expect(driveRepository.deleteDomainItem).toHaveBeenLastCalledWith(existing);
    expect(concepts.rows.has(storageKey('book-1', 'c-1'))).toBe(false);
  });
});
