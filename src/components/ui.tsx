import Link from "next/link";
import { ArrowRight, GraduationCap, Inbox } from "lucide-react";
import type { ReactNode } from "react";

export function Brand({ light = false }: { light?: boolean }) {
  return <span className={`brand ${light ? "brand-light" : ""}`}>
    <span className="brand-icon"><GraduationCap size={21} strokeWidth={1.8} /></span>
    <span className="brand-name"><strong>Calvary</strong>{" "}<small>School OS</small></span>
  </span>;
}

export function Notice({ message, tone = "error" }: { message?: string; tone?: "error" | "success" | "info" }) {
  return message ? <p className={`notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>{message}</p> : null;
}

export function Empty({ title, description, href, action }: { title: string; description: string; href?: string; action?: string }) {
  return <div className="empty">
    <span className="empty-icon"><Inbox size={21} /></span>
    <strong>{title}</strong><p>{description}</p>
    {href && action && <Link className="text-link" href={href}>{action}<ArrowRight size={15} /></Link>}
  </div>;
}

export function PageTitle({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <header className="page-title">
    <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description && <p className="muted">{description}</p>}</div>
    {action && <div className="page-actions">{action}</div>}
  </header>;
}

export function PublicShell({ children }: { children: ReactNode }) {
  return <div className="public-shell">
    <header className="public-header">
      <Link href="/"><Brand /></Link>
      <Link href="/login" className="btn btn-outline">Masuk</Link>
    </header>
    <main className="public-content">{children}</main>
    <footer className="public-footer"><span>Calvary Works Tech</span><span>Calvary School OS</span></footer>
  </div>;
}

export function PublicCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="public-card panel">
    <p className="eyebrow">Calvary School OS</p>
    <h1>{title}</h1><p className="muted">{description}</p>
    <div className="stack public-card-body">{children}</div>
  </section>;
}

export const dateLabel = (time: number) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(time);
