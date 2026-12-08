import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { actorFor, getIdentity, sessionCookie, type Role } from "./auth.ts";
import { getDb } from "./db.ts";
import { reject } from "./validation.ts";

export const identity = cache(async () => getIdentity(getDb(), (await cookies()).get(sessionCookie)?.value));

export async function requireActor(role: Role, continueTo?: string) {
  const current = await identity();
  if (!current) redirect(continueTo ? "/login?next=" + encodeURIComponent(continueTo) : "/login");
  const selectWithReturn = continueTo ? "/workspace?pilih=1&next=" + encodeURIComponent(continueTo) : "/workspace";
  if (!current.active) redirect(selectWithReturn);
  if (continueTo && current.active.role !== role && current.memberships.some(item => item.role === role)) redirect(selectWithReturn);
  if (current.active.role !== role) redirect("/" + current.active.role);
  return actorFor(current, role);
}

export const firstValue = (value?: string | string[]) => typeof value === "string" ? value : undefined;
export type Query = Promise<Record<string, string | string[] | undefined>>;

export function returnPath(raw: string | undefined) {
  if (!raw || raw.length > 180 || !/^\/(join|student\/join)(\?|$)/.test(raw)) return;
  const target = new URL(raw, "http://local.invalid");
  const parameter = target.pathname === "/join" ? "token" : "code";
  const value = target.searchParams.get(parameter);
  if (value && /^[a-zA-Z0-9_-]+$/.test(value)) return target.pathname + "?" + parameter + "=" + encodeURIComponent(value);
  return target.pathname;
}

export async function requestSource() {
  const name = process.env.SCHOOL_TRUSTED_IP_HEADER;
  if (!name) return "shared";
  return (await headers()).get(name)?.split(",").at(-1)?.trim().slice(0, 80) || "shared";
}

export async function appOrigin() {
  if (process.env.SCHOOL_APP_ORIGIN) return new URL(process.env.SCHOOL_APP_ORIGIN).origin;
  const request = await headers();
  const host = request.get("host");
  if (host && /^(localhost|127\.0\.0\.1):\d+$/.test(host)) return "http://" + host;
  return "http://localhost:3000";
}

export async function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== await appOrigin()) reject("Asal permintaan tidak valid.", 403);
}

export async function setSessionCookie(session: { raw: string; maxAge: number }) {
  (await cookies()).set(sessionCookie, session.raw, {
    path: "/", maxAge: session.maxAge, httpOnly: true, sameSite: "lax",
    secure: (await appOrigin()).startsWith("https:")
  });
}
