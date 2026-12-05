import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

function setup(initialHeaders, initialRow) {
  const headers = [...initialHeaders];
  const rows = [[...initialRow]];
  let maxColumns = headers.length;
  let locks = 0;
  const sheet = {
    getLastColumn: () => headers.length,
    getMaxColumns: () => maxColumns,
    insertColumnsAfter: (_, count) => { maxColumns += count; },
    getLastRow: () => rows.length + 1,
    appendRow: (values) => rows.push(Array.from(values)),
    getDataRange: () => ({ getValues: () => [headers, ...rows] }),
    getRange: (row, column) => ({
      getValues: () => [[...headers]],
      setValues: (values) => {
        if (row === 1) headers.splice(column - 1, values[0].length, ...values[0]);
        else rows[row - 2] = Array.from(values[0]);
      },
      setFontWeight: () => {},
    }),
  };
  const source = readFileSync(new URL('./ModuleBookRow.js', import.meta.url), 'utf8');
  const api = runInNewContext(`${source}\nModuleRow`, {
    SpreadsheetApp: { flush() {} },
    LockService: { getScriptLock: () => ({
      waitLock: () => { locks++; },
      releaseLock: () => { locks--; },
    }) },
  });
  api._resolveTargetSheetContext = (payload) => ({
    userEmail: 'reader',
    bookRowIndex: 2,
    sheetName: 'CONCEPTS',
    rowData: payload.rowData,
    targetSheet: sheet,
    headers: api._ensureBookContextHeaders(sheet, 'CONCEPTS', payload.rowData.page !== undefined),
    primaryKey: 'id',
  });
  return { api, headers, rows, locks: () => locks };
}

test('create appends missing context columns without moving existing data', () => {
  const { api, headers, rows, locks } = setup(['id', 'title', 'feed'], ['old', 'Existing', 7]);
  api.createRow({ rowData: { id: 'new', title: 'New', book: 'Book', author: 'Author' } });
  assert.deepEqual(headers, ['id', 'title', 'feed', 'book', 'author']);
  assert.deepEqual(rows[0], ['old', 'Existing', 7]);
  assert.deepEqual(rows[1], ['new', 'New', '', 'Book', 'Author']);
  assert.equal(locks(), 0);
});

test('update reuses existing context columns and preserves unrelated cells', () => {
  const { api, headers, rows } = setup(['id', 'Book', 'title', 'feed'], ['old', 'Previous', 'Existing', 7]);
  api.updateRow({ rowData: { id: 'old', title: 'Edited', book: 'Current', author: 'Author' } });
  api.updateRow({ rowData: { id: 'old', title: 'Again', book: 'Current', author: 'Author' } });
  assert.deepEqual(headers, ['id', 'Book', 'title', 'feed', 'author']);
  assert.deepEqual(rows[0], ['old', 'Current', 'Again', 7, 'Author']);
});

test('update preserves an omitted legacy glossary source column', () => {
  const { api, headers, rows } = setup(
    ['id', 'source', 'page', 'book', 'author'],
    ['old', 'Legacy source', '4', 'Book', 'Author'],
  );
  api.updateRow({ rowData: { id: 'old', page: '5', book: 'Book', author: 'Author' } });
  assert.deepEqual(headers, ['id', 'source', 'page', 'book', 'author']);
  assert.deepEqual(rows[0], ['old', 'Legacy source', '5', 'Book', 'Author']);
});

test('adds antonyms to an existing glossary sheet and permits clearing it', () => {
  const { api, headers, rows } = setup(['id', 'term'], ['old', 'Existing']);
  api.updateRow({ rowData: { id: 'old', antonyms: 'opposite' } });
  assert.equal(headers.indexOf('antonyms') >= 0, true);
  assert.equal(rows[0][headers.indexOf('antonyms')], 'opposite');
  api.updateRow({ rowData: { id: 'old', antonyms: '' } });
  assert.equal(rows[0][headers.indexOf('antonyms')], '');
  assert.equal(rows[0][1], 'Existing');
});

test('adds a missing page column on create and reuses it on update', () => {
  const { api, headers, rows } = setup(['id', 'title', 'book', 'author'], ['old', 'Existing', 'Book', 'Author']);
  api.createRow({ rowData: { id: 'new', title: 'New', page: '12-14' } });
  api.updateRow({ rowData: { id: 'new', page: '20' } });
  assert.deepEqual(headers, ['id', 'title', 'book', 'author', 'page']);
  assert.equal(rows[1][4], '20');
  assert.equal(rows[0][1], 'Existing');
});

test('writes to an existing case-insensitive page header', () => {
  const { api, headers, rows } = setup(['id', 'Page', 'book', 'author'], ['old', '1', 'Book', 'Author']);
  api.updateRow({ rowData: { id: 'old', page: '2-3' } });
  assert.deepEqual(headers, ['id', 'Page', 'book', 'author']);
  assert.equal(rows[0][1], '2-3');
});
