import Link from "next/link";
import { notFound } from "next/navigation";
import { StudentRoom } from "@/components/live-room";
import { PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { studentView } from "@/lib/learning";
import { AppError } from "@/lib/validation";
import { requireActor } from "@/lib/web";

export const metadata = { title: "Kuis kelas" };

export default async function StudentSession({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("student");
  let room;
  try { room = studentView(getDb(), actor, (await params).id); }
  catch (error) { if (error instanceof AppError && error.status === 404) notFound(); throw error; }
  return <><Link className="text-link back-link" href="/student">← Ringkasan</Link>
    <PageTitle eyebrow="Kuis kelas" title={room.topic} description={room.subject + " · Kelas " + room.className}/>
    <StudentRoom initial={room}/>
  </>;
}
