"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronDown, ChevronsUpDown, ClipboardList, GraduationCap, House, LayoutGrid, LogOut, Menu, PanelLeftClose, PanelLeftOpen, ScanLine, School, Settings, Sparkles, Users, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Brand } from "./ui";
import { logout } from "@/app/actions";
import type { Role } from "@/lib/auth";

const menus = {
  teacher: [
    { label: "Ringkasan", href: "/teacher", icon: House },
    { label: "Hermes AI", href: "/teacher/hermes", icon: Sparkles },
    { label: "Administrasi", href: "/teacher/administration", icon: ClipboardList },
    { label: "Pembelajaran", href: "/teacher/learning", icon: BookOpen },
    { label: "Studio Mengajar", href: "/teacher/studio", icon: LayoutGrid },
    { label: "Pengaturan", href: "/teacher/settings", icon: Settings }
  ],
  student: [
    { label: "Ringkasan", href: "/student", icon: House },
    { label: "Gabung Kuis", href: "/student/join", icon: ScanLine },
    { label: "Hasil Saya", href: "/student/results", icon: ClipboardList }
  ],
  admin: [
    { label: "Ringkasan", href: "/admin", icon: House },
    { label: "Guru", href: "/admin/teachers", icon: GraduationCap },
    { label: "Siswa", href: "/admin/students", icon: Users },
    { label: "Kelas", href: "/admin/classes", icon: School },
    { label: "Pengaturan", href: "/admin/settings", icon: Settings }
  ]
};

const roleLabel = { teacher: "Guru", student: "Siswa", admin: "Administrator" };

export function Navigation({ role, school, name, children }: { role: Role; school: string; name: string; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const active = [...menus[role]].reverse().find(item => pathname === item.href || pathname.startsWith(item.href + "/")) ?? menus[role][0];
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join("");
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
      if (event.key === "Tab") {
        const items = sidebar.current?.querySelectorAll<HTMLElement>("a[href], button");
        const first = items?.[0];
        const last = items?.[items.length - 1];
        if (event.shiftKey && first && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        }
        if (!event.shiftKey && last && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    const mobile = matchMedia("(max-width: 767px)");
    function onResize() { if (!mobile.matches) setOpen(false); }
    mobile.addEventListener("change", onResize);
    document.addEventListener("keydown", keyboard);
    return () => {
      mobile.removeEventListener("change", onResize);
      document.removeEventListener("keydown", keyboard);
    };
  }, [open]);

  function closeMobile() {
    setOpen(false);
    menuButton.current?.focus();
  }

  return <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""} ${open ? "sidebar-open" : ""}`}>
    <a className="skip-link" href="#konten">Lewati ke konten</a>
    {open && <button className="sidebar-overlay" tabIndex={-1} aria-label="Tutup menu" onClick={closeMobile} />}
    <aside className="sidebar" id="navigasi-utama" ref={sidebar}>
      <div className="sidebar-brand">
        <Link href={"/" + role} onClick={() => setOpen(false)}><Brand light /></Link>
        <button ref={closeButton} className="icon-button sidebar-mobile-close" onClick={closeMobile} aria-label="Tutup menu"><X size={21}/></button>
      </div>
      <Link href="/workspace?pilih=1" className="school-selector" onClick={() => setOpen(false)} title={school}>
        <span className="school-icon"><School size={17} /></span>
        <span className="school-label"><strong>{school}</strong><small>Ruang sekolah</small></span>
        <ChevronsUpDown className="school-chevron" size={14} />
      </Link>
      <p className="sidebar-caption">Ruang kerja</p>
      <nav aria-label="Navigasi utama">{menus[role].map(({ label, href, icon: Icon }) =>
        <Link key={href} href={href} title={label} aria-label={label} onClick={() => setOpen(false)} aria-current={active.href === href ? "page" : undefined}>
          <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
        </Link>
      )}</nav>
      <div className="sidebar-footer">Calvary Works Tech</div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <div className="topbar-location">
          <button className="icon-button toggle-desktop" type="button" onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Perluas navigasi" : "Ringkas navigasi"} aria-controls="navigasi-utama" aria-expanded={!collapsed}>
            {collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}
          </button>
          <button ref={menuButton} className="icon-button toggle-mobile" type="button" onClick={() => setOpen(!open)} aria-expanded={open}
            aria-controls="navigasi-utama" aria-label="Buka menu"><Menu size={22}/></button>
          <span className="topbar-divider"/><span className="topbar-role">Ruang {roleLabel[role]}</span>
          <span className="topbar-slash">/</span><strong>{active.label}</strong>
        </div>
        <details className="account-menu">
          <summary><span className="sr-only">Menu akun </span><span className="avatar">{initials}</span>{" "}
            <span className="account-name"><strong>{name}</strong>{" "}<small>{roleLabel[role]}</small></span><ChevronDown size={14} /></summary>
          <div className="account-popover">
            <Link href="/workspace?pilih=1"><School size={16}/> Pilih sekolah</Link>
            <form action={logout}><button type="submit"><LogOut size={16}/> Keluar</button></form>
          </div>
        </details>
      </header>
      <main className="main-content" id="konten">{children}</main>
    </div>
  </div>;
}
