"use client";

import Image from "next/image";
import Link from "next/link";
import { Check, Copy, Hourglass, Play, Square, Trophy, Users } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { workspaceRequest, errorMessage } from "@/lib/client";
import type { HostView, StudentView } from "@/lib/learning";
import { roomLabels } from "@/lib/presentation";
import { Empty, Notice } from "./ui";

function useRoom<T extends HostView | StudentView>(initial: T) {
  const [view, setView] = useState(initial);
  const [pollError, setPollError] = useState("");
  const revision = useRef(0);
  const active = view.state !== "closed";
  const id = view.id;

  function update(apply: (current: T) => T) {
    revision.current++;
    setView(apply);
  }

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;

    function schedule() {
      if (!disposed && !stopped && document.visibilityState === "visible") timer = setTimeout(poll, 3000);
    }

    async function poll() {
      if (document.visibilityState !== "visible" || disposed || stopped) return;
      const controller = new AbortController();
      request = controller;
      const before = revision.current;
      try {
        const response = await fetch("/api/session/" + id, { cache: "no-store", signal: controller.signal });
        if (disposed || controller.signal.aborted) return;
        if ([401, 403, 404].includes(response.status)) {
          stopped = true;
          setPollError("Sesi tidak dapat diakses. Kembali ke ruang kerja untuk memeriksa akses Anda.");
          return;
        }
        if (!response.ok) throw new Error("poll");
        const fresh: T = await response.json();
        if (disposed || controller.signal.aborted) return;
        if (before === revision.current) setView(fresh);
        setPollError("");
      } catch {
        if (!disposed && !controller.signal.aborted) setPollError("Koneksi terputus. Pembaruan sesi akan dicoba lagi.");
      } finally {
        if (request === controller) {
          request = undefined;
          schedule();
        }
      }
    }

    function onVisibility() {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") {
        request?.abort();
        request = undefined;
      } else if (!request) {
        void poll();
      }
    }

    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      disposed = true;
      clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, id]);

  return { view, update, pollError };
}

export function HostRoom({ initial, qr, joinUrl }: { initial: HostView; qr: string; joinUrl: string }) {
  const { view, update, pollError } = useRoom(initial);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function transition(state: "active" | "closed") {
    setBusy(true);
    setError("");
    try {
      const result = await workspaceRequest<{ view: HostView }>({ op: "session.state", id: view.id, state });
      update(() => result.view);
      setConfirm(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setMessage("Tautan ruang disalin.");
    } catch {
      setMessage("Salin alamat dari kolom tautan ruang.");
    }
  }

  return <div className="section-stack">
    <Notice message={error || pollError || undefined}/>
    {view.state !== "closed" && <section className="panel stack">
      <div className="panel-heading mb-0"><h2>Undang peserta</h2><span className={`badge ${view.state === "active" ? "badge-live" : "badge-lobby"}`}>{roomLabels[view.state]}</span></div>
      <div className="share-grid">
        <div className="room-code-wrap">
          <p className="muted">Kode ruang</p><p className="room-code" data-testid="room-code">{view.code}</p>
          <p className="muted">Bagikan kode atau QR kepada siswa di kelas {view.className}.</p>
          <div className="field w-full"><label htmlFor="join-url">Tautan ruang</label><input id="join-url" value={joinUrl} readOnly onFocus={event => event.currentTarget.select()}/></div>
          <button type="button" className="btn btn-outline" onClick={copy}><Copy size={17}/> Salin tautan</button>
          {message && <p className="label-small" role="status">{message}</p>}
        </div>
        <Image src={qr} alt="QR untuk membuka tautan ruang kuis" width={140} height={140} unoptimized/>
      </div>
      <div className="actions">
        {view.state === "lobby" && <button className="btn btn-primary" disabled={busy} onClick={() => transition("active")}><Play size={17}/> Mulai kuis</button>}
        {!confirm && <button className="btn btn-outline" disabled={busy} onClick={() => setConfirm(true)}><Square size={16}/> Akhiri sesi</button>}
      </div>
      {confirm && <div className="stack"><Notice tone="info" message="Siswa tidak bisa mengirim jawaban lagi setelah sesi diakhiri."/>
        <div className="actions">
          <button className="btn btn-danger" disabled={busy} onClick={() => transition("closed")}>Ya, akhiri sesi</button>
          <button className="btn btn-outline" disabled={busy} onClick={() => setConfirm(false)}>Batal</button>
        </div>
      </div>}
    </section>}
    <section className="panel">
      <div className="panel-heading">
        <div><h2>{view.state === "closed" ? "Hasil sesi" : "Peserta"}</h2>
          <p className="muted">{view.state === "closed" ? "Sesi selesai. Hasil sudah tersimpan." : "Daftar diperbarui selama sesi berlangsung."}</p></div>
        <span className="badge"><Users size={14} className="mr-1"/> {view.participants.length} siswa</span>
      </div>
      {view.participants.length ? <table className="data-table">
        <thead><tr><th scope="col">Nama siswa</th><th scope="col">Terjawab</th>{view.state === "closed" && <th scope="col">Skor</th>}</tr></thead>
        <tbody>{view.participants.map(participant => <tr key={participant.id}>
          <th scope="row">{participant.name}</th><td>{participant.answered}/{view.total}</td>
          {view.state === "closed" && <td>{participant.score}/{view.total}</td>}
        </tr>)}</tbody>
      </table> : <Empty title="Belum ada peserta" description={view.state === "closed" ? "Tidak ada siswa yang bergabung pada sesi ini." : "Siswa akan muncul setelah memasukkan kode ruang."}/>}
    </section>
  </div>;
}

export function StudentRoom({ initial }: { initial: StudentView }) {
  const { view, update, pollError } = useRoom(initial);
  const [chosen, setChosen] = useState<Record<string,string>>({});
  const [sending, setSending] = useState<string>();
  const [error, setError] = useState("");

  async function submit(event: FormEvent, questionId: string) {
    event.preventDefault();
    if (!chosen[questionId] || sending) return;
    setSending(questionId);
    setError("");
    try {
      const result = await workspaceRequest<{ optionId: string }>({
        op: "answer.submit", id: view.id, questionId, optionId: chosen[questionId]
      });
      update(current => ({ ...current, questions: current.questions.map(question =>
        question.id === questionId ? { ...question, selected: result.optionId } : question) }));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(undefined);
    }
  }

  return <div className="section-stack">
    <Notice message={error || pollError || undefined}/>
    {view.state === "lobby" && <section className="panel stack">
      <span className="tile-icon"><Hourglass size={21}/></span>
      <h2>Menunggu guru memulai kuis</h2><p className="muted">Pertanyaan akan muncul secara otomatis saat sesi dimulai.</p>
    </section>}
    {view.state === "active" && <>
      <section className="panel stack">
        <div className="panel-heading mb-0"><h2>Soal kuis</h2><span className="badge badge-live" role="status">
          {view.questions.filter(question => question.selected).length}/{view.questions.length} terjawab
        </span></div>
        <p className="muted">Pilih satu jawaban per soal. Jawaban terkunci setelah dikirim.</p>
      </section>
      {view.questions.map((question, index) => <form className="panel form" key={question.id} onSubmit={event => submit(event, question.id)}>
        <fieldset className="stack" disabled={!!question.selected || !!sending}>
          <legend className="mb-2">{index + 1}. {question.prompt}</legend>
          {question.options.map(option => <label className="answer-option" key={option.id}>
            <input type="radio" name={question.id} checked={(question.selected ?? chosen[question.id]) === option.id}
              onChange={() => setChosen(current => ({ ...current, [question.id]: option.id }))}/>{option.label}
          </label>)}
        </fieldset>
        {question.selected ? <p className="badge badge-live self-start" role="status"><Check size={15} className="mr-1"/> Jawaban tersimpan</p> :
          <button className="btn btn-primary self-start" disabled={!chosen[question.id] || !!sending}>
            {sending === question.id ? "Mengirim…" : "Kirim jawaban"}
          </button>}
      </form>)}
    </>}
    {view.state === "closed" && <section className="panel stack">
      <span className="tile-icon"><Trophy size={21}/></span>
      <h2>Hasil kuis Anda</h2>
      {view.result && <><p className="result-number">{view.result.score} dari {view.result.total}</p>
        <p className="muted">{view.result.answered} soal terjawab.</p></>}
      <Link className="btn btn-outline self-start" href="/student/results">Buka Hasil Saya</Link>
    </section>}
  </div>;
}
