import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FullscreenService } from '../../services/fullscreen.service';

@Component({
  selector: 'app-fullscreen-toggle',
  standalone: true,
  imports: [TranslocoPipe],
  templateUrl: './fullscreen-toggle.component.html',
  styleUrl: './fullscreen-toggle.component.css',
})
export class FullscreenToggleComponent {
  readonly fullscreen = inject(FullscreenService);

  toggleFullscreen(): void {
    // Keep the API call directly inside the trusted click handler.
    void this.fullscreen.toggleFullscreen();
  }
}