import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AssociationDriveMapper } from './associations-drive.mapper';
import {
  AssociationRaw,
  AssociationRecord,
  getAssociationTypeSuggestions,
} from './associations-model';

describe('AssociationDriveMapper', () => {
  let mapper: AssociationDriveMapper;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    mapper = TestBed.inject(AssociationDriveMapper);
  });

  it('maps tags and status while retaining distinct row identifiers', () => {
    const raw: AssociationRaw = {
      id: 'association-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 24,
      sourceConceptId: 'concept-a',
      targetConceptId: 'concept-b',
      relationType: 'causes',
      directed: 'true',
      description: 'One concept gives rise to the other.',
      color: '#735D78',
      book: 'Book One',
      author: 'Author One',
      page: '18-20',
      tags: '#causality|#theory',
      contributor: 'reader@example.com',
      syncStatus: 'synced',
    };

    expect(mapper.toRecord(raw)).toMatchObject({
      bookRow: 8,
      itemRow: 24,
      directed: true,
      page: '18-20',
      tags: ['#causality', '#theory'],
      syncStatus: 'synced',
    });
    expect(mapper.toRecord({ ...raw, page: 42 }).page).toBe('42');
    expect(mapper.toRecord({ ...raw, page: undefined }).page).toBe('');
  });

  it('serializes every business and transport field to Drive', () => {
    const record: AssociationRecord = {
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

    expect(mapper.toRaw(record)).toMatchObject({
      id: 'association-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 24,
      sourceConceptId: 'concept-a',
      targetConceptId: 'concept-b',
      tags: '#causality|#theory',
      syncStatus: 'pending',
    });
  });

  it('returns unique non-empty association type suggestions in first-seen order', () => {
    expect(
      getAssociationTypeSuggestions([
        { relationType: 'causes' },
        { relationType: ' related to ' },
        { relationType: 'causes' },
        { relationType: '   ' },
      ]),
    ).toEqual(['causes', 'related to']);
  });
});
