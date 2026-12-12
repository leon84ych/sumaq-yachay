import { inject, Injectable } from '@angular/core';
import { LocalDBService } from '../local-db/local-db.service';
import { BookLookupCacheEntry, BookLookupResult } from './book-lookup.models';
import { BookLookupService } from './book-lookup.service';
import { parseIsbn } from './isbn';

const CACHE_TTL_MS = 24 * 60 * 60 * 1_000;

@Injectable({ providedIn: 'root' })
export class BookLookupCacheService {
  private readonly lookupService = inject(BookLookupService);
  private readonly table = inject(LocalDBService).indexedDB.bookLookupCache;
  private readonly memory = new Map<string, BookLookupResult>();
  private readonly pending = new Map<string, Promise<BookLookupResult | null>>();

  async lookup(value: unknown): Promise<BookLookupResult | null> {
    const parsed = parseIsbn(value);
    if (!parsed) return null;

    const memory = this.memory.get(parsed.value);
    if (memory) return memory;

    const pending = this.pending.get(parsed.value);
    if (pending) return pending;

    const request = this.lookupAndCache(parsed.value);
    this.pending.set(parsed.value, request);
    try {
      return await request;
    } finally {
      this.pending.delete(parsed.value);
    }
  }

  private async lookupAndCache(isbn: string): Promise<BookLookupResult | null> {
    let stored: BookLookupCacheEntry | undefined;
    try {
      stored = await this.table.get(isbn);
    } catch {
      stored = undefined;
    }
    if (stored && Date.now() - stored.cachedAt < CACHE_TTL_MS) {
      this.memory.set(isbn, stored.result);
      return stored.result;
    }

    const result = await this.lookupService.lookup(isbn);
    if (!result) return null;

    this.memory.set(isbn, result);
    try {
      await this.table.put({
        isbn,
        result,
        cachedAt: Date.now(),
      });
    } catch {
      // The in-memory entry remains usable when IndexedDB is unavailable.
    }
    return result;
  }
}
