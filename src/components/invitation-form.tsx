"use client";

import Image from "next/image";
import { Copy, Link2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { errorMessage, workspaceRequest } from "@/lib/client";
import type { SchoolClass } from "@/lib/schools";
import { dateLabel, Notice } from "./ui";

export function InvitationForm({ role, classes }: { role: "teacher" | "student"; classes: SchoolClass[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [invite, setInvite] = useState<{ url: string; qr: string; expiresAt: number }>();
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setCopyStatus("");
    setInvite(undefined);
    const values = new FormData(event.currentTarget);
    try {
      const result = await workspaceRequest<{ url: string; qr: string; expiresAt: number }>({
        op: "invite.create", role, email: values.get("email"), classId: values.get("class") || undefined
      });
      setInvite(result);
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopyStatus("Tautan undangan disalin.");
    } catch {
      setCopyStatus("Salin alamat dari kolom tautan undangan.");
    }
  }

  return <div className="stack">
    <form className="form-inline" onSubmit={submit}>
      <div className="field"><label htmlFor="invite-email">Email penerima</label><input type="email" id="invite-email" name="email" required maxLength={254}/></div>
      {role === "student" && classes.length > 0 && <div className="field"><label htmlFor="invite-class">Kelas awal</label>
        <select id="invite-class" name="class"><option value="">Pilih nanti</option>
          {classes.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select></div>}
      <button className="btn btn-primary" disabled={busy}><Link2 size={17}/>{busy ? "Menyiapkan…" : "Buat undangan"}</button>
    </form>
    <Notice message={error || undefined}/>
    {invite && <div className="share-grid question-card panel">
      <div className="stack invite-output">
        <p>Bagikan tautan atau QR ini hanya kepada penerima. Undangan berlaku 24 jam, hingga {dateLabel(invite.expiresAt)}.</p>
        <div className="field"><label htmlFor="invite-url">Tautan undangan</label><input id="invite-url" value={invite.url} readOnly onFocus={event => event.currentTarget.select()}/></div>
        <button type="button" className="btn btn-outline self-start" onClick={copy}><Copy size={17}/> Salin undangan</button>
        {copyStatus && <p role="status" className="label-small">{copyStatus}</p>}
      </div>
      <Image src={invite.qr} alt="QR undangan sekolah" width={140} height={140} unoptimized/>
    </div>}
  </div>;
}
