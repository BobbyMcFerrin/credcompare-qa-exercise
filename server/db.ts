import initSqlJs, { type Database, type SqlValue } from 'sql.js';

export type Params = SqlValue[];
export type Row = Record<string, SqlValue>;

const SCHEMA = `
CREATE TABLE locations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE staff (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  location_id INTEGER NOT NULL REFERENCES locations(id)
);

CREATE TABLE lenders (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  tier INTEGER NOT NULL,
  type TEXT NOT NULL,
  min_credit_score INTEGER NOT NULL,
  min_income REAL NOT NULL,
  min_amount REAL NOT NULL,
  max_amount REAL NOT NULL,
  base_apr REAL NOT NULL,
  terms TEXT NOT NULL
);

CREATE TABLE applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  staff_id INTEGER NOT NULL REFERENCES staff(id),
  location_id INTEGER NOT NULL REFERENCES locations(id),
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  phone_verified INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT,
  accepted_at TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  guardian_name TEXT,
  date_of_birth TEXT,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  ssn TEXT,
  annual_income REAL,
  street TEXT,
  city TEXT,
  state TEXT,
  zip TEXT,
  housing_status TEXT,
  amount REAL NOT NULL,
  requested_term INTEGER,
  credit_score INTEGER,
  funded_amount REAL
);

CREATE TABLE decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id),
  step INTEGER NOT NULL,
  lender_id INTEGER NOT NULL REFERENCES lenders(id),
  tier INTEGER NOT NULL,
  approved INTEGER NOT NULL,
  reasons TEXT NOT NULL
);

CREATE TABLE offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id),
  lender_id INTEGER NOT NULL REFERENCES lenders(id),
  tier INTEGER NOT NULL,
  apr REAL NOT NULL,
  term_months INTEGER NOT NULL,
  amount REAL NOT NULL,
  monthly_payment REAL NOT NULL,
  total_repayment REAL NOT NULL,
  swap INTEGER NOT NULL DEFAULT 0,
  accepted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE refunds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id),
  amount REAL NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_applications_created ON applications(created_at);
CREATE INDEX idx_decisions_app ON decisions(application_id);
CREATE INDEX idx_offers_app ON offers(application_id);
CREATE INDEX idx_refunds_app ON refunds(application_id);
`;

/** Thin wrapper around an in-memory sql.js (SQLite) database. */
export class Db {
  constructor(private readonly sql: Database) {}

  all<T = Row>(query: string, params: Params = []): T[] {
    const stmt = this.sql.prepare(query);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      return rows;
    } finally {
      stmt.free();
    }
  }

  get<T = Row>(query: string, params: Params = []): T | undefined {
    return this.all<T>(query, params)[0];
  }

  /** Runs a write statement and returns the last inserted row id. */
  run(query: string, params: Params = []): number {
    this.sql.run(query, params);
    const row = this.get<{ id: number }>('SELECT last_insert_rowid() AS id');
    return Number(row?.id ?? 0);
  }

  transaction<T>(fn: () => T): T {
    this.sql.run('BEGIN');
    try {
      const result = fn();
      this.sql.run('COMMIT');
      return result;
    } catch (err) {
      this.sql.run('ROLLBACK');
      throw err;
    }
  }

  close(): void {
    this.sql.close();
  }
}

let SQL: Awaited<ReturnType<typeof initSqlJs>> | undefined;

export async function createDb(): Promise<Db> {
  SQL ??= await initSqlJs();
  const sql = new SQL.Database();
  sql.run('PRAGMA foreign_keys = ON');
  sql.exec(SCHEMA);
  return new Db(sql);
}
