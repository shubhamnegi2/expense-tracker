import * as SQLite from 'expo-sqlite';

const db = SQLite.openDatabaseSync('kharcha.db');

export const TABLES = { expense: 'expenses', income: 'incomes' };
const TRASH_DAYS = 7;
const ENTRY_COLS = `
  id TEXT PRIMARY KEY NOT NULL,
  item TEXT NOT NULL,
  amount REAL NOT NULL,
  categoryId TEXT NOT NULL,
  note TEXT,
  date INTEGER NOT NULL,
  addedAt INTEGER NOT NULL`;

export function initDb(expenseCategories, incomeSources, { extraCategories = [], seedVersion = 1 } = {}) {
  db.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS expenses (${ENTRY_COLS});
    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
    CREATE TABLE IF NOT EXISTS incomes (${ENTRY_COLS});
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      emoji TEXT,
      color TEXT,
      aliases TEXT,
      budget REAL DEFAULT 0,
      sort INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT);
    CREATE TABLE IF NOT EXISTS trash (${ENTRY_COLS}, kind TEXT NOT NULL, deletedAt INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY NOT NULL,
      person TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      date INTEGER NOT NULL,
      dueDate INTEGER,
      note TEXT,
      addedAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY NOT NULL,
      loanId TEXT NOT NULL,
      amount REAL NOT NULL,
      date INTEGER NOT NULL,
      note TEXT
    );
  `);

  const catCols = db.getAllSync('PRAGMA table_info(categories)').map((c) => c.name);
  if (!catCols.includes('kind')) db.execSync("ALTER TABLE categories ADD COLUMN kind TEXT NOT NULL DEFAULT 'expense'");

  const count = (kind) => db.getFirstSync('SELECT COUNT(*) AS n FROM categories WHERE kind = ?', [kind]).n;
  const fresh = !count('expense');
  if (fresh) db.withTransactionSync(() => expenseCategories.forEach(saveCategory));
  if (!count('income')) db.withTransactionSync(() => incomeSources.forEach(saveCategory));

  // Older installs get newly added default categories once; user-deleted ones never come back after that.
  const seeded = Number(db.getFirstSync("SELECT value FROM kv WHERE key = 'catSeedVersion'")?.value) || 1;
  if (seeded < seedVersion) {
    if (!fresh) {
      db.withTransactionSync(() => {
        extraCategories.forEach((c) => db.runSync(
          'INSERT OR IGNORE INTO categories (id, name, emoji, color, aliases, budget, sort, kind) VALUES (?, ?, ?, ?, ?, 0, ?, ?)',
          [c.id, c.name, c.emoji, c.color, c.aliases || '', c.sort, c.kind],
        ));
        db.runSync("UPDATE categories SET sort = 999 WHERE id = 'other'");
      });
    }
    setKv('catSeedVersion', seedVersion);
  }

  db.runSync('DELETE FROM trash WHERE deletedAt < ?', [Date.now() - TRASH_DAYS * 86400000]);

  const kv = {};
  db.getAllSync('SELECT key, value FROM kv').forEach((r) => { kv[r.key] = r.value; });

  return {
    expenses: db.getAllSync('SELECT * FROM expenses ORDER BY date DESC'),
    incomes: db.getAllSync('SELECT * FROM incomes ORDER BY date DESC'),
    categories: db.getAllSync('SELECT * FROM categories ORDER BY sort ASC'),
    trash: db.getAllSync('SELECT * FROM trash ORDER BY deletedAt DESC'),
    loans: db.getAllSync('SELECT * FROM loans ORDER BY date DESC'),
    payments: db.getAllSync('SELECT * FROM payments ORDER BY date ASC'),
    kv,
  };
}

const ENTRY_INSERT = (table) => `INSERT OR REPLACE INTO ${table} (id, item, amount, categoryId, note, date, addedAt) VALUES (?, ?, ?, ?, ?, ?, ?)`;
const entryParams = (e) => [e.id, e.item, e.amount, e.categoryId, e.note || '', e.date, e.addedAt];

export function saveEntry(kind, e) {
  db.runSync(ENTRY_INSERT(TABLES[kind]), entryParams(e));
}

export function saveEntries(kind, list) {
  db.withTransactionSync(() => list.forEach((e) => saveEntry(kind, e)));
}

export function deleteEntry(kind, id) {
  db.runSync(`DELETE FROM ${TABLES[kind]} WHERE id = ?`, [id]);
}

export function moveToTrash(kind, list, deletedAt) {
  db.withTransactionSync(() => list.forEach((e) => {
    db.runSync(
      'INSERT OR REPLACE INTO trash (id, item, amount, categoryId, note, date, addedAt, kind, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [...entryParams(e), kind, deletedAt],
    );
    deleteEntry(kind, e.id);
  }));
}

export function restoreFromTrash(list) {
  db.withTransactionSync(() => list.forEach((t) => {
    saveEntry(t.kind, t);
    db.runSync('DELETE FROM trash WHERE id = ?', [t.id]);
  }));
}

export function deleteTrash(ids) {
  db.withTransactionSync(() => ids.forEach((id) => db.runSync('DELETE FROM trash WHERE id = ?', [id])));
}

export function saveCategory(c) {
  db.runSync(
    'INSERT OR REPLACE INTO categories (id, name, emoji, color, aliases, budget, sort, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [c.id, c.name, c.emoji, c.color, c.aliases || '', c.budget || 0, c.sort || 0, c.kind || 'expense'],
  );
}

export function reassignCategory(kind, ids, categoryId) {
  db.withTransactionSync(() => ids.forEach((id) => db.runSync(`UPDATE ${TABLES[kind]} SET categoryId = ? WHERE id = ?`, [categoryId, id])));
}

export function saveLoan(l) {
  db.runSync(
    'INSERT OR REPLACE INTO loans (id, person, type, amount, date, dueDate, note, addedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [l.id, l.person, l.type, l.amount, l.date, l.dueDate || null, l.note || '', l.addedAt],
  );
}

export function deleteLoan(id) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM payments WHERE loanId = ?', [id]);
    db.runSync('DELETE FROM loans WHERE id = ?', [id]);
  });
}

export function savePayment(p) {
  db.runSync('INSERT OR REPLACE INTO payments (id, loanId, amount, date, note) VALUES (?, ?, ?, ?, ?)', [p.id, p.loanId, p.amount, p.date, p.note || '']);
}

export function deletePayment(id) {
  db.runSync('DELETE FROM payments WHERE id = ?', [id]);
}

export function importLoans(loans, payments) {
  db.withTransactionSync(() => {
    loans.forEach(saveLoan);
    payments.forEach(savePayment);
  });
}

export function setKv(key, value) {
  db.runSync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [key, String(value)]);
}
