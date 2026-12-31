// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { IndexRecord } from '../../model/index-model';
import { ChapterFilterService } from '../../services/chapter-filter.service';
import { IndexDataService } from '../../services/index.service';
import { IndexSelectListComponent } from './index-select-list.component';

describe('IndexSelectListComponent', () => {
  it('lists the entries with their pages and warns about an entry without them', async () => {
    const records = [
      { id: 'two', parentId: '', name: 'Chapter 2', page: '', itemRow: 2 },
      { id: 'one', parentId: '', name: 'Chapter 1', page: '1-15', itemRow: 1 },
    ] as IndexRecord[];
    TestBed.configureTestingModule({
      imports: [
        IndexSelectListComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              DOMAINS: {
                PAGE_SHORT_PLURAL: 'pp.',
                INDEX: { SELECT_ALL: 'All', SELECT_NO_PAGES: 'No pages' },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        {
          provide: IndexDataService,
          useValue: {
            watchRecords: (_: string, update: (value: IndexRecord[]) => void) => {
              update(records);
              return { unsubscribe: vi.fn() };
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(IndexSelectListComponent);
    fixture.componentRef.setInput('bookId', 'book-1');
    await fixture.whenStable();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(
      Array.from(select.options, (option) => option.textContent!.replace(/\s+/g, ' ').trim()),
    ).toEqual(['All', 'Chapter 1 · pp. 1-15', 'Chapter 2']);
    const choose = async (id: string) => {
      select.value = id;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    await choose('two');
    expect(fixture.nativeElement.textContent).toContain('No pages');
    await choose('one');
    expect(fixture.nativeElement.textContent).not.toContain('No pages');
    const filter = TestBed.inject(ChapterFilterService);
    expect(filter.chapter()?.record.id).toBe('one');
    fixture.destroy();
    expect(filter.chapter()).toBeNull();
  });
});
