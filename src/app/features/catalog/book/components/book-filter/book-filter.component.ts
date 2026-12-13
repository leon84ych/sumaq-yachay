import { Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ThemaService } from '../../../../../shared/thema/thema.service';

@Component({
  selector: 'app-book-filter',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslocoPipe],
  templateUrl: './book-filter.component.html',
  styleUrls: ['./book-filter.component.css'],
})
export class BookFilterComponent {
  readonly themaService = inject(ThemaService);
  // Current Filter State
  readonly selectedSubject = input<string>('ALL');
  readonly searchQuery = input<string>('');
  readonly showStudyingOnly = input<boolean>(false);

  // Dynamic Live Statistics Counters
  readonly totalCount = input<number>(0);

  /**
   * Expects a dictionary mapping your dynamic subjects to their counts:
   * e.g., { "Philosophy": 5, "Technical": 12, "Narrative": 2 }
   */
  readonly subjectCounts = input<Record<string, number>>({});

  // State Change Notification Channels
  readonly subjectChange = output<string>();
  readonly searchChange = output<string>();
  readonly studyingOnlyChange = output<boolean>();
}
