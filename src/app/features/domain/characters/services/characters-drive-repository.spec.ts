import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { CharacterRaw, CharacterRecord } from '../model/characters-model';
import { CharacterDriveRepository } from './characters-drive-repository';

const character: CharacterRecord = {
  id: 'character-1',
  bookId: 'book-1',
  bookRow: 8,
  itemRow: 17,
  name: 'A character',
  roleType: 'protagonist',
  nature: 'fictitious',
  description: 'Description',
  color: '#3b82f6',
  role: 'Friend',
  tags: ['#one', '#two'],
  contributor: 'reader@example.com',
  syncStatus: 'synced',
};

describe('CharacterDriveRepository', () => {
  const api = {
    getDomainPaginated: vi.fn(),
    addDomainItem: vi.fn(),
    updateDomainItem: vi.fn(),
    deleteDomainItem: vi.fn(),
  };
  let repository: CharacterDriveRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: DOMAIN_API, useValue: api },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              books: {
                get: async () => ({ name: character.book ?? '', author: character.author ?? '' }),
              },
            },
          },
        },
      ],
    });
    repository = TestBed.inject(CharacterDriveRepository);
  });

  it('reads the CHARACTER sheet using the owning book row', async () => {
    api.getDomainPaginated.mockResolvedValue({
      data: {
        rows: [
          {
            id: 'character-1',
            bookId: 'book-1',
            bookRow: 8,
            itemRow: 17,
            name: 'A character',
            roleType: 'protagonist',
            tags: '#one',
            contributor: '',
            syncStatus: 'synced',
          } satisfies CharacterRaw,
        ],
      },
    });

    const records = await repository.getDomain(8, 1);

    expect(api.getDomainPaginated).toHaveBeenCalledWith(8, 'CHARACTER', 1, 50);
    expect(records[0]).toMatchObject({ bookRow: 8, itemRow: 17, tags: '#one' });
  });

  it('creates from the full raw record and maps the generated id', async () => {
    api.addDomainItem.mockResolvedValue('drive-character-id');

    const created = await repository.addDomainItem(character);

    expect(api.addDomainItem).toHaveBeenCalledWith(
      8,
      'book-1',
      'CHARACTER',
      expect.objectContaining({
        id: 'character-1',
        book: '',
        author: '',
        bookId: 'book-1',
        bookRow: 8,
        itemRow: 17,
        name: 'A character',
        roleType: 'protagonist',
        nature: 'fictitious',
        description: 'Description',
        color: '#3b82f6',
        role: 'Friend',
        tags: '#one|#two',
        contributor: 'reader@example.com',
        syncStatus: 'synced',
      }),
    );
    expect(created).toMatchObject({ id: 'drive-character-id', syncStatus: 'synced' });
  });

  it('updates with separate book and item row identity', async () => {
    api.updateDomainItem.mockResolvedValue(undefined);

    await repository.updateDomainItem(character);

    expect(api.updateDomainItem).toHaveBeenCalledWith(
      8,
      'book-1',
      'CHARACTER',
      expect.objectContaining({
        bookRow: 8,
        itemRow: 17,
        id: 'character-1',
        roleType: 'protagonist',
      }),
    );
  });

  it('deletes using the owning book row and the item row separately', async () => {
    api.deleteDomainItem.mockResolvedValue(undefined);

    await repository.deleteDomainItem(character);

    expect(api.deleteDomainItem).toHaveBeenCalledWith(8, 'book-1', 'CHARACTER', 'character-1', 17);
  });
});
