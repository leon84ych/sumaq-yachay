import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { StudySearchService } from '../../../../core/services/search/study-search.service';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { AllDomainWriteSyncService } from '../../shared/domain-repository/all-domain-write-sync.service';
import { NoteRecord } from '../model/notes-model';
import { NoteDataService } from '../services/notes.service';
import { NotesComponent } from './notes.component';

const note = (overrides: Partial<NoteRecord> = {}): NoteRecord => ({
  id: 'note-1',
  bookId: 'book-1',
  bookRow: 7,
  itemRow: 15,
  title: 'A thought',
  type: 'Idea',
  text: 'Remember this',
  color: '#123456',
  book: 'Book One',
  author: 'Author One',
  tags: ['#memory'],
  contributor: 'reader@example.com',
  syncStatus: 'synced',
  ...overrides,
});

describe('NotesComponent', () => {
  const originalShowModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    'showModal',
  );
  const data = {
    getBookRecord: vi.fn(),
    getRecords: vi.fn(),
    getAllowedTags: vi.fn(),
  };
  const save = vi.fn();
  const showError = vi.fn();
  let fixture: ComponentFixture<NotesComponent>;
  let component: NotesComponent;
  let updateRecords: (rows: NoteRecord[]) => void;

  async function create(rows: NoteRecord[]): Promise<void> {
    data.getRecords.mockResolvedValue(rows);
    fixture = TestBed.createComponent(NotesComponent);
    fixture.componentRef.setInput('bookId', 'book-1');
    component = fixture.componentInstance;
    await component.ngOnInit();
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.resetAllMocks();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    data.getBookRecord.mockResolvedValue({
      id: 'book-1',
      row: 7,
      name: 'Book One',
      author: 'Author One',
    });
    data.getAllowedTags.mockResolvedValue(['#memory']);
    save.mockImplementation(async (_domain: string, record: NoteRecord) => record);
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: NoteDataService, useValue: data },
        {
          provide: AllDomainWriteSyncService,
          useValue: {
            resolveId: (_domain: string, _book: string, id: string) => id,
            watchRecords: (
              _domain: string,
              _bookId: string,
              update: (rows: NoteRecord[]) => void,
            ) => {
              updateRecords = update;
              return { unsubscribe: vi.fn() };
            },
            watchWrites: () => ({ unsubscribe: vi.fn() }),
            save,
            delete: vi.fn().mockResolvedValue('deleted'),
          },
        },
        { provide: GlobalMessageService, useValue: { showError, message: () => null } },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              tags: { where: () => ({ equals: () => ({ toArray: async () => [] }) }) },
            },
          },
        },
      ],
    });
    TestBed.inject(PermissionService).setRole('admin');
  });

  afterEach(async () => {
    fixture?.destroy();
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    if (originalShowModal) {
      Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
    } else {
      Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    }
    vi.restoreAllMocks();
  });

  it('suggests existing titles and inherits the selected type color', async () => {
    await create([note()]);
    expect(component.titleSuggestions()).toEqual(['A thought']);
    expect(component.showColorPicker()).toBe(false);
    component.newTitle.set('Another thought');
    component.newText.set('New text\n\nSecond paragraph');
    component.newColor.set('#abcdef');
    await component.saveNote();
    expect(save).toHaveBeenCalledWith(
      'NOTES',
      expect.objectContaining({
        type: 'Idea',
        color: '#123456',
        title: 'Another thought',
        text: 'New text\n\nSecond paragraph',
      }),
      false,
    );

    component.newType.set('Critic');
    expect(component.showColorPicker()).toBe(true);
    component.newTitle.set('Criticism');
    component.newText.set('A critique');
    component.newColor.set('#abcdef');
    await component.saveNote();
    expect(save).toHaveBeenLastCalledWith(
      'NOTES',
      expect.objectContaining({
        type: 'Critic',
        color: '#abcdef',
      }),
      false,
    );
    expect(component.showColorPicker()).toBe(false);
  });

  it('requires title and text, limits text length, and rejects unknown tags', async () => {
    await create([]);
    await component.saveNote();
    expect(component.submitted()).toBe(true);
    expect(save).not.toHaveBeenCalled();
    component.newTitle.set('Title');
    component.newText.set('a'.repeat(1001));
    await component.saveNote();
    expect(save).not.toHaveBeenCalled();
    component.newText.set('A valid note');
    component.newTags.set(['#unknown']);
    await component.saveNote();
    expect(save).not.toHaveBeenCalled();
    component.newTags.set(['Memory']);
    await component.saveNote();
    expect(save).toHaveBeenCalledWith(
      'NOTES',
      expect.objectContaining({ tags: ['#memory'] }),
      false,
    );
  });

  it('filters by note content and both forms of tag search', async () => {
    await create([note(), note({ id: 'note-2', title: 'Other', text: 'Different', tags: [] })]);
    const search = TestBed.inject(StudySearchService).query;
    for (const query of ['#memory', 'memory', 'remember']) {
      search.set(query);
      expect(component.filteredRows().map((row) => row.id)).toEqual(['note-1']);
    }
  });

  it('preserves identity and form contents on an edit failure', async () => {
    const original = note();
    await create([original]);
    component.editEntry(original);
    component.newText.set('Edited text');
    save.mockRejectedValue(new Error('Local write failed'));
    await component.saveNote();
    expect(save).toHaveBeenCalledWith(
      'NOTES',
      expect.objectContaining({
        id: original.id,
        itemRow: 15,
        contributor: original.contributor,
        text: 'Edited text',
      }),
      true,
    );
    expect(component.editingId()).toBe(original.id);
    expect(component.newText()).toBe('Edited text');
    expect(showError).toHaveBeenCalledWith('Local write failed');
  });

  it('renders the extracted form and submits its edited values', async () => {
    await create([]);
    fixture.componentRef.setInput('isAddingEntry', true);
    fixture.detectChanges();
    await fixture.whenStable();
    const form: HTMLFormElement = fixture.nativeElement.querySelector('app-notes-entry-form form');
    expect(form).not.toBeNull();
    const title: HTMLInputElement = form.querySelector('#note-title')!;
    const text: HTMLTextAreaElement = form.querySelector('#note-text')!;
    title.value = 'A new title';
    title.dispatchEvent(new Event('input'));
    text.value = 'A new note';
    text.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(save).toHaveBeenCalledWith(
      'NOTES',
      expect.objectContaining({
        title: 'A new title',
        text: 'A new note',
      }),
      false,
    );
  });

  it('shows the color selector only for a type without an existing color', async () => {
    await create([note()]);
    fixture.componentRef.setInput('isAddingEntry', true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#note-color')).toBeNull();
    const type: HTMLSelectElement = fixture.nativeElement.querySelector('#note-type');
    type.value = 'Critic';
    type.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#note-color')).not.toBeNull();
  });

  it('creates a custom type with a page and reuses its color on later notes', async () => {
    await create([]);
    fixture.componentRef.setInput('isAddingEntry', true);
    fixture.detectChanges();
    await fixture.whenStable();
    const type: HTMLSelectElement = fixture.nativeElement.querySelector('#note-type');
    type.value = '';
    type.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    component.newTitle.set('Question');
    component.newText.set('Consider this');
    await component.saveNote();
    fixture.detectChanges();
    expect(save).not.toHaveBeenCalled();
    expect(
      fixture.nativeElement.querySelector('#note-custom-type').getAttribute('aria-invalid'),
    ).toBe('true');
    const custom: HTMLInputElement = fixture.nativeElement.querySelector('#note-custom-type');
    custom.value = '  Observation  ';
    custom.dispatchEvent(new Event('input'));
    const page: HTMLInputElement = fixture.nativeElement.querySelector('#note-page');
    page.value = ' 12-14 ';
    page.dispatchEvent(new Event('input'));
    component.newColor.set('#abcdef');
    await component.saveNote();
    expect(save).toHaveBeenCalledWith(
      'NOTES',
      expect.objectContaining({
        type: 'Observation',
        color: '#abcdef',
        page: '12-14',
      }),
      false,
    );
    expect(component.noteTypes()).toContain('Observation');
    component.newType.set('');
    component.customType.set('observation');
    expect(component.resolvedType()).toBe('Observation');
    expect(component.showColorPicker()).toBe(false);
    expect(component.effectiveColor()).toBe('#abcdef');
  });

  it('updates the visible type options when refreshed book records arrive', async () => {
    await create([note()]);
    fixture.componentRef.setInput('isAddingEntry', true);
    fixture.detectChanges();
    await fixture.whenStable();
    updateRecords([
      note(),
      note({ id: 'remote-1', type: 'Reflection', color: '#abcdef' }),
      note({ id: 'remote-2', type: 'Counterexample', color: '#123abc' }),
    ]);
    fixture.detectChanges();
    const options = Array.from(
      fixture.nativeElement.querySelectorAll('#note-type option'),
    ) as HTMLOptionElement[];
    expect(options.map((option) => option.value)).toEqual([
      'Idea',
      'Critic',
      'Guess',
      'Reflection',
      'Counterexample',
      '',
    ]);
    expect(options.find((option) => option.value === 'Reflection')?.textContent).toContain(
      'Reflection',
    );
    component.newType.set('Reflection');
    expect(component.effectiveColor()).toBe('#abcdef');
    expect(component.showColorPicker()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('app-notes-entry-card .note-type')?.textContent,
    ).toBeTruthy();
  });

  it('loads and updates an existing page without changing note identity', async () => {
    const original = note({ page: '8-9', type: 'Reflection' });
    await create([original]);
    component.editEntry(original);
    expect(component.newPage()).toBe('8-9');
    expect(component.newType()).toBe('Reflection');
    component.newPage.set(' 10-12 ');
    await component.saveNote();
    expect(save).toHaveBeenCalledWith(
      'NOTES',
      expect.objectContaining({
        id: original.id,
        type: 'Reflection',
        page: '10-12',
      }),
      true,
    );
    expect(component.newPage()).toBe('');
  });

  it('selects the canonical existing type when editing a differently cased value', async () => {
    const original = note({ type: 'idea', page: '1' });
    await create([original]);
    component.editEntry(original);
    expect(component.newType()).toBe('Idea');
    expect(component.showColorPicker()).toBe(false);
    expect(component.effectiveColor()).toBe('#123456');
  });

  it('routes extracted card actions and hides edit/delete while deletion is pending', async () => {
    const original = note();
    await create([original]);
    const card: HTMLElement = fixture.nativeElement.querySelector('app-notes-entry-card');
    expect(card.querySelector('h2')?.textContent).toContain(original.title);
    const edit = vi.spyOn(component, 'editEntry');
    (card.querySelector('.domain-edit-button') as HTMLButtonElement).click();
    expect(edit).toHaveBeenCalledWith(original);
    component.sync.pendingDeletionIds.set(new Set([original.id]));
    fixture.detectChanges();
    expect(card.querySelector('.domain-edit-button')).toBeNull();
    expect(card.querySelector('.domain-delete-button')).toBeNull();
  });

  it('opens the selected note in the shared reader and closes it with Escape', async () => {
    await create([
      note({ id: 'note-1', title: 'First note', text: 'First text' }),
      note({
        id: 'note-2',
        title: 'Second note',
        text: 'Second text',
        page: '42',
        book: '',
        author: '',
      }),
    ]);
    const buttons = fixture.nativeElement.querySelectorAll('.read-note-button');
    buttons[1].click();
    fixture.detectChanges();

    const reader: HTMLElement = fixture.nativeElement.querySelector('app-domain-reader');
    expect(reader.querySelector('h1')?.textContent).toBe('Second note');
    expect(reader.querySelector('.reader-text')?.textContent).toContain('Second text');
    expect(reader.querySelector('.reader-meta')?.textContent).toContain('Book One');
    expect(reader.querySelector('.reader-meta')?.textContent).toContain('Author One');
    expect(reader.querySelector('.reader-meta')?.textContent).toContain('42');
    expect(reader.querySelector('.reader-tags')?.textContent).toContain('#memory');
    expect(reader.querySelector('.reader-copy-button')?.getAttribute('aria-label')).toBe(
      'DOMAINS.NOTES.COPY_TEXT',
    );
    expect(document.body.style.overflow).toBe('hidden');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-domain-reader')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('opens a note without tags', async () => {
    await create([note({ tags: [] })]);
    (fixture.nativeElement.querySelector('.read-note-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('app-domain-reader .reader-text')?.textContent,
    ).toContain('Remember this');
    expect(fixture.nativeElement.querySelector('app-domain-reader .reader-tags')).toBeNull();
    (fixture.nativeElement.querySelector('.reader-back-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-domain-reader')).toBeNull();
  });
});
