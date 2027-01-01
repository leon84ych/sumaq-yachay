// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { DomainToolbarComponent } from './domain-toolbar.component';
import { DomainToolbarActionsService } from './domain-toolbar-actions.service';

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
                },
                DOMAIN_HELP: {
                  RELATIONS: { BEFORE: 'Add Characters first.', USE: 'Choose both.\nExplain it.' },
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
    const items: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('li'));
    expect(items.map((item) => item.textContent)).toEqual(
      expect.arrayContaining(['Choose both.', 'Explain it.']),
    );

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

  it('shows icon actions, named by their label, before the text actions', () => {
    TestBed.configureTestingModule({
      imports: [
        DomainToolbarComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: { ZOOM: 'Zoom in', LIST: 'List' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const zoom = vi.fn();
    TestBed.inject(DomainToolbarActionsService).register('RELATIONS', [
      { label: 'ZOOM', icon: 'M1 1h2', run: zoom },
      { label: 'LIST', run: vi.fn() },
    ]);
    const fixture = TestBed.createComponent(DomainToolbarComponent);
    fixture.componentRef.setInput('domainName', 'RELATIONS');
    fixture.detectChanges();

    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('.domain-toolbar-actions button'),
    );
    expect(buttons.map((button) => button.ariaLabel ?? button.textContent?.trim())).toEqual([
      'Zoom in',
      'List',
    ]);
    expect(buttons[0].querySelector('path')?.getAttribute('d')).toBe('M1 1h2');
    buttons[0].click();
    expect(zoom).toHaveBeenCalledOnce();
  });

  it('lists the choices of an action with options and closes after one is picked', () => {
    TestBed.configureTestingModule({
      imports: [
        DomainToolbarComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: { EXPORT: 'Export', PNG: 'PNG' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const png = vi.fn();
    TestBed.inject(DomainToolbarActionsService).register('RELATIONS', {
      label: 'EXPORT',
      icon: 'M1 1h2',
      options: [{ label: 'PNG', run: png }],
    });
    const fixture = TestBed.createComponent(DomainToolbarComponent);
    fixture.componentRef.setInput('domainName', 'RELATIONS');
    fixture.detectChanges();
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('.domain-icon-action');

    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fixture.nativeElement.querySelector('.domain-action-options button').click();
    fixture.detectChanges();

    expect(png).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.querySelector('.domain-action-options')).toBeNull();
  });

  it('renders an action with a select list and reports the picked value', () => {
    TestBed.configureTestingModule({
      imports: [
        DomainToolbarComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: { VIEW: 'View', LIST: 'List', CHART: 'Chart' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const change = vi.fn();
    TestBed.inject(DomainToolbarActionsService).register('PLACES', {
      label: 'VIEW',
      select: {
        value: 'chart',
        options: [
          { value: 'list', label: 'LIST' },
          { value: 'chart', label: 'CHART' },
        ],
        change,
      },
    });
    const fixture = TestBed.createComponent(DomainToolbarComponent);
    fixture.componentRef.setInput('domainName', 'PLACES');
    fixture.detectChanges();

    const label: HTMLLabelElement = fixture.nativeElement.querySelector('.domain-select-action');
    const select = label.control as HTMLSelectElement;
    expect(label.querySelector('span')?.textContent).toBe('View');
    expect(select.value).toBe('chart');
    select.value = 'list';
    select.dispatchEvent(new Event('change'));
    expect(change).toHaveBeenCalledWith('list');
  });

  it('uses the same button style for a domain action and add entry', () => {
    TestBed.configureTestingModule({
      imports: [
        DomainToolbarComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: { DOMAINS: { INDEX: { ADD_ENTRY: 'Entry' } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    TestBed.inject(DomainToolbarActionsService).register('PLACES', {
      label: 'DOMAINS.PLACES.VIEW_MAP',
      run: vi.fn(),
    });
    const fixture = TestBed.createComponent(DomainToolbarComponent);
    fixture.componentRef.setInput('domainName', 'PLACES');
    fixture.componentRef.setInput('canAdd', true);
    fixture.detectChanges();

    const customAction: HTMLButtonElement =
      fixture.nativeElement.querySelector('.domain-custom-action');
    const addEntry: HTMLButtonElement = fixture.nativeElement.querySelector('.add-entry-btn');
    expect(customAction.classList.contains('btn-primary')).toBe(true);
    expect(addEntry.classList.contains('btn-primary')).toBe(true);
  });
});
