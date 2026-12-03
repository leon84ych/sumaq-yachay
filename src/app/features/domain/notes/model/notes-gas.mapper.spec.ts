import { describe, expect, it } from 'vitest';
import { NoteGASMapper } from './notes-gas.mapper';

describe('NoteGASMapper', () => {
  const mapper = new NoteGASMapper();

  it('maps tags, sync status, type, and timestamps from GAS', () => {
    const record = mapper.toRecord({
      id: 'note-1', bookId: 'book-1', bookRow: 3, itemRow: 7,
      title: 'An idea', type: 'Idea', text: 'A thought', color: '#456789',
      tags: '#reading|#memory', contributor: 'reader', syncStatus: 'pending',
      created: '2025-01-02T03:04:05.000Z', updated: '2025-01-03T03:04:05.000Z',
    });

    expect(record).toMatchObject({
      id: 'note-1', bookId: 'book-1', bookRow: 3, itemRow: 7,
      title: 'An idea', type: 'Idea', text: 'A thought', color: '#456789',
      tags: ['#reading', '#memory'], contributor: 'reader', syncStatus: 'pending',
      created: new Date('2025-01-02T03:04:05.000Z'),
      updated: new Date('2025-01-03T03:04:05.000Z'),
    });
  });

  it('serializes the note row with tags and timestamps', () => {
    const raw = mapper.toRaw({
      id: 'note-1', bookId: 'book-1', bookRow: 3, itemRow: 7,
      title: 'An idea', type: 'Idea', text: 'A thought', color: '#456789',
      tags: ['#reading', '#memory'], contributor: 'reader', syncStatus: 'synced',
      created: new Date('2025-01-02T03:04:05.000Z'),
      updated: new Date('2025-01-03T03:04:05.000Z'),
    });

    expect(raw).toMatchObject({
      id: 'note-1', bookId: 'book-1', bookRow: 3, itemRow: 7,
      tags: '#reading|#memory', syncStatus: 'synced',
      created: '2025-01-02T03:04:05.000Z',
      updated: '2025-01-03T03:04:05.000Z',
    });
  });
});