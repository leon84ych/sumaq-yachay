import { describe, expect, it } from 'vitest';
import { parsePageRange } from '../../shared/page-input/page-range';
import { formatPageRanges, indexChapters, pageOverlapsRanges } from './chapter-pages';
import { IndexRecord } from './index-model';

const entry = (id: string, page: string, parentId = '', itemRow = 0) =>
  ({ id, name: id, page, parentId, itemRow }) as IndexRecord;

const pages = (records: IndexRecord[]) =>
  Object.fromEntries(
    indexChapters(records).map(({ record, ranges }) => [record.id, formatPageRanges(ranges)]),
  );

describe('indexChapters', () => {
  it('runs each entry up to the next one of its level and covers nested entries', () => {
    expect(
      pages([
        entry('one', '1', '', 1),
        entry('one-a', '5', 'one', 2),
        entry('one-b', '10', 'one', 3),
        entry('two', '16', '', 4),
        entry('unpaged', '', '', 5),
        entry('three', '46', '', 6),
      ]),
    ).toEqual({
      one: '1-15',
      'one-a': '5-9',
      'one-b': '10-15',
      two: '16-45',
      unpaged: '',
      three: '46+',
    });
  });

  it('accepts only a page or an ascending range', () => {
    expect(parsePageRange('8')).toEqual({ start: 8 });
    expect(parsePageRange(' 6-12 ')).toEqual({ start: 6, end: 12 });
    for (const page of ['', '0', '08', '12-6', '6 - 12', '6–12', '6-', '1,2', 'p. 8', 'iv']) {
      expect(parsePageRange(page), page).toBeUndefined();
    }
  });

  it('matches free-text pages that overlap the chapter', () => {
    const ranges = [{ start: 10, end: 20 }];
    for (const page of ['10', 'p. 20', '5-10', '18–25', '3, 15']) {
      expect(pageOverlapsRanges(page, ranges), page).toBe(true);
    }
    for (const page of ['', undefined, '9', '21-30', 'iv']) {
      expect(pageOverlapsRanges(page, ranges), page).toBe(false);
    }
  });

  it('keeps written ranges and takes the pages of an unpaged parent from its entries', () => {
    expect(
      pages([
        entry('part', '', '', 1),
        entry('a', '12-18', 'part', 2),
        entry('b', '30-32', 'part', 3),
      ]),
    ).toEqual({ part: '12-18, 30-32', a: '12-18', b: '30-32' });
  });
});
