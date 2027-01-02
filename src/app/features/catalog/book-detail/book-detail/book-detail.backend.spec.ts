import { ElementRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../core/services/config/config.service';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { BackgroundRetrievalService } from '../../../../core/services/sync/background-retrieval.service';
import { QuestionDraftService } from '../../../domain/questions/services/question-draft.service';
import { BookService } from '../../book/services/book.service';
import { DomainDataService } from '../services/domain-data.service';
import { BookDetail } from './book-detail';

describe('BookDetail backend domain creation', () => {
  let domains: ReturnType<typeof signal<{ id: string; index: number; count: number }[]>>;
  let count: number;
  let createDomain: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    domains = signal([]);
    count = 0;
    createDomain = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: 'book-1' })),
            queryParamMap: of(convertToParamMap({})),
          },
        },
        { provide: ElementRef, useValue: { nativeElement: document.createElement('div') } },
        { provide: BookService, useValue: { items: signal([{ id: 'book-1', row: 1 }]) } },
        {
          provide: DomainDataService,
          useValue: {
            usesBackend: true,
            domainsInfo: domains,
            domainsNames: () => domains().map((domain) => domain.id),
            createDomain,
            loadForCatalog: vi.fn(),
            countLocalDomainRecords: async () => count,
            setBackendDomainCount: (id: string, index: number, value: number) => {
              domains.set(value ? [{ id, index, count: value }] : []);
            },
          },
        },
        { provide: ConfigService, useValue: {} },
        {
          provide: PermissionService,
          useValue: {
            role: signal('user'),
            validatePermission: () => true,
          },
        },
        { provide: GlobalMessageService, useValue: { showError: vi.fn() } },
        { provide: BackgroundRetrievalService, useValue: { isRetrieving: signal(false) } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
        { provide: QuestionDraftService, useValue: { draft: signal(null) } },
      ],
    });
  });

  it('opens the first-entry form without creating or displaying an empty domain', async () => {
    const component = TestBed.runInInjectionContext(() => new BookDetail());
    await component.onDomainSelected('CONCEPTS');
    expect(component.activeDomain()?.id).toBe('CONCEPTS');
    expect(component.isAddingEntry()).toBe(true);
    expect(domains()).toEqual([]);
    expect(createDomain).not.toHaveBeenCalled();

    await component.closeEntry();
    expect(component.activeDomain()).toBeNull();
    expect(domains()).toEqual([]);
  });

  it('shows the domain after its first entry is saved locally', async () => {
    const component = TestBed.runInInjectionContext(() => new BookDetail());
    await component.onDomainSelected('CONCEPTS');
    count = 1;
    await component.closeEntry();
    expect(domains()).toEqual([{ id: 'CONCEPTS', index: 0, count: 1 }]);
  });
});
