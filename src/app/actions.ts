"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkCredentials, createUser, rateLimit, revokeSession, selectSchool, sessionCookie, startSession } from "@/lib/auth";
import { getDb, run } from "@/lib/db";
import { joinRoom, openRoom } from "@/lib/learning";
import { archiveClass, findInvitation, redeemInvitation, revokeInvitation, saveClass, setMemberActive, setStudentClasses, updateSchool } from "@/lib/schools";
import { AppError, emailSchema, gradeSchema, idSchema, parse, passwordSchema, reject, text, tokenSchema } from "@/lib/validation";
import { identity, requestSource, requireActor, returnPath, setSessionCookie } from "@/lib/web";

const field = (data: FormData, key: string) => String(data.get(key) ?? "");

function failure(error: unknown, path: string): never {
  if (!(error instanceof AppError)) throw error;
  const delimiter = path.includes("?") ? "&" : "?";
  redirect(path + delimiter + "error=" + encodeURIComponent(error.message));
}

export async function login(data: FormData) {
  const next = returnPath(field(data, "next"));
  const db = getDb();
  const jar = await cookies();
  try {
    rateLimit(db, "login:source:" + await requestSource(), 80, 15 * 60_000);
    const email = parse(emailSchema, field(data, "email"));
    const password = parse(z.string().min(1).max(128), field(data, "password"));
    rateLimit(db, "login:email:" + email, 10, 15 * 60_000);
    const user = checkCredentials(db, email, password);
    revokeSession(db, jar.get(sessionCookie)?.value);
    await setSessionCookie(startSession(db, user.id));
  } catch (error) {
    failure(error, next ? "/login?next=" + encodeURIComponent(next) : "/login");
  }
  redirect(next ?? "/workspace");
}

export async function logout() {
  const jar = await cookies();
  revokeSession(getDb(), jar.get(sessionCookie)?.value);
  jar.delete(sessionCookie);
  redirect("/login");
}

export async function chooseSchool(data: FormData) {
  const current = await identity();
  if (!current) redirect("/login");
  let path: string;
  try {
    path = "/" + selectSchool(getDb(), current, parse(text(100), field(data, "school"))).role;
  } catch (error) {
    failure(error, "/workspace");
  }
  revalidatePath("/", "layout");
  redirect(returnPath(field(data, "next")) ?? path);
}

export async function register(data: FormData) {
  const db = getDb();
  const raw = field(data, "token").slice(0, 43);
  const path = "/join?token=" + encodeURIComponent(raw);
  try {
    rateLimit(db, "register:" + await requestSource(), 40, 15 * 60_000);
    parse(tokenSchema, field(data, "token"));
    const invite = findInvitation(db, raw);
    if (!invite) reject("Undangan sudah tidak berlaku.", 410);
    const email = parse(emailSchema, field(data, "email"));
    if (email !== invite.email) reject("Gunakan alamat email yang menerima undangan.", 403);
    createUser(db, parse(text(100), field(data, "name")), email, parse(passwordSchema, field(data, "password")));
  } catch (error) {
    failure(error, path);
  }
  redirect("/login?next=" + encodeURIComponent(path) + "&registered=1");
}

export async function acceptInvitation(data: FormData) {
  const raw = field(data, "token").slice(0, 43);
  const path = "/join?token=" + encodeURIComponent(raw);
  const current = await identity();
  if (!current) redirect("/login?next=" + encodeURIComponent(path));
  const db = getDb();
  let role: string;
  try {
    parse(tokenSchema, field(data, "token"));
    rateLimit(db, "redeem:" + current.user.id, 12, 15 * 60_000);
    role = redeemInvitation(db, current, raw).role;
  } catch (error) {
    failure(error, path);
  }
  revalidatePath("/", "layout");
  redirect("/" + role);
}

export async function studentJoin(data: FormData) {
  const code = field(data, "code").trim().toUpperCase().slice(0, 12);
  const path = "/student/join?code=" + encodeURIComponent(code);
  const actor = await requireActor("student", path);
  const db = getDb();
  let id: string;
  try {
    rateLimit(db, "room:" + actor.id, 18, 5 * 60_000);
    rateLimit(db, "room:source:" + await requestSource(), 200, 5 * 60_000);
    id = joinRoom(db, actor, field(data, "code"));
  } catch (error) {
    failure(error, path);
  }
  redirect("/student/session/" + id);
}

export async function teacherHost(data: FormData) {
  const actor = await requireActor("teacher");
  let id: string;
  try {
    id = openRoom(getDb(), actor, parse(idSchema, field(data, "quiz")), parse(idSchema, field(data, "class")));
  } catch (error) {
    failure(error, "/teacher/learning");
  }
  redirect("/teacher/learning/session/" + id);
}

export async function adminUpdate(data: FormData) {
  const actor = await requireActor("admin");
  const db = getDb();
  const action = field(data, "operation");
  const target = field(data, "target");
  const role = field(data, "role") === "teacher" ? "teacher" : "student";
  const path = action === "school" ? "/admin/settings" : ["class", "archive"].includes(action) ? "/admin/classes" : "/admin/" + role + "s";
  try {
    switch (action) {
      case "school":
        updateSchool(db, actor, parse(text(100), field(data, "name")));
        revalidatePath("/admin", "layout");
        break;
      case "class":
        saveClass(db, actor, { id: target ? parse(idSchema, target) : undefined,
          name: parse(text(50), field(data, "name")), grade: parse(gradeSchema, field(data, "grade")) });
        break;
      case "archive":
        archiveClass(db, actor, parse(idSchema, target), field(data, "value") === "1");
        break;
      case "status":
        setMemberActive(db, actor, parse(text(100), target), role, field(data, "value") === "1");
        break;
      case "assign":
        setStudentClasses(db, actor, parse(text(100), target), parse(z.array(idSchema).max(30), data.getAll("classes")));
        break;
      case "revoke":
        revokeInvitation(db, actor, parse(idSchema, target));
        break;
      default:
        reject("Tindakan tidak dikenal.");
    }
  } catch (error) {
    failure(error, path);
  }
  redirect(path + "?saved=1");
}

export async function updateTeacher(data: FormData) {
  const actor = await requireActor("teacher");
  const db = getDb();
  try {
    const subject = parse(z.string().trim().max(80), field(data, "subject"));
    run(db, "UPDATE teacher_profiles SET subject=? WHERE school_id=? AND user_id=?", subject, actor.schoolId, actor.id);
  } catch (error) {
    failure(error, "/teacher/settings");
  }
  redirect("/teacher/settings?saved=1");
}
