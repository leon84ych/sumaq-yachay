import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LocalDBService } from '../local-db/local-db.service';
import { BookLookupCacheService } from './book-lookup-cache.service';
import { BookLookupService } from './book-lookup.service';

describe('BookLookupCacheService', () => {
  it('caches lookup results by normalized ISBN', async () => {
    const result = {
      isbn: '9780306406157',
      title: 'Book',
      subtitle: '',
      authors: '',
      publisher: '',
      language: '',
      description: '',
      rawCategories: [],
      workKey: '',
      coverUrl: '',
      sources: { openLibrary: true, googleBooks: false },
    };
    const table = {
      get: vi.fn().mockResolvedValue(undefined),
      put: vi.fn().mockResolvedValue(undefined),
    };
    const lookup = vi.fn().mockResolvedValue(result);
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalDBService, useValue: { indexedDB: { bookLookupCache: table } } },
        { provide: BookLookupService, useValue: { lookup } },
      ],
    });
    const service = TestBed.inject(BookLookupCacheService);

    expect(await service.lookup('978-0-306-40615-7')).toEqual(result);
    expect(await service.lookup('9780306406157')).toEqual(result);
    expect(lookup).toHaveBeenCalledOnce();
    expect(table.put).toHaveBeenCalledWith(
      expect.objectContaining({
        isbn: '9780306406157',
      }),
    );
  });
});
