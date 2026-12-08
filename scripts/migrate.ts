import { migrate, prepareDatabase } from "../src/lib/migrate.ts";
const db = prepareDatabase();
migrate(db);
db.close();
console.log("Migrasi selesai.");
