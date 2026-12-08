import { ScanLine } from "lucide-react";
import { studentJoin } from "@/app/actions";
import { Notice, PageTitle } from "@/components/ui";
import { firstValue, requireActor, type Query } from "@/lib/web";
import { isRoomCode } from "@/lib/validation";

export const metadata = { title: "Gabung kuis" };

export default async function JoinQuiz({ searchParams }: { searchParams: Query }) {
  const query = await searchParams;
  const raw = firstValue(query.code);
  const code = raw && isRoomCode(raw) ? raw.trim().toUpperCase() : "";
  await requireActor("student", "/student/join" + (code ? "?code=" + code : ""));
  return <>
    <PageTitle eyebrow="Ruang siswa" title="Gabung kuis" description="Masukkan kode ruang dari guru atau buka tautan dari QR."/>
    <section className="panel stack session-form">
      <span className="tile-icon"><ScanLine size={22}/></span>
      <Notice message={firstValue(query.error)}/>
      <form action={studentJoin} className="form">
        <div className="field"><label htmlFor="code">Kode ruang</label><input id="code" name="code" type="text" required minLength={6} maxLength={6}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} defaultValue={code} placeholder="6 karakter"/></div>
        <button className="btn btn-primary self-start">Gabung ruang</button>
      </form>
    </section>
  </>;
}
