import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { marked } from 'marked';
import { map } from 'rxjs';

export type ManualLanguage = 'en' | 'es';

export interface ManualEntry {
  file: string;
  title: string;
  route: string;
}

interface ManualConfig {
  file: string;
  menu: string;
}

@Injectable({ providedIn: 'root' })
export class DocumentationService {
  private readonly http = inject(HttpClient);

  entries(language: ManualLanguage) {
    return this.http.get<Record<ManualLanguage, ManualConfig[]>>('docs/manuals.json').pipe(
      map((index) =>
        (index[language] ?? []).map((entry, position): ManualEntry => {
          if (
            !entry ||
            typeof entry.file !== 'string' ||
            !/^[A-Za-z0-9_-]+\.md$/.test(entry.file) ||
            typeof entry.menu !== 'string' ||
            !entry.menu.trim()
          ) {
            throw new Error(`Invalid manual entry for ${language} at position ${position}.`);
          }
          return {
            file: entry.file,
            title: entry.menu,
            route: position.toString().padStart(3, '0'),
          };
        }),
      ),
    );
  }

  document(language: ManualLanguage, file: string) {
    return this.http
      .get(`docs/${language}/manual/${encodeURIComponent(file)}`, { responseType: 'text' })
      .pipe(map((markdown) => marked.parse(markdown, { async: false })));
  }
}