import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PlaceDriveMapper } from './places-drive.mapper';
import { PlaceRaw, PlaceRecord } from './places-model';

describe('PlaceDriveMapper', () => {
  let mapper: PlaceDriveMapper;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    mapper = TestBed.inject(PlaceDriveMapper);
  });

  it('maps tags and sync status while preserving distinct book and item rows', () => {
    const raw: PlaceRaw = {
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
      source: 'Atlas',
      page: 42,
      tags: '#setting|#history',
      contributor: 'reader@example.com',
      syncStatus: 'synced',
    };

    expect(mapper.toRecord(raw)).toMatchObject({
      id: 'place-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 21,
      page: '42',
      coordinates: '53.3498, -6.2603',
      tags: ['#setting', '#history'],
      syncStatus: 'synced',
    });
  });

  it('serializes every business and transport field to Drive', () => {
    const record: PlaceRecord = {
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
      source: 'Atlas',
      page: '42-44',
      tags: ['#setting', '#history'],
      contributor: 'reader@example.com',
      syncStatus: 'pending',
    };

    expect(mapper.toRaw(record)).toEqual({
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
      source: 'Atlas',
      page: '42-44',
      tags: '#setting|#history',
      contributor: 'reader@example.com',
      syncStatus: 'pending',
    });
  });
});
