import { describe, expect, it } from 'vitest';
import {
  canReparentIndexNode,
  indexDescendantIds,
  IndexRecord,
  sortIndexHierarchy,
} from './index-model';
import { IndexDriveMapper } from './index-drive.mapper';

const node = (
  id: string,
  parentId: string,
  itemRow: number,
): IndexRecord => ({
  id,
  parentId,
  itemRow,
  name: id,
  page: '',
  tags: [],
  bookId: 'book',
  bookRow: 2,
  contributor: '',
  syncStatus: 'synced',
});

describe('index tree model', () => {
  it('sorts roots and descendants by hierarchy and retrieved row order', () => {
    const rows = [
      node('child-b', 'root-b', 5),
      node('root-b', '', 2),
      node('child-a', 'root-a', 4),
      node('orphan', 'missing', 3),
      node('root-a', '', 1),
    ];
    expect(sortIndexHierarchy(rows).map(({ record, depth }) => [record.id, depth])).toEqual([
      ['root-a', 1],
      ['child-a', 2],
      ['root-b', 1],
      ['child-b', 2],
      ['orphan', 1],
    ]);
  });

  it('rejects cycles and moves that exceed five levels', () => {
    const rows = [
      node('one', '', 1),
      node('two', 'one', 2),
      node('three', 'two', 3),
      node('four', 'three', 4),
      node('five', 'four', 5),
      node('child', 'five', 6),
    ];
    expect(canReparentIndexNode(rows, 'one', 'five')).toBe(false);
    expect(canReparentIndexNode(rows, 'child', 'five')).toBe(false);
    expect(canReparentIndexNode(rows, 'child', '')).toBe(true);
  });

  it('returns descendants in deletion-safe deepest-first order', () => {
    const rows = [
      node('root', '', 1),
      node('child', 'root', 2),
      node('grandchild', 'child', 3),
      node('other', '', 4),
    ];
    expect(indexDescendantIds(rows, 'root')).toEqual(['grandchild', 'child']);
  });

  it('maps the new parent/name/page schema to Drive without legacy fields', () => {
    const mapper = new IndexDriveMapper();
    const record = {
      ...node('child', 'root', 3),
      name: 'Main idea',
      page: '12-18',
      tags: ['#theme'],
      book: 'Book',
      author: 'Author',
    };
    expect(mapper.toRaw(record)).toMatchObject({
      id: 'child',
      parentId: 'root',
      name: 'Main idea',
      page: '12-18',
      tags: '#theme',
    });
    expect(mapper.toRowValues(record)).toEqual([
      'child',
      'root',
      'Main idea',
      '12-18',
      '#theme',
      'synced',
      'Book',
      'Author',
    ]);
  });
});
