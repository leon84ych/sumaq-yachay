/**
 * @OnlyCurrentDoc false
 */

// Handles ALL write operations (Create, Update, Delete)
function doPost(e) {
  try {
    if (!e.postData || !e.postData.contents) {
      return responseHelper('error', 'No payload found.');
    }
    const payload = JSON.parse(e.postData.contents);
    const idToken = payload.idToken;

    if (!idToken) {
      return responseHelper('error', 'Authentication error: Missing idToken parameter.');
    }
    //pass email and role to all operations 
    const identity = ModuleSecurity.verifyGoogleToken(idToken);
    payload.email = identity.email;
    payload.role = identity.role;
    //verify user access to specific operation 
    ModuleSecurity.checkUserPermission(payload.action, payload.role);

    // Delegate to Router
    const result = Router.routePost(payload);
    return responseHelper('success', 'Operation completed.', identity.email, identity.role, result);
  } catch (err) {
    return errorResponseHelper(err);
  }
}

// Handles ALL read operations (Get sheet names, Fetch catalog, etc.)
function doGet(e) {
  try {
    if (!e || !e.parameter) {
      return responseHelper('error', 'No query parameters provided.');
    }

    const idToken = e.parameter.idToken;
    if (!idToken) {
      return responseHelper('error', 'Authentication error: Missing idToken parameter.');
    }

    //pass email and role to all operations 
    const identity = ModuleSecurity.verifyGoogleToken(idToken);
    //verify user access to specific operation 
    ModuleSecurity.checkUserPermission(e.parameter.action, identity.role);

    // Delegate to Router
    const result = Router.routeGet(e.parameter);
    return responseHelper('success', 'Data retrieved.', identity.email, identity.role, result);
  } catch (err) {
    return errorResponseHelper(err);
  }
}

function doOptions(e) {
  return ContentService.createTextOutput("")
    .setMimeType(ContentService.MimeType.TEXT);
}

// Shared structural response builder
function responseHelper(status, message, email, role, data = null) {
  const output = { status: status, message: message, email: email, role: role };
  if (data) output.data = data;
  return ContentService.createTextOutput(JSON.stringify(output))
    .setMimeType(ContentService.MimeType.JSON);
}

function errorResponseHelper(error){
      return ContentService.createTextOutput(JSON.stringify({
      "status": "error",
      "message": error.message,
      "line": error.stack,
    })).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Standalone runner to authorize UrlFetchApp and full DriveApp permissions
 */
function testPermissions() {
  Logger.log('--- Starting Permission Check ---');

  // 0. Effective user / script owner context
  try {
    const effectiveEmail = Session.getEffectiveUser().getEmail();
    Logger.log('Effective user email: ' + (effectiveEmail || '(empty - check manifest/deployment)'));
  } catch (err) {
    Logger.log('Session check failed: ' + err.message);
  }

  // 1. UrlFetchApp (tokeninfo / external HTTPS requests)
  try {
    const testUrl = 'https://oauth2.googleapis.com/tokeninfo';
    const fetchRes = UrlFetchApp.fetch(testUrl, { muteHttpExceptions: true });
    Logger.log('UrlFetchApp OK (status ' + fetchRes.getResponseCode() + ')');
  } catch (err) {
    Logger.log('UrlFetchApp FAILED: ' + err.message);
  }

  // 2. DriveApp (root folder, folder iteration, and folder creation/cleanup)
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

  // 3. SpreadsheetApp (create, read/write, and move/trash via DriveApp)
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
    // Clean up temporary test artifacts so Drive stays tidy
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
