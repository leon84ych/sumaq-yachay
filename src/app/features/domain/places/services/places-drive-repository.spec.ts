import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { PlaceRaw, PlaceRecord } from '../model/places-model';
import { PlaceDriveRepository } from './places-drive-repository';

const place: PlaceRecord = {
  id: 'place-1',
  bookId: 'book-1',
  bookRow: 8,
  itemRow: 21,
  name: 'Dublin',
  type: 'city',
  nature: 'real',
  coordinates: '53.3498, -6.2603',
  color: '#26734d',
  description: 'A city.',
  tags: ['#setting', '#history'],
  contributor: 'reader@example.com',
  syncStatus: 'synced',
  updated: expect.any(String),
};

describe('PlaceDriveRepository', () => {
  const api = {
    getDomainPaginated: vi.fn(),
    addDomainItem: vi.fn(),
    updateDomainItem: vi.fn(),
    deleteDomainItem: vi.fn(),
  };
  let repository: PlaceDriveRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: DOMAIN_API, useValue: api },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              books: { get: async () => ({ name: place.book ?? '', author: place.author ?? '' }) },
            },
          },
        },
      ],
    });
    repository = TestBed.inject(PlaceDriveRepository);
  });

  it('reads PLACES using the owning book row', async () => {
    const raw: PlaceRaw = { ...repository.mapper.toRaw(place), tags: '#setting' };
    api.getDomainPaginated.mockResolvedValue({ data: { rows: [raw] } });

    const result = await repository.getDomain(8, 1);

    expect(api.getDomainPaginated).toHaveBeenCalledWith(8, 'PLACES', 1, 50);
    expect(result[0]).toMatchObject({ bookRow: 8, itemRow: 21, tags: '#setting' });
  });

  it('creates from the full raw record and maps the generated ID', async () => {
    api.addDomainItem.mockResolvedValue('drive-place-id');

    const created = await repository.addDomainItem(place);

    expect(api.addDomainItem).toHaveBeenCalledWith(
      8,
      'book-1',
      'PLACES',
      expect.objectContaining({
        id: 'place-1',
        book: '',
        author: '',
        bookId: 'book-1',
        bookRow: 8,
        itemRow: 21,
        name: 'Dublin',
        type: 'city',
        nature: 'real',
        coordinates: '53.3498, -6.2603',
        color: '#26734d',
        description: 'A city.',
        tags: '#setting|#history',
        contributor: 'reader@example.com',
        syncStatus: 'synced',
        created: expect.any(String),
        updated: expect.any(String),
      }),
    );
    expect(created).toMatchObject({ id: 'drive-place-id', syncStatus: 'synced' });
  });

  it('updates with separate book and item row identity', async () => {
    api.updateDomainItem.mockResolvedValue(undefined);

    await repository.updateDomainItem(place);

    expect(api.updateDomainItem).toHaveBeenCalledWith(
      8,
      'book-1',
      'PLACES',
      expect.objectContaining({
        bookRow: 8,
        itemRow: 21,
        id: 'place-1',
        tags: '#setting|#history',
      }),
    );
  });

  it('deletes with bookRow and itemRow as distinct identifiers', async () => {
    api.deleteDomainItem.mockResolvedValue(undefined);

    await repository.deleteDomainItem(place);

    expect(api.deleteDomainItem).toHaveBeenCalledWith(8, 'book-1', 'PLACES', 'place-1', 21);
  });
});
