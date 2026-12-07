import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  model,
  signal,
  ViewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagRecord } from './tag-picker.model';
import { LocalDBService } from '../local-db/local-db.service';
import { normalizeTagsFromArray } from './tag-picker.mapper';

@Component({
  selector: 'app-tag-picker',
  standalone: true,
  imports: [CommonModule, TranslocoPipe],
  templateUrl: './tag-picker.component.html',
  styleUrl: './tag-picker.component.css',
})
export class TagPickerComponent {
  
  readonly bookRow = input<number | null>(null);
  readonly value = model<string[]>([]);
  readonly bookId = input<string | null>(null);
  readonly ariaLabel = input.required<string>();
  readonly inputId = input('');

  readonly inputValue = signal('');
  readonly isFocused = signal(false);
  readonly suggestions = signal<TagRecord[]>([]);
  readonly selectedTags = computed(() => normalizeTagsFromArray(this.value()));
  @ViewChild('tagInput') private tagInput?: ElementRef<HTMLInputElement>;
  @ViewChild('suggestionList') private suggestionList?: ElementRef<HTMLUListElement>;

  private inputOpenOnPointerDown: boolean | null = null;
  private pointerInSuggestions = false;

  readonly matchingSuggestions = computed(() => {
    const query = this.inputValue().trim().toLocaleLowerCase();
    const selected = new Set(this.selectedTags().map((tag) => tag.toLocaleLowerCase()));

    return this.suggestions()
      .filter((suggestion) => {
        const tag = suggestion.name.toLocaleLowerCase();
        return !selected.has(tag) && (!query || tag.includes(query));
      })
      .slice(0, 8);
  });

  private readonly dbService = inject(LocalDBService);

  constructor() {
    effect((onCleanup) => {
      const bookId = this.bookId();
      let active = true;

      if (bookId === null) {
        this.suggestions.set([]);
        return;
      }

      void this.dbService.indexedDB.tags
        .where('bookId')
        .equals(bookId)
        .toArray()
        .then((tags) => {
          if (active) {
            this.suggestions.set(
              tags.sort((left, right) => (right.usageCount ?? 0) - (left.usageCount ?? 0)),
            );
          }
        })
        .catch(() => {
          if (active) {
            this.suggestions.set([]);
          }
        });

      onCleanup(() => {
        active = false;
      });
    });
  }

  onInput(value: string): void {
    this.inputValue.set(value);
    this.isFocused.set(true);
    if (/[\s,;]$/.test(value)) {
      this.addTag(value);
    }
  }

  onInputBlur(): void {
    if (this.pointerInSuggestions) return;
    this.addTag(this.inputValue());
    this.isFocused.set(false);
  }

  onInputPointerDown(): void {
    this.inputOpenOnPointerDown = this.isFocused();
  }

  onInputClick(): void {
    this.isFocused.set(!(this.inputOpenOnPointerDown ?? this.isFocused()));
    this.inputOpenOnPointerDown = null;
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(event: PointerEvent): void {
    this.pointerInSuggestions =
      event.target instanceof Node && !!this.suggestionList?.nativeElement.contains(event.target);
  }

  @HostListener('document:pointerup')
  @HostListener('document:pointercancel')
  onDocumentPointerEnd(): void {
    this.pointerInSuggestions = false;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target;
    if (
      !(target instanceof Node) ||
      (!this.tagInput?.nativeElement.contains(target) &&
        !this.suggestionList?.nativeElement.contains(target))
    ) {
      this.isFocused.set(false);
    }
  }

  onInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.addTag(this.inputValue());
    } else if (event.key === 'Backspace' && !this.inputValue() && this.selectedTags().length) {
      this.removeTag(this.selectedTags()[this.selectedTags().length - 1]);
    }
  }

  addTag(tag: string): void {
    const incomingTags = normalizeTagsFromArray(tag.split(/[\s,;]+/));
    if (incomingTags.length === 0) {
      this.inputValue.set('');
      return;
    }

    this.value.set(normalizeTagsFromArray([...this.selectedTags(), ...incomingTags]));
    this.inputValue.set('');
  }

  removeTag(tagToRemove: string): void {
    this.value.set(normalizeTagsFromArray(this.selectedTags().filter((tag) => tag !== tagToRemove)));
  }

  setFocused(focused: boolean): void {
    this.isFocused.set(focused);
  }

}
