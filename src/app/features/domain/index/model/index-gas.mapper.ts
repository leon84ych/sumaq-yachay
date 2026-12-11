import { Injectable } from "@angular/core";

import { IndexRaw, IndexRawValues, IndexRecord } from "./index-model";
import { parseSyncStatus } from "../../../../core/infrastructure/gas/gas-utils-mappers.mapper";
import { GASMapperInterface } from "../../../../core/infrastructure/gas/gas-mapper-interface";
import { mapTagsToArray, mapTagsToString } from "../../../../shared/tag-picker/tag-picker.mapper";
import { domainTimestampsFromRaw, domainTimestampsToRaw } from "../../shared/model/domain-shared-model";


@Injectable({
    providedIn: 'root',
})
export class IndexGASMapper implements GASMapperInterface<IndexRecord, IndexRaw, IndexRawValues> {


    toRecord(raw: IndexRaw): IndexRecord {
        const { feed: _legacyFeed, created: _created, updated: _updated, ...fields } = raw as IndexRaw & { feed?: unknown };
        return {
            ...fields,
            parentId: typeof raw.parentId === 'string' ? raw.parentId.trim() : '',
            name: String(raw.name ?? '').trim(),
            page: raw.page == null ? '' : String(raw.page),
            tags: mapTagsToArray(raw.tags),
            syncStatus: parseSyncStatus(raw.syncStatus),
            ...domainTimestampsFromRaw(raw),
        };
    }

    toRaw(record: IndexRecord): IndexRaw {
        const { feed: _legacyFeed, created: _created, updated: _updated, ...fields } = record;
        return {
            ...fields,
            parentId: record.parentId || '',
            name: record.name,
            page: record.page ?? '',
            tags: mapTagsToString(record.tags),
            syncStatus: record.syncStatus,
            ...domainTimestampsToRaw(record),
        };
    }


    toRowValues(item: IndexRecord): IndexRawValues {
        return [
            item.id,
            item.parentId || '',
            item.name,
            item.page ?? '',
            mapTagsToString(item.tags),
            item.syncStatus,
            item.book ?? '',
            item.author ?? '',
        ];
    }

}