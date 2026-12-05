const ModuleCatalogSync = {


  /** 
  * Loops through all rows in the master file, opens each linked child sheet, 
  * counts the total records of all your tabs and updates the master. 
  */
  syncAllExternalBooksCount: function () {
    // 1. Open the master catalog sheet
    const spreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet(MASTER_CATALOG.NAME, MASTER_CATALOG.HEADERS);
    const masterSheet = spreadsheet.getSheetByName(MASTER_CATALOG.INDEX) || spreadsheet.getSheets()[0];


    if (!masterSheet) {
      throw new Error(`The master tab called "${MASTER_CATALOG.INDEX}" was not found.`);
    }

    const lastRow = masterSheet.getLastRow();
    if (lastRow < MASTER_CATALOG.START_ROW) {
      return "El catálogo maestro está vacío.";
    }

    const lastColumn = masterSheet.getLastColumn();
    const headers = lastColumn > 0
      ? masterSheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(header => String(header).trim())
      : [];
    const resolveColumn = name => {
      const matches = headers.reduce((indices, header, index) => {
        if (header === name) indices.push(index + 1);
        return indices;
      }, []);
      if (matches.length !== 1) {
        throw new Error(`Expected exactly one "${name}" header in the master catalog; found ${matches.length}.`);
      }
      return matches[0];
    };
    const idColumn = resolveColumn(MASTER_CATALOG.COLUMN_ID);
    const countColumn = resolveColumn(MASTER_CATALOG.COLUMN_TOTAL_COUNT);

    // 2. Read all the IDs of the sub-books at once (optimizes performance)
    const totalRowsToRead = (lastRow - MASTER_CATALOG.START_ROW) + 1;
    const idRangeValues = masterSheet.getRange(MASTER_CATALOG.START_ROW, idColumn, totalRowsToRead, 1).getValues();

    // Arrangement to accumulate the results that we will write back
    const updatedCountsOutput = [];

    // 3. Process each row/book individually
    for (let i = 0; i < idRangeValues.length; i++) {
      const targetSpreadsheetId = idRangeValues[i][0].toString().trim();

      // If the ID cell is empty, skip or enter 0
      if (!targetSpreadsheetId) {
        updatedCountsOutput.push([0]);
        continue;
      }

      let bookTotalRecords = 0;

      try {
        // Open the secondary file using its ID
        const currentSubBook = SpreadsheetApp.openById(targetSpreadsheetId);
        const allSheetsInSubBook = currentSubBook.getSheets();

        // Go through all the tabs in that specific file
        allSheetsInSubBook.forEach(sheet => {
          const sheetLastRow = sheet.getLastRow();
          if (sheetLastRow > 1) {
            // We subtract 1 to ignore the header row of that tab
            bookTotalRecords += (sheetLastRow - 1);
          }
        });

        // We save the calculated total for this row
        updatedCountsOutput.push([bookTotalRecords]);

      } catch (err) {
        // If the ID is invalid or there are no permissions, we log a -1 or an error so as not to stop the entire script
        console.error(`Error processing the book with ID [${targetSpreadsheetId}]: ${err.message}`);
        updatedCountsOutput.push(["Error (Verificar ID/Permisos)"]);
      }
    }

    // 4. Write all the calculated counts at once in the totals column
    masterSheet.getRange(MASTER_CATALOG.START_ROW, countColumn, updatedCountsOutput.length, 1).setValues(updatedCountsOutput);

    SpreadsheetApp.flush();
    return `Sincronization completed, processed: ${updatedCountsOutput.length} files.`;
  }
};
