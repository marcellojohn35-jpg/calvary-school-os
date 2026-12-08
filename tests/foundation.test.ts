import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import {
  actorFor, checkCredentials, createUser, getIdentity, hashPassword, rateLimit, revokeSession,
  selectSchool, startSession, verifyPassword, type Actor
} from "../src/lib/auth.ts";
import { aiConfigured, getProvider } from "../src/lib/ai.ts";
import { one, openDatabase, run } from "../src/lib/db.ts";
import { migrate } from "../src/lib/migrate.ts";
import {
  hostView, joinRoom, openRoom, readQuiz, saveQuiz, scoreAnswers, studentResults, studentView,
  submitAnswer, transitionRoom
} from "../src/lib/learning.ts";
import { issueInvitation, findInvitation, redeemInvitation, revokeInvitation, roster, saveClass, setMemberActive } from "../src/lib/schools.ts";
import { demoAccounts, demoClass, demoPassword, secondClass, seed } from "../src/lib/seed.ts";
import { AppError, parse, quizSchema, roomCodeSchema, type QuizInput } from "../src/lib/validation.ts";

const quiz: QuizInput = {
  subject: "IPA", grade: "7", topic: "Ekosistem", difficulty: "sedang",
  questions: [
    { prompt: "Apa contoh produsen?", options: ["Rumput", "Kelinci", "Elang", "Ayam"], correctIndex: 0 },
    { prompt: "Apa sumber energi utama?", options: ["Bulan", "Matahari", "Angin", "Air"], correctIndex: 1 }
  ]
};
let db: DatabaseSync;
let teacher: Actor;
let secondTeacher: Actor;
let admin: Actor;
let first: Actor;
let second: Actor;
let outsider: Actor;

function signedIn(email: string) {
  const user = checkCredentials(db, email, demoPassword);
  const session = startSession(db, user.id);
  return actorFor(getIdentity(db, session.raw));
}

const status = (code: number) => (error: unknown) => error instanceof AppError && error.status === code;

before(() => {
  db = openDatabase(":memory:");
  seed(db);
  teacher = signedIn(demoAccounts.teacher);
  secondTeacher = signedIn(demoAccounts.otherTeacher);
  admin = signedIn(demoAccounts.admin);
  first = signedIn(demoAccounts.first);
  second = signedIn(demoAccounts.second);
  outsider = signedIn(demoAccounts.outsider);
});
after(() => db.close());

test("migrations are repeatable and the database enforces cross-school relationships", () => {
  migrate(db);
  assert.equal(one<{ count: number }>(db, "SELECT count(*) AS count FROM schema_migrations")?.count, 1);
  assert.throws(() => run(db, "INSERT INTO class_memberships VALUES (?,?,?)", outsider.schoolId, demoClass, outsider.id), /FOREIGN KEY/);
});

test("scoring gives zero for missing answers and counts each correct answer once", () => {
  assert.deepEqual(scoreAnswers(3, [true, false]), { total: 3, answered: 2, score: 1 });
  assert.deepEqual(scoreAnswers(2, []), { total: 2, answered: 0, score: 0 });
});

test("validation normalizes room codes and rejects invalid quiz shape and repeated options", () => {
  assert.equal(parse(roomCodeSchema, " ab23yz "), "AB23YZ");
  assert.throws(() => parse(roomCodeSchema, "abc"), status(400));
  assert.throws(() => parse(quizSchema, { ...quiz, grade: "14" }), status(400));
  assert.throws(() => parse(quizSchema, { ...quiz, questions: [] }), status(400));
  assert.throws(() => parse(quizSchema, { ...quiz, questions: [{ ...quiz.questions[0], correctIndex: 4 }] }), status(400));
  assert.throws(() => parse(quizSchema, { ...quiz, questions: [{ ...quiz.questions[0], options: ["A", "a", "C", "D"] }] }), status(400));
});

test("hashes include a fresh salt and password checks reject incorrect credentials", () => {
  const firstHash = hashPassword(demoPassword);
  assert.notEqual(firstHash, hashPassword(demoPassword));
  assert.equal(verifyPassword(demoPassword, firstHash), true);
  assert.equal(verifyPassword("WrongPassword!", firstHash), false);
  assert.throws(() => checkCredentials(db, demoAccounts.teacher, "WrongPassword!"), status(401));
  assert.throws(() => checkCredentials(db, "missing@demo.example", "WrongPassword!"), status(401));
});

test("sessions expire, can be revoked, and check the active school role", () => {
  const session = startSession(db, first.id, 1000);
  const current = getIdentity(db, session.raw, 1001);
  assert.equal(actorFor(current, "student").id, first.id);
  assert.throws(() => actorFor(current, "teacher"), status(403));
  assert.throws(() => selectSchool(db, current!, outsider.schoolId), status(403));
  assert.equal(getIdentity(db, session.raw, 1000 + 7 * 86_400_000), undefined);
  revokeSession(db, session.raw);
  assert.equal(getIdentity(db, session.raw, 1001), undefined);
});

test("rate limits reset after their window", () => {
  rateLimit(db, "test-key", 2, 60, 10);
  rateLimit(db, "test-key", 2, 60, 11);
  assert.throws(() => rateLimit(db, "test-key", 2, 60, 12), status(429));
  rateLimit(db, "test-key", 2, 60, 70);
});

test("onboarding requires the invited identity, is single-use, and selects the invited school", () => {
  const email = "undangan@demo.example";
  const user = createUser(db, "Siswa Undangan", email, demoPassword);
  const rawSession = startSession(db, user.id).raw;
  const current = getIdentity(db, rawSession)!;
  const invite = issueInvitation(db, admin, { role: "student", email, classId: demoClass });
  const wrongSession = startSession(db, outsider.id).raw;
  assert.throws(() => redeemInvitation(db, getIdentity(db, wrongSession)!, invite.raw), status(403));
  assert.equal(findInvitation(db, invite.raw)?.email, email);
  assert.equal(redeemInvitation(db, current, invite.raw).role, "student");
  assert.equal(actorFor(getIdentity(db, rawSession)).schoolId, admin.schoolId);
  assert.throws(() => redeemInvitation(db, current, invite.raw), status(410));
  assert.ok(roster(db, admin, "student").some(member => member.email === email && member.classes === "7A"));
});

test("expired and revoked invites are inactive, and admins can only manage their own school", () => {
  const issued = issueInvitation(db, admin, { role: "teacher", email: "expired@demo.example" }, 1000);
  assert.equal(findInvitation(db, issued.raw, issued.expiresAt), undefined);
  const invite = issueInvitation(db, admin, { role: "teacher", email: "revoked@demo.example" });
  const entry = findInvitation(db, invite.raw)!;
  revokeInvitation(db, admin, entry.id);
  assert.equal(findInvitation(db, invite.raw), undefined);
  assert.throws(() => roster(db, first, "student"), status(403));
  assert.throws(() => saveClass(db, admin, { id: secondClass, name: "7B", grade: "7" }), status(404));
  assert.throws(() => setMemberActive(db, admin, outsider.id, "student", false), status(404));
  assert.throws(() => issueInvitation(db, admin, { role: "student", classId: secondClass, email: "x@demo.example" }), status(404));
});

test("multi-school users require an explicit active-school selection", () => {
  const user = createUser(db, "Guru Dua Sekolah", "multi@demo.example", demoPassword);
  run(db, "INSERT INTO school_memberships VALUES ('demo',?,'teacher',1),('other',?,'student',1)", user.id, user.id);
  const session = startSession(db, user.id);
  const current = getIdentity(db, session.raw)!;
  assert.equal(current.active, undefined);
  assert.equal(current.memberships.length, 2);
  assert.throws(() => actorFor(current), status(403));
  selectSchool(db, current, "other");
  assert.equal(actorFor(getIdentity(db, session.raw), "student").schoolId, "other");
});

test("quiz sessions preserve the hosted revision and isolate progress and scores", () => {
  assert.throws(() => saveQuiz(db, first, quiz), status(403));
  const quizId = saveQuiz(db, teacher, quiz);
  assert.throws(() => readQuiz(db, secondTeacher, quizId), status(404));
  assert.throws(() => openRoom(db, teacher, quizId, secondClass), status(404));
  const room = openRoom(db, teacher, quizId, demoClass);
  const host = hostView(db, teacher, room);
  assert.throws(() => hostView(db, secondTeacher, room), status(404));
  assert.throws(() => joinRoom(db, outsider, host.code), status(404));
  assert.throws(() => studentView(db, second, room), status(404));
  assert.equal(joinRoom(db, first, host.code), room);
  assert.equal(joinRoom(db, second, host.code), room);
  assert.equal(joinRoom(db, second, host.code), room);
  assert.equal(hostView(db, teacher, room).participants.length, 2);
  assert.deepEqual(studentView(db, first, room).questions, []);
  assert.deepEqual(studentResults(db, first), []);
  transitionRoom(db, teacher, room, "active");
  saveQuiz(db, teacher, { ...quiz, topic: "Versi baru", questions: [quiz.questions[0]] }, quizId);
  assert.equal(hostView(db, teacher, room).topic, quiz.topic);

  const live = studentView(db, first, room);
  const [a, b] = live.questions;
  assert.equal(live.questions.length, 2);
  assert.ok(live.questions.every(question => question.options.every(option => Object.keys(option).join(",") === "id,label")));
  assert.equal(live.result, undefined);
  assert.throws(() => submitAnswer(db, first, room, a.id, b.options[0].id), status(400));
  assert.throws(() => submitAnswer(db, outsider, room, a.id, a.options[0].id), status(404));
  assert.equal(submitAnswer(db, first, room, a.id, a.options[0].id).optionId, a.options[0].id);
  assert.equal(submitAnswer(db, first, room, a.id, a.options[0].id).optionId, a.options[0].id);
  assert.throws(() => submitAnswer(db, first, room, a.id, a.options[1].id), status(409));
  assert.equal(studentView(db, second, room).questions[0].selected, undefined);
  assert.equal(hostView(db, teacher, room).participants.find(p => p.id === first.id)?.score, null);
  transitionRoom(db, teacher, room, "closed");
  transitionRoom(db, teacher, room, "closed");
  assert.throws(() => submitAnswer(db, first, room, b.id, b.options[1].id), status(409));
  assert.deepEqual(studentView(db, first, room).result, { total: 2, answered: 1, score: 1 });
  assert.deepEqual(studentView(db, second, room).result, { total: 2, answered: 0, score: 0 });
  assert.deepEqual(studentResults(db, outsider), []);
});

test("deactivation removes access on the next request", () => {
  const session = startSession(db, second.id);
  setMemberActive(db, admin, second.id, "student", false);
  assert.throws(() => actorFor(getIdentity(db, session.raw)), status(403));
  assert.throws(() => studentResults(db, second), status(403));
  setMemberActive(db, admin, second.id, "student", true);
  assert.equal(actorFor(getIdentity(db, session.raw)).role, "student");
});

test("missing AI configuration reports unavailable", () => {
  const previous = process.env.SCHOOL_AI_PROVIDER;
  delete process.env.SCHOOL_AI_PROVIDER;
  try {
    assert.equal(aiConfigured(), false);
    assert.throws(getProvider, status(503));
  } finally {
    if (previous !== undefined) process.env.SCHOOL_AI_PROVIDER = previous;
  }
});
