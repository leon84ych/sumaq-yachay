import { Component, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { parseTagsFromArray } from '../../../../../shared/tag-picker/tag-picker.mapper';
import { StudyTagDirective } from '../../../../../shared/directives/study-tag.directive';
import { DomainEntryFooterComponent } from '../../../shared/domain-entry-footer/domain-entry-footer.component';
import { DomainSyncControlsComponent } from '../../../shared/domain-sync-controls/domain-sync-controls.component';
import { QuestionRecord } from '../../model/questions-model';
import { LocalDBService } from '../../../../../shared/local-db/local-db.service';

const SOURCE_TABLES: Record<string, string> = {
  CONCEPTS: 'concepts',
  QUOTES: 'quotes',
  PASSAGES: 'passages',
  CHARACTER: 'characters',
  PLACES: 'places',
  BOOK_EVENTS: 'bookEvents',
  RELATIONS: 'relations',
  ASSOCIATIONS: 'associations',
  GLOSARY: 'glossary',
  NOTES: 'notes',
};

@Component({
  selector: 'app-question-entry-card',
  imports: [
    TranslocoPipe,
    DomainEntryFooterComponent,
    DomainSyncControlsComponent,
    StudyTagDirective,
    RouterLink,
  ],
  templateUrl: './question-entry-card.component.html',
  styleUrl: './question-entry-card.component.css',
})
export class QuestionEntryCardComponent {
  readonly row = input.required<QuestionRecord>();
  readonly bookName = input('');
  readonly bookAuthor = input('');
  readonly showActions = input(true);
  readonly canRetry = input(false);
  readonly pendingDeletion = input(false);
  readonly retryRequested = output<QuestionRecord>();
  readonly editRequested = output<QuestionRecord>();
  readonly deleteRequested = output<string>();
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;
  private readonly database = inject(LocalDBService).indexedDB;
  readonly sourceAvailable = signal(false);

  constructor() {
    effect(() => {
      const row = this.row();
      const tableName = SOURCE_TABLES[row.sourceDomain];
      this.sourceAvailable.set(false);
      if (!tableName || !row.sourceRowId) return;
      void this.database
        .table(tableName)
        .get([row.bookId, row.sourceRowId])
        .then((record) => {
          if (record && this.row().id === row.id) this.sourceAvailable.set(true);
        })
        .catch(() => this.sourceAvailable.set(false));
    });
  }

  sourceQueryParams() {
    const row = this.row();
    return { domain: row.sourceDomain, entry: row.sourceRowId };
  }

  splitTags(tags: string[]): string[] {
    return parseTagsFromArray(tags);
  }
}
