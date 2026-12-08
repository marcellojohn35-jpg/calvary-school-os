import Link from "next/link";
import { ArrowRight, GraduationCap, School, Users } from "lucide-react";
import { PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { listClasses, roster } from "@/lib/schools";
import { requireActor } from "@/lib/web";

export const metadata = { title: "Ringkasan administrasi" };

export default async function Admin() {
  const actor = await requireActor("admin");
  const db = getDb();
  const links = [
    { href: "/admin/teachers", icon: GraduationCap, title: "Guru", count: roster(db, actor, "teacher").filter(member => member.active).length },
    { href: "/admin/students", icon: Users, title: "Siswa", count: roster(db, actor, "student").filter(member => member.active).length },
    { href: "/admin/classes", icon: School, title: "Kelas", count: listClasses(db, actor.schoolId).length }
  ];
  return <>
    <PageTitle eyebrow="Administrasi sekolah" title={actor.schoolName} description="Kelola anggota, undangan, dan kelas di ruang kerja ini."/>
    <div className="auto-grid">{links.map(({ title, count, href, icon: Icon }) => <Link key={href} href={href} className="quick-tile">
      <span className="tile-icon"><Icon size={20}/></span><div><strong>{title}</strong><p>{count} aktif</p></div><ArrowRight size={16}/>
    </Link>)}</div>
  </>;
}
