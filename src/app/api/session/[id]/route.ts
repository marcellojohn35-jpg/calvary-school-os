import { actorFor } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hostView, studentView } from "@/lib/learning";
import { AppError, idSchema, parse, reject } from "@/lib/validation";
import { identity } from "@/lib/web";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const actor = actorFor(await identity());
    const id = parse(idSchema, (await props.params).id);
    const db = getDb();
    if (actor.role === "teacher") return Response.json(hostView(db, actor, id), { headers });
    if (actor.role === "student") return Response.json(studentView(db, actor, id), { headers });
    reject("Akses ditolak.", 403);
  } catch (error) {
    if (error instanceof AppError) return Response.json({ error: error.message }, { status: error.status, headers });
    console.error("Session request failed", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Terjadi kesalahan. Coba lagi." }, { status: 500, headers });
  }
}
