import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { formatPageRanges, indexChapters } from '../../model/chapter-pages';
import { IndexRecord } from '../../model/index-model';
import { ChapterFilterService } from '../../services/chapter-filter.service';
import { IndexDataService } from '../../services/index.service';

@Component({
  selector: 'app-index-select-list',
  imports: [TranslocoPipe],
  templateUrl: './index-select-list.component.html',
  styleUrl: './index-select-list.component.css',
})
export class IndexSelectListComponent {
  readonly bookId = input.required<string>();
  /** ID of the selected index entry; empty when every entry is wanted. */
  readonly selectedId = model('');

  private readonly indexData = inject(IndexDataService);
  private readonly chapterFilter = inject(ChapterFilterService);
  private readonly records = signal<IndexRecord[]>([]);
  private readonly chapters = computed(() => indexChapters(this.records()));

  readonly options = computed(() =>
    this.chapters().map(({ record, depth, ranges }) => ({
      id: record.id,
      name: record.name,
      pages: formatPageRanges(ranges),
      indent: '\u00a0\u00a0\u00a0'.repeat(depth - 1),
    })),
  );
  private readonly selected = computed(() =>
    this.chapters().find((chapter) => chapter.record.id === this.selectedId()),
  );
  readonly missingPages = computed(() => this.selected()?.ranges.length === 0);

  constructor() {
    // Reads the local database only; the Index view takes care of refreshing it.
    effect((onCleanup) => {
      const subscription = this.indexData.watchRecords(this.bookId(), (records) =>
        this.records.set(records),
      );
      onCleanup(() => {
        subscription.unsubscribe();
        this.records.set([]);
      });
    });
    // An entry without pages cannot limit anything, so everything stays visible.
    effect(() => {
      const chapter = this.selected();
      this.chapterFilter.chapter.set(chapter?.ranges.length ? chapter : null);
    });
    inject(DestroyRef).onDestroy(() => this.chapterFilter.chapter.set(null));
  }
}
