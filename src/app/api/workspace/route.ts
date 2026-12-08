import QRCode from "qrcode";
import { z } from "zod";
import { actorFor, rateLimit } from "@/lib/auth";
import { getProvider } from "@/lib/ai";
import { getDb } from "@/lib/db";
import { saveDocument } from "@/lib/documents";
import { hostView, saveQuiz, submitAnswer, transitionRoom } from "@/lib/learning";
import { issueInvitation } from "@/lib/schools";
import { AppError, documentKinds, documentSchema, emailSchema, idSchema, parse, quizPromptSchema, quizSchema, reject, text } from "@/lib/validation";
import { appOrigin, checkOrigin, identity } from "@/lib/web";

const actions = z.discriminatedUnion("op", [
  z.object({ op: z.literal("quiz.save"), quiz: quizSchema, id: idSchema.optional() }),
  z.object({ op: z.literal("quiz.generate"), context: quizPromptSchema }),
  z.object({ op: z.literal("document.generate"), kind: z.enum(documentKinds), prompt: text(1500) }),
  z.object({ op: z.literal("document.save"), document: documentSchema }),
  z.object({ op: z.literal("invite.create"), email: emailSchema, role: z.enum(["teacher", "student"]), classId: idSchema.optional() }),
  z.object({ op: z.literal("session.state"), id: idSchema, state: z.enum(["active", "closed"]) }),
  z.object({ op: z.literal("answer.submit"), id: idSchema, questionId: idSchema, optionId: idSchema })
]);

export async function POST(request: Request) {
  try {
    await checkOrigin(request);
    const current = await identity();
    if (!current) reject("Masuk untuk melanjutkan.", 401);
    if (!request.headers.get("content-type")?.startsWith("application/json")) reject("Format permintaan tidak valid.", 415);
    const reader = request.body?.getReader();
    if (!reader) reject("Permintaan kosong.");
    let size = 0;
    const decoder = new TextDecoder();
    let body = "";
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 100_000) {
        await reader.cancel();
        reject("Permintaan terlalu besar.", 413);
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    let raw: unknown;
    try { raw = JSON.parse(body + decoder.decode()); } catch { reject("Format permintaan tidak valid."); }
    const data = parse(actions, raw);
    const db = getDb();
    switch (data.op) {
      case "quiz.save":
        return Response.json({ id: saveQuiz(db, actorFor(current, "teacher"), data.quiz, data.id) });
      case "quiz.generate": {
        const actor = actorFor(current, "teacher");
        rateLimit(db, "ai:" + actor.id, 8, 15 * 60_000);
        return Response.json({ questions: await getProvider().quiz(data.context) });
      }
      case "document.generate": {
        const actor = actorFor(current, "teacher");
        rateLimit(db, "ai:" + actor.id, 8, 15 * 60_000);
        return Response.json({ document: await getProvider().document({ kind: data.kind, prompt: data.prompt }) });
      }
      case "document.save":
        return Response.json({ id: saveDocument(db, actorFor(current, "teacher"), data.document) });
      case "invite.create": {
        const actor = actorFor(current, "admin");
        rateLimit(db, "invite:" + actor.id, 30, 15 * 60_000);
        const invite = issueInvitation(db, actor, data);
        const url = (await appOrigin()) + "/join?token=" + encodeURIComponent(invite.raw);
        const qr = await QRCode.toDataURL(url, { width: 200, margin: 2 });
        return Response.json({ url, qr, expiresAt: invite.expiresAt }, { headers: { "Cache-Control": "no-store" } });
      }
      case "session.state": {
        const actor = actorFor(current, "teacher");
        transitionRoom(db, actor, data.id, data.state);
        return Response.json({ view: hostView(db, actor, data.id) });
      }
      case "answer.submit":
        return Response.json(submitAnswer(db, actorFor(current, "student"), data.id, data.questionId, data.optionId));
    }
  } catch (error) {
    if (error instanceof AppError) return Response.json({ error: error.message }, { status: error.status });
    console.error("Workspace request failed", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Terjadi kesalahan. Coba lagi." }, { status: 500 });
  }
}
