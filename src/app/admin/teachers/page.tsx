import { AdminRoster } from "@/components/admin-roster";
import type { Query } from "@/lib/web";
export const metadata = { title: "Kelola guru" };
export default function Teachers({ searchParams }: { searchParams: Query }) {
  return <AdminRoster role="teacher" searchParams={searchParams}/>;
}
