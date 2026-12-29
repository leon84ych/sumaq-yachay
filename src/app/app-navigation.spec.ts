import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';
import { App } from './app';
import { BeAuthApiService } from './core/infrastructure/be-api/be-auth-api.service';
import { GlobalLoadingComponent } from './core/components/global-loading/global-loading.component';
import { GlobalMessageComponent } from './core/components/global-message/global-message.component';
import { SettingsPanelComponent } from './core/components/settings-panel/settings-panel.component';
import { SyncComponent } from './core/components/sync/sync.component';
import { FullscreenToggleComponent } from './core/components/fullscreen-toggle/fullscreen-toggle.component';
import { PermissionService } from './core/services/permission/permission.service';
import { LoginComponent } from './features/authentication/components/login/login.component';
import { GoogleAuthService } from './features/authentication/services/google-auth-service';
import { DomainWriteSyncService, PassageWriteSyncService } from './features/domain/shared/domain-repository/domain-write-sync.service';
import { AllDomainWriteSyncService } from './features/domain/shared/domain-repository/all-domain-write-sync.service';

@Component({ selector: 'app-global-loading', template: '' })
class LoadingStub {}
@Component({ selector: 'app-global-message', template: '' })
class MessageStub {}
@Component({ selector: 'app-settings-panel', template: '' })
class SettingsStub {}
@Component({ selector: 'app-sync', template: '' })
class SyncStub {}
@Component({ selector: 'app-fullscreen-toggle', template: '' })
class FullscreenStub {}
@Component({ selector: 'app-login', template: '' })
class LoginStub {}

describe('navigation', () => {
  it('shows user search only when signed in and uses backend roles for catalog and admin links', async () => {
    const session = signal<{ role: string } | null>(null);
    const signedIn = signal(false);
    await TestBed.configureTestingModule({
      imports: [App, TranslocoTestingModule.forRoot({
        langs: { en: { MASTER: { TITLE: 'Shared catalog' }, ADMIN: { TITLE: 'Account roles' } } },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
      providers: [
        provideRouter([]),
        { provide: BeAuthApiService, useValue: { session } },
        { provide: GoogleAuthService, useValue: { isSignedIn: signedIn } },
        { provide: DomainWriteSyncService, useValue: {} },
        { provide: PassageWriteSyncService, useValue: {} },
        { provide: AllDomainWriteSyncService, useValue: {} },
      ],
    }).overrideComponent(App, {
      remove: { imports: [
        GlobalLoadingComponent, GlobalMessageComponent, SettingsPanelComponent, SyncComponent,
        FullscreenToggleComponent, LoginComponent,
      ] },
      add: { imports: [LoadingStub, MessageStub, SettingsStub, SyncStub, FullscreenStub, LoginStub] },
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    TestBed.inject(PermissionService).setRole('admin');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/users"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/master-catalog"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/admin/profiles"]')).toBeNull();
    signedIn.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/users"]')).not.toBeNull();
    session.set({ role: 'LIBRARIAN' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/master-catalog"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/admin/profiles"]')).toBeNull();
    session.set({ role: 'ADMIN' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/admin/profiles"]')).not.toBeNull();
    signedIn.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/users"]')).toBeNull();
  });
});
