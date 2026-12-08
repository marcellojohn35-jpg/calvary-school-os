import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Calvary School OS", template: "%s · Calvary School OS" },
  description: "Ruang kerja sekolah untuk guru, siswa, dan administrasi. Let Teachers Teach.",
  icons: { icon: "/icon.svg" }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
