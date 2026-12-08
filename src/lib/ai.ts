import { z } from "zod";
import { documentSchema, questionSchema, reject, type DocumentInput, type QuestionInput, type QuizPrompt } from "./validation.ts";

export type DraftRequest = { kind: DocumentInput["kind"]; prompt: string };
export interface GenerationProvider {
  quiz(context: QuizPrompt): Promise<QuestionInput[]>;
  document(input: DraftRequest): Promise<DocumentInput>;
}

function providerConfig() {
  const model = process.env.SCHOOL_AI_MODEL;
  const apiKey = process.env.SCHOOL_AI_API_KEY;
  if (process.env.SCHOOL_AI_PROVIDER !== "openai" || !model || !apiKey) return;
  return { model, apiKey };
}

export function aiConfigured() {
  return Boolean(providerConfig());
}

export function getProvider(): GenerationProvider {
  const config = providerConfig();
  if (!config) reject("Hermes AI belum tersedia. Kuis tetap bisa dibuat secara manual.", 503);
  const { model, apiKey } = config;
  async function generate<T>(instruction: string, input: object, schema: z.ZodType<T>) {
    let response: Response;
    try {
      response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(25000),
        headers: { "content-type": "application/json", authorization: "Bearer " + apiKey },
        body: JSON.stringify({
          model, response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "Buat draf pembelajaran dalam Bahasa Indonesia. Balas hanya dengan JSON. Jangan gunakan atau meminta data pribadi. " + instruction },
            { role: "user", content: JSON.stringify(input) }
          ]
        })
      });
    } catch {
      reject("Hermes AI tidak dapat dihubungi. Coba lagi atau lanjutkan secara manual.", 502);
    }
    if (!response.ok) reject("Hermes AI tidak dapat menyiapkan draf saat ini.", 502);
    try {
      const payload = await response.json();
      const result = schema.safeParse(JSON.parse(payload.choices[0].message.content));
      if (result.success) return result.data;
    } catch {
      // Treat malformed responses like other provider output errors.
    }
    reject("Format draf dari Hermes AI tidak valid. Coba lagi atau lanjutkan secara manual.", 502);
  }

  return {
    async quiz(context) {
      const result = await generate("Kembalikan {questions:[{prompt,options,correctIndex}]}. Setiap soal memiliki empat opsi teks yang berbeda dan indeks jawaban 0–3. Gunakan tepat sejumlah soal dalam count.",
        context, z.object({ questions: z.array(questionSchema).length(context.count) }));
      return result.questions;
    },
    document(input) {
      return generate("Kembalikan {title,kind,content}. Pertahankan nilai kind persis seperti masukan. Gunakan teks biasa dengan paragraf pendek.",
        input, documentSchema.refine(document => document.kind === input.kind));
    }
  };
}
