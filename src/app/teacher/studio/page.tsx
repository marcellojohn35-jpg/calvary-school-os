import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardList, Files, Presentation, ScrollText } from "lucide-react";
import { dateLabel, Empty, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { listDocuments } from "@/lib/documents";
import { documentLabels } from "@/lib/presentation";
import { requireActor } from "@/lib/web";

export const metadata = { title: "Studio Mengajar" };
const modules = [
  { name: "Presentasi", icon: Presentation, href: "/teacher/hermes?jenis=presentation" },
  { name: "Materi pembelajaran", icon: BookOpen, href: "/teacher/hermes?jenis=material" },
  { name: "Bank soal", icon: Files },
  { name: "Lembar kerja", icon: ScrollText, href: "/teacher/hermes?jenis=worksheet" },
  { name: "Evaluasi pembelajaran", icon: ClipboardList }
];

export default async function Studio() {
  const actor = await requireActor("teacher");
  const documents = listDocuments(getDb(), actor);
  return <>
    <PageTitle eyebrow="Ruang guru" title="Studio Mengajar" description="Buka dan tinjau bahan ajar yang tersimpan."/>
    <div className="section-stack">
      <div className="auto-grid">{modules.map(({ name, icon: Icon, href }) => <article className="panel module-card stack" key={name}>
        <span className="tile-icon"><Icon size={18}/></span><h2>{name}</h2>
        {href ? <Link href={href} className="text-link">Siapkan draf <ArrowRight size={14}/></Link> : <span className="badge self-start">Dalam pengembangan</span>}
      </article>)}</div>
      <section className="panel">
        <div className="panel-heading"><h2>Dokumen tersimpan</h2></div>
        {documents.length ? <div className="row-list">{documents.map(doc => <div className="list-row" key={doc.id}>
          <div><Link className="text-link" href={`/teacher/studio/${doc.id}`}>{doc.title}</Link><p className="muted">{documentLabels[doc.kind]}</p></div>
          <small className="muted">{dateLabel(doc.createdAt)}</small>
        </div>)}</div> : <Empty title="Belum ada dokumen" description="Draf yang disimpan dari Hermes akan muncul di sini."/>}
      </section>
    </div>
  </>;
}
