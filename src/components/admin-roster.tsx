import { adminUpdate } from "@/app/actions";
import { getDb, all } from "@/lib/db";
import { invitations, listClasses, roster } from "@/lib/schools";
import { firstValue, requireActor, type Query } from "@/lib/web";
import { InvitationForm } from "./invitation-form";
import { dateLabel, Empty, Notice, PageTitle } from "./ui";

export async function AdminRoster({ role, searchParams }: { role: "teacher" | "student"; searchParams: Query }) {
  const actor = await requireActor("admin");
  const query = await searchParams;
  const db = getDb();
  const members = roster(db, actor, role);
  const invites = invitations(db, actor, role);
  const classes = role === "student" ? listClasses(db, actor.schoolId) : [];
  const assignments = role === "student" ? all<{ classId: string; userId: string }>(db,
    "SELECT class_id AS classId,user_id AS userId FROM class_memberships WHERE school_id=?", actor.schoolId) : [];
  const name = role === "teacher" ? "Guru" : "Siswa";
  return <>
    <PageTitle eyebrow="Administrasi sekolah" title={name} description={`Kelola akses ${name.toLowerCase()} dan undangan sekolah.`}/>
    <div className="section-stack">
      <Notice message={firstValue(query.error)}/>
      {query.saved && <Notice tone="success" message="Perubahan disimpan."/>}
      <section className="panel stack">
        <h2>Undang {name.toLowerCase()}</h2>
        <p className="muted">Penerima membuka tautan atau QR, masuk, lalu menerima undangan.</p>
        <InvitationForm role={role} classes={classes}/>
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>Daftar {name.toLowerCase()}</h2></div>
        {members.length ? <div className="row-list">{members.map(member => <div className="list-row" key={member.id}>
          <div>
            <strong>{member.name}</strong><p className="muted">{member.email}</p>
            {role === "student" && <p className="muted">{member.classes ? "Kelas " + member.classes : "Belum terdaftar di kelas"}</p>}
            {classes.length > 0 && <details><summary>Ubah kelas</summary>
              <form className="form" action={adminUpdate}>
                <input type="hidden" name="operation" value="assign"/><input type="hidden" name="target" value={member.id}/>
                <div>{classes.map(item => <label className="check-row" key={item.id}>
                  <input type="checkbox" name="classes" value={item.id} defaultChecked={assignments.some(entry => entry.userId === member.id && entry.classId === item.id)}/>{item.name}
                </label>)}</div>
                <button className="btn btn-primary self-start">Simpan kelas siswa</button>
              </form>
            </details>}
          </div>
          <div className="actions">
            <span className={`badge ${member.active ? "badge-live" : ""}`}>{member.active ? "Aktif" : "Nonaktif"}</span>
            <form action={adminUpdate}>
              <input type="hidden" name="operation" value="status"/><input type="hidden" name="target" value={member.id}/>
              <input type="hidden" name="role" value={role}/><input type="hidden" name="value" value={member.active ? "0" : "1"}/>
              <button className="btn btn-outline">{member.active ? "Nonaktifkan" : "Aktifkan"}</button>
            </form>
          </div>
        </div>)}</div> : <Empty title={`Belum ada ${name.toLowerCase()}`} description="Anggota akan tampil setelah menerima undangan."/>}
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>Undangan terbaru</h2></div>
        {invites.length ? <div className="row-list">{invites.map(invite =>
          <div className="list-row" key={invite.id}>
            <div><strong>{invite.email}</strong><p className="muted">Berlaku hingga {dateLabel(invite.expiresAt)}</p></div>
            <div className="actions"><span className="badge">{invite.status}</span>
              {invite.status === "Menunggu" && <form action={adminUpdate}>
                <input type="hidden" name="operation" value="revoke"/><input type="hidden" name="target" value={invite.id}/>
                <input type="hidden" name="role" value={role}/><button className="btn btn-outline">Cabut undangan</button>
              </form>}
            </div>
          </div>
        )}</div> : <Empty title="Belum ada undangan" description="Undangan yang dibuat akan tampil di sini."/>}
      </section>
    </div>
  </>;
}
