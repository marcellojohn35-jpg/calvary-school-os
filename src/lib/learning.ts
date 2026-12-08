import { randomInt, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { assertRole, audit, type Actor } from "./auth.ts";
import { all, one, run, transaction } from "./db.ts";
import { parse, quizSchema, reject, roomCodeSchema, type QuizInput, type QuestionInput } from "./validation.ts";

export type RoomState = "lobby" | "active" | "closed";
type Room = {
  id: string; code: string; state: RoomState; versionId: string; classId: string;
  teacherId: string; topic: string; subject: string; className: string; createdAt: number;
};
export type QuizSummary = Omit<QuizInput, "questions"> & { id: string; total: number; updatedAt: number };
export type Score = { score: number; total: number; answered: number };
export type HostView = {
  id: string; code: string; state: RoomState; topic: string; subject: string; className: string;
  total: number; participants: Array<{ id: string; name: string; answered: number; score: number | null }>;
};
export type StudentView = {
  id: string; state: RoomState; topic: string; subject: string; className: string;
  questions: Array<{ id: string; prompt: string; options: Array<{ id: string; label: string }>; selected?: string }>;
  result?: Score;
};

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function countQuestions(db: DatabaseSync, schoolId: string, versionId: string) {
  return one<{ total: number }>(db, "SELECT count(*) AS total FROM questions WHERE school_id=? AND version_id=?", schoolId, versionId)!.total;
}

export function scoreAnswers(total: number, answers: readonly boolean[]): Score {
  return { total, answered: answers.length, score: answers.filter(Boolean).length };
}

export function listQuizzes(db: DatabaseSync, actor: Actor) {
  assertRole(db, actor, "teacher");
  return all<QuizSummary>(db, `SELECT q.id,v.subject,v.grade,v.topic,v.difficulty,q.updated_at AS updatedAt,
    (SELECT count(*) FROM questions x WHERE x.school_id=v.school_id AND x.version_id=v.id) AS total
    FROM quizzes q JOIN quiz_versions v ON v.school_id=q.school_id AND v.quiz_id=q.id
    WHERE q.school_id=? AND q.teacher_id=? AND v.revision=(SELECT max(revision) FROM quiz_versions
      WHERE school_id=q.school_id AND quiz_id=q.id) ORDER BY q.updated_at DESC`, actor.schoolId, actor.id);
}

function quizVersion(db: DatabaseSync, actor: Actor, quizId: string) {
  return one<Omit<QuizInput, "questions"> & { id: string; revision: number }>(db,
    `SELECT v.id,v.revision,v.subject,v.grade,v.topic,v.difficulty
    FROM quiz_versions v JOIN quizzes q ON q.school_id=v.school_id AND q.id=v.quiz_id
    WHERE q.school_id=? AND q.teacher_id=? AND q.id=? ORDER BY v.revision DESC LIMIT 1`,
    actor.schoolId, actor.id, quizId);
}

export function readQuiz(db: DatabaseSync, actor: Actor, quizId: string): QuizInput {
  assertRole(db, actor, "teacher");
  const version = quizVersion(db, actor, quizId);
  if (!version) reject("Kuis tidak ditemukan.", 404);
  const questions = all<{ id: string; prompt: string }>(db,
    "SELECT id,prompt FROM questions WHERE school_id=? AND version_id=? ORDER BY position", actor.schoolId, version.id);
  return {
    subject: version.subject, grade: version.grade, topic: version.topic, difficulty: version.difficulty,
    questions: questions.map(question => {
      const options = all<{ label: string; correct: number }>(db,
        "SELECT label,correct FROM answer_options WHERE school_id=? AND question_id=? ORDER BY position", actor.schoolId, question.id);
      return { prompt: question.prompt, options: options.map(option => option.label) as QuestionInput["options"],
        correctIndex: options.findIndex(option => option.correct === 1) };
    })
  };
}

export function saveQuiz(db: DatabaseSync, actor: Actor, raw: unknown, existingId?: string) {
  assertRole(db, actor, "teacher");
  const input = parse(quizSchema, raw);
  return transaction(db, () => {
    const quizId = existingId ?? randomUUID();
    const now = Date.now();
    const current = existingId ? quizVersion(db, actor, existingId) : undefined;
    if (existingId && !current) reject("Kuis tidak ditemukan.", 404);
    if (current) {
      run(db, "UPDATE quizzes SET updated_at=? WHERE school_id=? AND id=?", now, actor.schoolId, quizId);
    } else {
      run(db, "INSERT INTO quizzes VALUES (?,?,?,?,?)", quizId, actor.schoolId, actor.id, now, now);
    }
    const versionId = randomUUID();
    run(db, "INSERT INTO quiz_versions VALUES (?,?,?,?,?,?,?,?)",
      versionId, actor.schoolId, quizId, (current?.revision ?? 0) + 1, input.subject, input.grade, input.topic, input.difficulty);
    input.questions.forEach((question, position) => {
      const questionId = randomUUID();
      run(db, "INSERT INTO questions VALUES (?,?,?,?,?)", questionId, actor.schoolId, versionId, position, question.prompt);
      question.options.forEach((option, index) => run(db, "INSERT INTO answer_options VALUES (?,?,?,?,?,?)",
        randomUUID(), actor.schoolId, questionId, index, option, Number(index === question.correctIndex)));
    });
    audit(db, actor, current ? "quiz.update" : "quiz.create", quizId);
    return quizId;
  });
}

const roomFields = `s.id,s.code,s.state,s.version_id AS versionId,s.class_id AS classId,s.teacher_id AS teacherId,
  v.topic,v.subject,c.name AS className,s.created_at AS createdAt`;
const roomJoins = `JOIN quiz_versions v ON v.school_id=s.school_id AND v.id=s.version_id
  JOIN classes c ON c.school_id=s.school_id AND c.id=s.class_id`;

function roomById(db: DatabaseSync, schoolId: string, sessionId: string) {
  return one<Room>(db, `SELECT ${roomFields} FROM quiz_sessions s ${roomJoins} WHERE s.school_id=? AND s.id=?`, schoolId, sessionId);
}

export function listTeacherRooms(db: DatabaseSync, actor: Actor) {
  assertRole(db, actor, "teacher");
  return all<Room>(db, `SELECT ${roomFields} FROM quiz_sessions s ${roomJoins}
    WHERE s.school_id=? AND s.teacher_id=? ORDER BY s.created_at DESC`, actor.schoolId, actor.id);
}

export function studentActivities(db: DatabaseSync, actor: Actor) {
  assertRole(db, actor, "student");
  return all<Pick<Room, "id" | "code" | "state" | "topic" | "subject" | "className">>(db,
    `SELECT s.id,s.code,s.state,v.topic,v.subject,c.name AS className FROM quiz_sessions s ${roomJoins}
    JOIN class_memberships m ON m.school_id=s.school_id AND m.class_id=s.class_id
    WHERE s.school_id=? AND m.user_id=? AND c.archived=0 AND s.state<>'closed' ORDER BY s.created_at DESC`,
    actor.schoolId, actor.id);
}

export function studentResults(db: DatabaseSync, actor: Actor) {
  assertRole(db, actor, "student");
  return all<Score & { id: string; topic: string; subject: string; closedAt: number }>(db,
    `SELECT s.id,v.topic,v.subject,r.score,r.total,r.answered,s.closed_at AS closedAt
    FROM results r JOIN quiz_sessions s ON s.school_id=r.school_id AND s.id=r.session_id
    JOIN quiz_versions v ON v.school_id=s.school_id AND v.id=s.version_id
    WHERE r.school_id=? AND r.user_id=? AND s.state='closed' ORDER BY s.closed_at DESC`, actor.schoolId, actor.id);
}

export function openRoom(db: DatabaseSync, actor: Actor, quizId: string, classId: string) {
  assertRole(db, actor, "teacher");
  return transaction(db, () => {
    const version = quizVersion(db, actor, quizId);
    if (!version) reject("Kuis tidak ditemukan.", 404);
    if (!one(db, "SELECT 1 FROM classes WHERE school_id=? AND id=? AND archived=0", actor.schoolId, classId))
      reject("Kelas tidak ditemukan.", 404);
    const id = randomUUID();
    for (let attempt = 0; attempt < 12; attempt++) {
      const code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
      const inserted = run(db, `INSERT INTO quiz_sessions
        (id,school_id,quiz_id,version_id,class_id,teacher_id,code,state,created_at)
        VALUES (?,?,?,?,?,?,?,'lobby',?) ON CONFLICT(code) DO NOTHING`,
        id, actor.schoolId, quizId, version.id, classId, actor.id, code, Date.now());
      if (inserted.changes) {
        audit(db, actor, "room.open", id);
        return id;
      }
    }
    reject("Kode ruang belum tersedia. Coba lagi.", 503);
  });
}

function hostRoom(db: DatabaseSync, actor: Actor, sessionId: string) {
  assertRole(db, actor, "teacher");
  const room = roomById(db, actor.schoolId, sessionId);
  if (!room || room.teacherId !== actor.id) reject("Sesi tidak ditemukan.", 404);
  return room;
}

export function hostView(db: DatabaseSync, actor: Actor, sessionId: string): HostView {
  const room = hostRoom(db, actor, sessionId);
  const participants = all<HostView["participants"][number]>(db,
    `SELECT u.id,u.name, count(a.question_id) AS answered,r.score FROM participants p
    JOIN users u ON u.id=p.user_id
    LEFT JOIN answer_submissions a ON a.school_id=p.school_id AND a.session_id=p.session_id AND a.user_id=p.user_id
    LEFT JOIN results r ON r.school_id=p.school_id AND r.session_id=p.session_id AND r.user_id=p.user_id
    WHERE p.school_id=? AND p.session_id=? GROUP BY p.user_id ORDER BY u.name,u.id`, actor.schoolId, room.id);
  return { id: room.id, code: room.code, state: room.state, topic: room.topic, subject: room.subject,
    className: room.className, total: countQuestions(db, actor.schoolId, room.versionId), participants };
}

export function transitionRoom(db: DatabaseSync, actor: Actor, sessionId: string, desired: "active" | "closed") {
  transaction(db, () => {
    const room = hostRoom(db, actor, sessionId);
    if (room.state === desired) return;
    if (desired === "active") {
      if (room.state !== "lobby") reject("Sesi sudah berakhir.", 409);
      run(db, "UPDATE quiz_sessions SET state='active',started_at=? WHERE school_id=? AND id=?", Date.now(), actor.schoolId, sessionId);
    } else {
      const total = countQuestions(db, actor.schoolId, room.versionId);
      const graded = all<{ userId: string; correct: number | null }>(db,
        `SELECT p.user_id AS userId,o.correct FROM participants p
        LEFT JOIN answer_submissions a ON a.school_id=p.school_id AND a.session_id=p.session_id AND a.user_id=p.user_id
        LEFT JOIN answer_options o ON o.school_id=a.school_id AND o.question_id=a.question_id AND o.id=a.option_id
        WHERE p.school_id=? AND p.session_id=?`, actor.schoolId, sessionId);
      const answersByStudent = new Map<string, boolean[]>();
      for (const row of graded) {
        const answers = answersByStudent.get(row.userId) ?? [];
        if (row.correct !== null) answers.push(row.correct === 1);
        answersByStudent.set(row.userId, answers);
      }
      for (const [userId, answers] of answersByStudent) {
        const result = scoreAnswers(total, answers);
        run(db, "INSERT INTO results VALUES (?,?,?,?,?,?)", actor.schoolId, sessionId, userId, result.score, result.total, result.answered);
      }
      run(db, "UPDATE quiz_sessions SET state='closed',closed_at=? WHERE school_id=? AND id=?", Date.now(), actor.schoolId, sessionId);
    }
    audit(db, actor, "room." + desired, sessionId);
  });
}

function inClass(db: DatabaseSync, actor: Actor, classId: string) {
  return one(db, `SELECT 1 FROM class_memberships m JOIN classes c ON c.school_id=m.school_id AND c.id=m.class_id
    WHERE m.school_id=? AND m.class_id=? AND m.user_id=? AND c.archived=0`, actor.schoolId, classId, actor.id);
}

export function joinRoom(db: DatabaseSync, actor: Actor, rawCode: string) {
  assertRole(db, actor, "student");
  const code = parse(roomCodeSchema, rawCode);
  return transaction(db, () => {
    const room = one<Room>(db, `SELECT ${roomFields} FROM quiz_sessions s ${roomJoins}
      WHERE s.school_id=? AND s.code=? AND s.state<>'closed'`, actor.schoolId, code);
    if (!room || !inClass(db, actor, room.classId)) reject("Ruang tidak tersedia untuk akun ini.", 404);
    run(db, "INSERT INTO participants VALUES (?,?,?,?) ON CONFLICT DO NOTHING", actor.schoolId, room.id, actor.id, Date.now());
    return room.id;
  });
}

function participantRoom(db: DatabaseSync, actor: Actor, sessionId: string) {
  assertRole(db, actor, "student");
  const room = roomById(db, actor.schoolId, sessionId);
  if (!room || !one(db, "SELECT 1 FROM participants WHERE school_id=? AND session_id=? AND user_id=?",
    actor.schoolId, sessionId, actor.id) || (room.state !== "closed" && !inClass(db, actor, room.classId)))
    reject("Sesi tidak ditemukan.", 404);
  return room;
}

export function studentView(db: DatabaseSync, actor: Actor, sessionId: string): StudentView {
  const room = participantRoom(db, actor, sessionId);
  const view: StudentView = {
    id: room.id, state: room.state, topic: room.topic, subject: room.subject, className: room.className, questions: []
  };
  if (room.state === "active") {
    const rows = all<{ questionId: string; prompt: string; optionId: string; label: string; selected: string | null }>(db,
      `SELECT q.id AS questionId,q.prompt,o.id AS optionId,o.label,a.option_id AS selected
      FROM questions q JOIN answer_options o ON o.school_id=q.school_id AND o.question_id=q.id
      LEFT JOIN answer_submissions a ON a.school_id=q.school_id AND a.question_id=q.id AND a.session_id=? AND a.user_id=?
      WHERE q.school_id=? AND q.version_id=? ORDER BY q.position,o.position`, sessionId, actor.id, actor.schoolId, room.versionId);
    const questions = new Map<string, StudentView["questions"][number]>();
    for (const row of rows) {
      const question = questions.get(row.questionId) ?? { id: row.questionId, prompt: row.prompt, options: [], selected: row.selected ?? undefined };
      question.options.push({ id: row.optionId, label: row.label });
      questions.set(row.questionId, question);
    }
    view.questions = [...questions.values()];
  }
  if (room.state === "closed") {
    view.result = one<Score>(db, "SELECT score,total,answered FROM results WHERE school_id=? AND session_id=? AND user_id=?",
      actor.schoolId, sessionId, actor.id);
  }
  return view;
}

export function submitAnswer(db: DatabaseSync, actor: Actor, sessionId: string, questionId: string, optionId: string) {
  return transaction(db, () => {
    const room = participantRoom(db, actor, sessionId);
    const previous = one<{ optionId: string }>(db, `SELECT option_id AS optionId FROM answer_submissions
      WHERE school_id=? AND session_id=? AND user_id=? AND question_id=?`, actor.schoolId, sessionId, actor.id, questionId);
    if (previous?.optionId === optionId) return previous;
    if (previous) reject("Jawaban sudah dikirim.", 409);
    if (room.state !== "active") reject("Sesi tidak menerima jawaban.", 409);
    if (!one(db, `SELECT 1 FROM questions q JOIN answer_options o ON o.school_id=q.school_id AND o.question_id=q.id
      WHERE q.school_id=? AND q.version_id=? AND q.id=? AND o.id=?`, actor.schoolId, room.versionId, questionId, optionId))
      reject("Pilihan jawaban tidak valid.");
    run(db, "INSERT INTO answer_submissions VALUES (?,?,?,?,?,?,?)",
      actor.schoolId, sessionId, room.versionId, actor.id, questionId, optionId, Date.now());
    return { optionId };
  });
}
