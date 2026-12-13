// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { DomainToolbarComponent } from './domain-toolbar.component';

describe('DomainToolbarComponent', () => {
  it('shows count, actions, and prerequisite guidance for an empty relations domain', () => {
    TestBed.configureTestingModule({
      imports: [
        DomainToolbarComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              BOOK_DETAIL: {
                DOMAIN_TOOLBAR: {
                  SEARCH: 'Search {{domain}}...',
                  RECORDS: 'records',
                  DELETE: 'Delete Domain',
                  SHOW_INFO: 'Show domain info',
                  HIDE_INFO: 'Hide domain info',
                  RELATIONS_PREREQUISITE: 'Add Characters first.',
                },
                DOMAIN_DESCRIPTIONS: { RELATIONS: 'Stores character relationships.' },
              },
              DOMAINS: { DOMAINS: { RELATIONS: 'Relations' } },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const fixture = TestBed.createComponent(DomainToolbarComponent);
    fixture.componentRef.setInput('domainName', 'RELATIONS');
    fixture.componentRef.setInput('recordCount', 0);
    fixture.componentRef.setInput('canAdd', true);
    fixture.componentRef.setInput('canDelete', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('0');
    expect(fixture.nativeElement.textContent).toContain('Stores character relationships.');
    expect(fixture.nativeElement.textContent).toContain('Add Characters first.');

    const add = vi.fn();
    const remove = vi.fn();
    fixture.componentInstance.addEntry.subscribe(add);
    fixture.componentInstance.deleteDomain.subscribe(remove);
    expect(fixture.nativeElement.querySelector('.domain-info-btn').textContent).toContain(
      'Hide domain info',
    );
    fixture.nativeElement.querySelector('.delete-domain-btn').click();
    expect(remove).toHaveBeenCalledOnce();
    fixture.nativeElement.querySelector('.add-entry-btn').click();
    expect(add).toHaveBeenCalledOnce();
    fixture.nativeElement.querySelector('.domain-info-btn').click();
    expect(fixture.componentInstance.helpOpen()).toBe(false);

    fixture.componentRef.setInput('recordCount', 2);
    fixture.detectChanges();
    expect(fixture.componentInstance.helpOpen()).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('Stores character relationships.');
    fixture.nativeElement.querySelector('.domain-info-btn').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.helpOpen()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Stores character relationships.');
  });
});
