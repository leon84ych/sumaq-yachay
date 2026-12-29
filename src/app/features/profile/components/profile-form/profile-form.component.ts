import { Component, input, output } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { CountrySelectorComponent } from '../../../../shared/country/country-selector.component';
import colombianCities from '../../model/ColCities.json';
import { localDateString } from '../../model/profile-date';
import { AvailabilityState, BIO_MAX_LENGTH, PROFESSION_MAX_LENGTH, ProfileForm } from '../../model/profile-form.model';

@Component({
  selector: 'app-profile-form',
  imports: [ReactiveFormsModule, TranslocoPipe, CountrySelectorComponent],
  templateUrl: './profile-form.component.html',
  styleUrl: '../../profile.component.css',
})
export class ProfileFormComponent {
  readonly form = input.required<ProfileForm>();
  readonly availability = input.required<AvailabilityState>();
  readonly saving = input.required<boolean>();
  readonly saveError = input.required<string>();
  readonly save = output<void>();
  readonly cancel = output<void>();
  readonly bioMaxLength = BIO_MAX_LENGTH;
  readonly professionMaxLength = PROFESSION_MAX_LENGTH;
  readonly maxBirthDate = localDateString(new Date());
  readonly colombianCities = colombianCities;

  changeCountry(country: string): void {
    const controls = this.form().controls;
    if (country !== controls.countryCode.value) {
      controls.city.setValue('');
      controls.countryCode.setValue(country);
    }
  }
}
