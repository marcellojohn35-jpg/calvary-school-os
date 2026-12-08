import Link from "next/link";
import { notFound } from "next/navigation";
import { QuizEditor } from "@/components/quiz-editor";
import { PageTitle } from "@/components/ui";
import { aiConfigured } from "@/lib/ai";
import { getDb } from "@/lib/db";
import { readQuiz } from "@/lib/learning";
import { AppError } from "@/lib/validation";
import { requireActor } from "@/lib/web";

export const metadata = { title: "Edit kuis" };

export default async function EditQuiz({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("teacher");
  const { id } = await params;
  let quiz;
  try { quiz = readQuiz(getDb(), actor, id); }
  catch (error) { if (error instanceof AppError && error.status === 404) notFound(); throw error; }
  return <><Link className="text-link back-link" href="/teacher/learning">← Pembelajaran</Link>
    <PageTitle title="Edit kuis" description="Versi baru akan digunakan saat Anda membuka ruang berikutnya."/>
    <QuizEditor quiz={quiz} id={id} configured={aiConfigured()}/>
  </>;
}
