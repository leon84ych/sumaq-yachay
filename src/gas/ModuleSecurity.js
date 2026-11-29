const ModuleSecurity = {



  /**
   * Validates Google ID Token against Google's OAuth2 API.
   * Returns the authenticated user's email address if valid.
   */
  verifyGoogleToken: function (idToken) {

    if (!idToken) {
      throw new Error('Authentication error: Missing idToken parameter.');
    }

    const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });

    if (response.getResponseCode() !== 200) {
      throw new Error('Authentication error: Invalid or expired Google token.');
    }

    const tokenData = JSON.parse(response.getContentText());
    if (!tokenData.email) {
      throw new Error('Authentication error: Token did not contain an email claim.');
    }

    const email = tokenData.email.toLowerCase();
    const role = this.getRoleForEmail(email);

    if (!role) {
      throw new Error(`Unauthorized user: ${email}`);
    }

    return {
      email: email,
      role: role
    }
  },

  getRoleForEmail: function (email) {
    const normalized = (email || '').toLowerCase();
    if (!normalized) {
      return null;
    }

    // Script owner always has admin access without needing an entry in USER_ROLES
    if (SCRIPT_OWNER_EMAIL && normalized === SCRIPT_OWNER_EMAIL) {
      return 'admin';
    }

    if (USER_ROLES instanceof Map) {
      return USER_ROLES.has(normalized) ? USER_ROLES.get(normalized) : null;
    }

    return Object.prototype.hasOwnProperty.call(USER_ROLES, normalized)
      ? USER_ROLES[normalized]
      : null;
  },

  /**
  * Checks if the user role has permissions for the requested action.
  */
  checkUserPermission: function (action, userRole) {
    const allowedRoles = OPERATION_ROLE_MAP.get(action);
    if (!allowedRoles) {
      throw new Error(`Action not recorded on the permissions map: ${action}`);
    }
    if (!allowedRoles.includes(userRole)) {
      throw new Error(`The Role '${userRole}' does not have the required permissions to perform: ${action}.`);
    }
  },

}