const ModuleCatalog = {
  ID_COLUMN_INDEX: 1,

  /**
     * Implementation of the GET_CATALOG with pagination
     * @param {Object} params - { page, pageSize }
     */
  getCatalog: function (params) {
    const spreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet();
    const sheet = spreadsheet.getSheetByName(MASTER_CATALOG.INDEX);

    const totalRowsInSheet = sheet.getLastRow();
    const page = Math.max(1, parseInt(params && params.page ? params.page : 1, 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(params && params.pageSize ? params.pageSize : 50, 10))); // Default 50, max 200

    if (totalRowsInSheet <= 1) {
      return {
        page: page,
        pageSize: pageSize,
        totalRows: 0,
        totalPages: 0,
        rows: []
      };
    }

    // 1. Get headers from row 1
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];

    // 2. Calculate start row (Data starts at row 2)
    const startRow = 2 + (page - 1) * pageSize;

    if (startRow > totalRowsInSheet) {
      const totalDataRows = totalRowsInSheet - 1;
      return {
        sheetName: MASTER_CATALOG.INDEX,
        page: page,
        pageSize: pageSize,
        totalRows: totalDataRows,
        totalPages: Math.ceil(totalDataRows / pageSize),
        rows: []
      };
    }

    const numRowsToRead = Math.min(pageSize, totalRowsInSheet - startRow + 1);

    // 3. Read ONLY the requested segment
    const rawData = sheet.getRange(startRow, 1, numRowsToRead, headers.length).getValues();

    const jsonArray = [];
    for (let i = 0; i < rawData.length; i++) {
      let rowObject = {};
      let currentRowIndex = startRow + i;

      for (let j = 0; j < headers.length; j++) {
        const headerKey = headers[j] ? headers[j].toString().trim() : `column_${j}`;

        if (headerKey !== 'sheetId') {
          rowObject[headerKey] = rawData[i][j];
        }
      }
      rowObject['row'] = currentRowIndex;
      jsonArray.push(rowObject);
    }

    const totalDataRows = totalRowsInSheet - 1;

    return {
      sheetName: MASTER_CATALOG.INDEX,
      page: page,
      pageSize: pageSize,
      totalRows: totalDataRows,
      totalPages: Math.ceil(totalDataRows / pageSize),
      rows: jsonArray
    };
  },

  getCatalogItem: function (payload) {
    const row = payload.row;
    const targetId = payload.id;

    if (!row && !targetId) {
      throw new Error(`At least one parameter (row or id) must be provided.`);
    }
    const spreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet(MASTER_CATALOG.NAME, MASTER_CATALOG.HEADERS);
    const sheet = spreadsheet.getSheetByName(MASTER_CATALOG.INDEX);

    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      throw new Error(`The catalog is empty.`);
    }
    const headers = data[0];
    let targetRowIndex = null;

    // Find the ID column index (headers usually has 'id' at index 1 if sheetId is index 0)
    const idColIndex = headers.findIndex(h => h && h.toString().trim().toLowerCase() === 'id');

    // 1. If both row and id are provided, verify if the row matches the ID
    if (row && targetId) {
      const parsedRow = parseInt(row, 10);
      if (!isNaN(parsedRow) && parsedRow >= 2 && parsedRow <= data.length) {
        const rowId = idColIndex !== -1 ? data[parsedRow - 1][idColIndex] : null;
        if (rowId && rowId.toString().trim() === targetId.toString().trim()) {
          targetRowIndex = parsedRow;
        }
      }

      // If row verification failed, search by ID across the sheet
      if (!targetRowIndex && idColIndex !== -1) {
        for (let i = 1; i < data.length; i++) {
          const currentId = data[i][idColIndex] ? data[i][idColIndex].toString().trim() : '';
          if (currentId === targetId.toString().trim()) {
            targetRowIndex = i + 1;
            break;
          }
        }
      }
    }
    // 2. If only row is provided
    else if (row) {
      const parsedRow = parseInt(row, 10);
      if (isNaN(parsedRow) || parsedRow < 2 || parsedRow > data.length) {
        throw new Error(`Invalid or out-of-bounds row parameter: ${row}`);
      }
      targetRowIndex = parsedRow;
    }
    // 3. If only id is provided
    else if (targetId && idColIndex !== -1) {
      for (let i = 1; i < data.length; i++) {
        const currentId = data[i][idColIndex] ? data[i][idColIndex].toString().trim() : '';
        if (currentId === targetId.toString().trim()) {
          targetRowIndex = i + 1;
          break;
        }
      }
    }

    if (!targetRowIndex) {
      throw new Error(`Catalog item not found with row: "${row}" or id: "${targetId}".`);
    }

    return this._parseRowToObject(targetRowIndex, headers);
  },

  createBook: function (payload) {
    const { targetId, bookObj, sheet } = this._prepareBookMutationContext(payload);

    const targetFolderPath = `${DEFAULT_SHEETS_FOLDER}/${DEFAULT_BOOKS_FOLDER}`;
    const destinationFolder = ModuleCatalog._getOrCreateFolderPath(targetFolderPath);

    const itemFolder = destinationFolder.createFolder(`${targetId}`);
    const newSheetTitle = `${targetId}`;

    const existingFiles = itemFolder.getFilesByName(newSheetTitle);
    if (existingFiles.hasNext()) {
      throw new Error(`A file named "${newSheetTitle}" already exists in folder "${targetId}". Creation aborted.`);
    }

    const newSpreadsheet = SpreadsheetApp.create(newSheetTitle);
    const newSpreadsheetId = newSpreadsheet.getId();

    SpreadsheetApp.flush();
    Utilities.sleep(1000);

    const file = DriveApp.getFileById(newSpreadsheetId);
    file.moveTo(itemFolder);

    // Map values dynamically to match the exact header columns
    const mapped = this._mapBookObjectToSheetRow(sheet, bookObj, targetId, newSpreadsheetId);

    // Setup metadata tab in the standalone book spreadsheet
    const firstSheet = newSpreadsheet.getSheets()[0];
    firstSheet.setName(CATALOG_ITEM.METADATA);
    firstSheet.appendRow(mapped.headers);
    firstSheet.getRange(1, 1, 1, mapped.headers.length).setFontWeight("bold");
    firstSheet.appendRow(mapped.fullRowValues);

    SpreadsheetApp.flush();

    // Append to master catalog spreadsheet
    sheet.appendRow(mapped.fullRowValues);
    SpreadsheetApp.flush();

    return {
      id: targetId,
      row: sheet.getLastRow(),
      updatedAt: mapped.updatedAt,
      syncStatus: mapped.syncStatus,
      status: "success",
      action: "created"
    };
  },

  updateBook: function (payload) {
    const { targetId, bookObj, sheet } = this._prepareBookMutationContext(payload);

    const rawRowIndex = (bookObj && bookObj.row) || payload.row || payload.rowIndex;
    let targetRowIndex = parseInt(rawRowIndex, 10);

    if (isNaN(targetRowIndex) || targetRowIndex < 2) {
      throw new Error(`Cannot update book. Invalid or missing row index (${rawRowIndex}).`);
    }

    const lastRow = sheet.getLastRow();
    const idAtRow = targetRowIndex <= lastRow
      ? String(sheet.getRange(targetRowIndex, 2).getValue()).trim()
      : "";

    if (idAtRow !== targetId) {
      const allIds = lastRow > 1
        ? sheet.getRange(2, 2, lastRow - 1, 1).getValues()
        : [];
      const foundIdx = allIds.findIndex((r) => String(r[0]).trim() === targetId);
      if (foundIdx === -1) {
        throw new Error(`Book with ID "${targetId}" was not found in master catalog.`);
      }
      targetRowIndex = foundIdx + 2;
    }

    const mapped = this._mapBookObjectToSheetRow(sheet, bookObj, targetId, "");
    sheet.getRange(targetRowIndex, 2, 1, mapped.dataRowValuesWithoutSheetId.length)
      .setValues([mapped.dataRowValuesWithoutSheetId]);

    const standaloneSpreadsheetId = String(sheet.getRange(targetRowIndex, 1).getValue()).trim();
    if (standaloneSpreadsheetId) {
      try {
        const bookSpreadsheet = SpreadsheetApp.openById(standaloneSpreadsheetId);
        const metaSheet = bookSpreadsheet.getSheetByName(CATALOG_ITEM.METADATA) || bookSpreadsheet.getSheets()[0];
        if (metaSheet && metaSheet.getLastRow() >= 2) {
          ModuleCatalog._ensureHeaders(metaSheet, mapped.headers);
          const metaMapped = ModuleCatalog._mapBookObjectToSheetRow(
            metaSheet,
            bookObj,
            targetId,
            standaloneSpreadsheetId,
          );
          metaSheet.getRange(2, 2, 1, metaMapped.dataRowValuesWithoutSheetId.length)
            .setValues([metaMapped.dataRowValuesWithoutSheetId]);
        }
      } catch (err) {
        Logger.log(`Warning: Could not sync standalone metadata for "${targetId}": ${err.message}`);
      }
    }

    SpreadsheetApp.flush();

    return {
      id: targetId,
      row: targetRowIndex,
      updatedAt: mapped.updatedAt,
      syncStatus: mapped.syncStatus,
      status: "success",
      action: "updated"
    };
  },

  /**
  * Deletes an item from the catalog: deletes the row in the master catalog,
  * sends the spreadsheet file to the trash and deletes the corresponding folder for the item.
  * @param {Object} payload - { row: number, id: string }
  * @returns {Object} Result of the deletion operation.
  */
  deleteCatalogItem: function (payload) {
    const row = payload.row;
    const targetId = payload.id;

    if (!row && !targetId) {
      throw new Error("Se requiere al menos un parámetro (row o id) para realizar la eliminación.");
    }

    const masterSpreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet();
    const masterSheet = masterSpreadsheet.getSheetByName(MASTER_CATALOG.INDEX) || masterSpreadsheet.getSheets()[0];

    if (!masterSheet) {
      throw new Error(`La pestaña del índice del catálogo maestro "${MASTER_CATALOG.INDEX}" no fue encontrada.`);
    }

    const data = masterSheet.getDataRange().getValues();
    if (data.length <= 1) {
      throw new Error("El catálogo maestro está vacío.");
    }

    const headers = data[0];
    const idColIndex = headers.findIndex(h => h && h.toString().trim().toLowerCase() === 'id');
    let masterRowIndex = -1;

    // Search for the row by row, id, or both
    if (row && targetId) {
      const parsedRow = parseInt(row, 10);
      if (!isNaN(parsedRow) && parsedRow >= 2 && parsedRow <= data.length) {
        const rowId = idColIndex !== -1 ? data[parsedRow - 1][idColIndex] : null;
        if (rowId && rowId.toString().trim() === targetId.toString().trim()) {
          masterRowIndex = parsedRow;
        }
      }
      if (masterRowIndex === -1 && idColIndex !== -1) {
        for (let i = 1; i < data.length; i++) {
          const currentId = data[i][idColIndex] ? data[i][idColIndex].toString().trim() : '';
          if (currentId === targetId.toString().trim()) {
            masterRowIndex = i + 1;
            break;
          }
        }
      }
    } else if (row) {
      const parsedRow = parseInt(row, 10);
      if (isNaN(parsedRow) || parsedRow < 2 || parsedRow > data.length) {
        throw new Error(`Invalid or out-of-range row parameter: ${row}`);
      }
      masterRowIndex = parsedRow;
    } else if (targetId && idColIndex !== -1) {
      for (let i = 1; i < data.length; i++) {
        const currentId = data[i][idColIndex] ? data[i][idColIndex].toString().trim() : '';
        if (currentId === targetId.toString().trim()) {
          masterRowIndex = i + 1;
          break;
        }
      }
    }

    if (masterRowIndex === -1) {
      throw new Error(`The item was not found in the catalog row: "${row}" o id: "${targetId}".`);
    }

    const rowValues = data[masterRowIndex - 1];
    const sheetId = rowValues[0] ? rowValues[0].toString().trim() : '';
    const itemId = idColIndex !== -1 && rowValues[idColIndex] ? rowValues[idColIndex].toString().trim() : '';

    // 1. Send the spreadsheet file to the trash
    if (sheetId) {
      try {
        const file = DriveApp.getFileById(sheetId);
        file.setTrashed(true);
      } catch (err) {
        Logger.log(`Warning: The file with ID could not be deleted "${sheetId}": ${err.message}`);
      }
    }

    // 2. Delete the corresponding folder named with the element's id within books
    if (itemId) {
      try {
        const booksFolderPath = `${DEFAULT_SHEETS_FOLDER}/${DEFAULT_BOOKS_FOLDER}`;
        const booksFolder = ModuleCatalog._getOrCreateFolderPath(booksFolderPath);
        const folders = booksFolder.getFoldersByName(itemId);
        while (folders.hasNext()) {
          const folder = folders.next();
          folder.setTrashed(true);
        }
      } catch (err) {
        Logger.log(`Warning: The folder for the ID could not be deleted "${itemId}": ${err.message}`);
      }
    }

    // 3. Physically remove the row from the Master Catalog
    masterSheet.deleteRow(masterRowIndex);
    SpreadsheetApp.flush();

    return {
      success: true,
      action: "DELETE_CATALOG_ITEM",
      row: masterRowIndex,
      id: itemId,
      sheetId: sheetId
    };
  },

  /**
  * Copies/clones a master catalog and all its associated workbooks/sheets to the user's Drive.
  * @param {Object} payload - The payload received in doPost with { action, SheetId, option, idToken }
  * @returns {Object} Response with the new ID of the cloned catalog and metadata.
  */
  cloneCatalog: function (payload) {
    // 1. Validate required parameters
    if (!payload || !payload.SheetId) {
      throw new Error("Missing or invalid 'SheetId' parameter.");
    }

    const option = (payload.option || "CLONE").toUpperCase();
    if (option !== "CLONE") {
      throw new Error(`Unsupported option: '${payload.option}'. This endpoint currently only processes 'CLONE'.`);
    }

    // 2. Extract the Spreadsheet ID directly from the URL or the ID string
    const sourceSpreadsheetId = this._extractSpreadsheetId(payload.SheetId);
    if (!sourceSpreadsheetId) {
      throw new Error(`A valid Google Sheet ID could not be extracted from the provided URL/ID:"${payload.SheetId}"`);
    }

    // 3. Open the original master sheet
    let sourceSpreadsheet;
    try {
      sourceSpreadsheet = SpreadsheetApp.openById(sourceSpreadsheetId);
    } catch (err) {
      throw new Error(`The source spreadsheet could not be accessed (${sourceSpreadsheetId}). Check read permissions or the URL: ${err.message}`);
    }

    // 4. Obtain/Create the destination folders in the user's Google Drive
    // Structure: "WebProjects/sumaq-yachay/sheets" and subfolder "books"
    const targetSheetsFolder = ModuleCatalog._getOrCreateFolderPath(`${DEFAULT_SHEETS_FOLDER}`);
    const targetBooksFolder = ModuleCatalog._getOrCreateFolderPath(`${DEFAULT_SHEETS_FOLDER}/${DEFAULT_BOOKS_FOLDER}`);

    // 5. Make a copy (clone) of the Master Catalog file in Drive
    const sourceFile = DriveApp.getFileById(sourceSpreadsheetId);
    const catalogName = `${MASTER_CATALOG.NAME}`;

    // Check if a file with the same name already exists in the destination folder and delete it.
    const existingFiles = targetSheetsFolder.getFilesByName(catalogName);
    while (existingFiles.hasNext()) {
      const existingFile = existingFiles.next();
      existingFile.setTrashed(true); // Send the previous file to the trash
    }

    // Create the new clean copy
    const clonedMasterFile = sourceFile.makeCopy(catalogName, targetSheetsFolder);
    const clonedMasterId = clonedMasterFile.getId();

    // Open the newly created copy
    const clonedMasterSpreadsheet = SpreadsheetApp.openById(clonedMasterId);
    const clonedIndexSheet = clonedMasterSpreadsheet.getSheetByName(MASTER_CATALOG.INDEX) || clonedMasterSpreadsheet.getSheets()[0];

    if (!clonedIndexSheet) {
      throw new Error(`The index tab "${MASTER_CATALOG.INDEX}" does not exist in the cloned master catalog.`);
    }

    // 6. Go through the index and clone each linked secondary workbook/sheet in Column A
    const lastRow = clonedIndexSheet.getLastRow();

    if (lastRow >= 2) {
      // Column A contains the spreadsheet IDs (Row 2 onwards)
      const range = clonedIndexSheet.getRange(2, 1, lastRow - 1, 1);
      const sheetIdValues = range.getValues();
      const updatedSheetIds = [];

      for (let i = 0; i < sheetIdValues.length; i++) {
        const originalBookId = sheetIdValues[i][0] ? sheetIdValues[i][0].toString().trim() : "";

        if (originalBookId) {
          try {
            // Column B always contains the item ID (id) for the subfolder name
            const bookIdVal = clonedIndexSheet.getRange(i + 2, 2).getValue();
            const bookId = bookIdVal ? bookIdVal.toString().trim() : originalBookId;

            // Create a subfolder inside targetBooksFolder using the ID from Column B
            const bookSubfolder = targetBooksFolder.createFolder(bookId);

            // Get the original book file and copy it into the item's subfolder
            const originalBookFile = DriveApp.getFileById(originalBookId);
            const clonedBookFile = originalBookFile.makeCopy(originalBookFile.getName(), bookSubfolder);

            // Replace the old spreadsheet ID with the new cloned book ID
            updatedSheetIds.push([clonedBookFile.getId()]);
          } catch (bookErr) {
            Logger.log(`Warning: The book with ID could not be cloned "${originalBookId}": ${bookErr.message}`);
            // Keep the original ID if individual cloning fails
            updatedSheetIds.push([originalBookId]);
          }
        } else {
          updatedSheetIds.push([""]);
        }
      }

      // Update Column A of the cloned master catalog with the new IDs
      range.setValues(updatedSheetIds);
      SpreadsheetApp.flush();
    }

    return {
      action: "CLONE_CATALOG",
      originalSheetId: sourceSpreadsheetId,
      clonedMasterCatalogId: clonedMasterId,
      clonedMasterCatalogUrl: clonedMasterSpreadsheet.getUrl(),
      status: "success"
    };
  },


  /**
/**
   * Clones an external catalog item (standalone book spreadsheet) into the user's Google Drive,
   * reads its "ID" metadata sheet, updates the new file's ID sheet, and syncs/appends the item to the Master Catalog.
   *
   * @param {Object} payload - { action: "CLONE_CATALOG_ITEM", SheetId: string, idToken: string }
   * @returns {Object} Result object containing full catalog item details.
   */
  cloneCatalogItem: function (payload) {
    if (!payload || !payload.SheetId) {
      throw new Error("Missing required parameter: 'SheetId'.");
    }

    // 1. Extract Spreadsheet ID from URL or String ID
    const sourceSpreadsheetId = this._extractSpreadsheetId(payload.SheetId);
    if (!sourceSpreadsheetId) {
      throw new Error(`Could not parse a valid Google Spreadsheet ID from: "${payload.SheetId}".`);
    }

    // 2. Open source spreadsheet and locate the "ID" sheet
    let sourceSpreadsheet;
    try {
      sourceSpreadsheet = SpreadsheetApp.openById(sourceSpreadsheetId);
    } catch (err) {
      throw new Error(`Cannot access source Google Sheet (${sourceSpreadsheetId}). Check read permissions or URL: ${err.message}`);
    }

    const sourceIdSheet = sourceSpreadsheet.getSheetByName(CATALOG_ITEM.METADATA);
    if (!sourceIdSheet) {
      throw new Error(`The source spreadsheet does not contain the required metadata sheet.`);
    }

    const idSheetValues = sourceIdSheet.getDataRange().getValues();
    if (idSheetValues.length < 2) {
      throw new Error(`The "ID" metadata sheet in source spreadsheet is empty or missing content rows.`);
    }

    const sourceHeaders = idSheetValues[0].map(header => String(header).trim());
    const sourceRowData = idSheetValues[1];
    const sourceItem = {};
    sourceHeaders.forEach((header, index) => {
      if (header) sourceItem[header] = sourceRowData[index];
    });
    let itemRowData = [...sourceRowData];

    const itemId = sourceItem.id ? sourceItem.id.toString().trim() : null;
    if (!itemId) {
      throw new Error(`Missing item 'id' in row 2 of the source "ID" sheet.`);
    }

    // 3. Clone the source Google Sheet into the user's personal Drive subfolder named after the itemId
    const targetFolderPath = `${DEFAULT_SHEETS_FOLDER}/${DEFAULT_BOOKS_FOLDER}/${itemId}`;
    const targetFolder = ModuleCatalog._getOrCreateFolderPath(targetFolderPath);

    const sourceFile = DriveApp.getFileById(sourceSpreadsheetId);
    const clonedFile = sourceFile.makeCopy(sourceFile.getName(), targetFolder);
    const clonedSpreadsheetId = clonedFile.getId();

    SpreadsheetApp.flush();
    Utilities.sleep(1000);

    // 4. Open cloned file and update its "ID" sheet Column 1 (sheetId) with the new cloned Spreadsheet ID
    const clonedSpreadsheet = SpreadsheetApp.openById(clonedSpreadsheetId);
    const clonedIdSheet = clonedSpreadsheet.getSheetByName('ID');
    const currentTimestamp = new Date().toISOString();
    const timestampIndex = sourceHeaders.indexOf(MASTER_CATALOG.COLUMN_TIMESTAMP);
    const syncedIndex = sourceHeaders.indexOf(MASTER_CATALOG.COLUMN_SYNCED);
    if (timestampIndex === -1 || syncedIndex === -1) {
      throw new Error(`The source metadata is missing "${MASTER_CATALOG.COLUMN_TIMESTAMP}" or "${MASTER_CATALOG.COLUMN_SYNCED}".`);
    }

    if (clonedIdSheet) {
      clonedIdSheet.getRange(2, 1).setValue(clonedSpreadsheetId);

      // Update timestamp and sync status on the cloned "ID" sheet
      clonedIdSheet.getRange(2, timestampIndex + 1).setValue(currentTimestamp); // updatedAt
      clonedIdSheet.getRange(2, syncedIndex + 1).setValue('synced'); // syncStatus
      SpreadsheetApp.flush();
    }

    // 5. Update itemRowData with cloned ID and fresh timestamp
    itemRowData[0] = clonedSpreadsheetId;
    itemRowData[timestampIndex] = currentTimestamp;
    itemRowData[syncedIndex] = 'synced';
    sourceItem.sheetId = clonedSpreadsheetId;
    sourceItem.updatedAt = currentTimestamp;
    sourceItem.syncStatus = 'synced';

    // 6. Open or create the Master Catalog spreadsheet and locate index sheet
    const masterSpreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet();
    const masterSheet = masterSpreadsheet.getSheetByName(MASTER_CATALOG.INDEX) || masterSpreadsheet.getSheets()[0];

    if (!masterSheet) {
      throw new Error(`Master catalog index sheet "${MASTER_CATALOG.INDEX}" was not found.`);
    }

    // 7. Check if item ID already exists in Master Catalog (Column B / Index 2)
    const masterValues = masterSheet.getDataRange().getValues();
    const headers = masterValues[0];
    itemRowData = headers.map(header => {
      const key = String(header).trim();
      return sourceItem[key] !== undefined ? sourceItem[key] : '';
    });
    let masterRowIndex = -1;

    for (let i = 1; i < masterValues.length; i++) {
      const existingId = masterValues[i][1] ? masterValues[i][1].toString().trim() : '';
      if (existingId === itemId) {
        masterRowIndex = i + 1; // 1-based row index
        break;
      }
    }

    if (masterRowIndex > 1) {
      // Update existing row in Master Catalog
      masterSheet.getRange(masterRowIndex, 1, 1, itemRowData.length).setValues([itemRowData]);
    } else {
      // Append new row to Master Catalog
      masterSheet.appendRow(itemRowData);
      masterRowIndex = masterSheet.getLastRow();
    }

    SpreadsheetApp.flush();

    // 8. Build and return full catalog item object mapping headers to values
    let fullItemObject = {};
    for (let j = 0; j < headers.length; j++) {
      const headerKey = headers[j] ? headers[j].toString().trim() : `column_${j}`;
      if (headerKey !== 'sheetId') {
        fullItemObject[headerKey] = itemRowData[j] !== undefined ? itemRowData[j] : '';
      }
    }
    fullItemObject['row'] = masterRowIndex;

    return fullItemObject;
  },


  /**
   * Resolves the Master Catalog sheet and extracts normalized row values
   * from either `payload.rows[0]` (object) or `payload.rowValues` (array).
   */
  _prepareBookMutationContext: function (payload) {
    if (!payload) {
      throw new Error("Missing payload.");
    }

    const bookObj = Array.isArray(payload.rows) && payload.rows.length > 0
      ? payload.rows[0]
      : null;

    const targetId = (bookObj && bookObj.id ? String(bookObj.id) : payload.id ? String(payload.id) : "").trim();
    if (!targetId) {
      throw new Error("Missing or invalid book id.");
    }

    let rowValues = payload.rowValues;

    // Convert object payload (`payload.rows[0]`) into the ordered array expected by `_formatValuesWithSync`
    if (!rowValues && bookObj) {
      rowValues = [
        targetId,
        bookObj.thema !== undefined ? bookObj.thema : "",
        bookObj.name !== undefined ? bookObj.name : "",
        bookObj.author !== undefined ? bookObj.author : "",
        bookObj.description !== undefined ? bookObj.description : "",
        bookObj.source !== undefined ? bookObj.source : "",
        bookObj.active !== undefined ? bookObj.active : true,
        bookObj.updatedAt || new Date().toISOString(),
        bookObj.count !== undefined ? bookObj.count : 0,
        bookObj.syncStatus || "synced",
        bookObj.language !== undefined ? bookObj.language : "",
        bookObj.language2 !== undefined ? bookObj.language2 : "",
        bookObj.year !== undefined ? bookObj.year : "",
        bookObj.country !== undefined ? bookObj.country : "",
        bookObj.page !== undefined ? bookObj.page : 0,
        bookObj.pages !== undefined ? bookObj.pages : 0
      ];
    }

    if (!rowValues || !Array.isArray(rowValues) || rowValues.length === 0) {
      throw new Error("Row values are missing or empty.");
    }

    const spreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet();
    const sheet = spreadsheet.getSheetByName(MASTER_CATALOG.INDEX);

    if (!sheet) {
      throw new Error(`The tab ${MASTER_CATALOG.INDEX} does not exist in master catalog.`);
    }

    return {
      targetId,
      bookObj,
      rowValues,
      sheet
    };
  },

  /**
  * Auxiliary function to extract the ID of a Google Sheet from a URL or return the clean ID.
  */
  _extractSpreadsheetId: function (urlOrId) {
    if (!urlOrId) return null;
    const match = urlOrId.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) {
      return match[1];
    }
    // If it's not a URL with /d/, assume the entered string is directly the ID
    if (/^[a-zA-Z0-9-_]{20,}$/.test(urlOrId.trim())) {
      return urlOrId.trim();
    }
    return null;
  },

  // Helper function to extract and format a row into an object
  _parseRowToObject: function (rowIndex, headers) {
    const rowValues = data[rowIndex - 1];
    let rowObject = {};
    for (let j = 0; j < headers.length; j++) {
      const headerKey = headers[j] ? headers[j].toString().trim() : `column_${j}`;
      if (headerKey !== 'sheetId') {
        rowObject[headerKey] = rowValues[j];
      }
    }
    rowObject['row'] = rowIndex;
    return rowObject;
  },

  _getOrCreateFolderPath: function (path) {
    const parts = path.split('/').map(p => p.trim()).filter(p => p.length > 0);
    let currentFolder = DriveApp.getRootFolder();

    for (const folderName of parts) {
      const subFolders = currentFolder.getFoldersByName(folderName);
      if (subFolders.hasNext()) {
        currentFolder = subFolders.next();
      } else {
        currentFolder = currentFolder.createFolder(folderName);
        SpreadsheetApp.flush();
        Utilities.sleep(300);
      }
    }

    return currentFolder;
  },

  _getDefaultColumnIndex: function (name) {
    const index = MASTER_CATALOG.HEADERS.indexOf(name);
    if (index === -1) {
      throw new Error(`Column "${name}" is missing from the default catalog headers.`);
    }
    return index;
  },

  _ensureHeaders: function (sheet, requiredHeaders) {
    const lastColumn = sheet.getLastColumn();
    const existingHeaders = lastColumn > 0
      ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0]
      : [];
    const knownHeaders = new Set(existingHeaders.map((header) => String(header).trim()));
    const missingHeaders = requiredHeaders.filter((header) => !knownHeaders.has(header));

    if (missingHeaders.length > 0) {
      const maxColumns = sheet.getMaxColumns ? sheet.getMaxColumns() : Number.MAX_SAFE_INTEGER;
      if (existingHeaders.length + missingHeaders.length > maxColumns && sheet.insertColumnsAfter) {
        sheet.insertColumnsAfter(
          maxColumns,
          existingHeaders.length + missingHeaders.length - maxColumns,
        );
      }
      sheet.getRange(1, existingHeaders.length + 1, 1, missingHeaders.length)
        .setValues([missingHeaders]);
    }

    return existingHeaders.concat(missingHeaders);
  },

  // Normalizes rowValues ​​to ensure they match the catalog columns
  _formatValuesWithSync: function (values) {
    const currentTimestamp = new Date().toISOString();
    const updatedValues = [...values];
    //as is array then is 0 based 
    updatedValues[this._getDefaultColumnIndex(MASTER_CATALOG.COLUMN_TIMESTAMP) - 1] = currentTimestamp;
    updatedValues[this._getDefaultColumnIndex(MASTER_CATALOG.COLUMN_SYNCED) - 1] = 'synced';

    return {
      rowValues: updatedValues,
      updatedAt: currentTimestamp,
      syncStatus: 'synced'
    };
  },

  /**
   * Return spreadsheet by ID if no ID configured then return by filename 
   */
  _getOrCreateCatalogSpreadsheet: function () {
    const folder = ModuleCatalog._getOrCreateFolderPath(DEFAULT_SHEETS_FOLDER);
    let spreadsheet = null;

    // 1. First priority: Attempt to load by ID if MASTER_CATALOG.ID is defined
    if (MASTER_CATALOG.ID) {
      try {
        spreadsheet = SpreadsheetApp.openById(MASTER_CATALOG.ID);
      } catch (e) {
        Logger.log(`Could not open spreadsheet by ID "${MASTER_CATALOG.ID}": ${e.message}. Falling back to name lookup.`);
      }
    }

    // 2. Second priority: Search by name in the folder if it was not loaded by ID
    if (!spreadsheet) {
      const files = folder.getFilesByName(MASTER_CATALOG.NAME);
      if (files.hasNext()) {
        spreadsheet = SpreadsheetApp.openById(files.next().getId());
      }
    }

    // 3. Third priority: Create a new Google Sheets file in the destination folder
    let isNewlyCreated = false;
    if (!spreadsheet) {
      spreadsheet = SpreadsheetApp.create(MASTER_CATALOG.NAME);
      isNewlyCreated = true;
      SpreadsheetApp.flush();
      Utilities.sleep(1000);

      const file = DriveApp.getFileById(spreadsheet.getId());
      file.moveTo(folder);
    }

    // 4. Ensure the existence of the MASTER_CATALOG.INDEX tab
    let indexSheet = spreadsheet.getSheetByName(MASTER_CATALOG.INDEX);

    if (!indexSheet) {
      if (isNewlyCreated) {
        // If the file is new, rename the default tab
        indexSheet = spreadsheet.getSheets()[0];
        indexSheet.setName(MASTER_CATALOG.INDEX);
      } else {
        // If the file already existed but did not have the index tab, insert a new one
        indexSheet = spreadsheet.insertSheet(MASTER_CATALOG.INDEX, 0);
      }
    }

    // 5. Add newly supported headers at the end without shifting existing columns or data.
    const catalogHeaders = MASTER_CATALOG.HEADERS || [];
    if (catalogHeaders.length > 0) {
      ModuleCatalog._ensureHeaders(indexSheet, catalogHeaders);
      SpreadsheetApp.flush();
    }

    return spreadsheet;
  },

  /**
   * Maps a book object dynamically to match the exact header order of the target sheet.
   */
  _mapBookObjectToSheetRow: function (sheet, bookObj, targetId, spreadsheetId) {
    const lastCol = sheet.getLastColumn();
    const headers = lastCol > 0
      ? sheet.getRange(1, 1, 1, lastCol).getValues()[0]
      : MASTER_CATALOG.HEADERS;

    const now = new Date().toISOString();

    const normalizedBook = {
      ...bookObj,
      sheetId: spreadsheetId || "",
      id: targetId,
      active: bookObj.active !== undefined ? bookObj.active : true,
      page: bookObj.page !== undefined ? bookObj.page : 0,
      pages: bookObj.pages !== undefined ? bookObj.pages : 0,
      count: bookObj.count !== undefined ? bookObj.count : 0,
      updatedAt: now,
      syncStatus: "synced"
    };

    // Build the full row matching every header column by name
    const fullRowValues = headers.map((header) => {
      const key = String(header).trim();
      return normalizedBook[key] !== undefined ? normalizedBook[key] : "";
    });

    return {
      headers,
      fullRowValues,
      // Columns from 'id' onward (excluding column 1 'sheetId') for updateBook
      dataRowValuesWithoutSheetId: fullRowValues.slice(1),
      updatedAt: normalizedBook.updatedAt,
      syncStatus: normalizedBook.syncStatus
    };
  }

};