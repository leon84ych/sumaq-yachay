import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { StudySearchService } from '../../../../core/services/search/study-search.service';
import { matchesStudySearch } from '../../../../shared/utils/study-search';
import { DomainWriteSyncService } from '../../shared/domain-repository/domain-write-sync.service';
import { createDomainId } from '../../shared/model/domain-shared-model';
import { IndexEntryCardComponent } from '../components/index-entry-card/index-entry-card.component';
import { IndexEntryFormComponent } from '../components/index-entry-form/index-entry-form.component';
import {
  canReparentIndexNode,
  INDEX_MAX_NESTING_LEVEL,
  indexDescendantIds,
  indexNodeDepth,
  IndexRecord,
  sortIndexHierarchy,
} from '../model/index-model';
import { IndexDataService } from '../services/index.service';

@Component({
  selector: 'app-domain-index',
  standalone: true,
  imports: [IndexEntryFormComponent, CommonModule, TranslocoPipe, IndexEntryCardComponent],
  templateUrl: './index.component.html',
  styleUrls: ['./index.component.css'],
})
export class IndexComponent implements OnInit {
  readonly bookId = input.required<string>();
  readonly isAddingEntry = input<boolean>(false);
  readonly closeEntry = output<void>();

  readonly rows = signal<IndexRecord[]>([]);
  readonly bookName = signal('');
  readonly bookAuthor = signal('');
  readonly newName = signal('');
  readonly newParentId = signal('');
  readonly newPage = signal('');
  readonly newTags = signal<string[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly addingChild = signal(false);
  readonly submitted = signal(false);
  readonly isSavingLocal = signal(false);
  readonly retryableIds = signal<ReadonlySet<string>>(new Set());
  readonly pendingDeletionIds = signal<ReadonlySet<string>>(new Set());
  readonly searchTerm = inject(StudySearchService).query;
  readonly maxNestingLevel = INDEX_MAX_NESTING_LEVEL;

  private readonly indexDataService = inject(IndexDataService);
  private readonly writeSync = inject(DomainWriteSyncService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly globalMessageService = inject(GlobalMessageService);
  private readonly transloco = inject(TranslocoService);
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;

  readonly isFormOpen = computed(
    () => this.isAddingEntry() || this.addingChild() || this.editingId() !== null,
  );

  readonly filteredTree = computed(() => {
    const query = this.searchTerm().trim();
    const rows = this.rows();
    const matches = new Set(
      rows
        .filter((row) =>
          matchesStudySearch(
            query,
            [
              this.bookName(),
              this.bookAuthor(),
              'index',
              'índice',
              row.name,
              row.page ?? '',
              ...row.tags,
            ],
            row.tags,
            { book: this.bookName(), author: this.bookAuthor(), contributor: row.contributor },
          ),
        )
        .map((row) => row.id),
    );
    if (!query) return sortIndexHierarchy(rows);

    const ancestors = new Set(matches);
    const byId = new Map(rows.map((row) => [row.id, row]));
    for (const id of [...matches]) {
      let parentId = byId.get(id)?.parentId ?? '';
      const visited = new Set<string>();
      while (parentId && !visited.has(parentId)) {
        visited.add(parentId);
        ancestors.add(parentId);
        parentId = byId.get(parentId)?.parentId ?? '';
      }
    }
    return sortIndexHierarchy(rows.filter((row) => ancestors.has(row.id)));
  });

  readonly parentOptions = computed(() =>
    sortIndexHierarchy(this.rows()).filter(({ record }) => {
      if (this.editingId()) {
        return canReparentIndexNode(this.rows(), this.editingId()!, record.id);
      }
      return indexNodeDepth(this.rows(), record.id) < this.maxNestingLevel;
    }),
  );

  readonly isFormInvalid = computed(
    () =>
      !this.newName().trim() ||
      (!!this.newParentId() &&
        !this.editingId() &&
        indexNodeDepth(this.rows(), this.newParentId()) >= this.maxNestingLevel) ||
      (!!this.editingId() &&
        !canReparentIndexNode(this.rows(), this.editingId()!, this.newParentId())),
  );

  async ngOnInit(): Promise<void> {
    const book = await this.indexDataService.getBookRecord(this.bookId());
    this.bookName.set(book?.name ?? '');
    this.bookAuthor.set(book?.author ?? '');
    if (this.destroyRef.destroyed) return;
    const bookId = this.bookId();
    const recordsSubscription = this.indexDataService.watchRecords(bookId, (records) => {
      if (this.bookId() === bookId) this.rows.set(records);
    });
    const writesSubscription = this.writeSync.watchIndexWrites(bookId, (writes) => {
      this.retryableIds.set(
        new Set(writes.filter((write) => write.state !== 'sending').map((write) => write.id)),
      );
      this.pendingDeletionIds.set(
        new Set(
          writes
            .filter((write) => write.operation === 'delete' || write.deleteAfterCreate)
            .map((write) => write.id),
        ),
      );
    });
    this.destroyRef.onDestroy(() => {
      recordsSubscription.unsubscribe();
      writesSubscription.unsubscribe();
    });
    this.rows.set(
      await this.indexDataService.getRecords(bookId, (records) => {
        if (this.bookId() === bookId) this.rows.set(records);
      }),
    );
  }

  startAddingChild(row: IndexRecord): void {
    if (this.pendingDeletionIds().has(row.id)) return;
    this.resetValues();
    this.addingChild.set(true);
    this.newParentId.set(row.id);
  }

  editEntry(row: IndexRecord): void {
    if (this.pendingDeletionIds().has(row.id)) return;
    this.resetValues();
    this.editingId.set(row.id);
    this.newName.set(row.name);
    this.newParentId.set(row.parentId);
    this.newPage.set(row.page ?? '');
    this.newTags.set(row.tags);
  }

  async deleteEntry(id: string): Promise<void> {
    const descendants = indexDescendantIds(this.rows(), id);
    const ids = [id, ...descendants];
    const count = ids.length;
    if (!window.confirm(this.transloco.translate('DOMAINS.INDEX.CONFIRM_DELETE_NODE', { count })))
      return;

    try {
      for (const nodeId of [...ids].reverse()) {
        const row = this.rows().find((item) => item.id === nodeId);
        if (!row) continue;
        const result = await this.writeSync.deleteIndex(row);
        if (result === 'pending') {
          this.pendingDeletionIds.update((current) => new Set([...current, nodeId]));
          this.rows.update((current) =>
            current.map((item) => (item.id === nodeId ? { ...item, syncStatus: 'pending' } : item)),
          );
        } else {
          this.rows.update((current) => current.filter((item) => item.id !== nodeId));
        }
      }
    } catch (error) {
      this.globalMessageService.showError(
        error instanceof Error ? error.message : 'Failed to delete index node.',
      );
    }
  }

  async saveIndexEntry(): Promise<void> {
    if (this.isSavingLocal()) return;
    this.submitted.set(true);
    if (this.isFormInvalid()) return;
    this.isSavingLocal.set(true);
    try {
      const book = await this.indexDataService.getBookRecord(this.bookId());
      if (!book?.row) throw new Error('Book record is missing row.');
      const editingId = this.editingId();
      const resolvedId = editingId ? this.writeSync.resolveIndexId(this.bookId(), editingId) : null;
      const original = resolvedId ? this.rows().find((row) => row.id === resolvedId) : undefined;
      if (editingId && !original)
        throw new Error('The Index entry being edited is no longer available.');

      const record: IndexRecord = {
        id: resolvedId ?? createDomainId(this.bookId(), 'INDEX'),
        bookId: this.bookId(),
        bookRow: book.row,
        itemRow: original?.itemRow ?? 0,
        contributor: original?.contributor ?? '',
        parentId: this.newParentId(),
        name: this.newName().trim(),
        page: this.newPage().trim(),
        tags: [...this.newTags()],
        syncStatus: 'pending',
      };
      const saved = await this.indexDataService.saveLocally(record, !!editingId);
      this.rows.update((rows) => {
        const matchingIds = new Set([resolvedId, saved.id].filter(Boolean));
        const existingIndex = rows.findIndex((row) => matchingIds.has(row.id));
        if (existingIndex === -1) return [...rows, saved];
        return rows.flatMap((row, index) => {
          if (!matchingIds.has(row.id)) return [row];
          return index === existingIndex ? [saved] : [];
        });
      });
      this.resetForm();
    } catch (error) {
      this.globalMessageService.showError(
        error instanceof Error ? error.message : 'Failed to save index node.',
      );
    } finally {
      this.isSavingLocal.set(false);
    }
  }

  resetForm(): void {
    this.resetValues();
    this.closeEntry.emit();
  }

  private resetValues(): void {
    this.submitted.set(false);
    this.editingId.set(null);
    this.addingChild.set(false);
    this.newName.set('');
    this.newParentId.set('');
    this.newPage.set('');
    this.newTags.set([]);
  }

  async retryEntry(record: IndexRecord): Promise<void> {
    try {
      const write = await this.writeSync.getIndexWrite(record);
      if (!write) return;
      const account = this.writeSync.getActiveAccount();
      if (!account || (write.ownerEmail && write.ownerEmail !== account.toLowerCase())) {
        await this.writeSync.retryIndex(record);
        return;
      }
      let confirmedAccount = false;
      if (!write.ownerEmail) {
        if (
          !window.confirm(
            this.transloco.translate('DOMAINS.INDEX.CONFIRM_SYNC_ACCOUNT', { account }),
          )
        )
          return;
        confirmedAccount = true;
      }
      let confirmedUncertain = false;
      if (
        write.state === 'uncertain' &&
        write.operation === 'create' &&
        !window.confirm(this.transloco.translate('DOMAINS.INDEX.CONFIRM_UNCERTAIN_RETRY'))
      )
        return;
      if (write.state === 'uncertain' && write.operation === 'delete') {
        if (window.confirm(this.transloco.translate('DOMAINS.INDEX.CONFIRM_DELETE_ALREADY_DONE'))) {
          if (await this.writeSync.confirmIndexDeletion(record, confirmedAccount)) {
            this.rows.update((rows) => rows.filter((row) => row.id !== record.id));
          }
          return;
        }
        if (
          !window.confirm(this.transloco.translate('DOMAINS.INDEX.CONFIRM_UNCERTAIN_DELETE_RETRY'))
        )
          return;
      }
      confirmedUncertain =
        write.state === 'uncertain' &&
        (write.operation === 'create' || write.operation === 'delete');
      await this.writeSync.retryIndex(record, confirmedAccount, confirmedUncertain);
    } catch (error) {
      this.globalMessageService.showError(
        error instanceof Error ? error.message : 'Failed to retry synchronization.',
      );
    }
  }
}
