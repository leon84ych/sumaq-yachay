//Identify the EffectiveUser, the user that deployed the script, used to grant ADMIN without configuration.  
const SCRIPT_OWNER_EMAIL = (Session.getEffectiveUser().getEmail() || '').toLowerCase();

// List allowed email addresses authorized to call this API
const USER_ROLES = new Map([
  ["nojoda@gmail.com", "admin"]
]);

const DOMAINS = new Map([
  ["@some.edu.co", "user"]
]);