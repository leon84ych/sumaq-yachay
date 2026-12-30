import { Component, computed, inject, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { StudyTagDirective } from '../../../../../shared/directives/study-tag.directive';
import { DomainEntryFooterComponent } from '../../../shared/domain-entry-footer/domain-entry-footer.component';
import { DomainEntryHeaderComponent } from '../../../shared/domain-entry-header/domain-entry-header.component';
import { DomainSyncControlsComponent } from '../../../shared/domain-sync-controls/domain-sync-controls.component';
import { ReaderComponent } from '../../../shared/reader/reader.component';
import { NOTE_TYPES, NoteRecord } from '../../model/notes-model';
import { MarkdownRenderService } from '../../../../../shared/markdown/markdown-render.service';

@Component({
  selector: 'app-notes-entry-card',
  imports: [
    TranslocoPipe,
    StudyTagDirective,
    DomainEntryHeaderComponent,
    DomainEntryFooterComponent,
    DomainSyncControlsComponent,
    ReaderComponent,
  ],
  templateUrl: './notes-entry-card.component.html',
  styleUrl: './notes-entry-card.component.css',
})
export class NotesEntryCardComponent {
  readonly row = input.required<NoteRecord>();
  readonly bookName = input('');
  readonly bookAuthor = input('');
  readonly showActions = input(true);
  readonly showFeedReview = input(false);
  readonly canRetry = input(false);
  readonly pendingDeletion = input(false);
  readonly readerOpen = signal(false);
  readonly readerEntry = computed(() => ({
    ...this.row(),
    book: this.bookName() || this.row().book,
    author: this.bookAuthor() || this.row().author,
  }));
  readonly retryRequested = output<NoteRecord>();
  readonly deleteRequested = output<NoteRecord>();
  readonly editRequested = output<NoteRecord>();
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;
  private readonly markdown = inject(MarkdownRenderService);
  readonly textPreview = computed(() => this.markdown.plainText(this.row().text));

  isDefaultType(type: string): boolean {
    return NOTE_TYPES.some((defaultType) => defaultType === type);
  }
}
