import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalDBService } from '../local-db/local-db.service';
import { TagPickerComponent } from './tag-picker.component';

describe('TagPickerComponent', () => {
  let fixture: ComponentFixture<TagPickerComponent>;
  let component: TagPickerComponent;
  let input: HTMLInputElement;

  function pointerDown(element: Element): void {
    element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  }

  function click(element: HTMLElement): void {
    pointerDown(element);
    element.click();
    fixture.detectChanges();
    document.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
  }

  function list(): HTMLUListElement | null {
    return fixture.nativeElement.querySelector('.tag-picker-suggestions');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TagPickerComponent, TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [{ provide: LocalDBService, useValue: {} }],
    });
    fixture = TestBed.createComponent(TagPickerComponent);
    fixture.componentRef.setInput('ariaLabel', 'Tags');
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    component = fixture.componentInstance;
    component.suggestions.set([
      { id: '1', bookId: 'book', name: '#one' },
      { id: '2', bookId: 'book', name: '#two' },
      { id: '3', bookId: 'book', name: '#three' },
    ]);
    input = fixture.nativeElement.querySelector('input');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    fixture.nativeElement.remove();
  });

  it('keeps the list open while selecting multiple suggestions', () => {
    pointerDown(input);
    input.focus();
    input.click();
    fixture.detectChanges();

    expect(list()).not.toBeNull();
    click(list()!.querySelector('button')!);
    expect(component.value()).toEqual(['#one']);
    expect(list()).not.toBeNull();
    click(list()!.querySelector('button')!);
    expect(component.value()).toEqual(['#one', '#three']);
    expect(list()).not.toBeNull();
  });

  it('shows all unselected suggestions alphabetically and filters them as the user types', () => {
    component.suggestions.set([
      ...Array.from({ length: 10 }, (_, index) => ({
        id: `${index}`,
        bookId: 'book',
        name: `#tag${9 - index}`,
        usageCount: 10 - index,
      })),
      { id: 'selected', bookId: 'book', name: '#selected' },
    ]);
    component.value.set(['#selected']);
    input.focus();
    fixture.detectChanges();

    const names = () => [...list()!.querySelectorAll('button span')].map((span) => span.textContent?.trim());
    expect(names()).toEqual(Array.from({ length: 10 }, (_, index) => `#tag${index}`));

    input.value = 'TAG9';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(names()).toEqual(['#tag9']);

    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(names()).toHaveLength(10);
  });

  it('closes on an outside click even when the input retains focus', () => {
    input.focus();
    fixture.detectChanges();
    const outside = document.createElement('div');
    document.body.appendChild(outside);
    try {
      click(outside);
      expect(document.activeElement).toBe(input);
      expect(list()).toBeNull();
      expect(input.getAttribute('aria-expanded')).toBe('false');
    } finally {
      outside.remove();
    }
  });

  it('toggles the list when clicking the input and reopens it when typing', () => {
    input.focus();
    fixture.detectChanges();
    click(input);
    expect(list()).toBeNull();
    click(input);
    expect(list()).not.toBeNull();
    click(input);
    input.value = 'tw';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(list()?.textContent).toContain('#two');
    expect(list()?.textContent).not.toContain('#one');
  });

  it('still commits typed tags and closes when the input loses focus', () => {
    input.focus();
    input.value = 'custom';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
    fixture.detectChanges();

    expect(component.value()).toEqual(['#custom']);
    expect(list()).toBeNull();
  });

  it('keeps the list open when its background is clicked and closes on the next input click', () => {
    input.focus();
    input.value = 'tw';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    pointerDown(list()!);
    input.blur();
    fixture.detectChanges();
    expect(list()).not.toBeNull();
    expect(component.value()).toEqual([]);
    expect(input.value).toBe('tw');
    document.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));

    pointerDown(input);
    input.focus();
    input.click();
    fixture.detectChanges();
    expect(list()).toBeNull();
  });
});
