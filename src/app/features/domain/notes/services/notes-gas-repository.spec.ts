import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GASDomainAPI } from '../../../../core/infrastructure/gas/gas-domain-api.service';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { NoteRecord } from '../model/notes-model';
import { NoteGASRepository } from './notes-gas-repository';

const record: NoteRecord = {
  id: 'note-1', bookId: 'book-1', bookRow: 7, itemRow: 15,
  title: 'Thought', type: 'Observation', text: 'Text', color: '#123456', page: '12-14',
  book: 'Book One', author: 'Author One', tags: ['#memory'],
  contributor: 'reader@example.com', syncStatus: 'pending',
};

describe('NoteGASRepository', () => {
  const api = {
    getDomainPaginated: vi.fn(),
    addDomainItem: vi.fn(),
    updateDomainItem: vi.fn(),
    deleteDomainItem: vi.fn(),
  };
  let repository: NoteGASRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({ providers: [
      { provide: GASDomainAPI, useValue: api },
      { provide: LocalDBService, useValue: { indexedDB: {
        books: { get: async () => ({ name: record.book, author: record.author }) },
      } } },
    ] });
    repository = TestBed.inject(NoteGASRepository);
  });

  it('reads the Notes sheet using the book row', async () => {
    api.getDomainPaginated.mockResolvedValue({ data: { rows: [] } });
    await repository.getDomain(7);
    expect(api.getDomainPaginated).toHaveBeenCalledWith(7, 'NOTES', 1, 50);
  });

  it('sends the serialized create and update rows with stable identity', async () => {
    api.addDomainItem.mockResolvedValue('server-id');
    api.updateDomainItem.mockResolvedValue(undefined);
    const saved = await repository.addDomainItem(record);
    expect(saved.id).toBe('server-id');
    expect(api.addDomainItem).toHaveBeenCalledWith(7, 'book-1', 'NOTES', expect.objectContaining({
      id: 'note-1', bookId: 'book-1', bookRow: 7, itemRow: 15,
      title: 'Thought', type: 'Observation', text: 'Text', color: '#123456', page: '12-14', tags: '#memory',
    }));
    await repository.updateDomainItem(record);
    expect(api.updateDomainItem).toHaveBeenCalledWith(7, 'book-1', 'NOTES', 'note-1', expect.objectContaining({
      id: 'note-1', bookRow: 7, itemRow: 15, type: 'Observation', page: '12-14', tags: '#memory',
    }));
  });

  it('deletes using separate book and item rows', async () => {
    api.deleteDomainItem.mockResolvedValue(undefined);
    await repository.deleteDomainItem(record);
    expect(api.deleteDomainItem).toHaveBeenCalledWith(7, 'book-1', 'NOTES', 'note-1', 15);
  });
});