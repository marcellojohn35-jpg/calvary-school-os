import { updateTeacher } from "@/app/actions";
import { Notice, PageTitle } from "@/components/ui";
import { getDb, one } from "@/lib/db";
import { firstValue, requireActor, type Query } from "@/lib/web";

export const metadata = { title: "Pengaturan guru" };

export default async function Settings({ searchParams }: { searchParams: Query }) {
  const actor = await requireActor("teacher");
  const query = await searchParams;
  const profile = one<{ subject: string }>(getDb(), "SELECT subject FROM teacher_profiles WHERE school_id=? AND user_id=?", actor.schoolId, actor.id);
  return <>
    <PageTitle eyebrow="Ruang guru" title="Pengaturan" description="Atur konteks pengajaran untuk ruang kerja Anda."/>
    <section className="panel stack session-form">
      <h2>Profil pengajaran</h2>
      <Notice message={firstValue(query.error)}/>
      {query.saved && <Notice tone="success" message="Pengaturan disimpan."/>}
      <p className="muted">{actor.name} · {actor.email}</p>
      <form className="form" action={updateTeacher}>
        <div className="field"><label htmlFor="subject">Mata pelajaran utama</label><input id="subject" name="subject" maxLength={80} defaultValue={profile?.subject}/></div>
        <button type="submit" className="btn btn-primary self-start">Simpan pengaturan</button>
      </form>
    </section>
  </>;
}
