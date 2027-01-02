import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { BookSheetTabsComponent } from '../components/book-sheet-tabs/book-sheet-tabs.component';
import { DomainViewResolverComponent } from '../components/domain-view-resolver/domain-view-resolver.component';
import { DomainDataService } from '../services/domain-data.service';
import { ALL_AVAILABLE_DOMAINS, getDefaultHeadersForDomain } from '../models/domain-sheet-config';
import { BookService } from '../../book/services/book.service';
import { ConfigService } from '../../../../core/services/config/config.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { BackgroundRetrievalService } from '../../../../core/services/sync/background-retrieval.service';
import { DomainToolbarComponent } from '../components/domain-toolbar/domain-toolbar.component';
import { QuestionDraftService } from '../../../domain/questions/services/question-draft.service';
import { domainEntryAnchor, revealDomainEntry } from '../../../domain/shared/domain-entry-anchor';
import { IndexSelectListComponent } from '../../../domain/index/components/index-select-list/index-select-list.component';

@Component({
  selector: 'app-book-detail',
  standalone: true,
  imports: [
    CommonModule,
    TranslocoPipe,
    BookSheetTabsComponent,
    DomainToolbarComponent,
    DomainViewResolverComponent,
    IndexSelectListComponent,
  ],
  templateUrl: './book-detail.html',
  styleUrl: './book-detail.css',
})
export class BookDetail {
  private route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  readonly bookService = inject(BookService);
  readonly domainDataService = inject(DomainDataService);

  readonly configService = inject(ConfigService);
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;

  private readonly globalMessageService = inject(GlobalMessageService);
  private readonly backgroundRetrieval = inject(BackgroundRetrievalService);
  private readonly transloco = inject(TranslocoService);
  private readonly questionDraftService = inject(QuestionDraftService);
  private openingQuestionDomain = false;
  private readonly paramMap = toSignal(this.route.paramMap);
  private readonly queryParamMap = toSignal(this.route.queryParamMap);
  private readonly chapterSelect = viewChild(IndexSelectListComponent);

  readonly itemId = computed(() => this.paramMap()?.get('id') ?? null);

  readonly item = computed(
    () => this.bookService.items().find((i) => i.id === this.itemId()) ?? null,
  );
  readonly itemRow = computed(() => this.item()?.row ?? null);

  readonly activeDomainName = signal<string | null>(null);
  readonly domainRecordCounts = signal<Record<string, number>>({});
  readonly isDeletingDomain = signal(false);
  readonly draftDomainName = signal<string | null>(null);

  readonly activeDomain = computed(
    () =>
      this.domainDataService.domainsInfo().find((s) => s.id === this.activeDomainName()) ??
      (this.draftDomainName() === this.activeDomainName() && this.draftDomainName()
        ? { id: this.draftDomainName()!, index: 0, count: 0 }
        : null),
  );

  readonly isAddingEntry = signal<boolean>(false);
  readonly canAddEntry = computed(
    () =>
      !!this.activeDomainName() &&
      this.permissionService.validatePermission(this.role(), 'CREATE_ROW') &&
      !this.isAddingEntry(),
  );
  readonly isAddingDomain = signal(false);
  readonly isCreatingDomain = signal(false);
  readonly availableDomains = computed(() => {
    const existingDomains = new Set(
      this.domainDataService.domainsInfo().map((domain) => domain.id.toUpperCase()),
    );
    return ALL_AVAILABLE_DOMAINS.filter((domain) => !existingDomains.has(domain));
  });

  constructor() {
    effect(() => {
      const draft = this.questionDraftService.draft();
      if (draft && draft.bookId === this.itemId()) {
        this.isAddingEntry.set(true);
        if (this.domainDataService.domainsNames().includes('QUESTIONS')) {
          this.activeDomainName.set('QUESTIONS');
          return;
        }
        const row = this.item()?.row;
        if (row && !this.openingQuestionDomain) {
          if (this.domainDataService.usesBackend) {
            this.draftDomainName.set('QUESTIONS');
            this.activeDomainName.set('QUESTIONS');
            return;
          }
          this.openingQuestionDomain = true;
          void this.domainDataService
            .createDomain(row, 'QUESTIONS', [...getDefaultHeadersForDomain('QUESTIONS')])
            .then(() => this.activeDomainName.set('QUESTIONS'))
            .catch((error) =>
              this.globalMessageService.showError(
                error instanceof Error ? error.message : 'Failed to create Questions domain.',
              ),
            )
            .finally(() => {
              this.openingQuestionDomain = false;
            });
        }
      }
    });

    effect(() => {
      const params = this.queryParamMap();
      const domain = params?.get('domain')?.toUpperCase();
      if (domain && this.domainDataService.domainsNames().includes(domain)) {
        this.activeDomainName.set(domain);
      }
    });

    effect(() => {
      const domain = this.queryParamMap()?.get('domain')?.toUpperCase();
      const entry = this.queryParamMap()?.get('entry');
      if (!domain || !entry || this.activeDomainName() !== domain) return;
      const targetId = domainEntryAnchor(domain, entry);
      // A linked entry may be outside the selected chapter.
      untracked(() => this.chapterSelect()?.selectedId.set(''));
      const focus = () => {
        const target = this.document.getElementById(targetId);
        if (target) revealDomainEntry(target);
      };
      setTimeout(focus, 100);
      setTimeout(focus, 700);
    });

    afterNextRender(() => {
      const navbar = this.document.querySelector('.app-navbar');
      if (!navbar) return;
      const updateOffset = () => {
        this.host.nativeElement.style.setProperty(
          '--domain-nav-height',
          `${navbar.getBoundingClientRect().height}px`,
        );
      };
      updateOffset();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(updateOffset);
      observer.observe(navbar);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    // Load the entry's Domain Data Sheets whenever the routed id changes.
    effect(() => {
      const row = this.itemRow();
      if (row !== undefined && row !== null) {
        this.activeDomainName.set(null);
        this.draftDomainName.set(null);
        void this.domainDataService.loadForCatalog(row);
      }
    });

    // Default to the first available sheet tab once sheets arrive.
    effect(() => {
      const names = this.domainDataService.domainsNames();
      if (names.length > 0 && !this.activeDomainName()) {
        this.activeDomainName.set(names[0]);
      }
    });

    effect((onCleanup) => {
      const bookId = this.item()?.id;
      const domainName = this.activeDomainName();
      if (!bookId || !domainName) {
        this.domainRecordCounts.set({});
        return;
      }
      const subscription = this.domainDataService.watchLocalDomainRecords(
        bookId,
        domainName,
        (count) => {
          this.domainRecordCounts.update((counts) => ({ ...counts, [domainName]: count }));
          if (this.domainDataService.usesBackend && domainName !== this.draftDomainName()) {
            this.domainDataService.setBackendDomainCount(domainName, 0, count);
            if (!count && !this.isAddingEntry() && this.activeDomainName() === domainName) {
              this.activeDomainName.set(this.domainDataService.domainsNames()[0] ?? null);
            }
          }
        },
      );
      onCleanup(() => subscription?.unsubscribe());
    });
  }

  selectTab(name: string): void {
    if (this.draftDomainName() && name !== this.draftDomainName()) {
      this.draftDomainName.set(null);
      this.isAddingEntry.set(false);
    }
    this.activeDomainName.set(name);
  }

  async closeEntry(): Promise<void> {
    this.isAddingEntry.set(false);
    await this.refreshActiveDomainCount();
    const draft = this.draftDomainName();
    if (draft) {
      const count = this.domainRecordCounts()[draft] ?? 0;
      this.domainDataService.setBackendDomainCount(draft, 0, count);
      this.draftDomainName.set(null);
      if (!count) this.activeDomainName.set(this.domainDataService.domainsNames()[0] ?? null);
    }
  }

  private async refreshActiveDomainCount(): Promise<void> {
    const bookId = this.item()?.id;
    const domainName = this.activeDomainName();
    if (!bookId || !domainName) return;
    const count = await this.domainDataService.countLocalDomainRecords(bookId, domainName);
    this.domainRecordCounts.update((counts) => ({ ...counts, [domainName]: count }));
  }

  async deleteDomain(domainName: string): Promise<void> {
    const item = this.item();
    if (!item || this.isDeletingDomain()) return;
    const domainLabel = this.transloco.translate(`DOMAINS.DOMAINS.${domainName}`);
    const count = await this.domainDataService.countLocalDomainRecords(item.id, domainName);
    const confirmed = window.confirm(
      this.transloco.translate(
        this.configService.isLocalSampleDataEnabled()
          ? 'BOOK_DETAIL.DELETE_DOMAIN.LOCAL_CONFIRM'
          : 'BOOK_DETAIL.DELETE_DOMAIN.CONFIRM',
        {
          domain: domainLabel,
          count,
        },
      ),
    );
    if (!confirmed) return;

    this.isDeletingDomain.set(true);
    try {
      await this.domainDataService.deleteDomain(item.row, item.id, domainName);
      if (this.activeDomainName() === domainName) {
        this.activeDomainName.set(this.domainDataService.domainsNames()[0] ?? null);
      }
      this.globalMessageService.showSuccess(
        this.transloco.translate('BOOK_DETAIL.DELETE_DOMAIN.SUCCESS', {
          domain: domainLabel,
          count,
        }),
      );
    } catch (error: unknown) {
      this.globalMessageService.showError(
        error instanceof Error ? error.message : 'Failed to delete domain.',
      );
    } finally {
      this.isDeletingDomain.set(false);
    }
  }

  toggleAddingEntry(): void {
    this.isAddingEntry.update((isAddingEntry) => !isAddingEntry);
  }

  readonly isReloadDisabled = computed(
    () => this.domainDataService.isOverwriting() || this.backgroundRetrieval.isRetrieving(),
  );

  reloadFromServer(): void {
    const row = this.item()?.row;
    if (!row || this.isReloadDisabled()) return;
    if (
      !this.domainDataService.usesBackend &&
      !window.confirm(this.transloco.translate('BOOK_DETAIL.RELOAD_FROM_SERVER.CONFIRM'))
    ) return;
    void this.domainDataService.overwriteFromServer(row);
  }

  async onDomainSelected(domainName: string): Promise<void> {
    if (!domainName || this.isCreatingDomain()) {
      return;
    }

    const bookRow = this.item()?.row;
    if (!bookRow || bookRow < (this.domainDataService.usesBackend ? 1 : 2)) {
      this.globalMessageService.showError('No active book row is available for domain creation.');
      return;
    }

    this.isCreatingDomain.set(true);
    try {
      if (this.domainDataService.usesBackend) {
        this.draftDomainName.set(domainName);
        this.activeDomainName.set(domainName);
        this.isAddingEntry.set(true);
        return;
      }
      await this.domainDataService.createDomain(bookRow, domainName, [
        ...getDefaultHeadersForDomain(domainName),
      ]);
      this.activeDomainName.set(domainName);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create domain sheet.';
      this.globalMessageService.showError(message);
    } finally {
      this.isCreatingDomain.set(false);
      this.isAddingDomain.set(false);
    }
  }
}
