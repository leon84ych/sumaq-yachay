
// Master configuration
const MASTER_CATALOG = {
  NAME: 'sumaq-yachay-catalog',
  ID: null,  //This allow use of shared catalog among different GAS deployments. 
  INDEX: 'INDEX',
  HEADERS: [
    'sheetId', 'id', 'isbn', 'thema', 'name',
    'author', 'language', 'language2', 'year', 'country',
    'description', 'source', 'active',
    'page', 'pages', 'updatedAt', 'count', 'syncStatus'
  ],
  COLUMN_ID: 'sheetId',
  COLUMN_TIMESTAMP: 'updatedAt',
  COLUMN_TOTAL_COUNT: 'count',
  COLUMN_SYNCED: 'syncStatus',
  START_ROW: 2
};

const DEFAULT_SHEETS_FOLDER = 'sumaq-yachay/sheets'
const DEFAULT_BOOKS_FOLDER = 'books'

const CATALOG_ITEM = {
  METADATA: 'ID' //Stores the source metadata, the same as the saved in MASTER_CATALOG
}

const ACTIONS = {
  CLONE_CATALOG: 'CLONE_CATALOG',
  CLONE_BOOK: 'CLONE_BOOK',
  DELETE_BOOK: 'DELETE_BOOK',
  GET_CATALOG: 'GET_CATALOG',
  GET_BOOK: 'GET_BOOK',
  GET_BOOK_INFO: 'GET_BOOK_INFO',
  GET_SHEETS_NAMES: 'GET_SHEETS_NAMES',
  GET_PAGINATED_ROWS: 'GET_PAGINATED_ROWS',
  GET_HEALTH: 'GET_HEALTH',
  CREATE_BOOK: 'CREATE_BOOK',
  UPDATE_BOOK: 'UPDATE_BOOK',
  CREATE_DOMAIN: 'CREATE_DOMAIN',
  DELETE_DOMAIN: 'DELETE_DOMAIN',
  CREATE_ROW: 'CREATE_ROW',
  UPDATE_ROW: 'UPDATE_ROW',
  DELETE_ROW: 'DELETE_ROW'
}


//Define the allowed roles to perform an specific operation
const OPERATION_ROLE_MAP = new Map([
  [ACTIONS.CLONE_CATALOG, ["admin"]],
  [ACTIONS.CLONE_BOOK, ["admin"]],
  [ACTIONS.DELETE_BOOK, ["admin"]],
  [ACTIONS.GET_CATALOG, ["user", "admin", "guest"]],
  [ACTIONS.GET_BOOK, ["user", "admin", "guest"]],
  [ACTIONS.GET_BOOK_INFO, ["user", "admin", "guest"]],
  [ACTIONS.GET_SHEETS_NAMES, ["user", "admin", "guest"]],
  [ACTIONS.GET_PAGINATED_ROWS, ["user", "admin", "guest"]],
  [ACTIONS.GET_HEALTH, ["user", "admin", "guest"]],
  [ACTIONS.CREATE_BOOK, ["admin"]],
  [ACTIONS.UPDATE_BOOK, ["admin"]],
  [ACTIONS.CREATE_DOMAIN, ["admin"]],
  [ACTIONS.DELETE_DOMAIN, ["admin"]],
  [ACTIONS.CREATE_ROW, ["admin"]],
  [ACTIONS.UPDATE_ROW, ["admin"]],
  [ACTIONS.DELETE_ROW, ["admin"]]
])