import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { BehaviorSubject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalDBService } from '../local-db/local-db.service';
import { ThemaService } from './thema.service';

describe('ThemaService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('downloads the active language once, caches it, and resolves breadcrumbs', async () => {
    const stored = new Map<string, unknown>();
    const table = {
      get: vi.fn(async (id: string) => stored.get(id)),
      put: vi.fn(async (record: unknown) => {
        stored.set((record as { id: string }).id, record);
      }),
    };
    const json = {
      CodeList: { ThemaCodes: { Code: [
        { CodeValue: 'F', CodeDescription: 'Fiction', CodeNotes: '', CodeParent: '' },
        { CodeValue: 'FB', CodeDescription: 'Literary fiction', CodeNotes: '', CodeParent: 'F' },
        { CodeValue: 'FBA', CodeDescription: 'Modern fiction', CodeNotes: '', CodeParent: 'FB' },
        { CodeValue: '1', CodeDescription: 'Place', CodeNotes: '', CodeParent: '' },
        { CodeValue: '1DDB', CodeDescription: 'Belgium', CodeNotes: '', CodeParent: '1' },
      ] } },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(json), { status: 200 }),
    ));
    TestBed.configureTestingModule({ providers: [
      { provide: LocalDBService, useValue: { indexedDB: { themaStandards: table } } },
      { provide: TranslocoService, useValue: {
        getActiveLang: () => 'en',
        langChanges$: new BehaviorSubject('en'),
        translate: signal,
      } },
    ] });

    const service = TestBed.inject(ThemaService);
    await service.ensureAvailable();
    expect(service.state()).toBe('ready');
    expect(service.path('FBA').map(code => code.code)).toEqual(['F', 'FB', 'FBA']);
    expect(service.isValidSubject('FBA')).toBe(true);
    expect(service.isValidSubject('F')).toBe(false);
    expect(service.isValidQualifier('1DDB')).toBe(true);
    expect(table.put).toHaveBeenCalledOnce();
  });
});
