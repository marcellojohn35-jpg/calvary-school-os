import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { dateLabel, Empty, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { studentResults } from "@/lib/learning";
import { requireActor } from "@/lib/web";

export const metadata = { title: "Hasil Saya" };

export default async function Results() {
  const actor = await requireActor("student");
  const results = studentResults(getDb(), actor);
  return <>
    <PageTitle eyebrow="Ruang siswa" title="Hasil Saya" description="Riwayat skor kuis yang Anda ikuti."/>
    <section className="panel">
      {results.length ? <div className="row-list">{results.map(result => <div className="list-row" key={result.id}>
        <div><Link className="text-link" href={"/student/session/" + result.id}>{result.topic} <ArrowRight size={15}/></Link>
          <p className="muted">{result.subject} · {dateLabel(result.closedAt)}</p></div>
        <span className="badge badge-live">Skor {result.score}/{result.total}</span>
      </div>)}</div> : <Empty title="Belum ada hasil kuis" description="Hasil pribadi Anda tersedia setelah sesi berakhir." href="/student/join" action="Gabung kuis"/>}
    </section>
  </>;
}
