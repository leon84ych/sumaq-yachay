import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { GlossaryDriveMapper } from './glossary-drive.mapper';
import { GlossaryRaw, GlossaryRecord } from './glossary-model';

describe('GlossaryDriveMapper', () => {
  let mapper: GlossaryDriveMapper;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    mapper = TestBed.inject(GlossaryDriveMapper);
  });

  it('maps tags, status, page values, and distinct book and item rows', () => {
    const raw: GlossaryRaw = {
      id: 'term-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 19,
      term: 'Logos',
      language: 'Ancient Greek',
      definition: 'A principle of reason.',
      partOfSpeech: 'Noun',
      antonyms: 'nonsense',
      page: 42,
      tags: '#reason|#language',
      contributor: 'reader@example.com',
      syncStatus: 'synced',
    };

    expect(mapper.toRecord(raw)).toMatchObject({
      id: 'term-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 19,
      page: '42',
      tags: ['#reason', '#language'],
      language: 'Ancient Greek',
      antonyms: 'nonsense',
      syncStatus: 'synced',
    });
  });

  it('ignores legacy source columns without sending them back', () => {
    const raw = {
      id: 'term-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 19,
      term: 'Logos',
      language: 'Ancient Greek',
      definition: 'A principle of reason.',
      source: 'Legacy source',
      page: '42',
      tags: '',
      contributor: '',
      syncStatus: 'synced',
    };

    const record = mapper.toRecord(raw);
    expect(record).not.toHaveProperty('source');
    expect(mapper.toRaw(record)).not.toHaveProperty('source');
    expect(record.page).toBe('42');
  });

  it('serializes every business and transport field to the Drive raw shape', () => {
    const record: GlossaryRecord = {
      id: 'term-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 19,
      term: 'Logos',
      language: 'Ancient Greek',
      definition: 'A principle of reason.',
      partOfSpeech: 'Noun',
      etymology: 'Greek',
      synonyms: 'reason',
      antonyms: 'nonsense',
      contextSentence: 'The logos guides the argument.',
      page: '42',
      tags: ['#reason', '#language'],
      contributor: 'reader@example.com',
      syncStatus: 'pending',
    };

    expect(mapper.toRaw(record)).toEqual({
      id: 'term-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 19,
      term: 'Logos',
      language: 'Ancient Greek',
      definition: 'A principle of reason.',
      partOfSpeech: 'Noun',
      etymology: 'Greek',
      synonyms: 'reason',
      antonyms: 'nonsense',
      contextSentence: 'The logos guides the argument.',
      page: '42',
      tags: '#reason|#language',
      contributor: 'reader@example.com',
      syncStatus: 'pending',
    });
  });

  it('serializes language in the GLOSARY sheet column order', () => {
    const record: GlossaryRecord = {
      id: 'term-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 19,
      term: 'Logos',
      language: 'Ancient Greek',
      definition: 'A principle of reason.',
      antonyms: 'nonsense',
      tags: [],
      contributor: 'reader@example.com',
      syncStatus: 'pending',
    };

    expect(mapper.toRowValues(record)).toEqual([
      'term-1', 19, 'Logos', 'Ancient Greek', 'A principle of reason.',
      '', '', '', 'nonsense', '', '', '', 'reader@example.com', 'pending',
    ]);
  });

  it('sends an empty antonyms value to clear an existing sheet cell', () => {
    const record = mapper.toRecord({
      id: 'term-1',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 19,
      term: 'Logos',
      language: 'English',
      definition: 'Reason',
      tags: '',
      contributor: '',
      syncStatus: 'synced',
    });

    expect(mapper.toRaw(record).antonyms).toBe('');
  });
});
