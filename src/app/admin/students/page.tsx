import { AdminRoster } from "@/components/admin-roster";
import type { Query } from "@/lib/web";
export const metadata = { title: "Kelola siswa" };
export default function Students({ searchParams }: { searchParams: Query }) {
  return <AdminRoster role="student" searchParams={searchParams}/>;
}
