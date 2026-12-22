import { BookRecord } from "../../book/models/book-item.model";
import { IndexRecord } from "../../../domain/index/model/index-model";


//-------------------- DOMAIN SHEET RAW --------------------

export interface DomainInfo {
  id: string; // Name of the sheet tab
  index: number; // Position within the document
  count: number; // Number of rows without header
}

export interface BookInfo {
  id: BookRecord, 
  domains: DomainInfo[];
}

export interface DomainSheet<T> {
  row: number; // Owning Book entry row (local cache key, not sent to Sheets)
  id: string; // Tab name lowercased; second half of the [row+id] primary key
  name: string; // Raw tab name returned by Google Drive
  index: number; // Tab index returned by Google Drive
  rows: T[]; // Row objects keyed by column header
}



