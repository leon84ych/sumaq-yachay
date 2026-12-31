import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';
import { PageInputComponent } from './page-input.component';

describe('PageInputComponent', () => {
  it('allows an empty value, a page or an ascending range and flags anything else', async () => {
    await TestBed.configureTestingModule({
      imports: [PageInputComponent, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
    }).compileComponents();
    const fixture = TestBed.createComponent(PageInputComponent);
    fixture.componentRef.setInput('inputId', 'page');
    const element: HTMLElement = fixture.nativeElement;

    for (const page of ['', '8', ' 8-9 ']) {
      fixture.componentInstance.value.set(page);
      await fixture.whenStable();
      expect(fixture.componentInstance.invalid(), page).toBe(false);
    }
    for (const page of ['p. 8', '9-8', '0', '8,9', '8-']) {
      fixture.componentInstance.value.set(page);
      await fixture.whenStable();
      expect(fixture.componentInstance.invalid(), page).toBe(true);
    }
    expect(element.querySelector('input')?.getAttribute('aria-invalid')).toBe('true');
    expect(element.querySelector('#page-error')).not.toBeNull();
  });
});
