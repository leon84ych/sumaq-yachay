import { describe, expect, it } from 'vitest';
import { NoteDriveMapper } from './notes-drive.mapper';

describe('NoteDriveMapper', () => {
  const mapper = new NoteDriveMapper();

  it('maps tags, sync status, type, and timestamps from Drive', () => {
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

  it('round-trips custom types and text page ranges', () => {
    const record = mapper.toRecord({
      id: 'note-2', bookId: 'book-1', bookRow: 3, itemRow: 8,
      title: 'Observation', type: 'Question to explore', text: 'Investigate', color: '#123456',
      page: '12-14', tags: '#reading', contributor: 'reader', syncStatus: 'synced',
    });
    expect(record).toMatchObject({ type: 'Question to explore', page: '12-14' });
    expect(mapper.toRaw(record)).toMatchObject({ type: 'Question to explore', page: '12-14' });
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