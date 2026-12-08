import { adminUpdate } from "@/app/actions";
import { Notice, PageTitle } from "@/components/ui";
import { firstValue, requireActor, type Query } from "@/lib/web";

export const metadata = { title: "Pengaturan sekolah" };

export default async function AdminSettings({ searchParams }: { searchParams: Query }) {
  const actor = await requireActor("admin");
  const query = await searchParams;
  return <>
    <PageTitle eyebrow="Administrasi sekolah" title="Pengaturan sekolah" description="Kelola informasi ruang kerja sekolah ini."/>
    <section className="panel stack session-form">
      <h2>Identitas sekolah</h2>
      <Notice message={firstValue(query.error)}/>
      {query.saved && <Notice tone="success" message="Pengaturan sekolah disimpan."/>}
      <form className="form" action={adminUpdate}>
        <input type="hidden" name="operation" value="school"/>
        <div className="field"><label htmlFor="school-name">Nama sekolah</label><input id="school-name" name="name" required maxLength={100} defaultValue={actor.schoolName}/></div>
        <button className="btn btn-primary self-start">Simpan pengaturan</button>
      </form>
    </section>
  </>;
}
