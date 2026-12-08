import { Plus } from "lucide-react";
import { adminUpdate } from "@/app/actions";
import { Empty, Notice, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/db";
import { listClasses, type SchoolClass } from "@/lib/schools";
import { grades } from "@/lib/validation";
import { firstValue, requireActor, type Query } from "@/lib/web";

export const metadata = { title: "Kelola kelas" };

function ClassForm({ schoolClass }: { schoolClass?: SchoolClass }) {
  const key = schoolClass?.id ?? "new";
  return <form action={adminUpdate} className="form-inline">
    <input type="hidden" name="operation" value="class"/>
    {schoolClass && <input type="hidden" name="target" value={schoolClass.id}/>}
    <div className="field"><label htmlFor={key + "-name"}>Nama kelas</label><input id={key + "-name"} name="name" defaultValue={schoolClass?.name} required maxLength={50} placeholder="Contoh: 7A"/></div>
    <div className="field"><label htmlFor={key + "-grade"}>Tingkat</label><select id={key + "-grade"} name="grade" defaultValue={schoolClass?.grade ?? "7"}>
      {grades.map(grade => <option key={grade} value={grade}>Kelas {grade}</option>)}
    </select></div>
    <button className="btn btn-primary">{schoolClass ? "Simpan kelas" : <><Plus size={17}/> Tambah kelas</>}</button>
  </form>;
}

export default async function Classes({ searchParams }: { searchParams: Query }) {
  const actor = await requireActor("admin");
  const query = await searchParams;
  const classes = listClasses(getDb(), actor.schoolId, true);
  return <>
    <PageTitle eyebrow="Administrasi sekolah" title="Kelas" description="Atur daftar kelas yang digunakan di ruang pembelajaran."/>
    <div className="section-stack">
      <Notice message={firstValue(query.error)}/>
      {query.saved && <Notice tone="success" message="Perubahan disimpan."/>}
      <section className="panel stack"><h2>Kelas baru</h2><ClassForm/></section>
      <section className="panel">
        <div className="panel-heading"><h2>Daftar kelas</h2></div>
        {classes.length ? <div className="row-list">{classes.map(item => <div className="list-row" key={item.id}>
          <div className="grow"><h3>{item.name} {item.archived === 1 && <span className="badge">Diarsipkan</span>}</h3><p className="muted">Tingkat {item.grade} · {item.members} siswa aktif</p>
            <details><summary>Edit kelas</summary><ClassForm schoolClass={item}/></details>
          </div>
          <form action={adminUpdate}>
            <input type="hidden" name="operation" value="archive"/><input type="hidden" name="target" value={item.id}/>
            <input type="hidden" name="value" value={item.archived ? "0" : "1"}/>
            <button className="btn btn-outline">{item.archived ? "Pulihkan" : "Arsipkan"}</button>
          </form>
        </div>)}</div> : <Empty title="Belum ada kelas" description="Tambahkan kelas untuk menerima siswa dan menjalankan kuis."/>}
      </section>
    </div>
  </>;
}
