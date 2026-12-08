import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { openDatabase } from "../../src/lib/db";
import { demoAccounts, demoPassword, seed } from "../../src/lib/seed";
import type { HostView, StudentView } from "../../src/lib/learning";

const artifactDirectory = process.env.CALVARY_SCREENSHOTS || "test-results/screenshots";
let directory: string;
let origin: string;
let app: ChildProcess | undefined;

async function availablePort() {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("Cannot allocate a test port");
  await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return address.port;
}

async function startApp(port: number) {
  let output = "";
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", SCHOOL_APP_ORIGIN: origin,
      SCHOOL_DB_PATH: join(directory, "test.sqlite"), SCHOOL_AI_PROVIDER: "off" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  app.stdout?.on("data", chunk => { output += chunk; });
  app.stderr?.on("data", chunk => { output += chunk; });
  try {
    await expect.poll(async () => {
      try { return (await fetch(origin + "/")).status; } catch { return 0; }
    }, { timeout: 20_000 }).toBe(200);
  } catch (error) {
    throw new Error("Production server did not start:\n" + output, { cause: error });
  }
}

async function stopApp() {
  if (app?.exitCode === null && app.signalCode === null) {
    const ended = once(app, "exit");
    app.kill("SIGTERM");
    await ended;
  }
  app = undefined;
}

async function logIn(page: Page, email: string, path = "/login") {
  await page.goto(origin + path);
  await fillLogin(page, email);
}

async function fillLogin(page: Page, email: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(demoPassword);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

async function newUserPage(browser: Browser, email: string) {
  const page = await browser.newPage();
  await logIn(page, email);
  await expect(page).toHaveURL(/\/(teacher|student|admin)$/);
  return page;
}

async function screenshot(page: Page, name: string) {
  await page.screenshot({ path: join(artifactDirectory, name + ".png"), fullPage: true, animations: "disabled" });
}

test.beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), "calvary-e2e-"));
  const db = openDatabase(join(directory, "test.sqlite"));
  seed(db);
  db.close();
  mkdirSync(artifactDirectory, { recursive: true });
  const port = await availablePort();
  origin = "http://127.0.0.1:" + port;
  await startApp(port);
});

test.afterAll(async () => {
  await stopApp();
  rmSync(directory, { force: true, recursive: true });
});

test("teacher hosts an edited manual quiz, two students submit, and results survive restart", async ({ browser }) => {
  const teacher = await newUserPage(browser, demoAccounts.teacher);
  const first = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const second = await newUserPage(browser, demoAccounts.second);
  const outsider = await newUserPage(browser, demoAccounts.outsider);
  await teacher.getByRole("link", { name: "Pembelajaran", exact: true }).click();
  await teacher.getByRole("link", { name: "Buat kuis", exact: true }).first().click();
  await expect(teacher.getByText("Generasi AI belum tersedia.", { exact: false })).toBeVisible();
  await teacher.getByLabel("Mata pelajaran").fill("Ilmu Pengetahuan Alam");
  await teacher.getByLabel("Topik").fill("Ekosistem");
  await teacher.getByLabel("Jumlah soal").selectOption("2");
  const prompts = [
    { prompt: "Apa contoh produsen?", options: ["Rumput", "Kelinci", "Elang", "Ayam"], answer: "0" },
    { prompt: "Apa sumber energi utama ekosistem?", options: ["Bulan", "Matahari", "Angin", "Air"], answer: "1" }
  ];
  for (const [index, item] of prompts.entries()) {
    const panel = teacher.locator(".question-card").nth(index);
    await panel.getByLabel("Pertanyaan " + (index + 1)).fill(item.prompt);
    for (const [i, label] of ["A", "B", "C", "D"].entries()) await panel.getByLabel("Pilihan " + label, { exact: true }).fill(item.options[i]);
    await panel.getByLabel("Jawaban benar").selectOption(item.answer);
  }
  await teacher.getByRole("button", { name: "Simpan kuis" }).click();
  await expect(teacher.getByText("Kuis disimpan.")).toBeVisible();
  await teacher.getByRole("link", { name: "Edit kuis" }).click();
  await teacher.getByLabel("Topik").fill("Ekosistem Kelas 7");
  await teacher.getByRole("button", { name: "Simpan kuis" }).click();
  await expect(teacher.getByRole("heading", { name: "Ekosistem Kelas 7" })).toBeVisible();
  await teacher.getByRole("button", { name: "Buka ruang" }).click();
  const code = (await teacher.getByTestId("room-code").textContent())!;
  const joinUrl = await teacher.getByLabel("Tautan ruang").inputValue();
  await expect(teacher.getByRole("img", { name: "QR untuk membuka tautan ruang kuis" })).toBeVisible();
  expect(joinUrl).toBe(origin + "/student/join?code=" + code);
  await screenshot(teacher, "teacher-room");

  await first.goto(joinUrl);
  await expect(first).toHaveURL(/\/login\?next=/);
  await fillLogin(first, demoAccounts.first);
  await expect(first.getByLabel("Kode ruang")).toHaveValue(code);
  await first.getByRole("button", { name: "Gabung ruang" }).click();
  await expect(first.getByText("Menunggu guru memulai kuis")).toBeVisible();

  await second.getByRole("link", { name: "Gabung Kuis", exact: true }).first().click();
  await second.getByLabel("Kode ruang").fill(code);
  await second.getByRole("button", { name: "Gabung ruang" }).click();
  await expect(second.getByText("Menunggu guru memulai kuis")).toBeVisible();

  await outsider.goto(joinUrl);
  await outsider.getByRole("button", { name: "Gabung ruang" }).click();
  await expect(outsider.getByRole("alert").filter({ hasText: "Ruang tidak tersedia" })).toBeVisible();
  const sessionId = new URL(first.url()).pathname.split("/").at(-1)!;
  const endpoint = origin + "/api/session/" + sessionId;
  expect((await outsider.request.get(endpoint)).status()).toBe(404);
  const anonymous = await browser.newContext();
  expect((await anonymous.request.get(endpoint)).status()).toBe(401);
  await anonymous.close();
  await first.goto(origin + "/teacher/learning");
  await expect(first).toHaveURL(origin + "/student");
  const denied = await first.request.post(origin + "/api/workspace", {
    headers: { origin }, data: { op: "session.state", id: sessionId, state: "active" }
  });
  expect(denied.status()).toBe(403);
  await first.goto(origin + "/student/session/" + sessionId);

  await expect(teacher.getByText("2 siswa", { exact: true })).toBeVisible();
  await teacher.getByRole("button", { name: "Mulai kuis" }).click();
  await expect(first.getByText(prompts[0].prompt, { exact: false })).toBeVisible();
  await expect(second.getByText(prompts[0].prompt, { exact: false })).toBeVisible();

  const visibleData: StudentView = await (await first.request.get(endpoint)).json();
  expect(visibleData.result).toBeUndefined();
  expect(Object.keys(visibleData.questions[0].options[0])).toEqual(["id", "label"]);
  expect(visibleData.questions[0]).not.toHaveProperty("correct");
  await screenshot(first, "student-quiz-mobile");

  async function answer(page: Page, index: number, name: string) {
    const form = page.locator("form").filter({ has: page.getByText(prompts[index].prompt, { exact: false }) });
    await form.getByRole("radio", { name }).check();
    await form.getByRole("button", { name: "Kirim jawaban" }).click();
    await expect(form.getByText("Jawaban tersimpan")).toBeVisible();
  }

  await Promise.all([answer(first, 0, "Rumput"), answer(second, 0, "Ayam")]);
  await Promise.all([answer(first, 1, "Matahari"), answer(second, 1, "Matahari")]);
  const question = visibleData.questions[0];
  const duplicate = await first.request.post(origin + "/api/workspace", {
    headers: { origin }, data: { op: "answer.submit", id: sessionId, questionId: question.id, optionId: question.options[1].id }
  });
  expect(duplicate.status()).toBe(409);
  const hostData: HostView = await (await teacher.request.get(endpoint)).json();
  expect(hostData.participants.map(item => item.answered)).toEqual([2, 2]);
  expect(hostData.participants.map(item => item.score)).toEqual([null, null]);

  await teacher.getByRole("button", { name: "Akhiri sesi", exact: true }).click();
  await teacher.getByRole("button", { name: "Ya, akhiri sesi" }).click();
  await expect(teacher.getByRole("heading", { name: "Hasil sesi" })).toBeVisible();
  await expect(teacher.getByRole("row", { name: /Nara Demo/ })).toContainText("2/2");
  await expect(teacher.getByRole("row", { name: /Bima Demo/ })).toContainText("1/2");
  await expect(first.getByText("2 dari 2")).toBeVisible();
  await expect(second.getByText("1 dari 2")).toBeVisible();
  await expect(second.getByText("2 dari 2")).toHaveCount(0);
  await screenshot(teacher, "teacher-results");

  await first.reload();
  await expect(first.getByText("2 dari 2")).toBeVisible();
  await stopApp();
  await startApp(Number(new URL(origin).port));
  await Promise.all([teacher.reload(), second.reload()]);
  await expect(teacher.getByRole("row", { name: /Bima Demo/ })).toContainText("1/2");
  await expect(second.getByText("1 dari 2")).toBeVisible();
  await second.getByRole("link", { name: "Buka Hasil Saya" }).click();
  await expect(second.getByText("Skor 1/2")).toBeVisible();
  await second.getByRole("link", { name: "Ekosistem Kelas 7" }).click();
  await expect(second.getByText("1 dari 2")).toBeVisible();

  await Promise.all([teacher.close(), first.close(), second.close(), outsider.close()]);
});

test("administrator creates a class and issues, redeems and revokes private invitations", async ({ browser }) => {
  const admin = await newUserPage(browser, demoAccounts.admin);
  await admin.getByRole("link", { name: "Kelas", exact: true }).first().click();
  await admin.getByRole("textbox", { name: "Nama kelas", exact: true }).fill("7C");
  await admin.getByRole("button", { name: "Tambah kelas" }).click();
  await expect(admin.getByRole("heading", { name: "7C" })).toBeVisible();
  await admin.getByRole("link", { name: "Siswa", exact: true }).click();
  const candidate = "murid-baru@demo.example";
  await admin.getByLabel("Email penerima").fill(candidate);
  await admin.getByLabel("Kelas awal").selectOption({ label: "7C" });
  await admin.getByRole("button", { name: "Buat undangan" }).click();
  const link = await admin.getByLabel("Tautan undangan").inputValue();
  await expect(admin.getByRole("img", { name: "QR undangan sekolah" })).toBeVisible();

  const invitee = await browser.newPage();
  await invitee.goto(link);
  await expect(invitee.getByRole("button", { name: "Terima undangan" })).toHaveCount(0);
  await invitee.getByText("Buat akun baru", { exact: true }).click();
  await invitee.getByLabel("Nama lengkap").fill("Siswa Uji");
  await invitee.getByLabel("Email penerima").fill(candidate);
  await invitee.getByLabel("Kata sandi baru").fill(demoPassword);
  await invitee.getByRole("button", { name: "Buat akun" }).click();
  await expect(invitee.getByText("Akun dibuat.", { exact: false })).toBeVisible();
  await fillLogin(invitee, candidate);
  await invitee.getByRole("button", { name: "Terima undangan" }).click();
  await expect(invitee).toHaveURL(origin + "/student");
  await admin.reload();
  await expect(admin.getByText("Siswa Uji", { exact: true })).toBeVisible();
  await expect(admin.getByText("Kelas 7C", { exact: true })).toBeVisible();
  await expect(admin.getByText("Diterima", { exact: true })).toBeVisible();
  await invitee.goto(link);
  await expect(invitee.getByRole("alert").filter({ hasText: "Undangan tidak valid" })).toBeVisible();
  await admin.getByLabel("Email penerima").fill("dibatalkan@demo.example");
  await admin.getByRole("button", { name: "Buat undangan" }).click();
  const revoked = await admin.getByLabel("Tautan undangan").inputValue();
  await admin.getByRole("button", { name: "Cabut undangan" }).click();
  await expect(admin.getByText("Dicabut", { exact: true })).toBeVisible();
  await invitee.goto(revoked);
  await expect(invitee.getByRole("alert").filter({ hasText: "Undangan tidak valid" })).toBeVisible();
  await screenshot(admin, "administrator-students");
  await Promise.all([admin.close(), invitee.close()]);
});

test("AI reports unavailable and teachers can save and reopen a manual Studio draft", async ({ browser }) => {
  const teacher = await newUserPage(browser, demoAccounts.teacher);
  await teacher.getByLabel("Apa yang ingin Anda siapkan?").fill("Ekosistem hutan untuk kelas 7");
  await teacher.getByRole("button", { name: "Buka Hermes" }).click();
  await expect(teacher.getByLabel("Instruksi")).toHaveValue("Ekosistem hutan untuk kelas 7");
  await expect(teacher.getByRole("button", { name: "Buat draf", exact: true })).toBeDisabled();
  const generation = await teacher.request.post(origin + "/api/workspace", { headers: { origin }, data: {
    op: "quiz.generate", context: { subject: "IPA", topic: "Ekosistem", grade: "7", difficulty: "sedang", count: 1 }
  } });
  expect(generation.status()).toBe(503);
  await teacher.getByRole("button", { name: "Tulis draf manual" }).click();
  await teacher.getByLabel("Judul").fill("Materi uji ekosistem");
  await teacher.getByLabel("Isi", { exact: true }).fill("Ekosistem terdiri dari organisme dan lingkungannya.");
  await teacher.getByRole("button", { name: "Simpan ke Studio" }).click();
  await expect(teacher.getByRole("heading", { name: "Materi uji ekosistem" })).toBeVisible();
  await teacher.reload();
  await expect(teacher.getByText("Ekosistem terdiri dari organisme dan lingkungannya.")).toBeVisible();
  await teacher.close();
});

test("responsive routes and navigation work at 320, 390, 768, and 1440 pixels", async ({ browser }) => {
  const teacher = await newUserPage(browser, demoAccounts.teacher);
  const student = await newUserPage(browser, demoAccounts.first);
  const admin = await newUserPage(browser, demoAccounts.admin);
  const guest = await browser.newPage();
  for (const width of [320, 390, 768, 1440]) {
    for (const page of [teacher, student, admin, guest]) await page.setViewportSize({ width, height: 920 });
    for (const [page, paths] of [
      [guest, ["/", "/login", "/join"]],
      [teacher, ["/teacher", "/teacher/learning", "/teacher/learning/new", "/teacher/hermes", "/teacher/administration", "/teacher/studio", "/teacher/settings"]],
      [student, ["/student", "/student/join", "/student/results"]],
      [admin, ["/admin", "/admin/classes", "/admin/students", "/admin/teachers", "/admin/settings"]]
    ] as [Page, string[]][]) {
      for (const path of paths) {
        await page.goto(origin + path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const layout = await page.evaluate(() => ({
          width: document.documentElement.clientWidth,
          content: document.documentElement.scrollWidth,
          shortTarget: [...document.querySelectorAll<HTMLElement>(".btn,.icon-button,.sidebar nav a,.account-menu summary")]
            .find(element => element.getBoundingClientRect().height > 0 && element.getBoundingClientRect().height < 44)?.textContent
        }));
        expect(layout.content, path + " at " + width).toBeLessThanOrEqual(layout.width);
        expect(layout.shortTarget, path + " at " + width).toBeUndefined();
      }
    }
    await teacher.goto(origin + "/teacher");
    const navigation = teacher.getByRole("navigation", { name: "Navigasi utama" });
    if (width < 768) {
      await teacher.getByRole("button", { name: "Buka menu" }).click();
      await expect(navigation.getByRole("link", { name: "Studio Mengajar", exact: true })).toBeVisible();
      await teacher.keyboard.press("Escape");
      await expect(navigation).toBeHidden();
    } else {
      await teacher.getByRole("button", { name: "Ringkas navigasi" }).click();
      await expect(teacher.getByRole("button", { name: "Perluas navigasi" })).toBeVisible();
      await teacher.getByRole("button", { name: "Perluas navigasi" }).click();
    }
    if (width === 390 || width === 1440) await screenshot(teacher, "teacher-dashboard-" + width);
  }
  await guest.goto(origin);
  await screenshot(guest, "home");
  await Promise.all([teacher.close(), student.close(), admin.close(), guest.close()]);
});

test("records cold-load Chromium transfer and request counts for the landing page and teacher dashboard", async ({ browser }) => {
  const guest = await browser.newPage();
  const teacher = await newUserPage(browser, demoAccounts.teacher);
  const results = [];
  for (const [page, path] of [[guest, "/"], [teacher, "/teacher"]] as const) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.goto(origin + path, { waitUntil: "networkidle" });
    const metrics = await page.evaluate(() => {
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      const resources = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
        .filter(resource => new URL(resource.name).origin === location.origin);
      return {
        requests: 1 + resources.length,
        transferBytes: navigation.transferSize + resources.reduce((total, resource) => total + resource.transferSize, 0),
        scriptTransferBytes: resources.filter(resource => resource.initiatorType === "script")
          .reduce((total, resource) => total + resource.transferSize, 0)
      };
    });
    expect(metrics.transferBytes).toBeGreaterThan(0);
    results.push({ path, ...metrics });
  }
  const report = JSON.stringify({ browser: browser.version(), conditions: "Local production build, cache disabled, no throttling, measured at network idle", results }, null, 2);
  writeFileSync(join(artifactDirectory, "performance.json"), report + "\n");
  console.log(report);
  await Promise.all([guest.close(), teacher.close()]);
});
