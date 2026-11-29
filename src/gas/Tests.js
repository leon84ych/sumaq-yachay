function testPermissions() {
  Logger.log('--- Starting Permission Check ---');

  try {
    const effectiveEmail = Session.getEffectiveUser().getEmail();
    Logger.log('Effective user email: ' + (effectiveEmail || '(empty - check manifest/deployment)'));
  } catch (err) {
    Logger.log('Session check failed: ' + err.message);
  }

  try {
    const testUrl = 'https://oauth2.googleapis.com/tokeninfo';
    const fetchRes = UrlFetchApp.fetch(testUrl, { muteHttpExceptions: true });
    Logger.log('UrlFetchApp OK (status ' + fetchRes.getResponseCode() + ')');
  } catch (err) {
    Logger.log('UrlFetchApp FAILED: ' + err.message);
  }

  let tempFolder = null;
  try {
    const root = DriveApp.getRootFolder();
    Logger.log('DriveApp root folder: ' + root.getName());

    const folders = DriveApp.getFolders();
    if (folders.hasNext()) {
      Logger.log('DriveApp sample folder: ' + folders.next().getName());
    }

    tempFolder = root.createFolder('_perm_test_temp_folder');
    Logger.log('DriveApp folder create OK: ' + tempFolder.getId());
  } catch (err) {
    Logger.log('DriveApp FAILED: ' + err.message);
  }

  let tempSs = null;
  try {
    tempSs = SpreadsheetApp.create('_perm_test_temp_sheet');
    const ssId = tempSs.getId();
    const sheet = tempSs.getSheets()[0];
    sheet.getRange(1, 1).setValue('permission_check');
    SpreadsheetApp.flush();

    const reopened = SpreadsheetApp.openById(ssId);
    const val = reopened.getSheets()[0].getRange(1, 1).getValue();
    Logger.log('SpreadsheetApp create/write/openById OK (value: ' + val + ')');

    if (tempFolder) {
      DriveApp.getFileById(ssId).moveTo(tempFolder);
      Logger.log('DriveApp moveTo subfolder OK');
    }
  } catch (err) {
    Logger.log('SpreadsheetApp FAILED: ' + err.message);
  } finally {
    try {
      if (tempSs) {
        DriveApp.getFileById(tempSs.getId()).setTrashed(true);
      }
      if (tempFolder) {
        tempFolder.setTrashed(true);
      }
      Logger.log('Cleanup complete (trashed temp sheet and folder).');
    } catch (cleanupErr) {
      Logger.log('Cleanup warning: ' + cleanupErr.message);
    }
  }

  Logger.log('--- Permission Check Finished ---');
}

/**
 * Tests catalog spreadsheet permissions for open, sheet creation, row write/read,
 * row deletion, and temporary sheet deletion.
 */
function testCatalogSpreadsheetPermissions() {
  Logger.log('--- Starting Catalog Spreadsheet Permission Test ---');

  let indexSheet = null;
  let tempSheet = null;
  let tempRow = null;

  try {
    const spreadsheet = ModuleCatalog._getOrCreateCatalogSpreadsheet();
    Logger.log('Catalog openById/create OK: ' + spreadsheet.getUrl());

    indexSheet = spreadsheet.getSheetByName(MASTER_CATALOG.INDEX);
    if (!indexSheet) {
      throw new Error('The catalog spreadsheet did not contain the INDEX sheet.');
    }
    Logger.log('Catalog INDEX sheet OK: ' + indexSheet.getName());

    const tempSheetName = '_perm_test_catalog_' + new Date().getTime();
    tempSheet = spreadsheet.insertSheet(tempSheetName);
    tempSheet.getRange(1, 1).setValue('permission_check');
    tempSheet.getRange(1, 2).setValue('spreadsheet_sheet_create');
    SpreadsheetApp.flush();
    Logger.log('Temporary sheet create/write OK: ' + tempSheetName);

    const headers = indexSheet.getLastColumn() > 0
      ? indexSheet.getRange(1, 1, 1, indexSheet.getLastColumn()).getValues()[0]
      : [];
    const rowValues = headers.map((header) => {
      const name = String(header || '').trim().toLowerCase();
      if (name === 'id') return '_perm_test_row_' + new Date().getTime();
      if (name === 'name') return 'Permission Test Row';
      if (name === 'subject') return 'Test';
      if (name === 'topic') return 'Permissions';
      if (name === 'language') return 'English';
      if (name === 'active') return false;
      if (name === 'updatedat') return new Date().toISOString();
      if (name === 'syncstatus') return 'pending';
      return '';
    });

    indexSheet.appendRow(rowValues);
    SpreadsheetApp.flush();
    tempRow = indexSheet.getLastRow();

    const readValues = indexSheet.getRange(tempRow, 1, 1, rowValues.length).getValues()[0];
    if (readValues.length !== rowValues.length) {
      throw new Error('Temporary catalog row could not be read back.');
    }
    Logger.log('Catalog INDEX row add/read OK at row ' + tempRow);

    indexSheet.deleteRow(tempRow);
    tempRow = null;
    SpreadsheetApp.flush();
    Logger.log('Catalog INDEX row delete OK');

    spreadsheet.deleteSheet(tempSheet);
    tempSheet = null;
    SpreadsheetApp.flush();
    Logger.log('Temporary sheet delete OK');

    Logger.log('Catalog spreadsheet ID: ' + spreadsheet.getId());
  } catch (err) {
    Logger.log('Catalog spreadsheet permission test FAILED: ' + err.message);

    try {
      if (tempRow && indexSheet) {
        indexSheet.deleteRow(tempRow);
        SpreadsheetApp.flush();
        Logger.log('Temporary catalog row cleaned up.');
      }
      if (tempSheet) {
        const parent = tempSheet.getParent();
        parent.deleteSheet(tempSheet);
        SpreadsheetApp.flush();
        Logger.log('Temporary catalog sheet cleaned up.');
      }
    } catch (cleanupErr) {
      Logger.log('Catalog permission test cleanup warning: ' + cleanupErr.message);
    }
  }

  Logger.log('--- Catalog Spreadsheet Permission Test Finished ---');
}