"use client";

import { Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { errorMessage, workspaceRequest } from "@/lib/client";
import { difficultyLabels } from "@/lib/presentation";
import type { QuestionInput, QuizInput } from "@/lib/validation";
import { Notice } from "./ui";

const letters = ["A", "B", "C", "D"];
const counts = Array.from({ length: 20 }, (_, index) => index + 1);
const blank = (): QuestionInput => ({ prompt: "", options: ["", "", "", ""], correctIndex: 0 });
const initial: QuizInput = { subject: "", grade: "7", topic: "", difficulty: "sedang", questions: [blank()] };

export function QuizEditor({ quiz = initial, id, configured }: { quiz?: QuizInput; id?: string; configured: boolean }) {
  const [input, setInput] = useState(quiz);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"save" | "generate">();
  const router = useRouter();

  function resize(count: number) {
    setInput(current => ({ ...current, questions: Array.from({ length: count }, (_, index) => current.questions[index] ?? blank()) }));
  }

  function updateQuestion(index: number, update: Partial<QuestionInput>) {
    setInput(current => ({ ...current, questions: current.questions.map((question, i) => i === index ? { ...question, ...update } : question) }));
  }

  async function generate() {
    setError("");
    setNotice("");
    if (!input.subject.trim() || !input.topic.trim()) {
      setError("Isi mata pelajaran dan topik sebelum membuat draf.");
      return;
    }
    setBusy("generate");
    try {
      const result = await workspaceRequest<{ questions: QuestionInput[] }>({
        op: "quiz.generate", context: { subject: input.subject, grade: input.grade, topic: input.topic,
          difficulty: input.difficulty, count: input.questions.length }
      });
      setInput(current => ({ ...current, questions: result.questions }));
      setNotice("Draf tersedia. Tinjau setiap soal dan jawaban sebelum menyimpan.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(undefined);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy("save");
    try {
      await workspaceRequest<{ id: string }>({ op: "quiz.save", quiz: input, id });
      router.push("/teacher/learning?saved=1");
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(undefined);
    }
  }

  return <form onSubmit={save} className="section-stack">
    <fieldset className="panel stack" disabled={!!busy}>
      <h2>Detail kuis</h2>
      <div className="field-grid">
        <div className="field"><label htmlFor="subject">Mata pelajaran</label><input id="subject" value={input.subject} maxLength={80}
          onChange={event => setInput({ ...input, subject: event.target.value })} required placeholder="Contoh: IPA"/></div>
        <div className="field"><label htmlFor="grade">Tingkat kelas</label><select id="grade" value={input.grade}
          onChange={event => setInput({ ...input, grade: event.target.value })}>
          {counts.slice(0, 12).map(grade => <option key={grade} value={grade}>Kelas {grade}</option>)}
        </select></div>
        <div className="field"><label htmlFor="topic">Topik</label><input id="topic" value={input.topic} maxLength={120}
          onChange={event => setInput({ ...input, topic: event.target.value })} required placeholder="Contoh: Ekosistem"/></div>
        <div className="field"><label htmlFor="difficulty">Tingkat kesulitan</label><select id="difficulty" value={input.difficulty}
          onChange={event => setInput({ ...input, difficulty: event.target.value as QuizInput["difficulty"] })}>
          {Object.entries(difficultyLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select></div>
        <div className="field"><label htmlFor="count">Jumlah soal</label><select id="count" value={input.questions.length}
          onChange={event => resize(Number(event.target.value))}>
          {counts.map(count => <option key={count} value={count}>{count}</option>)}
        </select></div>
      </div>
      {configured ? <div className="actions"><button type="button" className="btn btn-outline" onClick={generate}>
        <Sparkles size={17}/>{busy === "generate" ? "Membuat draf…" : "Buat draf dengan Hermes AI"}
      </button></div> : <Notice tone="info" message="Generasi AI belum tersedia. Isi soal secara manual di bawah."/>}
    </fieldset>
    <Notice message={error || undefined}/>
    <Notice tone="success" message={notice || undefined}/>
    <section className="question-stack">
      <div className="panel-heading mb-0"><h2>Soal pilihan ganda</h2><span className="badge">{input.questions.length} soal</span></div>
      {input.questions.map((question, index) => <fieldset className="panel stack question-card" key={index} disabled={!!busy}>
        <div className="panel-heading mb-0"><h3>Soal {index + 1}</h3>{input.questions.length > 1 &&
          <button type="button" className="icon-button" aria-label={`Hapus soal ${index + 1}`}
            onClick={() => setInput({ ...input, questions: input.questions.filter((_, i) => i !== index) })}><Trash2 size={17}/></button>}
        </div>
        <div className="field"><label htmlFor={`question-${index}`}>Pertanyaan {index + 1}</label><textarea id={`question-${index}`} required rows={2} maxLength={500}
          value={question.prompt} onChange={event => updateQuestion(index, { prompt: event.target.value })}/></div>
        <div className="field-grid">{question.options.map((option, optionIndex) => <div className="field" key={optionIndex}>
          <label htmlFor={`option-${index}-${optionIndex}`}>Pilihan {letters[optionIndex]}</label>
          <input id={`option-${index}-${optionIndex}`} required maxLength={240} value={option} onChange={event => {
            const options = [...question.options] as QuestionInput["options"];
            options[optionIndex] = event.target.value;
            updateQuestion(index, { options });
          }}/>
        </div>)}</div>
        <div className="field"><label htmlFor={`correct-${index}`}>Jawaban benar</label><select id={`correct-${index}`} value={question.correctIndex}
          onChange={event => updateQuestion(index, { correctIndex: Number(event.target.value) })}>
          {letters.map((letter, optionIndex) => <option key={letter} value={optionIndex}>Pilihan {letter}</option>)}
        </select></div>
      </fieldset>)}
    </section>
    <div className="actions">
      <button type="submit" className="btn btn-primary" disabled={!!busy}><Save size={17}/>{busy === "save" ? "Menyimpan…" : "Simpan kuis"}</button>
      {input.questions.length < 20 && <button type="button" className="btn btn-outline" disabled={!!busy} onClick={() => resize(input.questions.length + 1)}>
        <Plus size={17}/> Tambah soal
      </button>}
    </div>
    {error && <Notice message={error}/>}
  </form>;
}
