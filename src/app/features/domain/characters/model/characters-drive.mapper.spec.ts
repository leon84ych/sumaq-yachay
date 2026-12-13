import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CharacterDriveMapper } from './characters-drive.mapper';
import { CharacterRaw, CharacterRecord } from './characters-model';

describe('CharacterDriveMapper', () => {
  let mapper: CharacterDriveMapper;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    mapper = TestBed.inject(CharacterDriveMapper);
  });

  it('maps raw tags and sync status while keeping book and item rows distinct', () => {
    const raw: CharacterRaw = {
      id: 'character-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 17,
      name: 'A character',
      roleType: 'protagonist',
      role: 'Friend',
      nature: 'fictitious',
      page: 17,
      tags: '#one|#two',
      contributor: 'reader@example.com',
      syncStatus: 'synced',
    };

    expect(mapper.toRecord(raw)).toMatchObject({
      id: 'character-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 17,
      roleType: 'protagonist',
      role: 'Friend',
      page: '17',
      tags: ['#one', '#two'],
      syncStatus: 'synced',
    });
  });

  it('serializes the complete record shape for Drive', () => {
    const record: CharacterRecord = {
      id: 'character-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 17,
      name: 'A character',
      roleType: 'protagonist',
      role: 'Landlord',
      page: '17-20',
      tags: ['#one', '#two'],
      contributor: 'reader@example.com',
      syncStatus: 'pending',
    };

    expect(mapper.toRaw(record)).toMatchObject({
      id: 'character-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 17,
      roleType: 'protagonist',
      role: 'Landlord',
      page: '17-20',
      tags: '#one|#two',
      contributor: 'reader@example.com',
      syncStatus: 'pending',
    });
    expect(mapper.toRaw(record)).not.toHaveProperty('source');
    expect(mapper.toRowValues(record)[3]).toBe('protagonist');
    expect(mapper.toRowValues(record)[4]).toBe('Landlord');
    expect(mapper.toRaw({ ...record, role: undefined }).role).toBe('');
  });
});
