import Link from "next/link";
import { ArrowRight, GraduationCap } from "lucide-react";
import { PublicShell } from "@/components/ui";

export default function Home() {
  return <PublicShell>
    <section className="landing">
      <span className="hero-icon"><GraduationCap size={32} strokeWidth={1.7} /></span>
      <p className="eyebrow">Calvary School OS</p>
      <h1>Let Teachers Teach.</h1>
      <p className="muted">Siapkan materi, jalankan kuis kelas, dan lihat hasil belajar dalam satu ruang kerja sekolah.</p>
      <div className="actions">
        <Link className="btn btn-primary" href="/login">Masuk ke ruang kerja <ArrowRight size={17}/></Link>
        <Link className="btn btn-outline" href="/join">Gabung sekolah</Link>
      </div>
    </section>
  </PublicShell>;
}
