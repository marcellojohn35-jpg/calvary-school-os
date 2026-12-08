export async function workspaceRequest<T>(body: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/workspace", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
  } catch {
    throw new Error("Koneksi terputus. Coba lagi.");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Permintaan tidak dapat diproses. Coba lagi.");
  return payload as T;
}

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Terjadi kesalahan.";
