import { describe, expect, it } from 'vitest';
import { normalizeIsbn, parseIsbn } from './isbn';

describe('ISBN validation', () => {
  it('normalizes valid ISBN-10 and ISBN-13 values', () => {
    expect(normalizeIsbn('ISBN 0-306-40615-2')).toBe('0306406152');
    expect(parseIsbn('0 306 40615 2')).toEqual({
      value: '0306406152',
      kind: 'isbn10',
    });
    expect(parseIsbn('978-0-306-40615-7')).toEqual({
      value: '9780306406157',
      kind: 'isbn13',
    });
  });

  it('rejects invalid ISBN checksums and incomplete values', () => {
    expect(parseIsbn('0-306-40615-3')).toBeNull();
    expect(parseIsbn('978-0-306-40615-8')).toBeNull();
    expect(parseIsbn('97803064061')).toBeNull();
  });
});
