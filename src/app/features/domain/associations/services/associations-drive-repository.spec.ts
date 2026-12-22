import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { AssociationRaw, AssociationRecord } from '../model/associations-model';
import { AssociationDriveRepository } from './associations-drive-repository';

const association: AssociationRecord = {
  id: 'association-1',
  bookId: 'book-1',
  bookRow: 8,
  itemRow: 24,
  sourceConceptId: 'concept-a',
  targetConceptId: 'concept-b',
  relationType: 'causes',
  directed: true,
  description: 'One concept gives rise to the other.',
  color: '#735D78',
  book: 'Book One',
  author: 'Author One',
  page: '18-20',
  tags: ['#causality', '#theory'],
  contributor: 'reader@example.com',
  syncStatus: 'pending',
};

describe('AssociationDriveRepository', () => {
  const api = {
    getDomainPaginated: vi.fn(),
    addDomainItem: vi.fn(),
    updateDomainItem: vi.fn(),
    deleteDomainItem: vi.fn(),
  };
  let repository: AssociationDriveRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({ providers: [{ provide: DOMAIN_API, useValue: api }, { provide: LocalDBService, useValue: { indexedDB: { books: { get: async () => ({ name: association.book ?? '', author: association.author ?? '' }) } } } }] });
    repository = TestBed.inject(AssociationDriveRepository);
  });

  it('reads ASSOCIATIONS using the owning book row', async () => {
    const raw: AssociationRaw = { ...repository.mapper.toRaw(association), tags: '#causality' };
    api.getDomainPaginated.mockResolvedValue({ data: { rows: [raw] } });

    const result = await repository.getDomain(8, 1);

    expect(api.getDomainPaginated).toHaveBeenCalledWith(8, 'ASSOCIATIONS', 1, 50);
    expect(result[0]).toMatchObject({ bookRow: 8, itemRow: 24, tags: '#causality' });
  });

  it('creates from the full raw record and maps the generated ID', async () => {
    api.addDomainItem.mockResolvedValue('drive-association-id');

    const created = await repository.addDomainItem(association);

    expect(api.addDomainItem).toHaveBeenCalledWith(8, 'book-1', 'ASSOCIATIONS', expect.objectContaining({
      id: 'association-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 24,
      sourceConceptId: 'concept-a',
      targetConceptId: 'concept-b',
      relationType: 'causes',
      directed: true,
      description: 'One concept gives rise to the other.',
      color: '#735D78',
      book: 'Book One',
      author: 'Author One',
      page: '18-20',
      tags: '#causality|#theory',
      contributor: 'reader@example.com',
      syncStatus: 'pending',
    }));
    expect(created).toMatchObject({ id: 'drive-association-id', syncStatus: 'synced' });
  });

  it('updates while retaining both row identifiers and the association ID', async () => {
    api.updateDomainItem.mockResolvedValue(undefined);

    await repository.updateDomainItem(association);

    expect(api.updateDomainItem).toHaveBeenCalledWith(
      8,
      'book-1',
      'ASSOCIATIONS',
      expect.objectContaining({ bookRow: 8, itemRow: 24, id: 'association-1' }),
    );
  });

  it('deletes with bookRow and itemRow as distinct identifiers', async () => {
    api.deleteDomainItem.mockResolvedValue(undefined);

    await repository.deleteDomainItem(association);

    expect(api.deleteDomainItem).toHaveBeenCalledWith(
      8,
      'book-1',
      'ASSOCIATIONS',
      'association-1',
      24,
    );
  });
});
