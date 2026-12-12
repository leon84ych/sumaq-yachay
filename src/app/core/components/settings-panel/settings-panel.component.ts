import { Component, computed, ElementRef, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Router } from '@angular/router';
import { ConfigService } from '../../services/config/config.service';
import { LocalDBService } from '../../../shared/local-db/local-db.service';
import { PermissionService } from '../../services/permission/permission.service';
import { TOKEN_KEY } from '../../infrastructure/gas/gas-constants.constants';
import { PersistenceProvider } from '../../services/config/config.service';

const THEME_KEY = 'sumaq_yachay_theme';
const FONT_SCALE_KEY = 'sumaq_yachay_font_scale';
type Theme = 'light' | 'dark';

const FONT_SCALE_STEPS = [87.5, 100, 112.5, 125, 137.5];
const DEFAULT_FONT_SCALE_INDEX = 1;

@Component({
    selector: 'app-settings-panel',
    imports: [FormsModule, TranslocoPipe],
    templateUrl: './settings-panel.component.html',
    styleUrl: './settings-panel.component.css',
})
export class SettingsPanelComponent {
    readonly translocoService = inject(TranslocoService);
    private readonly configService = inject(ConfigService);
    private readonly localDBService = inject(LocalDBService);
    private readonly permissionService = inject(PermissionService);
    private readonly router = inject(Router);
    private readonly hostElement = inject(ElementRef<HTMLElement>);

    readonly showSettings = signal(false);
    readonly apiUrlInput = signal(this.configService.getWebAppUrl());
    readonly localSampleDataEnabled = this.configService.localSampleDataEnabled;
    readonly persistenceProvider = this.configService.persistenceProvider;
    readonly isClearing = signal(false);
    readonly clearStatus = signal<string | null>(null);
    readonly isSavingApiUrl = signal(false);
    readonly apiUrlStatus = signal<'success' | 'error' | null>(null);
    readonly apiUrlMessage = signal<string | null>(null);

    readonly theme = signal<Theme>(this.loadInitialTheme());
    readonly fontScaleIndex = signal(this.loadInitialFontScaleIndex());
    readonly fontScale = computed(() => FONT_SCALE_STEPS[this.fontScaleIndex()]);
    readonly isMinFontScale = computed(() => this.fontScaleIndex() === 0);
    readonly isMaxFontScale = computed(() => this.fontScaleIndex() === FONT_SCALE_STEPS.length - 1);

    @HostListener('document:click', ['$event'])
    closeSettingsOnOutsideClick(event: MouseEvent): void {
        if (
            this.showSettings() &&
            !this.hostElement.nativeElement.contains(event.target as Node)
        ) {
            this.showSettings.set(false);
        }
    }

    constructor() {
        const savedLang = localStorage.getItem('sumaq_yachay_lang');
        if (savedLang === 'en' || savedLang === 'es') {
            this.translocoService.setActiveLang(savedLang);
        }

        if (this.localSampleDataEnabled()) {
            this.permissionService.setRole('admin');
        }

        this.applyTheme(this.theme());
        this.applyFontScale(this.fontScale());
    }

    setLanguage(lang: 'en' | 'es'): void {
        this.translocoService.setActiveLang(lang);
        localStorage.setItem('sumaq_yachay_lang', lang);
    }

    getActiveLang(): string {
        return this.translocoService.getActiveLang();
    }

    async setPersistenceProvider(provider: PersistenceProvider): Promise<void> {
        if (provider === this.persistenceProvider()) return;
        const confirmation = this.translocoService.translate(
            'NAV.SETTINGS.PERSISTENCE_PROVIDER_CHANGED',
        );
        if (!window.confirm(confirmation)) return;

        this.configService.setPersistenceProvider(provider);
        localStorage.removeItem(TOKEN_KEY);
        this.permissionService.setRole('guest');
        await this.router.navigateByUrl('/catalog', { replaceUrl: true });
        window.setTimeout(() => window.location.reload(), 100);
    }

    async saveApiConfig(): Promise<void> {
        if (this.isSavingApiUrl()) {
            return;
        }

        this.apiUrlStatus.set(null);
        this.apiUrlMessage.set(null);

        const normalized = this.configService.normalizeWebAppUrl(this.apiUrlInput());
        if (normalized === null) {
            this.apiUrlStatus.set('error');
            this.apiUrlMessage.set('NAV.SETTINGS.API_URL_INVALID');
            return;
        }

        const previousUrl = this.configService.getStoredWebAppUrl();
        const normalizedPrevious = previousUrl
            ? this.configService.normalizeWebAppUrl(previousUrl)
            : null;
        const changedEndpoint = normalizedPrevious !== null
            && normalized !== normalizedPrevious
            && normalizedPrevious !== '';

        this.isSavingApiUrl.set(true);
        try {
            if (changedEndpoint) {
                await this.localDBService.clearAllTables();
                this.permissionService.setRole(
                    this.localSampleDataEnabled() ? 'admin' : 'guest',
                );
            }

            this.configService.setWebAppUrl(normalized);
            this.apiUrlInput.set(normalized);
            this.apiUrlStatus.set('success');
            this.apiUrlMessage.set(
                changedEndpoint
                    ? 'NAV.SETTINGS.API_URL_CHANGED_RELOADED'
                    : 'NAV.SETTINGS.API_URL_SAVED',
            );

            if (changedEndpoint) {
                await this.router.navigateByUrl('/catalog', { replaceUrl: true });
                window.setTimeout(() => window.location.reload(), 250);
            }
        } catch {
            this.apiUrlStatus.set('error');
            this.apiUrlMessage.set('NAV.SETTINGS.API_URL_SAVE_ERROR');
        } finally {
            this.isSavingApiUrl.set(false);
        }
    }

    testGasHealth(): void {
        if (this.persistenceProvider() !== 'gas') return;
        const normalized = this.configService.normalizeWebAppUrl(this.apiUrlInput());
        if (normalized === null) {
            this.apiUrlStatus.set('error');
            this.apiUrlMessage.set('NAV.SETTINGS.API_URL_INVALID');
            return;
        }

        const idToken = localStorage.getItem(TOKEN_KEY);
        let endpoint = `${normalized}?action=GET_HEALTH`;
        if (idToken) {
            endpoint += `&idToken=${encodeURIComponent(idToken)}`;
        }

        window.open(endpoint, 'gas_health_check', 'width=600,height=400');
    }

    setLocalSampleDataEnabled(enabled: boolean): void {
        if (enabled) {
            const warning = this.translocoService.translate(
                'NAV.SETTINGS.LOCAL_SAMPLE_DATA_CONFIRMATION',
            );
            if (!window.confirm(warning)) {
                return;
            }
        }

        this.configService.setLocalSampleDataEnabled(enabled);
        this.permissionService.setRole(enabled ? 'admin' : 'guest');
    }

    setTheme(theme: Theme): void {
        this.theme.set(theme);
        this.applyTheme(theme);
        localStorage.setItem(THEME_KEY, theme);
    }

    increaseFontSize(): void {
        this.setFontScaleIndex(this.fontScaleIndex() + 1);
    }

    decreaseFontSize(): void {
        this.setFontScaleIndex(this.fontScaleIndex() - 1);
    }

    async clearLocalDatabase(): Promise<void> {
        if (this.isClearing()) {
            return;
        }

        const warning = this.translocoService.translate('NAV.SETTINGS.CLEAR_CONFIRMATION');
        if (!window.confirm(warning)) {
            return;
        }

        this.isClearing.set(true);
        this.clearStatus.set(null);
        try {
            await this.localDBService.clearAllTables();
            this.configService.setLocalSampleDataEnabled(false);
            this.permissionService.setRole('guest');
            this.clearStatus.set('NAV.SETTINGS.CLEAR_SUCCESS');
            await this.router.navigateByUrl('/catalog');
        } catch {
            this.clearStatus.set('NAV.SETTINGS.CLEAR_ERROR');
        } finally {
            this.isClearing.set(false);
        }
    }

    private setFontScaleIndex(index: number): void {
        const clamped = Math.max(0, Math.min(FONT_SCALE_STEPS.length - 1, index));
        this.fontScaleIndex.set(clamped);
        this.applyFontScale(FONT_SCALE_STEPS[clamped]);
        localStorage.setItem(FONT_SCALE_KEY, String(clamped));
    }

    private applyTheme(theme: Theme): void {
        document.documentElement.dataset['theme'] = theme;
    }

    private applyFontScale(scalePercent: number): void {
        document.documentElement.style.fontSize = `${scalePercent}%`;
    }

    private loadInitialTheme(): Theme {
        try {
            const stored = localStorage.getItem(THEME_KEY);
            if (stored === 'light' || stored === 'dark') {
                return stored;
            }
        } catch {
            // localStorage unavailable; use system preference
        }
        const prefersDark =
            typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
        return prefersDark ? 'dark' : 'light';
    }

    private loadInitialFontScaleIndex(): number {
        try {
            const stored = Number(localStorage.getItem(FONT_SCALE_KEY));
            if (Number.isInteger(stored) && stored >= 0 && stored < FONT_SCALE_STEPS.length) {
                return stored;
            }
        } catch {
            // localStorage unavailable; use the default scale
        }
        return DEFAULT_FONT_SCALE_INDEX;
    }
}