import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { all, one, run } from "./db.ts";
import { emailSchema, parse, reject } from "./validation.ts";

export type Role = "admin" | "teacher" | "student";
export type User = { id: string; name: string; email: string };
export type Membership = { schoolId: string; schoolName: string; role: Role };
export type Actor = User & Membership;
export type Identity = { tokenHash: string; user: User; memberships: Membership[]; active?: Membership };

const sessionDuration = 7 * 24 * 60 * 60 * 1000;
const hashOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const missingHash = "00000000000000000000000000000000:" + "0".repeat(128);
export const sessionCookie = "school_session";

export function token() {
  return randomBytes(32).toString("base64url");
}

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return [salt, scryptSync(password, salt, 64, hashOptions).toString("hex")].join(":");
}

export function verifyPassword(password: string, encoded: string) {
  const [salt, key] = encoded.split(":");
  if (!salt || !key || key.length !== 128) return false;
  return timingSafeEqual(Buffer.from(hashPassword(password, salt).split(":")[1], "hex"), Buffer.from(key, "hex"));
}

export function checkCredentials(db: DatabaseSync, email: string, password: string): User {
  const user = one<User & { passwordHash: string }>(db,
    "SELECT id,name,email,password_hash AS passwordHash FROM users WHERE email=?", email);
  const valid = verifyPassword(password, user?.passwordHash ?? missingHash);
  if (!user || !valid) reject("Email atau kata sandi salah.", 401);
  return { id: user.id, name: user.name, email: user.email };
}

export function createUser(db: DatabaseSync, name: string, rawEmail: string, password: string) {
  const email = parse(emailSchema, rawEmail);
  const id = randomUUID();
  const changed = run(db, "INSERT INTO users VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING",
    id, email, name, hashPassword(password)).changes;
  if (!changed) reject("Email sudah terdaftar. Silakan masuk.", 409);
  return { id, name, email };
}

export function memberships(db: DatabaseSync, userId: string) {
  return all<Membership>(db, `SELECT m.school_id AS schoolId,s.name AS schoolName,m.role
    FROM school_memberships m JOIN schools s ON s.id=m.school_id
    WHERE m.user_id=? AND m.active=1 ORDER BY s.name,s.id`, userId);
}

export function startSession(db: DatabaseSync, userId: string, now = Date.now()) {
  const raw = token();
  const options = memberships(db, userId);
  run(db, "DELETE FROM auth_sessions WHERE expires_at<=?", now);
  run(db, "INSERT INTO auth_sessions VALUES (?,?,?,?)", digest(raw), userId,
    options.length === 1 ? options[0].schoolId : null, now + sessionDuration);
  return { raw, maxAge: sessionDuration / 1000 };
}

export function getIdentity(db: DatabaseSync, raw: string | undefined, now = Date.now()): Identity | undefined {
  if (!raw || !/^[A-Za-z0-9_-]{43}$/.test(raw)) return;
  const tokenHash = digest(raw);
  const user = one<User & { schoolId: string | null }>(db, `SELECT u.id,u.name,u.email,a.school_id AS schoolId
    FROM auth_sessions a JOIN users u ON u.id=a.user_id WHERE a.token_hash=? AND a.expires_at>?`, tokenHash, now);
  if (!user) return;
  const options = memberships(db, user.id);
  return { tokenHash, user: { id: user.id, name: user.name, email: user.email }, memberships: options,
    active: options.find(item => item.schoolId === user.schoolId) };
}

export function selectSchool(db: DatabaseSync, identity: Identity, schoolId: string) {
  const membership = memberships(db, identity.user.id).find(item => item.schoolId === schoolId);
  if (!membership) reject("Akses sekolah ditolak.", 403);
  run(db, "UPDATE auth_sessions SET school_id=? WHERE token_hash=? AND user_id=?", schoolId, identity.tokenHash, identity.user.id);
  return membership;
}

export function revokeSession(db: DatabaseSync, raw: string | undefined) {
  if (raw) run(db, "DELETE FROM auth_sessions WHERE token_hash=?", digest(raw));
}

export function actorFor(identity: Identity | undefined, role?: Role): Actor {
  if (!identity) reject("Masuk untuk melanjutkan.", 401);
  if (!identity.active || (role && identity.active.role !== role)) reject("Akses ditolak.", 403);
  return { ...identity.user, ...identity.active };
}

export function assertRole(db: DatabaseSync, actor: Actor, role: Role) {
  if (actor.role !== role || !one(db,
    "SELECT 1 FROM school_memberships WHERE school_id=? AND user_id=? AND role=? AND active=1",
    actor.schoolId, actor.id, role)) reject("Akses ditolak.", 403);
}

export function rateLimit(db: DatabaseSync, key: string, max: number, duration: number, now = Date.now()) {
  const counter = one<{ hits: number }>(db, `INSERT INTO rate_limits VALUES (?,1,?)
    ON CONFLICT(key) DO UPDATE SET
      hits=CASE WHEN expires_at<=? THEN 1 ELSE hits+1 END,
      expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END
    RETURNING hits`, digest(key), now + duration, now, now);
  if (Math.random() < 0.01) run(db, "DELETE FROM rate_limits WHERE expires_at<=?", now);
  if (!counter || counter.hits > max) reject("Terlalu banyak percobaan. Coba lagi nanti.", 429);
}

export function audit(db: DatabaseSync, actor: Actor, action: string, target: string) {
  run(db, "INSERT INTO audit_events (school_id,actor_id,action,target,created_at) VALUES (?,?,?,?,?)",
    actor.schoolId, actor.id, action, target, Date.now());
}
