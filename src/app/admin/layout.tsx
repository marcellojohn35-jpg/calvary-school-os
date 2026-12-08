import { Navigation } from "@/components/navigation";
import { identity } from "@/lib/web";

export default async function RoleLayout({ children }: { children: React.ReactNode }) {
  const current = await identity();
  if (current?.active?.role !== "admin") return children;
  return <Navigation role="admin" name={current.user.name} school={current.active.schoolName}>{children}</Navigation>;
}
