import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { StudySearchService } from '../../../../core/services/search/study-search.service';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { AllDomainWriteSyncService } from '../../shared/domain-repository/all-domain-write-sync.service';
import { CharacterDataService } from '../services/characters.service';
import { CharacterRecord } from '../model/characters-model';
import { CharactersComponent } from './characters.component';
import en from '../../../../../../public/i18n/en.json';
import es from '../../../../../../public/i18n/es.json';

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
      name: 'Character', roleType: 'protagonist', role: 'Friend', tags: [], contributor: '', syncStatus: 'synced',
      page: '12-14',
    };
    const save = vi.fn(async (_domain: string, value: CharacterRecord) => value);
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({
        langs: { en, es },
        translocoConfig: { availableLangs: ['en', 'es'], defaultLang: 'en', reRenderOnLangChange: true },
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
        { provide: GlobalMessageService, useValue: { showError: vi.fn(), message: () => null } },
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
    expect(fixture.nativeElement.textContent).not.toContain('Friend');
    component.editEntry(record);
    fixture.detectChanges();
    await fixture.whenStable();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#character-page');
    expect(input.value).toBe('12-14');
    const roleTypeInput: HTMLSelectElement = fixture.nativeElement.querySelector('#character-role-type');
    expect(roleTypeInput.value).toBe('protagonist');
    roleTypeInput.value = 'antagonist';
    roleTypeInput.dispatchEvent(new Event('change'));
    const roleInput: HTMLInputElement = fixture.nativeElement.querySelector('#character-role');
    expect(roleInput.value).toBe('Friend');
    expect(roleInput.placeholder).toContain('Friend, Landlord');
    const suggestions = () => [...fixture.nativeElement.querySelectorAll('#character-role-suggestions option')]
      .map((option) => (option as HTMLOptionElement).value);
    expect(suggestions()).toEqual(['Friend', 'Landlord']);
    TestBed.inject(TranslocoService).setActiveLang('es');
    fixture.detectChanges();
    expect(suggestions()).toEqual(['Amigo', 'Arrendador']);
    roleInput.value = '  Landlord  ';
    roleInput.dispatchEvent(new Event('input'));
    input.value = ' 15-16 ';
    input.dispatchEvent(new Event('input'));
    await component.saveCharacter();
    expect(save).toHaveBeenCalledWith('CHARACTER', expect.objectContaining({ page: '15-16', roleType: 'antagonist', role: 'Landlord' }), true);
    expect(component.newPage()).toBe('');
    expect(component.newRole()).toBe('');
    TestBed.inject(StudySearchService).query.set('Landlord');
    expect(component.filteredRows()).toHaveLength(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Landlord');
    component.editEntry(component.rows()[0]);
    component.newRole.set('  ');
    await component.saveCharacter();
    expect(save).toHaveBeenLastCalledWith('CHARACTER', expect.objectContaining({ role: undefined }), true);
  });
});
