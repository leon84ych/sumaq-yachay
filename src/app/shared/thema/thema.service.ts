import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { LocalDBService } from '../local-db/local-db.service';
import { THEMA_VERSION } from '../../features/catalog/book/models/book-item.model';

export interface ThemaCode {
  code: string;
  description: string;
  notes: string;
  parent: string;
}

export interface ThemaStandard {
  id: string;
  version: string;
  language: string;
  codes: ThemaCode[];
}

export interface ThemaSearchEntry {
  code: string;
  label: string;
  searchText: string;
}

type ThemaLoadState = 'idle' | 'loading' | 'ready' | 'missing' | 'error';

const THEMA_FILES = {
  en: 'thema/20261020_Thema_v1.7_en.json',
  es: 'thema/20261202_Thema_v1.7_es.json',
} as const;

@Injectable({ providedIn: 'root' })
export class ThemaService {
  private readonly document = inject(DOCUMENT);
  private readonly database = inject(LocalDBService).indexedDB;
  private readonly transloco = inject(TranslocoService);
  private readonly activeLanguage = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  private readonly codesByLanguage = signal<Record<string, ThemaCode[]>>({});
  private readonly loadPromises = new Map<'en' | 'es', Promise<void>>();
  readonly state = signal<ThemaLoadState>('idle');
  readonly error = signal<string | null>(null);
  readonly version = THEMA_VERSION;
  readonly codes = computed(() => this.codesByLanguage()[this.language()] ?? []);
  readonly codeMap = computed(() => new Map(this.codes().map((code) => [code.code, code])));

  constructor() {
    effect(() => {
      this.activeLanguage();
      void this.ensureAvailable();
    });
  }

  async ensureAvailable(): Promise<void> {
    const language = this.language();
    const activeLoad = this.loadPromises.get(language);
    if (activeLoad) return activeLoad;
    if (this.codesByLanguage()[language]?.length) {
      this.state.set('ready');
      return;
    }

    const load = this.load(language).finally(() => {
      this.loadPromises.delete(language);
    });
    this.loadPromises.set(language, load);
    return load;
  }

  async reloadLanguage(): Promise<void> {
    this.codesByLanguage.update((values) => ({ ...values, [this.language()]: [] }));
    await this.ensureAvailable();
  }

  isSubject(code: string): boolean {
    const normalized = code.trim().toUpperCase();
    return /^[A-Z]/.test(normalized) && normalized.length > 1;
  }

  isQualifier(code: string): boolean {
    const normalized = code.trim().toUpperCase();
    return /^[1-6]/.test(normalized) && normalized.length > 1;
  }

  description(code: string): string {
    return this.codeMap().get(code)?.description ?? code;
  }

  path(code: string): ThemaCode[] {
    const path: ThemaCode[] = [];
    const visited = new Set<string>();
    let current = this.codeMap().get(code);
    while (current && !visited.has(current.code)) {
      visited.add(current.code);
      path.unshift(current);
      current = this.codeMap().get(current.parent);
    }
    return path;
  }

  search(query: string, type: 'subject' | 'qualifier', limit = 40): ThemaCode[] {
    const normalized = this.normalize(query);
    const candidates = this.codes().filter((code) =>
      type === 'subject' ? this.isSubject(code.code) : this.isQualifier(code.code),
    );
    if (!normalized) return candidates.slice(0, limit);
    return candidates
      .filter((code) => this.normalize(`${code.code} ${code.description}`).includes(normalized))
      .slice(0, limit);
  }

  isValidSubject(code: string): boolean {
    return this.isSubject(code) && this.codeMap().has(code);
  }

  isValidQualifier(code: string): boolean {
    return this.isQualifier(code) && this.codeMap().has(code);
  }

  async searchIndex(): Promise<ThemaSearchEntry[]> {
    await Promise.all([this.ensureLanguageAvailable('en'), this.ensureLanguageAvailable('es')]);
    const active = this.language();
    const fallback = active === 'en' ? 'es' : 'en';
    const combined = new Map<string, ThemaSearchEntry>();
    for (const language of [active, fallback] as const) {
      for (const code of this.codesByLanguage()[language] ?? []) {
        if (!this.isSubject(code.code)) continue;
        const existing = combined.get(code.code);
        combined.set(code.code, {
          code: code.code,
          label: existing?.label || code.description,
          searchText: [existing?.searchText, code.description, code.notes]
            .filter(Boolean)
            .join(' '),
        });
      }
    }
    return [...combined.values()];
  }

  private async ensureLanguageAvailable(language: 'en' | 'es'): Promise<void> {
    if (this.codesByLanguage()[language]?.length) return;
    const activeLoad = this.loadPromises.get(language);
    if (activeLoad) return activeLoad;
    const load = this.load(language).finally(() => {
      this.loadPromises.delete(language);
    });
    this.loadPromises.set(language, load);
    return load;
  }

  private async load(language: 'en' | 'es'): Promise<void> {
    this.state.set('loading');
    this.error.set(null);
    try {
      const id = `${THEMA_VERSION}-${language}`;
      const stored = await this.database.themaStandards.get(id);
      if (stored?.codes.length) {
        this.setCodes(language, stored.codes);
        return;
      }

      const source = new URL(THEMA_FILES[language], this.document.baseURI).toString();
      let response: Response;
      try {
        response = await fetch(source);
      } catch (error) {
        this.state.set('missing');
        throw error;
      }
      if (!response.ok) {
        this.state.set('missing');
        throw new Error(`Thema download failed with status ${response.status}`);
      }

      const json: unknown = await response.json();
      const codes = this.parseCodes(json);
      await this.database.themaStandards.put({ id, version: THEMA_VERSION, language, codes });
      this.setCodes(language, codes);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Failed to load Thema standard.');
      this.state.set(this.state() === 'missing' ? 'missing' : 'error');
    }
  }

  private setCodes(language: 'en' | 'es', codes: ThemaCode[]): void {
    this.codesByLanguage.update((values) => ({ ...values, [language]: codes }));
    this.state.set('ready');
  }

  private parseCodes(value: unknown): ThemaCode[] {
    const record = value as {
      CodeList?: { ThemaCodes?: { Code?: unknown[] } };
    };
    const rows = record?.CodeList?.ThemaCodes?.Code;
    if (!Array.isArray(rows)) throw new TypeError('Invalid Thema catalog format');
    return rows.map((row: unknown) => {
      const code = row as Record<string, unknown>;
      const codeValue = String(code['CodeValue'] ?? '')
        .trim()
        .toUpperCase();
      const description = String(code['CodeDescription'] ?? '').trim();
      if (!codeValue || !description) throw new TypeError('Invalid Thema code entry');
      return {
        code: codeValue,
        description,
        notes: String(code['CodeNotes'] ?? ''),
        parent: String(code['CodeParent'] ?? '')
          .trim()
          .toUpperCase(),
      };
    });
  }

  private language(): 'en' | 'es' {
    return this.activeLanguage() === 'es' ? 'es' : 'en';
  }

  private normalize(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }
}
