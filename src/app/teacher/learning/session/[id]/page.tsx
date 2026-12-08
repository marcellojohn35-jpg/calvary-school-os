import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { HostRoom } from "@/components/live-room";
import { PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { hostView } from "@/lib/learning";
import { AppError } from "@/lib/validation";
import { appOrigin, requireActor } from "@/lib/web";

export const metadata = { title: "Sesi kuis" };

export default async function HostSession({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("teacher");
  let room;
  try { room = hostView(getDb(), actor, (await params).id); }
  catch (error) { if (error instanceof AppError && error.status === 404) notFound(); throw error; }
  const joinUrl = (await appOrigin()) + "/student/join?code=" + room.code;
  const qr = room.state === "closed" ? "" : await QRCode.toDataURL(joinUrl, { margin: 2, width: 224 });
  return <><Link className="text-link back-link" href="/teacher/learning">← Pembelajaran</Link>
    <PageTitle eyebrow="Sesi kuis" title={room.topic} description={room.subject + " · Kelas " + room.className}/>
    <HostRoom initial={room} qr={qr} joinUrl={joinUrl}/>
  </>;
}
