import Link from "next/link";
import { acceptInvitation, logout, register } from "@/app/actions";
import { Notice, PublicCard, PublicShell } from "@/components/ui";
import { getDb } from "@/lib/db";
import { findInvitation } from "@/lib/schools";
import { firstValue, identity, type Query } from "@/lib/web";

export const metadata = { title: "Gabung sekolah", robots: { index: false, follow: false } };

export default async function JoinPage({ searchParams }: { searchParams: Query }) {
  const query = await searchParams;
  const raw = firstValue(query.token);
  const invitation = raw ? findInvitation(getDb(), raw) : undefined;
  const current = await identity();
  const loginHref = raw ? "/login?next=" + encodeURIComponent("/join?token=" + raw) : "/login";
  return <PublicShell><PublicCard title="Gabung sekolah" description="Buka tautan atau pindai QR undangan dari administrator sekolah.">
    <Notice message={firstValue(query.error)} />
    {!raw && <form action="/join" className="form" method="get">
      <div className="field"><label htmlFor="token">Token undangan</label><input id="token" name="token" required minLength={43} maxLength={43} autoComplete="off" spellCheck={false} /></div>
      <button className="btn btn-primary" type="submit">Periksa undangan</button>
    </form>}
    {raw && !invitation && <Notice message="Undangan tidak valid, sudah dipakai, atau sudah kedaluwarsa."/>}
    {raw && invitation && current && <form action={acceptInvitation} className="form">
      <input type="hidden" name="token" value={raw}/>
      <p>Akun saat ini <strong>{current.user.email}</strong></p>
      <button className="btn btn-primary">Terima undangan</button>
      <button className="btn btn-outline" formAction={logout}>Keluar untuk mengganti akun</button>
    </form>}
    {raw && invitation && !current && <>
      <Link href={loginHref} className="btn btn-primary">Masuk untuk menerima undangan</Link>
      <details className="subtle-detail">
        <summary>Buat akun baru</summary>
        <form action={register} className="form">
          <input type="hidden" name="token" value={raw}/>
          <div className="field"><label htmlFor="register-name">Nama lengkap</label><input id="register-name" name="name" autoComplete="name" required maxLength={100}/></div>
          <div className="field"><label htmlFor="register-email">Email penerima</label><input id="register-email" type="email" name="email" autoComplete="email" required maxLength={254}/></div>
          <div className="field"><label htmlFor="register-password">Kata sandi baru</label><input id="register-password" type="password" name="password" autoComplete="new-password" required minLength={15} maxLength={128} placeholder="Minimal 15 karakter"/></div>
          <button className="btn btn-outline">Buat akun</button>
        </form>
      </details>
    </>}
  </PublicCard></PublicShell>;
}
