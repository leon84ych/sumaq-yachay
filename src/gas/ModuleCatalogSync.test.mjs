import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

const source = ['Config.js', 'ModuleCatalogSync.js', 'Triggers.js']
  .map(file => readFileSync(new URL(`./${file}`, import.meta.url), 'utf8'))
  .join('\n');

function setup(headers, rows, books = {}) {
  const data = [headers, ...rows].map(row => [...row]);
  const opened = [];
  const errors = [];
  let flushes = 0;
  const sheet = {
    getLastRow: () => data.length,
    getLastColumn: () => headers.length,
    getRange: (row, column, height, width) => ({
      getValues: () => data.slice(row - 1, row - 1 + height)
        .map(values => values.slice(column - 1, column - 1 + width)),
      setValues: values => values.forEach((value, index) => {
        data[row - 1 + index][column - 1] = value[0];
      }),
    }),
  };
  const context = {
    ModuleCatalog: { _getOrCreateCatalogSpreadsheet: () => ({
      getSheetByName: () => sheet,
      getSheets: () => [sheet],
    }) },
    SpreadsheetApp: {
      openById: id => {
        opened.push(id);
        if (!(id in books)) throw new Error('inaccessible');
        return { getSheets: () => books[id].map(lastRow => ({ getLastRow: () => lastRow })) };
      },
      flush: () => { flushes++; },
    },
    console: { error: message => errors.push(message) },
  };
  const api = runInNewContext(`${source}\n({ countRows, ModuleCatalogSync })`, context);
  return { api, data, opened, errors, flushes: () => flushes };
}

test('countRows resolves reordered headers and updates only the count column', () => {
  const { api, data, opened, errors, flushes } = setup(
    ['name', ' count ', 'syncStatus', 'sheetId', 'updatedAt'],
    [
      ['Book A', 99, 'synced', ' book-a ', 'old'],
      ['Empty', 88, 'pending', '', 'old'],
      ['Broken', 77, 'synced', 'missing', 'old'],
    ],
    { 'book-a': [4, 1, 3] },
  );

  api.countRows();

  assert.deepEqual(data.slice(1), [
    ['Book A', 5, 'synced', ' book-a ', 'old'],
    ['Empty', 0, 'pending', '', 'old'],
    ['Broken', 'Error (Verificar ID/Permisos)', 'synced', 'missing', 'old'],
  ]);
  assert.deepEqual(opened, ['book-a', 'missing']);
  assert.equal(errors.length, 1);
  assert.equal(flushes(), 1);
});

for (const headers of [
  ['sheetId', 'other'],
  ['count', 'other'],
  ['sheetId', 'sheetId', 'count'],
  ['sheetId', 'count', 'count'],
]) {
  test(`rejects missing or duplicate required headers: ${headers.join(', ')}`, () => {
    const { api, data, opened, flushes } = setup(headers, [headers.map(() => 'original')]);
    assert.throws(() => api.countRows(), /Expected exactly one/);
    assert.deepEqual(data[1], headers.map(() => 'original'));
    assert.deepEqual(opened, []);
    assert.equal(flushes(), 0);
  });
}

test('an empty catalog remains a no-op', () => {
  const { api, flushes } = setup(['sheetId', 'count'], []);
  assert.equal(api.ModuleCatalogSync.syncAllExternalBooksCount(), 'El catálogo maestro está vacío.');
  assert.equal(flushes(), 0);
});

test('cloning still writes timestamp and sync status to the default columns', () => {
  const config = readFileSync(new URL('./Config.js', import.meta.url), 'utf8');
  const catalog = readFileSync(new URL('./ModuleCatalog.js', import.meta.url), 'utf8');
  const sourceId = 'source-spreadsheet-id-12345';
  const headers = [
    'sheetId', 'id', 'isbn', 'subject', 'topic', 'name', 'author', 'language',
    'description', 'source', 'active', 'page', 'pages', 'updatedAt', 'count', 'syncStatus',
  ];
  const sourceRow = [sourceId, 'book-1', ...Array(14).fill('')];
  const writes = {};
  let appended;
  const sourceSheet = { getDataRange: () => ({ getValues: () => [headers, sourceRow] }) };
  const clonedSheet = { getRange: (row, column) => ({
    setValue: value => { writes[column] = value; },
  }) };
  const masterSheet = {
    getDataRange: () => ({ getValues: () => [headers] }),
    appendRow: row => { appended = Array.from(row); },
    getLastRow: () => 2,
  };
  const api = runInNewContext(`${config}\n${catalog}\nModuleCatalog`, {
    SpreadsheetApp: {
      openById: id => ({
        getSheetByName: () => id === sourceId ? sourceSheet : clonedSheet,
      }),
      flush() {},
    },
    DriveApp: { getFileById: () => ({
      getName: () => 'Book',
      makeCopy: () => ({ getId: () => 'clone-id' }),
    }) },
    Utilities: { sleep() {} },
  });
  api._getOrCreateFolderPath = () => ({});
  api._getOrCreateCatalogSpreadsheet = () => ({
    getSheetByName: () => masterSheet,
    getSheets: () => [masterSheet],
  });

  api.cloneCatalogItem({ SheetId: sourceId });

  assert.equal(writes[1], 'clone-id');
  assert.equal(writes[14], appended[13]);
  assert.match(writes[14], /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(writes[16], 'synced');
  assert.equal(appended[15], 'synced');
});

test('appends new book fields without shifting existing catalog data', () => {
  const config = readFileSync(new URL('./Config.js', import.meta.url), 'utf8');
  const catalog = readFileSync(new URL('./ModuleCatalog.js', import.meta.url), 'utf8');
  const headers = [
    'sheetId', 'id', 'isbn', 'subject', 'topic', 'name', 'author', 'language',
    'description', 'source', 'active', 'page', 'pages', 'updatedAt', 'count', 'syncStatus',
  ];
  const originalRow = ['sheet-1', 'book-1', '123', 'Subject', 'Topic', 'Book', 'Author', 'English',
    'Description', 'PDF', true, 1, 10, 'old', 4, 'pending'];
  const data = [headers, originalRow];
  const sheet = {
    getLastColumn: () => data[0].length,
    getMaxColumns: () => 26,
    getRange: (row, column, height, width) => ({
      getValues: () => data.slice(row - 1, row - 1 + height)
        .map(values => values.slice(column - 1, column - 1 + width)),
      setValues: values => values.forEach((valuesRow, offset) => {
        data[row - 1 + offset].splice(column - 1, valuesRow.length, ...valuesRow);
      }),
    }),
  };
  const api = runInNewContext(`${config}\n${catalog}\nModuleCatalog`, { SpreadsheetApp: {} });

  api._ensureHeaders(sheet, [...headers, 'language2', 'year', 'country', 'thema']);

  assert.equal(data[0][15], 'syncStatus');
  assert.equal(data[0][16], 'language2');
  assert.equal(data[0][17], 'year');
  assert.equal(data[0][18], 'country');
  assert.equal(data[0][19], 'thema');
  assert.deepEqual(data[1], originalRow);

  const mapped = api._mapBookObjectToSheetRow(sheet, {
    id: 'book-1',
    language: 'English',
    language2: 'Spanish',
    year: 1922,
    country: 'IRL',
    thema: '{"v":"1.7","m":"FBA"}',
  }, 'book-1', '');
  assert.equal(mapped.fullRowValues[16], 'Spanish');
  assert.equal(mapped.fullRowValues[17], 1922);
  assert.equal(mapped.fullRowValues[18], 'IRL');
  assert.equal(mapped.fullRowValues[19], '{"v":"1.7","m":"FBA"}');
});

test('deletes only the requested domain and reports its record count', () => {
  const config = readFileSync(new URL('./Config.js', import.meta.url), 'utf8');
  const bookModule = readFileSync(new URL('./ModuleBook.js', import.meta.url), 'utf8');
  let deleted;
  const domainSheet = { getLastRow: () => 6 };
  const spreadsheet = {
    getSheetByName: name => name === 'CONCEPTS' ? domainSheet : null,
    deleteSheet: sheet => { deleted = sheet; },
  };
  const masterSheet = {
    getRange: () => ({ getValue: () => 'book-sheet-id' }),
  };
  const api = runInNewContext(
    `${config}
      const ModuleCatalog = { _getOrCreateCatalogSpreadsheet: () => masterSpreadsheet };
      const ModuleCatalogSync = {
        syncAllExternalBooksCount() {}
      };
      ${bookModule}
      ModuleBook`,
    {
      SpreadsheetApp: {
        openById: () => spreadsheet,
        flush() {},
      },
      masterSpreadsheet: { getSheetByName: () => masterSheet },
    },
  );

  const result = api.deleteDomain({ row: 2, domain: 'CONCEPTS' });
  assert.equal(deleted, domainSheet);
  assert.equal(result.deletedRecordCount, 5);
  assert.equal(result.status, 'success');
  assert.throws(() => api.deleteDomain({ row: 2, domain: 'ID' }), /protected/);
});
