import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProfileResponse } from '../../../../core/infrastructure/be-api/be-profile-api.service';
import { ImageCrop } from '../../../../shared/image/image-processing.service';
import { calculateAge } from '../../model/profile-date';
import { ProfilePictureEditorComponent } from '../profile-picture-editor/profile-picture-editor.component';

export interface ProfileSocialLink {
  platform: 'instagram' | 'facebook' | 'x' | 'threads';
  label: string;
  username: string;
  url: string;
}

@Component({
  selector: 'app-profile-view',
  imports: [TranslocoPipe, ProfilePictureEditorComponent],
  templateUrl: './profile-view.component.html',
  styleUrl: '../../profile.component.css',
  host: { style: 'display: contents' },
})
export class ProfileViewComponent {
  readonly profile = input.required<ProfileResponse>();
  readonly username = input.required<string>();
  readonly location = input.required<string>();
  readonly socialLinks = input.required<ProfileSocialLink[]>();
  readonly isOwnProfile = input.required<boolean>();
  readonly isPrivateProfile = computed(
    () => !this.isOwnProfile() && this.profile().visibility !== 'PUBLIC',
  );
  readonly age = computed(() => {
    const profile = this.profile();
    return profile.showAge === true && profile.birthDate
      ? calculateAge(profile.birthDate)
      : null;
  });
  readonly editing = input.required<boolean>();
  readonly pictureUrl = input.required<string>();
  readonly previewUrl = input.required<string>();
  readonly pictureWidth = input.required<number>();
  readonly pictureHeight = input.required<number>();
  readonly crop = input.required<ImageCrop | null>();
  readonly pictureLoading = input.required<boolean>();
  readonly pictureError = input.required<string>();
  readonly pictureSelected = output<Event>();
  readonly cropChange = output<ImageCrop>();
  readonly cancelPicture = output<void>();
  readonly uploadPicture = output<void>();
  readonly removePicture = output<void>();
  readonly edit = output<void>();
}
