import Link from "next/link";
import { QuizEditor } from "@/components/quiz-editor";
import { PageTitle } from "@/components/ui";
import { aiConfigured } from "@/lib/ai";
import { requireActor } from "@/lib/web";

export const metadata = { title: "Buat kuis" };

export default async function NewQuiz() {
  await requireActor("teacher");
  return <><Link className="text-link back-link" href="/teacher/learning">← Pembelajaran</Link>
    <PageTitle title="Buat kuis" description="Isi detail kuis dan tentukan jawaban benar untuk tiap soal."/>
    <QuizEditor configured={aiConfigured()}/>
  </>;
}
