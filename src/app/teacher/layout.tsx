import { Navigation } from "@/components/navigation";
import { identity } from "@/lib/web";

export default async function RoleLayout({ children }: { children: React.ReactNode }) {
  const current = await identity();
  if (current?.active?.role !== "teacher") return children;
  return <Navigation role="teacher" name={current.user.name} school={current.active.schoolName}>{children}</Navigation>;
}
