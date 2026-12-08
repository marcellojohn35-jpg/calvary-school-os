import Link from "next/link";
import { ArrowRight, School } from "lucide-react";
import { redirect } from "next/navigation";
import { chooseSchool, logout } from "@/app/actions";
import { Notice, PublicCard, PublicShell } from "@/components/ui";
import { firstValue, identity, returnPath, type Query } from "@/lib/web";

export const metadata = { title: "Pilih sekolah" };
const roles = { admin: "Administrator", teacher: "Guru", student: "Siswa" };

export default async function Workspace({ searchParams }: { searchParams: Query }) {
  const [query, current] = await Promise.all([searchParams, identity()]);
  const next = returnPath(firstValue(query.next));
  if (!current) redirect(next ? "/login?next=" + encodeURIComponent(next) : "/login");
  if (current.active && !query.pilih) redirect(next ?? "/" + current.active.role);
  return <PublicShell><PublicCard title="Pilih sekolah" description={"Anda masuk sebagai " + current.user.name + "."}>
    <Notice message={firstValue(query.error)}/>
    {current.memberships.length ? current.memberships.map(item => <form action={chooseSchool} key={item.schoolId}>
      <input type="hidden" name="school" value={item.schoolId}/>
      {next && <input type="hidden" name="next" value={next}/>}
      <button className="btn btn-outline role-card">
        <School size={20}/><span className="flex-1">{item.schoolName} <small className="muted">· {roles[item.role]}</small></span><ArrowRight size={16}/>
      </button>
    </form>) : <Notice tone="info" message="Akun ini belum terhubung dengan sekolah."/>}
    <div className="actions">
      <Link href="/join" className="btn btn-outline">Gunakan undangan</Link>
      <form action={logout}><button className="btn btn-outline">Keluar</button></form>
    </div>
  </PublicCard></PublicShell>;
}
