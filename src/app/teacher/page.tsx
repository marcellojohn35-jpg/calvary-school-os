import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardList, FileText, Plus, Sparkles } from "lucide-react";
import { PromptLink } from "@/components/teacher-ai";
import { dateLabel, Empty, PageTitle } from "@/components/ui";
import { aiConfigured } from "@/lib/ai";
import { getDb } from "@/lib/db";
import { listDocuments } from "@/lib/documents";
import { listQuizzes, listTeacherRooms } from "@/lib/learning";
import { documentLabels, roomLabels } from "@/lib/presentation";
import { requireActor } from "@/lib/web";

const quickActions = [
  { title: "Buat kuis", details: "Susun soal untuk kelas", href: "/teacher/learning/new", icon: Plus },
  { title: "Kelola pembelajaran", details: "Buka kuis dan sesi kelas", href: "/teacher/learning", icon: BookOpen },
  { title: "Administrasi", details: "Lihat modul pekerjaan guru", href: "/teacher/administration", icon: ClipboardList }
];

export const metadata = { title: "Ringkasan guru" };

export default async function Teacher() {
  const actor = await requireActor("teacher");
  const db = getDb();
  const rooms = listTeacherRooms(db, actor).filter(room => room.state !== "closed").slice(0, 4);
  const quizzes = listQuizzes(db, actor).slice(0, 4);
  const documents = listDocuments(db, actor).slice(0, 4);
  return <>
    <PageTitle eyebrow="Ringkasan guru" title={`Halo, ${actor.name.split(" ")[0]}.`}
      description="Siapkan pembelajaran, kelola kuis, dan tinjau hasil kelas Anda."/>
    <div className="section-stack">
      <section className="panel dashboard-hero">
        <div><span className="hero-icon"><Sparkles size={21} /></span>
          <h2>Hermes AI</h2>
          <p className="muted">Ubah ide mengajar menjadi draf materi, soal, atau lembar kerja.</p>
          <span className={`badge mt-3 ${aiConfigured() ? "badge-lobby" : ""}`}>{aiConfigured() ? "Penyedia dikonfigurasi" : "AI belum tersedia"}</span>
        </div>
        <PromptLink/>
      </section>
      <section>
        <div className="panel-heading"><h2>Aksi cepat</h2></div>
        <div className="auto-grid">{quickActions.map(({ title, details, href, icon: Icon }) => <Link className="quick-tile" href={href} key={href}>
          <span className="tile-icon"><Icon size={19}/></span><div><strong>{title}</strong><p>{details}</p></div><ArrowRight size={16}/>
        </Link>)}</div>
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>Aktivitas pembelajaran</h2><Link className="text-link" href="/teacher/learning">Lihat semua <ArrowRight size={15}/></Link></div>
        {rooms.length ? <div className="row-list">{rooms.map(room => <div className="list-row" key={room.id}>
          <div><Link className="text-link" href={`/teacher/learning/session/${room.id}`}>{room.topic}</Link><p className="muted">{room.className} · {room.subject}</p></div>
          <span className={`badge ${room.state === "active" ? "badge-live" : "badge-lobby"}`}>{roomLabels[room.state]}</span>
        </div>)}</div> : <Empty title="Belum ada sesi aktif" description="Buka ruang kuis untuk menyiapkan aktivitas bagi kelas."/>}
      </section>
      <div className="two-panel-grid">
        <section className="panel">
          <div className="panel-heading"><h2>Kuis terbaru</h2></div>
          {quizzes.length ? <div className="row-list">{quizzes.map(quiz => <div className="list-row" key={quiz.id}>
            <div><Link className="text-link" href={`/teacher/learning/${quiz.id}`}>{quiz.topic}</Link><p className="muted">{quiz.subject} · {quiz.total} soal</p></div>
            <small className="muted">{dateLabel(quiz.updatedAt)}</small>
          </div>)}</div> : <Empty title="Belum ada kuis" description="Kuis yang Anda simpan akan muncul di sini." href="/teacher/learning/new" action="Buat kuis"/>}
        </section>
        <section className="panel">
          <div className="panel-heading"><h2>Dokumen terbaru</h2><FileText size={18} className="muted"/></div>
          {documents.length ? <div className="row-list">{documents.map(doc => <div className="list-row" key={doc.id}>
            <div><Link className="text-link" href={`/teacher/studio/${doc.id}`}>{doc.title}</Link><p className="muted">{documentLabels[doc.kind]}</p></div>
            <small className="muted">{dateLabel(doc.createdAt)}</small>
          </div>)}</div> : <Empty title="Belum ada dokumen" description="Draf yang disimpan dari Hermes akan muncul di sini." href="/teacher/studio" action="Buka Studio"/>}
        </section>
      </div>
    </div>
  </>;
}
