import { inject, Injectable } from '@angular/core';
import { ThemaService } from '../thema/thema.service';

export interface ThemaSuggestion {
  code: string;
  label: string;
  score: number;
}

const STOP_WORDS = new Set([
  'about',
  'and',
  'are',
  'book',
  'for',
  'from',
  'into',
  'its',
  'novel',
  'that',
  'the',
  'this',
  'with',
  'para',
  'por',
  'que',
  'una',
  'uno',
  'los',
  'las',
  'del',
  'con',
  'sobre',
  'este',
  'esta',
  'libro',
  'novela',
]);

@Injectable({ providedIn: 'root' })
export class ThemaSuggestionService {
  private readonly thema = inject(ThemaService);

  async suggest(text: string, categories: string[] = []): Promise<ThemaSuggestion[]> {
    const bridge = normalize(`${text} ${categories.join(' ')}`);
    if (!bridge) return [];
    const queryTerms = terms(bridge);
    if (queryTerms.size === 0) return [];

    return (await this.thema.searchIndex())
      .map((entry) => {
        const indexed = normalize(`${entry.label} ${entry.searchText}`);
        const indexedTerms = terms(indexed);
        let score = 0;
        for (const term of queryTerms) {
          if (indexedTerms.has(term)) score += term.length > 6 ? 3 : 2;
          else if (
            term.length >= 4 &&
            [...indexedTerms].some(
              (candidate) => candidate.startsWith(term) || term.startsWith(candidate),
            )
          )
            score += 1;
        }
        if (indexed.includes(bridge) || bridge.includes(indexed)) score += 5;
        return { code: entry.code, label: entry.label, score };
      })
      .filter((entry) => entry.score > 0)
      .sort(
        (left, right) =>
          right.score - left.score ||
          right.code.length - left.code.length ||
          left.code.localeCompare(right.code),
      )
      .slice(0, 3);
  }
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function terms(value: string): Set<string> {
  return new Set(value.split(' ').filter((term) => term.length >= 3 && !STOP_WORDS.has(term)));
}
