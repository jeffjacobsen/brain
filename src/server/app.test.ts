import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { createApp } from "./app";
import { countEvents, openDb, recordEvent } from "./db";

let dir: string;
let db: Database;
const at = new Date(2026, 11, 2, 9, 5); // local time
const clock = () => at;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "app-test-"));
  db = openDb(join(dir, "app.db"));
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
});

const capture = (app: ReturnType<typeof createApp>, text: unknown) =>
  app.request("/api/notes/today/captures", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

test("health answers ok", async () => {
  const res = await createApp(db, dir).request("/health");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});

test("events are counted by type, with zeros for types not seen", async () => {
  expect(await (await createApp(db, dir).request("/api/events/count")).json()).toEqual({ note_captured: 0 });
  recordEvent(db, "note_captured");
  recordEvent(db, "note_captured");
  expect(await (await createApp(db, dir).request("/api/events/count")).json()).toEqual({ note_captured: 2 });
});

test("stats prints the same format with no database at all", () => {
  const empty = mkdtempSync(join(tmpdir(), "stats-test-"));
  try {
    const p = Bun.spawnSync(["bun", "scripts/stats.ts"], { env: { ...process.env, DATA_DIR: empty }, stdout: "pipe" });
    expect(p.stdout.toString().trim()).toBe("note_captured 0");
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

test("today's note is empty before the first capture", async () => {
  const res = await createApp(db, dir, clock).request("/api/notes/today");
  expect(await res.json()).toEqual({ date: "2026-12-02", markdown: "" });
});

test("a capture is saved, returned, and shown by today's note", async () => {
  const app = createApp(db, dir, clock);
  const res = await capture(app, "hello");
  expect(res.status).toBe(201);
  const saved = (await res.json()) as { date: string; markdown: string };
  expect(saved).toEqual({ date: "2026-12-02", markdown: "# 2026-12-02\n\n- 09:05 hello\n" });
  expect(await (await app.request("/api/notes/today")).json()).toEqual(saved);
});

test("after a restart, today's note still shows every capture", async () => {
  await capture(createApp(db, dir, clock), "first");
  await capture(createApp(db, dir, clock), "second");
  db.close();
  db = openDb(join(dir, "app.db"));
  const { markdown } = (await (await createApp(db, dir, clock).request("/api/notes/today")).json()) as { markdown: string };
  expect(markdown).toBe("# 2026-12-02\n\n- 09:05 first\n- 09:05 second\n");
  expect(readFileSync(join(dir, "notes", "2026-12-02.md"), "utf8")).toBe(markdown);
});

test("an empty capture is not saved", async () => {
  const app = createApp(db, dir, clock);
  for (const text of ["", "   ", "\n", undefined, 42]) {
    const res = await capture(app, text);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Nothing to save" });
  }
  expect(existsSync(join(dir, "notes"))).toBe(false);
  expect(countEvents(db).note_captured).toBe(0);
});

test("a failed save answers with an error and records no event", async () => {
  writeFileSync(join(dir, "notes"), "a file where the notes folder should be");
  const res = await capture(createApp(db, dir, clock), "hello");
  expect(res.status).toBe(500);
  expect(((await res.json()) as { error: string }).error).toStartWith("Could not save:");
  expect(countEvents(db).note_captured).toBe(0);
});

test("each saved capture records one note_captured event", async () => {
  const app = createApp(db, dir, clock);
  await capture(app, "one");
  expect(countEvents(db).note_captured).toBe(1);
  await capture(app, "two");
  expect(countEvents(db).note_captured).toBe(2);
});

test("a capture still succeeds when its event cannot be written", async () => {
  db.exec("DROP TABLE events");
  const res = await capture(createApp(db, dir, clock), "kept");
  expect(res.status).toBe(201);
  expect(readFileSync(join(dir, "notes", "2026-12-02.md"), "utf8")).toContain("- 09:05 kept\n");
});
