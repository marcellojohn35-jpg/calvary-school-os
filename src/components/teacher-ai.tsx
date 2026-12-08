"use client";

import Link from "next/link";
import { ArrowRight, Save, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage, workspaceRequest } from "@/lib/client";
import { documentLabels } from "@/lib/presentation";
import type { DocumentInput } from "@/lib/validation";
import { Notice } from "./ui";

export function PromptLink() {
  const [prompt, setPrompt] = useState("");
  const router = useRouter();
  function submit(event: FormEvent) {
    event.preventDefault();
    sessionStorage.setItem("calvary-hermes-prompt", prompt);
    router.push("/teacher/hermes");
  }
  return <form className="hero-prompt" onSubmit={submit}>
    <label htmlFor="home-prompt">Apa yang ingin Anda siapkan?</label>
    <input id="home-prompt" value={prompt} onChange={event => setPrompt(event.target.value)} maxLength={1500} placeholder="Contoh: Lembar kerja kelas 7"/>
    <button className="btn btn-primary">Buka Hermes <ArrowRight size={16}/></button>
  </form>;
}

export function HermesForm({ configured, subject, initialKind }: { configured: boolean; subject: string; initialKind: DocumentInput["kind"] }) {
  const [prompt, setPrompt] = useState("");
  const [kind, setKind] = useState(initialKind);
  const [draft, setDraft] = useState<DocumentInput>();
  const [busy, setBusy] = useState<"draft" | "save">();
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const saved = sessionStorage.getItem("calvary-hermes-prompt");
      if (saved !== null) setPrompt(saved);
      sessionStorage.removeItem("calvary-hermes-prompt");
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  async function generate(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy("draft");
    try {
      const result = await workspaceRequest<{ document: DocumentInput }>({
        op: "document.generate", kind, prompt: subject ? prompt + "\nMata pelajaran guru: " + subject : prompt
      });
      setDraft(result.document);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(undefined);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy("save");
    try {
      const result = await workspaceRequest<{ id: string }>({ op: "document.save", document: draft });
      router.push("/teacher/studio/" + result.id);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(undefined);
    }
  }

  return <div className="section-stack">
    <section className="panel stack">
      <div className="panel-heading mb-0"><div><h2>Draf untuk mengajar</h2><p className="muted">Buat materi, rancangan presentasi, atau lembar kerja.</p></div></div>
      {!configured && <Notice tone="info" message="Hermes AI belum tersedia. Anda tetap dapat membuat kuis secara manual." />}
      <form className="form" onSubmit={generate}>
        <div className="field"><label htmlFor="kind">Jenis draf</label><select id="kind" value={kind} onChange={event => setKind(event.target.value as DocumentInput["kind"])}>
          {Object.entries(documentLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></div>
        <div className="field"><label htmlFor="hermes-prompt">Instruksi</label><textarea id="hermes-prompt" rows={4} maxLength={1400} required
          value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="Tulis topik, tingkat kelas, dan tujuan pembelajaran."/></div>
        {subject && <p className="label-small">Mata pelajaran profil Anda: {subject}</p>}
        <p className="label-small">Gunakan konteks pengajaran tanpa nama atau informasi pribadi siswa.</p>
        <div className="actions">
          <button className="btn btn-primary" disabled={!configured || !!busy}><Sparkles size={17}/>{busy === "draft" ? "Menyiapkan draf…" : "Buat draf"}</button>
          <button type="button" className="btn btn-outline" disabled={!!busy || !!draft}
            onClick={() => { setError(""); setDraft({ kind, title: "", content: "" }); }}>Tulis draf manual</button>
          <Link href="/teacher/learning/new" className="btn btn-outline">Buat kuis manual</Link>
        </div>
      </form>
      <Notice message={error || undefined}/>
    </section>
    {draft && <section className="panel stack"><h2>Tinjau draf</h2>
      <form className="form" onSubmit={save}>
        <div className="field"><label htmlFor="doc-title">Judul</label><input id="doc-title" required maxLength={120} value={draft.title}
          onChange={event => setDraft({ ...draft, title: event.target.value })}/></div>
        <div className="field"><label htmlFor="doc-content">Isi</label><textarea id="doc-content" rows={12} required maxLength={12000} value={draft.content}
          onChange={event => setDraft({ ...draft, content: event.target.value })}/></div>
        <button className="btn btn-primary self-start" disabled={!!busy}><Save size={17}/>{busy === "save" ? "Menyimpan…" : "Simpan ke Studio"}</button>
      </form>
    </section>}
  </div>;
}
