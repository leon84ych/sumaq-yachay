import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { LocalDBService } from '../../../../../shared/local-db/local-db.service';
import { BookEventEntryFormComponent } from './book-event-entry-form.component';

describe('BookEventEntryFormComponent', () => {
  it('associates each character label with its checkbox and highlights selected characters', () => {
    const selected = signal<string[]>(['second']);
    const form = {
      editingId: signal<string | null>(null),
      characters: signal([
        { id: 'first', name: 'First character' },
        { id: 'second', name: 'Second character' },
      ]),
      newSecondaryCharacterIds: selected,
      toggleSecondaryCharacter: vi.fn((id: string, checked: boolean) => {
        selected.update((ids) => (checked ? [...ids, id] : ids.filter((item) => item !== id)));
      }),
      newMainCharacterId: signal(''),
      places: signal([]),
      newPlaceId: signal(''),
      newFollowsEventIds: signal<string[]>([]),
      followableEvents: signal([]),
      newDateTimeStart: signal(''),
      newDateTimeEnd: signal(''),
      newDateLabel: signal(''),
      newEventOrder: signal(1),
      newEvent: signal(''),
      newDescription: signal(''),
      newColor: signal('#3b82f6'),
      newPage: signal(''),
      newTags: signal<string[]>([]),
      bookRow: signal(1),
      bookId: signal('book-1'),
      invalidTagsDetected: signal<string[]>([]),
      submitted: signal(false),
      isSaving: signal(false),
      permissionService: { validatePermission: () => true },
      role: signal('admin'),
    };
    TestBed.configureTestingModule({
      imports: [
        BookEventEntryFormComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              tags: {
                where: () => ({
                  equals: () => ({
                    toArray: () =>
                      Promise.resolve([
                        { id: 'tag-1', bookId: 'book-1', name: '#memory', usageCount: 2 },
                      ]),
                  }),
                }),
              },
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BookEventEntryFormComponent);
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();

    const group = fixture.nativeElement.querySelector(
      '[aria-labelledby="book-event-secondary-label"]',
    ) as HTMLElement;
    const options = group.querySelectorAll<HTMLLabelElement>('label');
    const first = options[0].querySelector('input')!;
    const second = options[1].querySelector('input')!;
    expect(options[0].textContent).toContain('First character');
    expect(options[1].textContent).toContain('Second character');
    expect(first.checked).toBe(false);
    expect(second.checked).toBe(true);
    expect(options[1].classList.contains('is-selected')).toBe(true);

    options[0].click();
    fixture.detectChanges();
    expect(first.checked).toBe(true);
    expect(options[0].classList.contains('is-selected')).toBe(true);
    expect(form.toggleSecondaryCharacter).toHaveBeenCalledWith('first', true);

    options[1].click();
    fixture.detectChanges();
    expect(second.checked).toBe(false);
    expect(options[1].classList.contains('is-selected')).toBe(false);
    expect(form.toggleSecondaryCharacter).toHaveBeenCalledWith('second', false);
    const tagInput = fixture.nativeElement.querySelector('#book-event-tags') as HTMLInputElement;
    tagInput.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="listbox"]').textContent).toContain(
      '#memory',
    );
    fixture.destroy();
  });
});
