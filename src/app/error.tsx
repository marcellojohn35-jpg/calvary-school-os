"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="panel stack" style={{ maxWidth: 480, margin: "48px auto" }}>
    <h1>Terjadi kesalahan</h1>
    <p className="muted">Halaman ini belum bisa dimuat.</p>
    <button className="btn btn-primary self-start" onClick={reset}>Coba lagi</button>
  </section>;
}
