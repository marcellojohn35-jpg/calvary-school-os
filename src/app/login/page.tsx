import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { Notice, PublicCard, PublicShell } from "@/components/ui";
import { firstValue, identity, returnPath, type Query } from "@/lib/web";

export const metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: { searchParams: Query }) {
  const query = await searchParams;
  const next = returnPath(firstValue(query.next));
  if (await identity()) redirect(next ?? "/workspace");
  return <PublicShell><PublicCard title="Masuk" description="Gunakan akun sekolah untuk membuka ruang kerja Anda.">
    <Notice message={firstValue(query.error)} />
    {query.registered && <Notice tone="success" message="Akun dibuat. Masuk untuk menerima undangan."/>}
    <form action={login} className="form">
      {next && <input type="hidden" name="next" value={next}/>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required maxLength={254} /></div>
      <div className="field"><label htmlFor="password">Kata sandi</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} /></div>
      <button className="btn btn-primary" type="submit">Masuk <ArrowRight size={17}/></button>
    </form>
    <Link className="text-link" href="/join">Punya undangan sekolah?</Link>
  </PublicCard></PublicShell>;
}
