import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudySearchService } from '../../../../../core/services/search/study-search.service';
import { DomainToolbarActionsService } from './domain-toolbar-actions.service';

@Component({
  selector: 'app-domain-toolbar',
  imports: [FormsModule, TranslocoPipe],
  templateUrl: './domain-toolbar.component.html',
  styleUrl: './domain-toolbar.component.css',
})
export class DomainToolbarComponent {
  readonly domainName = input.required<string>();
  readonly recordCount = input(0);
  readonly canAdd = input(false);
  readonly canDelete = input(false);
  readonly addEntry = output<void>();
  readonly deleteDomain = output<void>();
  readonly searchTerm = inject(StudySearchService).query;
  readonly helpOpen = signal(false);
  private readonly actions = inject(DomainToolbarActionsService);
  readonly domainAction = () => this.actions.actionFor(this.domainName());

  constructor() {
    effect(() => {
      this.helpOpen.set(this.recordCount() === 0);
    });
  }
}
