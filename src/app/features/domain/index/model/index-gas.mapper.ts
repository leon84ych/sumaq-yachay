import { Injectable } from "@angular/core";

import { IndexRaw, IndexRawValues, IndexRecord } from "./index-model";
import { parseSyncStatus } from "../../../../core/infrastructure/gas/gas-utils-mappers.mapper";
import { GASMapperInterface } from "../../../../core/infrastructure/gas/gas-mapper-interface";
import { mapTagsToArray, mapTagsToString } from "../../../../shared/tag-picker/tag-picker.mapper";


@Injectable({
    providedIn: 'root',
})
export class IndexGASMapper implements GASMapperInterface<IndexRecord, IndexRaw, IndexRawValues> {


    toRecord(raw: IndexRaw): IndexRecord {
        const { feed: _legacyFeed, ...fields } = raw as IndexRaw & { feed?: unknown };
        return {
            ...fields,
            tags: mapTagsToArray(raw.tags),
            syncStatus: parseSyncStatus(raw.syncStatus),
        };
    }

    toRaw(record: IndexRecord): IndexRaw {
        const { feed: _legacyFeed, ...fields } = record;
        return {
            ...fields,
            tags: mapTagsToString(record.tags),
            syncStatus: record.syncStatus,
        };
    }


    toRowValues(item: IndexRecord): IndexRawValues {
        return [
            item.id,
            item.itemRow,
            item.chapter,
            item.theme,
            item.subtheme,
            mapTagsToString(item.tags),
            item.contributor,
            item.syncStatus,
        ];
    }

}