import { CalendarCheck, ClipboardList, FileText, NotebookPen, Table2 } from "lucide-react";
import { PageTitle } from "@/components/ui";
import { requireActor } from "@/lib/web";

export const metadata = { title: "Administrasi" };
const modules = [
  { name: "Presensi", details: "Catat kehadiran siswa per kelas.", icon: CalendarCheck },
  { name: "Jurnal mengajar", details: "Simpan catatan kegiatan pembelajaran.", icon: NotebookPen },
  { name: "Rencana pembelajaran", details: "Susun rencana pertemuan dan tujuan belajar.", icon: ClipboardList },
  { name: "Rekap nilai", details: "Kumpulkan nilai kelas dalam satu daftar.", icon: Table2 },
  { name: "Laporan sekolah", details: "Siapkan ringkasan untuk pelaporan.", icon: FileText }
];

export default async function Administration() {
  await requireActor("teacher");
  return <>
    <PageTitle eyebrow="Ruang guru" title="Administrasi" description="Modul untuk kegiatan administrasi pembelajaran."/>
    <div className="auto-grid">{modules.map(({ name, details, icon: Icon }) => <article className="panel module-card stack" key={name}>
      <span className="tile-icon"><Icon size={18}/></span><div><h2>{name}</h2><p className="muted mt-1">{details}</p></div>
      <span className="badge self-start">Dalam pengembangan</span>
    </article>)}</div>
  </>;
}
