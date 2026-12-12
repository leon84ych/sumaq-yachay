const ModuleBook = {

  getBookInfo: function (params) {
    const row = params.row;
    const rowIndex = parseInt(row, 10);

    if (isNaN(rowIndex) || rowIndex < 2) {
      throw new Error(`Invalid or missing row parameter: ${row}`);
    }

    // 1. Retrieve master catalog
    const masterSpreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet();
    const masterSheet = masterSpreadsheet.getSheetByName(MASTER_CATALOG.INDEX);

    if (!masterSheet) {
      throw new Error(`Master sheet "${MASTER_CATALOG.INDEX}" was not found in catalog.`);
    }

    // 2. Read target spreadsheet ID from Column A
    const targetSpreadsheetId = masterSheet.getRange(rowIndex, 1).getValue().toString().trim();

    if (!targetSpreadsheetId) {
      return {
        id: {},
        sheets: []
      };
    }

    // 3. Open target Spreadsheet
    let spreadsheet;
    try {
      spreadsheet = SpreadsheetApp.openById(targetSpreadsheetId);
    } catch (err) {
      throw new Error(`Invalid target spreadsheet ID found at row ${rowIndex} (Value: "${targetSpreadsheetId}"). Original error: ${err.message}`);
    }

    const allSheets = spreadsheet.getSheets();
    const indexSheetName = MASTER_CATALOG.INDEX;     // e.g., "INDEX"
    const idSheetName = CATALOG_ITEM.METADATA;       // e.g., "ID"

    // Initialize target response structure
    let idData = {};

    // 4. Map sheets metadata and extract specific rows for "id" and "index"
    const sheetsMetadata = allSheets.map((sheet, index) => {
      const sheetName = sheet.getName();
      const lastRow = sheet.getLastRow();
      const lastCol = sheet.getLastColumn();
      const dataRowCount = Math.max(0, lastRow - 1); // Number of rows without header

      // Extract single metadata object if this is the "ID" tab
      if (sheetName.toUpperCase() === idSheetName.toUpperCase() && lastRow >= 2 && lastCol > 0) {
        const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const firstRowValues = sheet.getRange(2, 1, 1, lastCol).getValues()[0];

        headers.forEach((header, colIndex) => {
          const key = header ? header.toString().trim() : `column_${colIndex}`;
          idData[key] = firstRowValues[colIndex];
        });
        idData['row'] = rowIndex; // Master catalog row (the book's identity), not the ID tab row
      }
      // Return lightweight tab metadata for the "sheets" array
      return {
        id: sheetName,
        index: index,
        count: dataRowCount
      };
    });

    return {
      id: idData,
      sheets: sheetsMetadata
    };
  },

  /**
     * Gather the sheets structure for the book.
     * If there is an "INDEX" tab its rows are returned,from the other Domains just the count is returned
     */
  getSheetsNames: function (params) {

    const row = params.row;
    const rowIndex = parseInt(row, 10);

    if (isNaN(rowIndex) || rowIndex < 2) {
      throw new Error(`Invalid or missing row parameter: ${row}`);
    }

    //Retrieve master catalog
    const masterSpreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet();
    const masterSheet = masterSpreadsheet.getSheetByName(MASTER_CATALOG.INDEX);

    if (!masterSheet) {
      throw new Error(`Master sheet "${MASTER_CATALOG.INDEX}" was not found in catalog.`);
    }

    // 3. Read target spreadsheet ID from Column A
    const targetSpreadsheetId = masterSheet.getRange(rowIndex, 1).getValue().toString().trim();

    if (!targetSpreadsheetId) {
      return {
        row: rowIndex,
        sheets: []
      };
    }

    // 4. Open target Spreadsheet
    let spreadsheet;
    try {
      spreadsheet = SpreadsheetApp.openById(targetSpreadsheetId);
    } catch (err) {
      throw new Error(`Invalid target spreadsheet ID found at row ${rowIndex} (Value: "${targetSpreadsheetId}"). Original error: ${err.message}`);
    }

    const allSheets = spreadsheet.getSheets();

    // 5. Map sheets - incluir rows para la pestaña "INDEX" e "ID"
    const indexSheetName = MASTER_CATALOG.INDEX;
    const idSheetName = CATALOG_ITEM.METADATA

    const sheetsData = allSheets.map((sheet, index) => {
      const sheetName = sheet.getName();
      let rows = [];

      // Load data only if this tab is called equals as indexSheetName
      if (sheetName.toUpperCase() === indexSheetName.toUpperCase() || sheetName.toUpperCase() === idSheetName.toUpperCase) {
        const values = sheet.getDataRange().getValues();
        if (values.length > 1) {
          const headers = values[0];
          for (let i = 1; i < values.length; i++) {
            const rowObj = {};
            headers.forEach((header, colIndex) => {
              const key = header ? header.toString().trim() : `column_${colIndex}`;
              rowObj[key] = values[i][colIndex];
            });
            rowObj['row'] = i + 1;
            rows.push(rowObj);
          }
        }
      } else {
        const values = sheet.getDataRange().getValues();
        if (values.length > 1) {
          const headers = values[0];
          const maxRowsToRead = Math.min(2, values.length - 1);
          for (let i = 1; i <= maxRowsToRead; i++) {
            const rowObj = {};
            headers.forEach((header, colIndex) => {
              const key = header ? header.toString().trim() : `column_${colIndex}`;
              rowObj[key] = values[i][colIndex];
            });
            rowObj['row'] = i + 1;
            rows.push(rowObj);
          }
        }
      }

      return { name: sheetName, index: index, rows: rows };
    });

    return {
      row: rowIndex,
      sheets: sheetsData
    };
  },

/**

* Method to obtain paginated records from a specific tab.
* Expected parameters in params:
* - bookRow: Row in the master catalog that identifies the target sheet.
* - sheetName: Name of the tab to query.
* - page: Page number (1-based, default 1).
* - pageSize: Number of records per page (1 to 200, default 50).
*/
  getPaginatedRows: function (params) {
    // 1. Authenticate incoming request
    const row = params.bookRow;
    const rowIndex = parseInt(row, 10);
    const sheetName = params.sheetName ? params.sheetName.trim() : null;
    const page = Math.max(1, parseInt(params.page, 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(params.pageSize, 10) || 50));

    if (isNaN(rowIndex) || rowIndex < 2) {
      throw new Error(`Invalid or missing row parameter: ${row}`);
    }
    if (!sheetName) {
      throw new Error("Missing or invalid sheetName parameter.");
    }

    // 2. Open Master Catalog spreadsheet and get target ID
    const folder = ModuleCatalog._getOrCreateFolderPath(DEFAULT_SHEETS_FOLDER);
    const files = folder.getFilesByName(MASTER_CATALOG.NAME);
    if (!files.hasNext()) {
      throw new Error(`Master catalog spreadsheet named "${MASTER_CATALOG.NAME}" was not found.`);
    }

    const masterSpreadsheet = SpreadsheetApp.openById(files.next().getId());
    const masterSheet = masterSpreadsheet.getSheetByName(MASTER_CATALOG.INDEX);
    if (!masterSheet) {
      throw new Error(`Master sheet "${MASTER_CATALOG.INDEX}" was not found in catalog.`);
    }

    const targetSpreadsheetId = masterSheet.getRange(rowIndex, 1).getValue().toString().trim();
    const bookId = masterSheet.getRange(rowIndex, 2).getValue().toString().trim();
    if (!targetSpreadsheetId) {
      throw new Error(`No standalone spreadsheet is linked to row ${rowIndex}.`);
    }

    // 3. Open target Spreadsheet & Sheet
    let spreadsheet;
    try {
      spreadsheet = SpreadsheetApp.openById(targetSpreadsheetId);
    } catch (err) {
      throw new Error(`Invalid target spreadsheet ID found at row ${rowIndex}: ${err.message}`);
    }

    const targetSheet = spreadsheet.getSheetByName(sheetName);
    if (!targetSheet) {
      throw new Error(`Sheet "${sheetName}" was not found in target spreadsheet.`);
    }

    const totalRowsInSheet = targetSheet.getLastRow();

    // No data on the sheet (only headers or empty)
    if (totalRowsInSheet <= 1) {
      return {
        row: rowIndex,
        sheetName: sheetName,
        page: page,
        pageSize: pageSize,
        totalRows: 0,
        totalPages: 0,
        rows: []
      };
    }

    // 4. Read headers (Row 1)
    const headers = targetSheet.getRange(1, 1, 1, targetSheet.getLastColumn()).getValues()[0];

    // 5. Calculate range to read
    const startRow = 2 + (page - 1) * pageSize; // Row 1 contains the headers, the data starts in row 2
    const totalDataRows = totalRowsInSheet - 1;
    const totalPages = Math.ceil(totalDataRows / pageSize);

    if (startRow > totalRowsInSheet) {
      return {
        row: rowIndex,
        sheetName: sheetName,
        page: page,
        pageSize: pageSize,
        totalRows: totalDataRows,
        totalPages: totalPages,
        rows: []
      };
    }

    const numRowsToRead = Math.min(pageSize, totalRowsInSheet - startRow + 1);
    const numCols = headers.length;

    // 6. Read ONLY the requested rows using getRange
    const rawData = targetSheet.getRange(startRow, 1, numRowsToRead, numCols).getValues();

    const rows = rawData.map((rowValues, rIdx) => {
      const rowObj = {};
      headers.forEach((header, colIndex) => {
        const key = header ? header.toString().trim() : `column_${colIndex}`;
        rowObj[key.toLowerCase() === 'page' ? 'page' : key] = rowValues[colIndex];
      });
      rowObj['itemRow'] = startRow + rIdx; // Row number in sheets
      rowObj['bookId'] = bookId; //BookId in master catalog
      rowObj['bookRow'] = rowIndex; //BookRow in master catalog
      return rowObj;
    });

    return {
      row: rowIndex,
      sheetName: sheetName,
      page: page,
      pageSize: pageSize,
      totalRows: totalDataRows,
      totalPages: totalPages,
      rows: rows
    };
  },

  createDomain: function (params) {
    const row = params.row;
    const rowIndex = parseInt(row, 10);
    const domain = params.domain ? params.domain.trim() : null;
    const headers = params.headers;

    if (isNaN(rowIndex) || rowIndex < 2) {
      throw new Error(`Invalid or missing row parameter: ${row}`);
    }
    if (!domain) {
      throw new Error("Missing or invalid domain parameter.");
    }
    if (!headers || !Array.isArray(headers) || headers.length === 0) {
      throw new Error("Invalid or missing headers array for the new sheet.");
    }

    // 2. Open target standalone spreadsheet via Master Catalog...
    const folder = ModuleCatalog._getOrCreateFolderPath(DEFAULT_SHEETS_FOLDER);
    const files = folder.getFilesByName(MASTER_CATALOG.NAME);
    if (!files.hasNext()) {
      throw new Error(`Master catalog spreadsheet named "${MASTER_CATALOG.NAME}" was not found.`);
    }

    const masterSpreadsheet = SpreadsheetApp.openById(files.next().getId());
    const masterSheet = masterSpreadsheet.getSheetByName(MASTER_CATALOG.INDEX);
    if (!masterSheet) {
      throw new Error(`Master sheet "${MASTER_CATALOG.INDEX}" was not found in catalog.`);
    }

    const targetSpreadsheetId = masterSheet.getRange(rowIndex, 1).getValue().toString().trim();
    if (!targetSpreadsheetId) {
      throw new Error(`Cannot add sheet. No standalone spreadsheet is linked to row ${rowIndex} yet.`);
    }

    let spreadsheet;
    try {
      spreadsheet = SpreadsheetApp.openById(targetSpreadsheetId);
    } catch (err) {
      throw new Error(`Invalid target spreadsheet ID found at row ${rowIndex}: ${err.message}`);
    }

    // 3. Check if target sheet already exists
    let targetSheet = spreadsheet.getSheetByName(domain);
    if (targetSheet) {
      throw new Error(`A sheet named "${domain}" already exists in this book's spreadsheet.`);
    }

    // 4. Determine total current sheets and insert at the END
    // spreadsheet.getNumSheets() gives us the exact position to insert it at the end (0-indexed)
    const currentSheetsCount = spreadsheet.getNumSheets();
    targetSheet = spreadsheet.insertSheet(domain, currentSheetsCount);

    // 5. Populate headers
    targetSheet.appendRow(headers);
    targetSheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");

    // 6. Clean up the default "Sheet1" if it exists and we have multiple sheets
    const defaultSheet = spreadsheet.getSheetByName("Sheet1");
    if (defaultSheet && spreadsheet.getNumSheets() > 1 && domain !== "Sheet1") {
      try {
        spreadsheet.deleteSheet(defaultSheet);
      } catch (e) {
        Logger.log("Could not delete default Sheet1: " + e.message);
      }
    }

    SpreadsheetApp.flush();

    return {
      row: rowIndex,
      createdSheet: domain,
      status: "success"
    };
  },

  deleteDomain: function (params) {
    const rowIndex = parseInt(params && params.row, 10);
    const domain = params && typeof params.domain === 'string' ? params.domain.trim() : '';

    if (isNaN(rowIndex) || rowIndex < 2) {
      throw new Error(`Invalid or missing row parameter: ${params && params.row}`);
    }
    if (!domain || domain.toUpperCase() === CATALOG_ITEM.METADATA.toUpperCase()) {
      throw new Error("The requested domain is invalid or protected.");
    }

    const masterSpreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet();
    const masterSheet = masterSpreadsheet.getSheetByName(MASTER_CATALOG.INDEX);
    if (!masterSheet) {
      throw new Error(`Master sheet "${MASTER_CATALOG.INDEX}" was not found in catalog.`);
    }

    const targetSpreadsheetId = String(masterSheet.getRange(rowIndex, 1).getValue()).trim();
    if (!targetSpreadsheetId) {
      throw new Error(`Cannot delete domain. No standalone spreadsheet is linked to row ${rowIndex}.`);
    }

    const spreadsheet = SpreadsheetApp.openById(targetSpreadsheetId);
    const targetSheet = spreadsheet.getSheetByName(domain);
    if (!targetSheet) {
      throw new Error(`A sheet named "${domain}" does not exist in this book's spreadsheet.`);
    }

    const deletedRecordCount = Math.max(0, targetSheet.getLastRow() - 1);
    spreadsheet.deleteSheet(targetSheet);
    SpreadsheetApp.flush();

    if (typeof ModuleCatalogSync !== "undefined" && ModuleCatalogSync.syncAllExternalBooksCount) {
      ModuleCatalogSync.syncAllExternalBooksCount();
    }

    return {
      row: rowIndex,
      deletedSheet: domain,
      deletedRecordCount: deletedRecordCount,
      status: "success"
    };
  }
};