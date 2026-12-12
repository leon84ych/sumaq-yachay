import { Injectable } from "@angular/core";
import { GASMapperInterface } from "../../../../core/infrastructure/gas/gas-mapper-interface";
import { BookRaw, BookRawValues, BookRecord, normalizeBookIsbn, normalizeBookYear, normalizeThema, serializeThema } from "./book-item.model";
import { parseSyncStatus } from "../../../../core/infrastructure/gas/gas-utils-mappers.mapper";
import { normalizeCountryValue } from "../../../../shared/country/country.service";

@Injectable({ providedIn: 'root' })
export class BookGASMapper implements GASMapperInterface<BookRecord, BookRaw, BookRawValues> {

    toRecord(raw: BookRaw): BookRecord {
        return {
            ...raw,
            isbn: normalizeBookIsbn(raw.isbn),
            language2: raw.language2?.trim() || '',
            year: normalizeBookYear(raw.year),
            country: normalizeCountryValue(raw.country),
            thema: normalizeThema(raw.thema),
            syncStatus: parseSyncStatus(raw.syncStatus),
        }
    }

    toRaw(record: BookRecord): BookRaw {
        return {
            ...record,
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
            normalizeCountryValue(item.country),
            item.description || '',
            item.source || 'PDF',
            item.active ?? true,
            item.page ?? 0,
            item.pages ?? 0,
            item.updatedAt || new Date().toISOString(),
            item.count ?? 0,
            item.syncStatus || 'pending',
        ];
    }
    
}