import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { readDocument } from "@/lib/documents";
import { documentLabels } from "@/lib/presentation";
import { AppError } from "@/lib/validation";
import { requireActor } from "@/lib/web";

export default async function Document({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("teacher");
  let doc;
  try { doc = readDocument(getDb(), actor, (await params).id); }
  catch (error) { if (error instanceof AppError && error.status === 404) notFound(); throw error; }
  return <><Link className="text-link back-link" href="/teacher/studio">← Studio Mengajar</Link>
    <PageTitle eyebrow={documentLabels[doc.kind]} title={doc.title}/>
    <article className="panel preformatted">{doc.content}</article>
  </>;
}
