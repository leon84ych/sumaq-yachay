import { parsePageRange } from '../../shared/page-input/page-range';
import { IndexRecord, sortIndexHierarchy } from './index-model';

/** Inclusive; `end` is Infinity when nothing closes the range. */
export interface PageRange {
  start: number;
  end: number;
}

export interface Chapter {
  record: IndexRecord;
  depth: number;
  /** Pages covered by the entry and everything nested in it. */
  ranges: PageRange[];
}

export function startPage(page: string | undefined): number | undefined {
  return parsePageRange(page)?.start;
}

/**
 * An entry with a single page runs up to the page before the next entry of the same
 * or a higher level; a written range is taken as it is.
 */
export function indexChapters(records: readonly IndexRecord[]): Chapter[] {
  const tree = sortIndexHierarchy(records);
  const own = tree.map(({ record, depth }, index): PageRange | undefined => {
    const written = parsePageRange(record.page);
    if (!written) return undefined;
    const { start, end } = written;
    if (end !== undefined) return { start, end };
    const next = tree
      .slice(index + 1)
      .find((item) => item.depth <= depth && startPage(item.record.page) !== undefined);
    return { start, end: next ? Math.max(start, startPage(next.record.page)! - 1) : Infinity };
  });

  return tree.map(({ record, depth }, index) => {
    let last = index + 1;
    while (last < tree.length && tree[last].depth > depth) last++;
    return {
      record,
      depth,
      ranges: mergeRanges(own.slice(index, last).filter((range) => range !== undefined)),
    };
  });
}

/** Lenient on purpose: page fields outside the Index are free text such as `p. 12, 40-42`. */
export function pageOverlapsRanges(
  page: string | undefined,
  ranges: readonly PageRange[],
): boolean {
  return [...String(page ?? '').matchAll(/(\d+)(?:\s*[-–—]\s*(\d+))?/g)].some(([, from, to]) =>
    ranges.some(({ start, end }) => Number(from) <= end && Number(to ?? from) >= start),
  );
}

export function formatPageRanges(ranges: readonly PageRange[]): string {
  return ranges
    .map(({ start, end }) =>
      end === Infinity ? `${start}+` : end === start ? `${start}` : `${start}-${end}`,
    )
    .join(', ');
}

function mergeRanges(ranges: readonly PageRange[]): PageRange[] {
  const merged: PageRange[] = [];
  for (const range of [...ranges].sort((left, right) => left.start - right.start)) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end + 1) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}
