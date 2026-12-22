import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../core/services/config/config.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';
import { BookService } from '../services/book.service';
import { BookList } from './book';

describe('BookList sync button', () => {
  it('preserves authentication, loading and confirmation behavior', async () => {
    const token = signal<string | null>('token');
    const loading = signal(false);
    const catalogSyncMode = signal<'download' | 'merge' | null>(null);
    const canCreate = signal(false);
    const syncFromRemote = vi.fn().mockResolvedValue(undefined);
    const mergeFromRemote = vi.fn().mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    TestBed.configureTestingModule({
      imports: [
        BookList,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              BOOK: {
                HEADER: {
                  DOWNLOAD_SERVER: 'Download from server',
                  CATALOG_SYNC: 'Sync from server',
                  CATALOG_SYNC_WARNING: 'Merge warning',
                  SYNC_WARNING: 'Warning',
                  REGISTER_SOURCE: 'Add Source',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        {
          provide: BookService,
          useValue: {
            isLoading: loading,
            items: signal([]),
            filteredItems: signal([]),
            selectedSubject: signal('ALL'),
            searchQuery: signal(''),
            showStudyingOnly: signal(false),
            stats: signal({ total: 0, subjects: {} }),
            errorMessage: signal(null),
            syncFromRemote,
            catalogSyncMode,
            mergeFromRemote,
          },
        },
        { provide: GoogleAuthService, useValue: { idToken: token } },
        { provide: ConfigService, useValue: { isLocalSampleDataEnabled: () => false } },
        {
          provide: PermissionService,
          useValue: { role: signal('guest'), validatePermission: () => canCreate() },
        },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: { books: { toArray: async () => [{ id: 'existing' }] } },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BookList);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.btn-download');
    const mergeButton: HTMLButtonElement = fixture.nativeElement.querySelector('.btn-catalog-sync');
    expect(fixture.nativeElement.querySelectorAll('.btn-sync')).toHaveLength(2);
    expect(button.getAttribute('aria-label')).toBe('Download from server');
    expect(mergeButton.getAttribute('aria-label')).toBe('Sync from server');
    expect(button.querySelector('svg')).not.toBeNull();
    button.click();
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalledWith('Warning');
    expect(syncFromRemote).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    button.click();
    await fixture.whenStable();
    expect(syncFromRemote).toHaveBeenCalledOnce();

    confirm.mockReturnValue(false);
    mergeButton.click();
    expect(confirm).toHaveBeenLastCalledWith('Merge warning');
    expect(mergeFromRemote).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    mergeButton.click();
    await fixture.whenStable();
    expect(mergeFromRemote).toHaveBeenCalledOnce();

    token.set(null);
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(mergeButton.disabled).toBe(true);
    token.set('token');
    loading.set(true);
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(mergeButton.disabled).toBe(true);
    loading.set(false);
    catalogSyncMode.set('download');
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(mergeButton.disabled).toBe(true);
    catalogSyncMode.set(null);
    canCreate.set(true);
    fixture.detectChanges();
    const addSource: HTMLButtonElement = fixture.nativeElement.querySelector('.btn-add-source');
    expect(addSource.getAttribute('aria-label')).toBe('Add Source');
    expect(addSource.querySelector('svg')).not.toBeNull();
    const open = vi
      .spyOn(fixture.componentInstance, 'openCreateModal')
      .mockImplementation(() => {});
    addSource.click();
    expect(open).toHaveBeenCalledOnce();
    loading.set(true);
    fixture.detectChanges();
    expect(addSource.disabled).toBe(true);
    confirm.mockRestore();
  });

  it('loads sample data from an empty catalog only after confirmation', () => {
    const setLocalSampleDataEnabled = vi.fn();
    const setRole = vi.fn();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [
        BookList,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              BOOK: {
                EMPTY: {
                  TITLE: 'No books',
                  DESC: 'No books',
                  LOAD_SAMPLE_DESCRIPTION: 'Load samples',
                  LOAD_SAMPLE_ACTION: 'Load Sample Data',
                  LOAD_SAMPLE_CONFIRMATION: 'Confirm samples',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        {
          provide: BookService,
          useValue: {
            isLoading: signal(false),
            items: signal([]),
            filteredItems: signal([]),
            selectedSubject: signal('ALL'),
            searchQuery: signal(''),
            showStudyingOnly: signal(false),
            stats: signal({ total: 0, subjects: {} }),
            errorMessage: signal(null),
            catalogSyncMode: signal(null),
          },
        },
        { provide: GoogleAuthService, useValue: { idToken: signal(null) } },
        {
          provide: ConfigService,
          useValue: {
            isLocalSampleDataEnabled: () => false,
            setLocalSampleDataEnabled,
          },
        },
        {
          provide: PermissionService,
          useValue: {
            role: signal('guest'),
            validatePermission: () => false,
            setRole,
          },
        },
        { provide: LocalDBService, useValue: { indexedDB: { books: { toArray: vi.fn() } } } },
      ],
    });

    const fixture = TestBed.createComponent(BookList);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector(
      '.empty-sample-data button',
    );
    button.click();

    expect(confirmSpy).toHaveBeenCalledWith('Confirm samples');
    expect(setLocalSampleDataEnabled).not.toHaveBeenCalled();
    expect(setRole).not.toHaveBeenCalled();

    confirmSpy.mockReturnValue(true);
    button.click();

    expect(setLocalSampleDataEnabled).toHaveBeenCalledWith(true);
    expect(setRole).toHaveBeenCalledWith('admin');
    confirmSpy.mockRestore();
  });
});
