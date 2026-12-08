import Link from "next/link";

export default function NotFound() {
  return <section className="panel stack" style={{ maxWidth: 480, margin: "48px auto" }}>
    <h1>Halaman tidak tersedia</h1>
    <p className="muted">Periksa alamat yang dibuka atau kembali ke ruang kerja.</p>
    <Link className="btn btn-primary self-start" href="/workspace">Ke ruang kerja</Link>
  </section>;
}
