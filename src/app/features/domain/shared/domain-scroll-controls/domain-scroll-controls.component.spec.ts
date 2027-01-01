import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { DomainScrollControlsComponent } from './domain-scroll-controls.component';

describe('DomainScrollControlsComponent', () => {
  it('offers to add an entry only when allowed, even without scroll arrows', () => {
    TestBed.configureTestingModule({
      imports: [DomainScrollControlsComponent, TranslocoTestingModule.forRoot({ langs: {} })],
    });
    const fixture = TestBed.createComponent(DomainScrollControlsComponent);
    const add = vi.fn();
    fixture.componentInstance.addEntry.subscribe(add);
    const button = () => fixture.nativeElement.querySelector('.add-entry') as HTMLButtonElement;

    fixture.detectChanges();
    expect(button()).toBeNull();

    fixture.componentRef.setInput('canAdd', true);
    fixture.detectChanges();
    button().click();
    expect(add).toHaveBeenCalledOnce();
  });
});
