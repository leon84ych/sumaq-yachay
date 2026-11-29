import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class FullscreenService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly isFullscreen = signal(false);
  readonly requestFailed = signal(false);
  readonly isSupported = computed(
    () =>
      this.isBrowser &&
      typeof this.document.documentElement.requestFullscreen === 'function' &&
      typeof this.document.exitFullscreen === 'function',
  );

  private readonly handleFullscreenChange = (): void => {
    this.isFullscreen.set(Boolean(this.document.fullscreenElement));
    this.requestFailed.set(false);
  };

  private readonly handleFullscreenError = (): void => {
    this.isFullscreen.set(Boolean(this.document.fullscreenElement));
    this.requestFailed.set(true);
  };

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    this.handleFullscreenChange();
    this.document.addEventListener('fullscreenchange', this.handleFullscreenChange);
    this.document.addEventListener('fullscreenerror', this.handleFullscreenError);

    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
      this.document.removeEventListener('fullscreenerror', this.handleFullscreenError);
    });
  }

  async requestFullscreen(): Promise<boolean> {
    if (!this.isSupported()) {
      return false;
    }

    this.requestFailed.set(false);
    try {
      await this.document.documentElement.requestFullscreen();
      this.isFullscreen.set(Boolean(this.document.fullscreenElement));
      return true;
    } catch {
      this.isFullscreen.set(Boolean(this.document.fullscreenElement));
      this.requestFailed.set(true);
      return false;
    }
  }

  async exitFullscreen(): Promise<boolean> {
    if (!this.isSupported() || !this.document.fullscreenElement) {
      this.isFullscreen.set(Boolean(this.document.fullscreenElement));
      return false;
    }

    this.requestFailed.set(false);
    try {
      await this.document.exitFullscreen();
      this.isFullscreen.set(Boolean(this.document.fullscreenElement));
      return true;
    } catch {
      this.isFullscreen.set(Boolean(this.document.fullscreenElement));
      this.requestFailed.set(true);
      return false;
    }
  }

  async toggleFullscreen(): Promise<boolean> {
    return this.isFullscreen() ? this.exitFullscreen() : this.requestFullscreen();
  }
}