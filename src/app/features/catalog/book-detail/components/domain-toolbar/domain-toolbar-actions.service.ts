import { Injectable, signal } from '@angular/core';

export interface DomainToolbarAction {
  /** Translation key; also the accessible name and tooltip of an icon action. */
  label: string;
  /** SVG path on a 24x24 stroked canvas. Actions with one are shown as icon buttons. */
  icon?: string;
  pressed?: boolean;
  disabled?: boolean;
  run?: () => void;
  /** Turns an icon action into a button that opens this list of choices. */
  options?: readonly { label: string; run: () => void }[];
  /** Turns a text action into a select list, using `label` as its caption. */
  select?: {
    value: string;
    options: readonly { value: string; label: string }[];
    change: (value: string) => void;
  };
}

/** Lets the view of a domain add its own buttons to the domain toolbar. */
@Injectable({ providedIn: 'root' })
export class DomainToolbarActionsService {
  private readonly actionMap = signal(new Map<string, readonly DomainToolbarAction[]>());

  /** Replaces the actions of the domain, which are shown in the given order. */
  register(domain: string, actions: DomainToolbarAction | readonly DomainToolbarAction[]): void {
    this.actionMap.update((current) => {
      const next = new Map(current);
      next.set(domain.toUpperCase(), [actions].flat());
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

  actionsFor(domain: string): readonly DomainToolbarAction[] {
    return this.actionMap().get(domain.toUpperCase()) ?? [];
  }
}
