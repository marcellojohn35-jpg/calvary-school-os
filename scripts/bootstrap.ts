import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createUser } from "../src/lib/auth.ts";
import { run, transaction } from "../src/lib/db.ts";
import { migrate, prepareDatabase } from "../src/lib/migrate.ts";
import { emailSchema, parse, passwordSchema, text } from "../src/lib/validation.ts";

const input = parse(z.object({
  school: text(100), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64),
  name: text(100), email: emailSchema, password: passwordSchema
}), {
  school: process.env.BOOTSTRAP_SCHOOL_NAME, slug: process.env.BOOTSTRAP_SCHOOL_SLUG,
  name: process.env.BOOTSTRAP_ADMIN_NAME, email: process.env.BOOTSTRAP_ADMIN_EMAIL, password: process.env.BOOTSTRAP_ADMIN_PASSWORD
});

const db = prepareDatabase();
try {
  migrate(db);
  transaction(db, () => {
    const schoolId = randomUUID();
    run(db, "INSERT INTO schools VALUES (?,?,?)", schoolId, input.school, input.slug);
    const administrator = createUser(db, input.name, input.email, input.password);
    run(db, "INSERT INTO school_memberships VALUES (?,?,?,1)", schoolId, administrator.id, "admin");
  });
  console.log("Sekolah dan administrator pertama siap.");
} finally {
  db.close();
}
