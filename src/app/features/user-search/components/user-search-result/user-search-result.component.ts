import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProfileResponse } from '../../../../core/infrastructure/be-api/be-profile-api.service';

@Component({
  selector: 'app-user-search-result',
  imports: [RouterLink],
  templateUrl: './user-search-result.component.html',
  styleUrl: './user-search-result.component.css',
})
export class UserSearchResultComponent {
  readonly user = input.required<ProfileResponse & { username: string }>();
}
