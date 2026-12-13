import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { QuoteRaw, QuoteRecord } from '../model/quotes-model';
import { QuoteDriveRepository } from './quotes-drive-repository';

const record: QuoteRecord = {
  id: 'quote-1',
  bookId: 'book-1',
  bookRow: 7,
  itemRow: 15,
  title: '',
  quote: 'A quote',
  analysis: 'An analysis',
  book: 'A book',
  author: 'An author',
  page: '42',
  tags: ['#one', '#two'],
  syncStatus: 'synced',
  contributor: 'admin@example.com',
};

describe('QuoteDriveRepository', () => {
  const api = {
    getDomainPaginated: vi.fn(),
    addDomainItem: vi.fn(),
    updateDomainItem: vi.fn(),
    deleteDomainItem: vi.fn(),
  };
  let repository: QuoteDriveRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: DOMAIN_API, useValue: api }, { provide: LocalDBService, useValue: { indexedDB: { books: { get: async () => ({ name: record.book ?? '', author: record.author ?? '' }) } } } }],
    });
    repository = TestBed.inject(QuoteDriveRepository);
  });

  it('reads the QUOTES sheet using the owning book row', async () => {
    const rows: QuoteRaw[] = [];
    api.getDomainPaginated.mockResolvedValue({ data: { rows } });

    await repository.getDomain(7);

    expect(api.getDomainPaginated).toHaveBeenCalledWith(7, 'QUOTES', 1, 50);
  });

  it('creates with bookRow as the row and an object-shaped raw row', async () => {
    api.addDomainItem.mockResolvedValue('drive-id');

    const created = await repository.addDomainItem(record);

    expect(api.addDomainItem).toHaveBeenCalledWith(7, 'book-1', 'QUOTES', expect.objectContaining({
      id: 'quote-1',
      bookId: 'book-1',
      bookRow: 7,
      itemRow: 15,
      quote: 'A quote',
      analysis: 'An analysis',
      book: 'A book',
      author: 'An author',
      page: '42',
      tags: '#one|#two',
      syncStatus: 'synced',
      contributor: 'admin@example.com',
    }));
    expect(created).toMatchObject({ id: 'drive-id', syncStatus: 'synced', tags: ['#one', '#two'] });
  });

  it('updates the existing item id with bookRow as the row', async () => {
    api.updateDomainItem.mockResolvedValue(undefined);

    const updated = await repository.updateDomainItem(record);

    expect(api.updateDomainItem).toHaveBeenCalledWith(
      7,
      'book-1',
      'QUOTES',
      expect.objectContaining({
        quote: 'A quote',
        title: '',
        tags: '#one|#two',
        itemRow: 15,
        syncStatus: 'synced',
      }),
    );
    expect(updated.syncStatus).toBe('synced');
  });

  it('deletes using bookRow for the book and itemRow for the item', async () => {
    api.deleteDomainItem.mockResolvedValue(undefined);

    await repository.deleteDomainItem(record);

    expect(api.deleteDomainItem).toHaveBeenCalledWith(7, 'book-1', 'QUOTES', 'quote-1', 15);
  });
});
