export interface DriveFile {
  id: string;
  name: string;
  mimeType?: string;
  parents?: string[];
  appProperties?: Record<string, string>;
}

export interface DriveLayout {
  rootFolderId: string;
  booksFolderId: string;
  catalogSpreadsheetId: string;
  catalogSheetId: number;
  metaSheetId: number;
}

export interface GoogleSheetProperties {
  title: string;
  sheetId: number;
  index?: number;
  gridProperties?: {
    rowCount?: number;
    columnCount?: number;
  };
}

export interface GoogleSpreadsheet {
  spreadsheetId: string;
  sheets?: Array<{ properties: GoogleSheetProperties }>;
}

export interface GoogleValueRange {
  range?: string;
  majorDimension?: string;
  values?: unknown[][];
}

export interface GoogleBatchGetResponse {
  valueRanges: GoogleValueRange[];
}
