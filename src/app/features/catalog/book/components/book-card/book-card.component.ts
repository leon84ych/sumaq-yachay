import { Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { BookSyncBadgeComponent } from '../book-sync-badge/book-sync-badge.component';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { BookRecord, getBookThema } from '../../models/book-item.model';
import { ThemaService } from '../../../../../shared/thema/thema.service';
import { CountryService } from '../../../../../shared/country/country.service';
import { localizeLanguageName } from '../../../../../shared/language/language.service';

@Component({
  selector: 'app-book-card',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslocoPipe, BookSyncBadgeComponent],
  templateUrl: './book-card.component.html', // Fixed property name
  styleUrls: ['./book-card.component.css'], // Fixed property name and converted to array
})
export class BookCardComponent {
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;
  readonly themaService = inject(ThemaService);
  readonly countryService = inject(CountryService);
  private readonly transloco = inject(TranslocoService);
  readonly thema = computed(() => getBookThema(this.item()));
  readonly item = input.required<BookRecord>();
  readonly highlighted = input(false);
  readonly progress = computed(() => {
    const { page, pages } = this.item();
    return pages > 0 ? Math.min(100, Math.max(0, Math.round((page / pages) * 100))) : 0;
  });
  readonly toggleStudying = output<BookRecord>();
  readonly edit = output<BookRecord>();
  readonly delete = output<string>();

  readingDate(value: string): Date {
    return new Date(`${value}T00:00:00`);
  }

  languageLabel(value: string): string {
    return localizeLanguageName(value, this.transloco.getActiveLang());
  }
}
