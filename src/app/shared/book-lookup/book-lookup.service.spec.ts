// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookLookupService, mergeBookLookup } from './book-lookup.service';
import { parseIsbn } from './isbn';

describe('BookLookupService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('merges Google Books description with Open Library subjects and work key', () => {
    const result = mergeBookLookup(
      '9780306406157',
      {
        title: 'Open title',
        subtitle: '',
        authors: 'Ada Author',
        publisher: 'Open Publisher',
        publishedYear: 2000,
        firstPublishedYear: 1984,
        language: 'English',
        pageCount: 100,
        description: 'Short description',
        rawCategories: ['Computer Science'],
        workKey: '/works/OL1W',
        coverUrl: '',
      },
      {
        title: 'Open title',
        subtitle: 'A subtitle',
        authors: 'Ada Author',
        publisher: 'Google Publisher',
        publishedYear: 2001,
        language: 'English',
        pageCount: 120,
        description: 'A much richer Google Books description.',
        rawCategories: ['Computers'],
        coverUrl: 'https://example.test/cover.jpg',
      },
    );

    expect(result.description).toBe('A much richer Google Books description.');
    expect(result.rawCategories).toEqual(['Computer Science', 'Computers']);
    expect(result.workKey).toBe('/works/OL1W');
    expect(result.firstPublishedYear).toBe(1984);
  });

  it('returns partial or empty results without adding Authorization headers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            'ISBN:9780306406157': {
              title: 'Partial Book',
              authors: [{ name: 'Author' }],
              works: [{ key: '/works/OL1W' }],
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalItems: 0 }), { status: 200 }));
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ docs: [{ first_publish_year: 1900 }] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const service = new BookLookupService();

    const result = await service.lookup('9780306406157');

    expect(result).toMatchObject({
      isbn: '9780306406157',
      title: 'Partial Book',
      workKey: '/works/OL1W',
    });
    expect(result?.sources.googleBooks).toBe(false);
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    }
  });

  it('does not query APIs for an invalid ISBN and tolerates both APIs failing', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network'));
    vi.stubGlobal('fetch', fetchMock);
    const service = new BookLookupService();

    expect(parseIsbn('bad-isbn')).toBeNull();
    expect(await service.lookup('bad-isbn')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    const result = await service.lookup('9780306406157');
    expect(result).toMatchObject({
      isbn: '9780306406157',
      sources: { openLibrary: false, googleBooks: false },
    });
  });
});
