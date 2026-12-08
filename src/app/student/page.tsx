import Link from "next/link";
import { ArrowRight, ScanLine } from "lucide-react";
import { Empty, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { studentActivities, studentResults } from "@/lib/learning";
import { roomLabels } from "@/lib/presentation";
import { requireActor } from "@/lib/web";

export const metadata = { title: "Ringkasan siswa" };

export default async function Student() {
  const actor = await requireActor("student");
  const activities = studentActivities(getDb(), actor);
  const results = studentResults(getDb(), actor).slice(0, 4);
  return <>
    <PageTitle eyebrow="Ringkasan siswa" title={`Halo, ${actor.name.split(" ")[0]}.`}
      description="Buka kegiatan kelas dan lihat hasil belajar Anda."
      action={<Link className="btn btn-primary" href="/student/join"><ScanLine size={18}/> Gabung kuis</Link>}/>
    <div className="section-stack">
      <section className="panel">
        <div className="panel-heading"><h2>Aktivitas tersedia</h2></div>
        {activities.length ? <div className="row-list">{activities.map(room => <div className="list-row" key={room.id}>
          <div><strong>{room.topic}</strong><p className="muted">{room.subject} · {room.className} · {roomLabels[room.state]}</p></div>
          <Link className="btn btn-outline" href={"/student/join?code=" + room.code}>Gabung <ArrowRight size={15}/></Link>
        </div>)}</div> : <Empty title="Belum ada aktivitas" description="Kuis yang dibuka guru untuk kelas Anda akan tampil di sini."/>}
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>Hasil terbaru</h2><Link className="text-link" href="/student/results">Hasil Saya <ArrowRight size={15}/></Link></div>
        {results.length ? <div className="row-list">{results.map(result => <div className="list-row" key={result.id}>
          <div><Link className="text-link" href={"/student/session/" + result.id}>{result.topic}</Link><p className="muted">{result.subject}</p></div>
          <span className="badge badge-live">{result.score}/{result.total}</span>
        </div>)}</div> : <Empty title="Belum ada hasil" description="Skor akan tampil setelah guru mengakhiri sesi."/>}
      </section>
    </div>
  </>;
}
