import { FormControl, FormGroup } from '@angular/forms';
import { ProfileVisibility } from '../../../core/infrastructure/be-api/be-profile-api.service';

export const BIO_MAX_LENGTH = 240;
export const PROFESSION_MAX_LENGTH = 255;

export type ProfileForm = FormGroup<{
  username: FormControl<string>;
  bio: FormControl<string>;
  profession: FormControl<string>;
  birthDate: FormControl<string>;
  showAge: FormControl<boolean>;
  instagram: FormControl<string>;
  facebook: FormControl<string>;
  x: FormControl<string>;
  threads: FormControl<string>;
  countryCode: FormControl<string>;
  city: FormControl<string>;
  visibility: FormControl<ProfileVisibility>;
}>;

export type AvailabilityState = 'idle' | 'invalid' | 'checking' | 'available' | 'unavailable';
