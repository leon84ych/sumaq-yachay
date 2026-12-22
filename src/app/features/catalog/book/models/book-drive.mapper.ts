import { Injectable } from '@angular/core';
import { PersistenceMapper } from '../../../../core/infrastructure/persistence-mapper';
import {
  BookRaw,
  BookRawValues,
  BookRecord,
  normalizeBookIsbn,
  normalizeBookYear,
  normalizeThema,
  serializeThema,
} from './book-item.model';
import { parseSyncStatus } from '../../../../core/infrastructure/persistence-mappers';
import { normalizeCountryValue } from '../../../../shared/country/country.service';
import { normalizeLanguageName } from '../../../../shared/language/language.service';

@Injectable({ providedIn: 'root' })
export class BookDriveMapper implements PersistenceMapper<BookRecord, BookRaw, BookRawValues> {
  toRecord(raw: BookRaw): BookRecord {
    return {
      ...raw,
      isbn: normalizeBookIsbn(raw.isbn),
      language: normalizeLanguageName(raw.language),
      language2: normalizeLanguageName(raw.language2),
      year: normalizeBookYear(raw.year),
      firstPublishedYear: normalizeBookYear(raw.firstPublishedYear),
      country: normalizeCountryValue(raw.country),
      thema: normalizeThema(raw.thema),
      rawCategories: parseRawCategories(raw.rawCategories ?? raw['raw_categories']),
      subtitle: String(raw.subtitle ?? ''),
      publisher: String(raw.publisher ?? ''),
      workKey: String(raw.workKey ?? raw['work_key'] ?? ''),
      coverUrl: String(raw.coverUrl ?? raw['cover_url'] ?? ''),
      studying: raw.studying ?? true,
      startDate: String(raw.startDate ?? raw['start_date'] ?? '') || undefined,
      endDate: String(raw.endDate ?? raw['end_date'] ?? '') || undefined,
      syncStatus: parseSyncStatus(raw.syncStatus),
    };

    function parseRawCategories(value: unknown): string[] {
      if (Array.isArray(value)) return value.map(String).filter(Boolean);
      if (typeof value !== 'string' || !value.trim()) return [];
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
        if (typeof parsed === 'object' && parsed !== null) {
          return Object.values(parsed as Record<string, unknown>).filter(
            (entry): entry is string => typeof entry === 'string' && !!entry.trim(),
          );
        }
        return [];
      } catch {
        return value
          .split(/[|,;]/)
          .map((entry) => entry.trim())
          .filter(Boolean);
      }
    }
  }

  toRaw(record: BookRecord): BookRaw {
    return {
      ...record,
      studying: record.studying,
      thema: serializeThema(record.thema),
    };
  }

  toRowValues(item: BookRecord): BookRawValues {
    // Genera el arreglo posicional exacto para las columnas de Google Sheets
    return [
      item.id,
      item.isbn || '',
      serializeThema(item.thema),
      item.name || '',
      item.author || '',
      item.language || '',
      item.language2?.trim() || '',
      item.year ?? '',
      item.firstPublishedYear ?? '',
      normalizeCountryValue(item.country),
      item.description || '',
      item.source || 'PDF',
      item.studying,
      item.page ?? 0,
      item.pages ?? 0,
      item.startDate ?? '',
      item.endDate ?? '',
      item.updatedAt || new Date().toISOString(),
      item.count ?? 0,
      item.syncStatus || 'pending',
    ];
  }
}
