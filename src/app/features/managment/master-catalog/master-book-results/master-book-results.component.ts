import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IconActionButtonComponent } from '../../../../shared/components/icon-action-button/icon-action-button.component';
import { MasterBookCoverComponent } from '../master-book-cover.component';
import { MasterBook } from '../master-catalog.models';

@Component({
  selector: 'app-master-book-results',
  imports: [TranslocoPipe, IconActionButtonComponent, MasterBookCoverComponent],
  templateUrl: './master-book-results.component.html',
  styleUrls: [
    '../backend-features.css',
    '../../../../shared/styles/management-table.css',
    './master-book-results.component.css',
  ],
})
export class MasterBookResultsComponent {
  readonly books = input.required<MasterBook[]>();
  readonly canReview = input.required<boolean>();
  readonly copying = input.required<boolean>();
  readonly busy = input.required<boolean>();
  readonly view = output<MasterBook>();
  readonly edit = output<MasterBook>();
  readonly copy = output<MasterBook>();
}
