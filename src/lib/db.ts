import { DatabaseSync, type SQLInputValue } from "node:sqlite";

export type Bindings = SQLInputValue[];

export function databasePath() {
  return process.env.SCHOOL_DB_PATH || "data/school.sqlite";
}

export function openDatabase(path = databasePath()) {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;");
  return db;
}

let database: DatabaseSync | undefined;

export function getDb() {
  return database ??= openDatabase();
}

export function one<T>(db: DatabaseSync, sql: string, ...args: Bindings) {
  const row = db.prepare(sql).get(...args);
  return row ? { ...row } as T : undefined;
}

export function all<T>(db: DatabaseSync, sql: string, ...args: Bindings) {
  return db.prepare(sql).all(...args).map(row => ({ ...row }) as T);
}

export function run(db: DatabaseSync, sql: string, ...args: Bindings) {
  return db.prepare(sql).run(...args);
}

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const output = work();
    db.exec("COMMIT");
    return output;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
