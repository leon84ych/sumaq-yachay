import { computed, inject, Injectable, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import * as isoCountries from 'i18n-iso-countries';
import englishCountries from 'i18n-iso-countries/langs/en.json';
import spanishCountries from 'i18n-iso-countries/langs/es.json';

isoCountries.registerLocale(englishCountries);
isoCountries.registerLocale(spanishCountries);

export interface CountryOption {
  code: string;
  name: string;
  label: string;
}

@Injectable({ providedIn: 'root' })
export class CountryService {
  private readonly transloco = inject(TranslocoService);
  private readonly activeLanguage = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly options: Signal<CountryOption[]> = computed(() => {
    const language = this.language(this.activeLanguage());
    return Object.entries(isoCountries.getNames(language, { select: 'official' }))
      .map(([alpha2, name]) => {
        const code = isoCountries.alpha2ToAlpha3(alpha2);
        return code ? { code, name, label: `${code} — ${name}` } : null;
      })
      .filter((option): option is CountryOption => option !== null)
      .sort((first, second) => first.name.localeCompare(second.name, language));
  });

  label(code: string): string {
    const normalized = normalizeCountryCode(code);
    return this.options().find((option) => option.code === normalized)?.label || normalized;
  }

  normalize(value: string): string {
    return normalizeCountryValue(value, this.activeLanguage());
  }

  private language(value: string): 'en' | 'es' {
    return value === 'es' ? 'es' : 'en';
  }
}

export function normalizeCountryCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

export function normalizeCountryValue(value: unknown, language = 'en'): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return '';
  if (/^[A-Za-z]{3}$/.test(trimmed)) return trimmed.toUpperCase();

  const code =
    isoCountries.getAlpha3Code(trimmed, language) ??
    isoCountries.getAlpha3Code(trimmed, 'en') ??
    isoCountries.getAlpha3Code(trimmed, 'es');
  return code ?? trimmed.toUpperCase();
}
