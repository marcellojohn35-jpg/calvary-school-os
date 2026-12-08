import Link from "next/link";
import { ArrowRight, Play, Plus } from "lucide-react";
import { teacherHost } from "@/app/actions";
import { dateLabel, Empty, Notice, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { listQuizzes, listTeacherRooms } from "@/lib/learning";
import { difficultyLabels, roomLabels } from "@/lib/presentation";
import { listClasses } from "@/lib/schools";
import { firstValue, requireActor, type Query } from "@/lib/web";

export const metadata = { title: "Pembelajaran Interaktif" };

export default async function Learning({ searchParams }: { searchParams: Query }) {
  const actor = await requireActor("teacher");
  const db = getDb();
  const query = await searchParams;
  const quizzes = listQuizzes(db, actor);
  const rooms = listTeacherRooms(db, actor);
  const classes = listClasses(db, actor.schoolId);
  return <>
    <PageTitle eyebrow="Ruang guru" title="Pembelajaran Interaktif"
      description="Susun kuis, buka ruang untuk kelas, dan tinjau hasil siswa."
      action={<Link className="btn btn-primary" href="/teacher/learning/new"><Plus size={18}/> Buat kuis</Link>}/>
    <div className="section-stack">
      <Notice message={firstValue(query.error)}/>
      {query.saved && <Notice tone="success" message="Kuis disimpan."/>}
      <section>
        <div className="panel-heading"><h2>Kuis saya</h2><span className="badge">{quizzes.length} kuis</span></div>
        {!quizzes.length ? <Empty title="Belum ada kuis" description="Buat kuis pilihan ganda pertama untuk kelas Anda." href="/teacher/learning/new" action="Buat kuis"/> :
          <div className="auto-grid">{quizzes.map(quiz => <article className="panel quiz-card" key={quiz.id}>
            <h3>{quiz.topic}</h3><p className="muted">{quiz.subject} · Kelas {quiz.grade} · {quiz.total} soal · {difficultyLabels[quiz.difficulty]}</p>
            <Link className="text-link" href={"/teacher/learning/" + quiz.id}>Edit kuis <ArrowRight size={14}/></Link>
            {classes.length ? <form action={teacherHost}>
              <input type="hidden" name="quiz" value={quiz.id}/>
              <div className="field"><label htmlFor={"class-" + quiz.id}>Kelas peserta</label><select id={"class-" + quiz.id} name="class" required>
                {classes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></div>
              <button className="btn btn-primary"><Play size={15}/> Buka ruang</button>
            </form> : <p className="label-small">Administrator perlu membuat kelas untuk membuka ruang.</p>}
          </article>)}</div>}
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>Riwayat sesi</h2></div>
        {rooms.length ? <div className="row-list">{rooms.map(room => <div className="list-row" key={room.id}>
          <div><Link className="text-link" href={"/teacher/learning/session/" + room.id}>{room.topic}</Link>
            <p className="muted">{room.className} · {dateLabel(room.createdAt)}</p></div>
          <span className={`badge ${room.state === "active" ? "badge-live" : room.state === "lobby" ? "badge-lobby" : ""}`}>{roomLabels[room.state]}</span>
        </div>)}</div> : <Empty title="Belum ada sesi" description="Ruang yang Anda buka dan hasilnya akan muncul di sini."/>}
      </section>
    </div>
  </>;
}
