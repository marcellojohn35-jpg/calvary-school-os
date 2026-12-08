import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { assertRole, audit, digest, selectSchool, token, type Actor, type Identity } from "./auth.ts";
import { all, one, run, transaction } from "./db.ts";
import { reject } from "./validation.ts";

export type SchoolClass = { id: string; name: string; grade: string; archived: number; members?: number };
export type RosterMember = { id: string; name: string; email: string; active: number; classes: string | null };

export function listClasses(db: DatabaseSync, schoolId: string, includeArchived = false) {
  return all<SchoolClass>(db, `SELECT c.id,c.name,c.grade,c.archived,
    (SELECT count(*) FROM class_memberships cm JOIN school_memberships m
      ON m.school_id=cm.school_id AND m.user_id=cm.user_id
      WHERE cm.school_id=c.school_id AND cm.class_id=c.id AND m.active=1 AND m.role='student') AS members
    FROM classes c WHERE c.school_id=? AND (c.archived=0 OR ?=1) ORDER BY c.archived,c.name`,
    schoolId, Number(includeArchived));
}

export function roster(db: DatabaseSync, actor: Actor, role: "teacher" | "student") {
  assertRole(db, actor, "admin");
  return all<RosterMember>(db, `SELECT u.id,u.name,u.email,m.active,
    (SELECT group_concat(c.name, ', ') FROM class_memberships cm JOIN classes c
      ON c.school_id=cm.school_id AND c.id=cm.class_id
      WHERE cm.school_id=m.school_id AND cm.user_id=u.id AND c.archived=0) AS classes
    FROM school_memberships m JOIN users u ON u.id=m.user_id
    WHERE m.school_id=? AND m.role=? ORDER BY u.name,u.id`, actor.schoolId, role);
}

export function saveClass(db: DatabaseSync, actor: Actor, input: { id?: string; name: string; grade: string }) {
  assertRole(db, actor, "admin");
  const { name, grade } = input;
  return transaction(db, () => {
    const id = input.id ?? randomUUID();
    if (one(db, "SELECT 1 FROM classes WHERE school_id=? AND name=? AND id<>?", actor.schoolId, name, id))
      reject("Nama kelas sudah digunakan.", 409);
    if (input.id) {
      if (!run(db, "UPDATE classes SET name=?,grade=? WHERE school_id=? AND id=?", name, grade, actor.schoolId, id).changes)
        reject("Kelas tidak ditemukan.", 404);
    } else {
      run(db, "INSERT INTO classes (id,school_id,name,grade) VALUES (?,?,?,?)", id, actor.schoolId, name, grade);
    }
    audit(db, actor, input.id ? "class.update" : "class.create", id);
    return id;
  });
}

export function archiveClass(db: DatabaseSync, actor: Actor, id: string, archived: boolean) {
  assertRole(db, actor, "admin");
  transaction(db, () => {
    if (archived && one(db, "SELECT 1 FROM quiz_sessions WHERE school_id=? AND class_id=? AND state<>'closed'", actor.schoolId, id))
      reject("Akhiri sesi kuis kelas sebelum mengarsipkannya.", 409);
    if (!run(db, "UPDATE classes SET archived=? WHERE school_id=? AND id=?", Number(archived), actor.schoolId, id).changes)
      reject("Kelas tidak ditemukan.", 404);
    audit(db, actor, archived ? "class.archive" : "class.restore", id);
  });
}

export function setMemberActive(db: DatabaseSync, actor: Actor, userId: string, role: "teacher" | "student", active: boolean) {
  assertRole(db, actor, "admin");
  transaction(db, () => {
    if (!active && role === "teacher" && one(db, "SELECT 1 FROM quiz_sessions WHERE school_id=? AND teacher_id=? AND state<>'closed'", actor.schoolId, userId))
      reject("Akhiri sesi kuis yang masih berjalan sebelum menonaktifkan guru.", 409);
    const changed = run(db, "UPDATE school_memberships SET active=? WHERE school_id=? AND user_id=? AND role=?",
      Number(active), actor.schoolId, userId, role).changes;
    if (!changed) reject("Anggota tidak ditemukan.", 404);
    audit(db, actor, active ? "member.activate" : "member.deactivate", userId);
  });
}

export function setStudentClasses(db: DatabaseSync, actor: Actor, userId: string, classIds: string[]) {
  assertRole(db, actor, "admin");
  transaction(db, () => {
    if (!one(db, "SELECT 1 FROM school_memberships WHERE school_id=? AND user_id=? AND role='student'", actor.schoolId, userId))
      reject("Siswa tidak ditemukan.", 404);
    for (const classId of new Set(classIds)) {
      if (!one(db, "SELECT 1 FROM classes WHERE school_id=? AND id=? AND archived=0", actor.schoolId, classId))
        reject("Kelas tidak ditemukan.", 404);
    }
    run(db, `DELETE FROM class_memberships WHERE school_id=? AND user_id=?
      AND class_id IN (SELECT id FROM classes WHERE school_id=? AND archived=0)`, actor.schoolId, userId, actor.schoolId);
    for (const classId of new Set(classIds)) {
      run(db, "INSERT INTO class_memberships VALUES (?,?,?)", actor.schoolId, classId, userId);
    }
    audit(db, actor, "member.classes", userId);
  });
}

export function updateSchool(db: DatabaseSync, actor: Actor, name: string) {
  assertRole(db, actor, "admin");
  transaction(db, () => {
    run(db, "UPDATE schools SET name=? WHERE id=?", name, actor.schoolId);
    audit(db, actor, "school.update", actor.schoolId);
  });
}

type Invitation = {
  id: string; schoolId: string; email: string; role: "teacher" | "student";
  classId: string | null; expiresAt: number; revokedAt: number | null; consumedAt: number | null;
};

const invitationFields = `id,school_id AS schoolId,email,role,class_id AS classId,
  expires_at AS expiresAt,revoked_at AS revokedAt,consumed_at AS consumedAt`;

export function invitations(db: DatabaseSync, actor: Actor, role: Invitation["role"], now = Date.now()) {
  assertRole(db, actor, "admin");
  return all<Invitation>(db, `SELECT ${invitationFields} FROM invitations
    WHERE school_id=? AND role=? ORDER BY expires_at DESC LIMIT 30`, actor.schoolId, role).map(invite => ({
    ...invite,
    status: invite.revokedAt !== null ? "Dicabut" : invite.consumedAt !== null ? "Diterima" :
      invite.expiresAt <= now ? "Kedaluwarsa" : "Menunggu"
  }));
}

export function issueInvitation(db: DatabaseSync, actor: Actor, input: { email: string; role: Invitation["role"]; classId?: string }, now = Date.now()) {
  assertRole(db, actor, "admin");
  const raw = token();
  const id = randomUUID();
  const expiresAt = now + 24 * 60 * 60 * 1000;
  transaction(db, () => {
    if (input.classId && (input.role !== "student" || !one(db,
      "SELECT 1 FROM classes WHERE school_id=? AND id=? AND archived=0", actor.schoolId, input.classId)))
      reject("Kelas tidak ditemukan.", 404);
    if (one(db, `SELECT 1 FROM school_memberships m JOIN users u ON u.id=m.user_id
      WHERE m.school_id=? AND u.email=?`, actor.schoolId, input.email)) reject("Alamat ini sudah menjadi anggota sekolah.", 409);
    run(db, `UPDATE invitations SET revoked_at=? WHERE school_id=? AND email=?
      AND revoked_at IS NULL AND consumed_at IS NULL AND expires_at>?`, now, actor.schoolId, input.email, now);
    run(db, `INSERT INTO invitations (id,school_id,token_hash,email,role,class_id,created_by,expires_at)
      VALUES (?,?,?,?,?,?,?,?)`, id, actor.schoolId, digest(raw), input.email, input.role, input.classId ?? null, actor.id, expiresAt);
    audit(db, actor, "invite.issue", id);
  });
  return { raw, expiresAt };
}

export function findInvitation(db: DatabaseSync, raw: string, now = Date.now()) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(raw)) return;
  return one<Invitation>(db, `SELECT ${invitationFields} FROM invitations
    WHERE token_hash=? AND expires_at>? AND revoked_at IS NULL AND consumed_at IS NULL`, digest(raw), now);
}

export function revokeInvitation(db: DatabaseSync, actor: Actor, id: string) {
  assertRole(db, actor, "admin");
  transaction(db, () => {
    if (!run(db, "UPDATE invitations SET revoked_at=? WHERE school_id=? AND id=? AND revoked_at IS NULL AND consumed_at IS NULL",
      Date.now(), actor.schoolId, id).changes) reject("Undangan tidak dapat dicabut.", 404);
    audit(db, actor, "invite.revoke", id);
  });
}

export function redeemInvitation(db: DatabaseSync, identity: Identity, raw: string, now = Date.now()) {
  return transaction(db, () => {
    const invite = findInvitation(db, raw, now);
    if (!invite) reject("Undangan sudah tidak berlaku.", 410);
    if (invite.email !== identity.user.email) reject("Masuk dengan email penerima undangan.", 403);
    if (one(db, "SELECT 1 FROM school_memberships WHERE school_id=? AND user_id=?", invite.schoolId, identity.user.id))
      reject("Akun ini sudah terdaftar di sekolah.", 409);
    if (invite.classId && !one(db, "SELECT 1 FROM classes WHERE school_id=? AND id=? AND archived=0", invite.schoolId, invite.classId))
      reject("Kelas pada undangan sudah diarsipkan. Hubungi admin sekolah.", 410);
    run(db, "INSERT INTO school_memberships VALUES (?,?,?,1)", invite.schoolId, identity.user.id, invite.role);
    if (invite.role === "teacher") {
      run(db, "INSERT INTO teacher_profiles (school_id,user_id) VALUES (?,?)", invite.schoolId, identity.user.id);
    } else {
      run(db, "INSERT INTO student_profiles VALUES (?,?)", invite.schoolId, identity.user.id);
      if (invite.classId) run(db, "INSERT INTO class_memberships VALUES (?,?,?)", invite.schoolId, invite.classId, identity.user.id);
    }
    run(db, "UPDATE invitations SET consumed_at=? WHERE id=?", now, invite.id);
    const membership = selectSchool(db, identity, invite.schoolId);
    audit(db, { ...identity.user, ...membership }, "invite.redeem", invite.id);
    return membership;
  });
}
