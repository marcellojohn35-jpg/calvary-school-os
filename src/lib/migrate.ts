import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { databasePath, one, openDatabase, run, transaction } from "./db.ts";

export function prepareDatabase() {
  const path = databasePath();
  if (path !== ":memory:") mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 });
  return openDatabase(path);
}

export function migrate(db: DatabaseSync, directory = resolve("migrations")) {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY) STRICT");
  for (const file of readdirSync(directory).filter(name => /^\d+_.*\.sql$/.test(name)).sort()) {
    transaction(db, () => {
      if (one(db, "SELECT name FROM schema_migrations WHERE name=?", file)) return;
      db.exec(readFileSync(resolve(directory, file), "utf8"));
      run(db, "INSERT INTO schema_migrations VALUES (?)", file);
    });
  }
}
