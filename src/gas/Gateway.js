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
  // 1. Authorize UrlFetchApp
  const testUrl = 'https://oauth2.googleapis.com/tokeninfo';
  const fetchRes = UrlFetchApp.fetch(testUrl, { muteHttpExceptions: true });
  Logger.log('UrlFetch response: ' + fetchRes.getResponseCode());

  // 2. Authorize full DriveApp scope by touching a folder write operation
  const root = DriveApp.getRootFolder();
  Logger.log('Root folder name: ' + root.getName());

  // This line forces Google Apps Script to request full https://www.googleapis.com/auth/drive permissions
  const dummyFolder = DriveApp.getFolders();
  if (dummyFolder.hasNext()) {
    Logger.log('Drive write permission verified: ' + dummyFolder.next().getName());
  }
}