import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudySearchService } from '../../../../../core/services/search/study-search.service';
import { DomainToolbarActionsService } from './domain-toolbar-actions.service';

@Component({
  selector: 'app-domain-toolbar',
  imports: [FormsModule, TranslocoPipe],
  templateUrl: './domain-toolbar.component.html',
  styleUrl: './domain-toolbar.component.css',
  host: { '(document:click)': 'closeMenuOnOutsideClick($event)' },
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
  /** Help lists, each a translation whose lines are the items. */
  readonly helpSections = computed(() => {
    const help = 'BOOK_DETAIL.DOMAIN_HELP.';
    const title = 'BOOK_DETAIL.DOMAIN_TOOLBAR.HELP_';
    return [
      { title: `${title}USE`, key: `${help}${this.domainName()}.USE` },
      { title: `${title}VIEWS`, key: `${help}${this.domainName()}.VIEWS` },
      { title: `${title}COMMON`, key: `${help}COMMON` },
    ];
  });
  private readonly actions = inject(DomainToolbarActionsService);
  private readonly domainActions = computed(() => this.actions.actionsFor(this.domainName()));
  readonly iconActions = computed(() => this.domainActions().filter((action) => action.icon));
  readonly textActions = computed(() => this.domainActions().filter((action) => !action.icon));

  /** Label of the action whose list of choices is open. */
  readonly openMenu = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.helpOpen.set(this.recordCount() === 0);
    });
  }

  toggleMenu(label: string): void {
    this.openMenu.update((open) => (open === label ? null : label));
  }

  closeMenu(trigger: HTMLElement): void {
    this.openMenu.set(null);
    trigger.focus();
  }

  closeMenuOnOutsideClick(event: Event): void {
    if (!(event.target as Element).closest('.domain-action-menu')) this.openMenu.set(null);
  }

  closeMenuOnFocusLeave(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !(event.currentTarget as Node).contains(next)) this.openMenu.set(null);
  }
}
