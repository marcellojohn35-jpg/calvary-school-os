import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { all, one, run, transaction } from "./db.ts";
import { assertRole, audit, type Actor } from "./auth.ts";
import { documentSchema, parse, reject, type DocumentInput } from "./validation.ts";


export function saveDocument(db: DatabaseSync, actor: Actor, raw: unknown) {
  assertRole(db, actor, "teacher");
  const doc = parse(documentSchema, raw);
  const id = randomUUID();
  transaction(db, () => {
    run(db, "INSERT INTO teaching_documents VALUES (?,?,?,?,?,?,?)", id, actor.schoolId, actor.id, doc.title, doc.kind, doc.content, Date.now());
    audit(db, actor, "document.create", id);
  });
  return id;
}

export function listDocuments(db: DatabaseSync, actor: Actor) {
  assertRole(db, actor, "teacher");
  return all<Pick<DocumentInput, "title" | "kind"> & { id: string; createdAt: number }>(db,
    `SELECT id,title,kind,created_at AS createdAt FROM teaching_documents
      WHERE school_id=? AND teacher_id=? ORDER BY created_at DESC`, actor.schoolId, actor.id);
}

export function readDocument(db: DatabaseSync, actor: Actor, id: string) {
  assertRole(db, actor, "teacher");
  const doc = one<DocumentInput>(db, "SELECT title,kind,content FROM teaching_documents WHERE school_id=? AND teacher_id=? AND id=?",
    actor.schoolId, actor.id, id);
  if (!doc) reject("Dokumen tidak ditemukan.", 404);
  return doc;
}
