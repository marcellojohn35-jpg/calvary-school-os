import { HermesForm } from "@/components/teacher-ai";
import { PageTitle } from "@/components/ui";
import { aiConfigured } from "@/lib/ai";
import { getDb, one } from "@/lib/db";
import { documentKinds } from "@/lib/validation";
import { firstValue, requireActor, type Query } from "@/lib/web";

export const metadata = { title: "Hermes AI" };

export default async function Hermes({ searchParams }: { searchParams: Query }) {
  const actor = await requireActor("teacher");
  const profile = one<{ subject: string }>(getDb(), "SELECT subject FROM teacher_profiles WHERE school_id=? AND user_id=?", actor.schoolId, actor.id);
  const kind = firstValue((await searchParams).jenis);
  const initialKind = documentKinds.find(value => value === kind) ?? "material";
  return <>
    <PageTitle eyebrow="Asisten guru" title="Hermes AI" description="Siapkan bahan ajar sesuai konteks kelas Anda."/>
    <HermesForm configured={aiConfigured()} subject={profile?.subject ?? ""} initialKind={initialKind}/>
  </>;
}
