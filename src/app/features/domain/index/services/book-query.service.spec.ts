import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../core/services/config/config.service';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';
import { BookDriveRepository } from '../../../catalog/book/services/book-drive-repository';
import { BookQueryService } from './book-query.service';

describe('BookQueryService', () => {
  const first = vi.fn();
  const put = vi.fn();
  const getBookItem = vi.fn();

  beforeEach(() => {
    first.mockReset();
    put.mockReset().mockResolvedValue(undefined);
    getBookItem.mockReset().mockResolvedValue({ id: 'book-1', name: 'Remote', row: 4 });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: LocalDBService,
          useValue: { indexedDB: { books: { where: () => ({ equals: () => ({ first }) }), put } } },
        },
        { provide: ConfigService, useValue: { isLocalSampleDataEnabled: () => false } },
        { provide: GoogleAuthService, useValue: { idToken: () => 'token' } },
        { provide: BookDriveRepository, useValue: { getBookItem } },
      ],
    });
  });

  it('restores a missing book from the catalog', async () => {
    first.mockResolvedValue(undefined);

    const book = await TestBed.inject(BookQueryService).getBookRecord('book-1');

    expect(book?.row).toBe(4);
    expect(put).toHaveBeenCalledWith(book);
  });

  it('adds only the row to a local book that lacks it', async () => {
    first.mockResolvedValue({ id: 'book-1', name: 'Local', row: 0 });

    const book = await TestBed.inject(BookQueryService).getBookRecord('book-1');

    expect(book).toEqual({ id: 'book-1', name: 'Local', row: 4 });
  });

  it('keeps the local record when the catalog lookup fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    first.mockResolvedValue({ id: 'book-1', row: 0 });
    getBookItem.mockRejectedValue(new Error('not found'));

    const book = await TestBed.inject(BookQueryService).getBookRecord('book-1');

    expect(book?.row).toBe(0);
    expect(put).not.toHaveBeenCalled();
  });
});
