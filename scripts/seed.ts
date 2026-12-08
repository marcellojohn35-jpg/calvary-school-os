import { seed } from "../src/lib/seed.ts";
import { prepareDatabase } from "../src/lib/migrate.ts";
if (process.env.ALLOW_DEMO_SEED !== "yes") {
  throw new Error("Gunakan ALLOW_DEMO_SEED=yes pada database khusus demo.");
}
const db = prepareDatabase();
seed(db);
db.close();
console.log("Data sekolah dan akun sintetis siap.");
