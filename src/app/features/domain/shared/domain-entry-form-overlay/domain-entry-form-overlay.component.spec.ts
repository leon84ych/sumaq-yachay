import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { DomainEntryFormOverlayComponent } from './domain-entry-form-overlay.component';

@Component({
  imports: [DomainEntryFormOverlayComponent],
  template: `
    <app-domain-entry-form-overlay ariaLabel="Entry" (closeRequested)="close()">
      <div class="add-entry-form"><input value="Draft" /></div>
    </app-domain-entry-form-overlay>
  `,
})
class TestHostComponent {
  readonly close = vi.fn();
}

describe('DomainEntryFormOverlayComponent', () => {
  it('expands and restores without closing or discarding form values', () => {
    TestBed.configureTestingModule({
      imports: [
        TestHostComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              DOMAINS: { FORM: { EXPAND: 'Expand form', RESTORE: 'Restore form' } },
              COMMON: { CLOSE: 'Close' },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    const button = dialog.querySelector('.overlay-expand') as HTMLButtonElement;
    const input = dialog.querySelector('input') as HTMLInputElement;
    input.value = 'Unsaved changes';

    expect(button.getAttribute('aria-label')).toBe('Expand form');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    fixture.detectChanges();
    expect(dialog.classList.contains('domain-entry-form-overlay--expanded')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Restore form');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(input.value).toBe('Unsaved changes');
    expect(fixture.componentInstance.close).not.toHaveBeenCalled();

    button.click();
    fixture.detectChanges();
    expect(dialog.classList.contains('domain-entry-form-overlay--expanded')).toBe(false);
    expect(input.value).toBe('Unsaved changes');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    (dialog.querySelector('.overlay-close') as HTMLButtonElement).click();
    expect(fixture.componentInstance.close).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it('shows save errors inside the modal dialog', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [
        TestHostComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const fixture = TestBed.createComponent(TestHostComponent);
    TestBed.inject(GlobalMessageService).showError('Save failed');
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('dialog [role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Save failed');
    fixture.destroy();
  });

  it('keeps a dirty form open until the user confirms discarding changes', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [
        TestHostComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              DOMAINS: {
                FORM: {
                  EXPAND: 'Expand form',
                  RESTORE: 'Restore form',
                  UNSAVED_CHANGES: 'Discard changes?',
                },
              },
              COMMON: { CLOSE: 'Close' },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'Unsaved';
    input.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    (fixture.nativeElement.querySelector('.overlay-close') as HTMLButtonElement).click();

    expect(confirm).toHaveBeenCalledWith('Discard changes?');
    expect(fixture.componentInstance.close).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    (fixture.nativeElement.querySelector('.overlay-close') as HTMLButtonElement).click();
    expect(fixture.componentInstance.close).toHaveBeenCalledOnce();
  });
});
