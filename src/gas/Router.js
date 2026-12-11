const Router = {
  // Directs incoming POST requests by payload.action
  routePost: function (payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Routing error: Empty or invalid POST body payload.');
    }

    const action = payload.action;

    const postActions = {
      [ACTIONS.CREATE_BOOK]: () => {
        Router._validateMutationPayload(payload);
        return ModuleCatalog.createBook(payload);
      },
      [ACTIONS.UPDATE_BOOK]: () => {
        Router._validateMutationPayload(payload);
        return ModuleCatalog.updateBook(payload);
      },
      [ACTIONS.DELETE_BOOK]: () => {
        return ModuleCatalog.deleteCatalogItem(payload);
      },
      [ACTIONS.CLONE_CATALOG]: () => {
        return ModuleCatalog.cloneCatalog(payload);
      },
      [ACTIONS.CLONE_BOOK]: () => {
        return ModuleCatalog.cloneCatalogItem(payload);
      },
      [ACTIONS.CREATE_DOMAIN]: () => {
        return ModuleBook.createDomain(payload);
      },
      [ACTIONS.DELETE_DOMAIN]: () => {
        return ModuleBook.deleteDomain(payload);
      },
      [ACTIONS.CREATE_ROW]: () => {
        return ModuleRow.createRow(payload);
      },
      [ACTIONS.UPDATE_ROW]: () => {
        return ModuleRow.updateRow(payload);
      },
      [ACTIONS.DELETE_ROW]: () => {
        return ModuleRow.deleteRow(payload);
      }
    }

    if (!postActions[action]) {
      throw new Error(`Unsupported POST action: ${action}`);
    }

    return postActions[action]();
  },

  // Directs incoming GET requests by query parameters
  routeGet: function (params) {
    if (!params || typeof params !== 'object') {
      throw new Error('Routing error: No query parameters provided.');
    }

    const action = params.action || 'GET_CATALOG';

    const getActions = {
      [ACTIONS.GET_CATALOG]: () => ModuleCatalog.getCatalog(params),
      [ACTIONS.GET_BOOK]: () => ModuleCatalog.getCatalogItem(params),
      [ACTIONS.GET_BOOK_INFO]: () => ModuleBook.getBookInfo(params),
      [ACTIONS.GET_SHEETS_NAMES]: () => ModuleBook.getSheetsNames(params),
      [ACTIONS.GET_PAGINATED_ROWS]: () => ModuleBook.getPaginatedRows(params),
      [ACTIONS.GET_HEALTH]: () => ({ status: "Operational" })
    };

    if (!getActions[action]) {
      throw new Error(`Unsupported GET action: ${action}`);
    }

    return getActions[action]();
  },

  // Helper validation for catalog mutations
  _validateMutationPayload: function (payload) {
    const hasValidRowValues = Array.isArray(payload.rowValues) && payload.rowValues.length > 0;
    const hasValidRows = Array.isArray(payload.rows) && payload.rows.length > 0;

    if (!payload.id || (!hasValidRowValues && !hasValidRows)) {
      throw new Error(
        `Routing error: Action "${payload.action}" requires valid "id" and a non-empty "rows" or "rowValues" array.`
      );
    }
  }
};