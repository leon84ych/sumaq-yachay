import { Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PermissionService } from '../../../../../core/services/permission/permission.service';

import { parseTagsFromArray } from '../../../../../shared/tag-picker/tag-picker.mapper';
import { StudyTagDirective } from '../../../../../shared/directives/study-tag.directive';
import { IndexRecord } from '../../model/index-model';
import { DomainSyncControlsComponent } from '../../../shared/domain-sync-controls/domain-sync-controls.component';

@Component({
  selector: 'app-index-entry-card',
  imports: [TranslocoPipe, StudyTagDirective, DomainSyncControlsComponent],
  templateUrl: './index-entry-card.component.html',
  styleUrl: './index-entry-card.component.css',
})
export class IndexEntryCardComponent {
  private readonly permissionService = inject(PermissionService);

  readonly row = input.required<IndexRecord>();
  readonly showActions = input(true);
  readonly canRetry = input(false);
  readonly pendingDeletion = input(false);
  readonly depth = input(1);
  readonly canAddChild = input(false);
  readonly editRequested = output<IndexRecord>();
  readonly addChildRequested = output<IndexRecord>();
  readonly deleteRequested = output<string>();
  readonly retryRequested = output<IndexRecord>();
  readonly role = this.permissionService.role;
  readonly permissions = this.permissionService;

  splitTags(value: string[]): string[] {
    return parseTagsFromArray(value);
  }
}
