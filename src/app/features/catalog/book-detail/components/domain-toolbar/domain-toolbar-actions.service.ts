import { Injectable, signal } from '@angular/core';

export interface DomainToolbarAction {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  run: () => void;
}

@Injectable({ providedIn: 'root' })
export class DomainToolbarActionsService {
  private readonly actionMap = signal(new Map<string, DomainToolbarAction>());

  register(domain: string, action: DomainToolbarAction): void {
    this.actionMap.update((current) => {
      const next = new Map(current);
      next.set(domain.toUpperCase(), action);
      return next;
    });
  }

  unregister(domain: string): void {
    this.actionMap.update((current) => {
      const next = new Map(current);
      next.delete(domain.toUpperCase());
      return next;
    });
  }

  actionFor(domain: string): DomainToolbarAction | undefined {
    return this.actionMap().get(domain.toUpperCase());
  }
}
