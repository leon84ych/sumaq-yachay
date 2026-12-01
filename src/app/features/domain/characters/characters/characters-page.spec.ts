import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { AllDomainWriteSyncService } from '../../shared/domain-repository/all-domain-write-sync.service';
import { CharacterDataService } from '../services/characters.service';
import { CharacterRecord } from '../model/characters-model';
import { CharactersComponent } from './characters.component';

describe('CharactersComponent page', () => {
  afterEach(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    vi.restoreAllMocks();
  });
  it('loads the page into the form, saves edits, and resets it', async () => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { value: vi.fn(), configurable: true });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const record: CharacterRecord = {
      id: 'c1', bookId: 'book-1', bookRow: 8, itemRow: 2,
      name: 'Character', role: 'protagonist', tags: [], contributor: '', syncStatus: 'synced',
      page: '12-14',
    };
    const save = vi.fn(async (_domain: string, value: CharacterRecord) => value);
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [
        { provide: CharacterDataService, useValue: {
          getBookRecord: async () => ({ id: 'book-1', row: 8 }),
          getRecords: async () => [record],
          getAllowedTags: async () => [],
        } },
        { provide: AllDomainWriteSyncService, useValue: {
          resolveId: (_domain: string, _book: string, id: string) => id,
          watchRecords: () => ({ unsubscribe: vi.fn() }),
          watchWrites: () => ({ unsubscribe: vi.fn() }),
          save,
        } },
        { provide: GlobalMessageService, useValue: { showError: vi.fn() } },
        { provide: LocalDBService, useValue: {
          indexedDB: { tags: { where: () => ({ equals: () => ({ toArray: async () => [] }) }) } },
        } },
      ],
    });
    TestBed.inject(PermissionService).setRole('admin');
    const fixture = TestBed.createComponent(CharactersComponent);
    fixture.componentRef.setInput('bookId', 'book-1');
    const component = fixture.componentInstance;
    await component.ngOnInit();
    component.editEntry(record);
    fixture.detectChanges();
    await fixture.whenStable();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#character-page');
    expect(input.value).toBe('12-14');
    input.value = ' 15-16 ';
    input.dispatchEvent(new Event('input'));
    await component.saveCharacter();
    expect(save).toHaveBeenCalledWith('CHARACTER', expect.objectContaining({ page: '15-16' }), true);
    expect(component.newPage()).toBe('');
  });
});
