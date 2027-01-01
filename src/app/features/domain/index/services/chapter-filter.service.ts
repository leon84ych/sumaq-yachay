import { Service, signal } from '@angular/core';
import { Chapter, pageOverlapsRanges } from '../model/chapter-pages';

/** The chapter the domain views are limited to; null shows every entry. */
@Service()
export class ChapterFilterService {
  readonly chapter = signal<Chapter | null>(null);

  /** Keeps the rows on the chapter's pages; reactive when called from a `computed`. */
  limit<T extends { page?: string }>(rows: T[]): T[] {
    const chapter = this.chapter();
    return chapter ? rows.filter((row) => pageOverlapsRanges(row.page, chapter.ranges)) : rows;
  }
}
