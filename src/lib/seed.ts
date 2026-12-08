import type { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./auth.ts";
import { run, transaction } from "./db.ts";
import { migrate } from "./migrate.ts";

export const demoPassword = "BelajarBersama2026!";
export const demoClass = "00000000-0000-4000-8000-000000000001";
export const secondClass = "00000000-0000-4000-8000-000000000002";
export const demoAccounts = {
  admin: "admin@demo.example",
  teacher: "guru@demo.example",
  first: "siswa1@demo.example",
  second: "siswa2@demo.example",
  outsider: "siswa3@demo.example",
  otherTeacher: "guru2@demo.example"
};

export function seed(db: DatabaseSync) {
  migrate(db);
  const password = hashPassword(demoPassword);
  transaction(db, () => {
    run(db, "INSERT INTO schools VALUES ('demo','SMP Calvary Demo','calvary-demo') ON CONFLICT DO NOTHING");
    run(db, "INSERT INTO schools VALUES ('other','SMP Nusantara Demo','nusantara-demo') ON CONFLICT DO NOTHING");
    run(db, "INSERT INTO classes (id,school_id,name,grade) VALUES (?,'demo','7A','7') ON CONFLICT DO NOTHING", demoClass);
    run(db, "INSERT INTO classes (id,school_id,name,grade) VALUES (?,'other','7B','7') ON CONFLICT DO NOTHING", secondClass);
    const users = [
      ["admin-demo", demoAccounts.admin, "Dewi Demo", "demo", "admin"],
      ["teacher-demo", demoAccounts.teacher, "Raka Demo", "demo", "teacher"],
      ["student-demo-1", demoAccounts.first, "Nara Demo", "demo", "student"],
      ["student-demo-2", demoAccounts.second, "Bima Demo", "demo", "student"],
      ["student-other", demoAccounts.outsider, "Ayu Demo", "other", "student"],
      ["teacher-other", demoAccounts.otherTeacher, "Tari Demo", "other", "teacher"]
    ];
    for (const [id, email, name, school, role] of users) {
      run(db, "INSERT INTO users VALUES (?,?,?,?) ON CONFLICT DO NOTHING", id, email, name, password);
      run(db, "INSERT INTO school_memberships VALUES (?,?,?,1) ON CONFLICT DO NOTHING", school, id, role);
      if (role === "student") {
        run(db, "INSERT INTO student_profiles VALUES (?,?) ON CONFLICT DO NOTHING", school, id);
        run(db, "INSERT INTO class_memberships VALUES (?,?,?) ON CONFLICT DO NOTHING", school, school === "demo" ? demoClass : secondClass, id);
      }
      if (role === "teacher") {
        run(db, "INSERT INTO teacher_profiles VALUES (?,?,'Ilmu Pengetahuan Alam') ON CONFLICT DO NOTHING", school, id);
      }
    }
  });
}
