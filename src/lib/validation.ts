import { z } from "zod";

z.config(z.locales.id());

export const text = (max: number) => z.string().trim().min(1, "Isi bagian ini.").max(max);
export const emailSchema = z.string().trim().toLowerCase().max(254).email("Alamat email tidak valid.");
export const passwordSchema = z.string().min(15, "Gunakan minimal 15 karakter.").max(128);
export const roomCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z2-9]{6}$/, "Masukkan kode ruang 6 karakter.");
export const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const idSchema = z.string().uuid();
export const difficultySchema = z.enum(["mudah", "sedang", "sulit"]);
export const grades = Array.from({ length: 12 }, (_, i) => String(i + 1));
export const gradeSchema = z.string().refine(grade => grades.includes(grade), "Pilih tingkat kelas 1–12.");

export const quizContextSchema = z.object({
  subject: text(80), grade: gradeSchema, topic: text(120), difficulty: difficultySchema
});
export const quizPromptSchema = quizContextSchema.extend({ count: z.number().int().min(1).max(20) });
export const questionSchema = z.object({
  prompt: text(500),
  options: z.tuple([text(240), text(240), text(240), text(240)])
    .refine(options => new Set(options.map(option => option.toLowerCase())).size === 4, "Pilihan jawaban harus berbeda."),
  correctIndex: z.number().int().min(0).max(3)
});
export const quizSchema = quizContextSchema.extend({ questions: z.array(questionSchema).min(1).max(20) });
export const documentKinds = ["material", "presentation", "worksheet"] as const;
export const documentSchema = z.object({
  title: text(120), kind: z.enum(documentKinds), content: text(12000)
});

export type QuizInput = z.infer<typeof quizSchema>;
export type QuestionInput = z.infer<typeof questionSchema>;
export type QuizPrompt = z.infer<typeof quizPromptSchema>;
export type DocumentInput = z.infer<typeof documentSchema>;

export class AppError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AppError";
    this.status = status;
  }
}

export function reject(message: string, status?: number): never {
  throw new AppError(message, status);
}

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) reject(result.error.issues[0]?.message ?? "Masukan tidak valid.");
  return result.data;
}

export function isRoomCode(raw: string) {
  return roomCodeSchema.safeParse(raw).success;
}
