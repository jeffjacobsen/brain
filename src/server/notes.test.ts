import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendCapture, localDate, localTime, readDailyNote } from "./notes";

let notesDir: string;

beforeEach(() => {
  notesDir = join(mkdtempSync(join(tmpdir(), "notes-test-")), "notes");
});

afterEach(() => {
  rmSync(join(notesDir, ".."), { recursive: true, force: true });
});

const file = () => readFileSync(join(notesDir, "2026-12-02.md"), "utf8");

test("dates and times are local and zero-padded", () => {
  const d = new Date(2026, 0, 5, 7, 3);
  expect(localDate(d)).toBe("2026-01-05");
  expect(localTime(d)).toBe("07:03");
});

test("a missing note reads as empty", () => {
  expect(readDailyNote(notesDir, "2026-12-02")).toBe("");
});

test("captures are appended to the day's markdown file, one line each", () => {
  appendCapture(notesDir, "first", new Date(2026, 11, 2, 9, 5));
  const returned = appendCapture(notesDir, "second", new Date(2026, 11, 2, 9, 6));
  expect(file()).toBe("# 2026-12-02\n\n- 09:05 first\n- 09:06 second\n");
  expect(returned).toBe(file());
  expect(readDailyNote(notesDir, "2026-12-02")).toBe(file());
});

test("a capture containing line breaks is saved as one line", () => {
  appendCapture(notesDir, "  one\ntwo\r\nthree  ", new Date(2026, 11, 2, 9, 5));
  expect(file()).toBe("# 2026-12-02\n\n- 09:05 one two three\n");
});

test("a note edited elsewhere without a trailing newline is kept and appended on a new line", () => {
  mkdirSync(notesDir, { recursive: true });
  writeFileSync(join(notesDir, "2026-12-02.md"), "# My own heading\n\nwritten in an editor");
  appendCapture(notesDir, "added", new Date(2026, 11, 2, 9, 5));
  expect(file()).toBe("# My own heading\n\nwritten in an editor\n- 09:05 added\n");
});

test("an empty capture is refused and writes nothing", () => {
  expect(() => appendCapture(notesDir, "  \n ", new Date(2026, 11, 2, 9, 5))).toThrow("Nothing to save");
  expect(readDailyNote(notesDir, "2026-12-02")).toBe("");
});
