import { computed, Injectable, signal } from '@angular/core';

/**
 * Tracks server records that are being downloaded into LocalDB in the background,
 * so global UI (e.g. the sync indicator) can show progress without blocking the screen.
 */
@Injectable({ providedIn: 'root' })
export class BackgroundRetrievalService {
  private readonly remainingSignal = signal(0);
  private readonly activeOperations = signal(0);

  readonly remaining = this.remainingSignal.asReadonly();
  readonly isRetrieving = computed(() => this.activeOperations() > 0);

  begin(expectedItems: number): BackgroundRetrievalOperation {
    let pending = Math.max(0, expectedItems);
    let finished = false;
    this.activeOperations.update((count) => count + 1);
    this.remainingSignal.update((count) => count + pending);

    return {
      progress: (retrieved: number) => {
        if (finished) return;
        const delta = Math.min(pending, Math.max(0, retrieved));
        pending -= delta;
        this.remainingSignal.update((count) => Math.max(0, count - delta));
      },
      end: () => {
        if (finished) return;
        finished = true;
        this.remainingSignal.update((count) => Math.max(0, count - pending));
        pending = 0;
        this.activeOperations.update((count) => Math.max(0, count - 1));
      },
    };
  }
}

export interface BackgroundRetrievalOperation {
  /** Reports that `retrieved` items arrived from the server. */
  progress(retrieved: number): void;
  /** Releases any items not reported via `progress` (e.g. on error or when the server had fewer). */
  end(): void;
}
