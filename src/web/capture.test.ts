import { expect, mock, test } from "bun:test";
import { afterSave, initialScreen, loadToday, pressCapture, saveCapture, shouldOpenCapture } from "./capture";

const key = (over: Partial<Parameters<typeof shouldOpenCapture>[0]> = {}) => ({
  key: "n",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target: { tagName: "BODY" },
  ...over,
});

test("n opens capture only when pressed alone outside a text field", () => {
  expect(shouldOpenCapture(key())).toBe(true);
  expect(shouldOpenCapture(key({ target: null }))).toBe(true);
  expect(shouldOpenCapture(key({ target: { tagName: "INPUT" } }))).toBe(false);
  expect(shouldOpenCapture(key({ target: { tagName: "TEXTAREA" } }))).toBe(false);
  expect(shouldOpenCapture(key({ target: { tagName: "SELECT" } }))).toBe(false);
  expect(shouldOpenCapture(key({ target: { tagName: "DIV", isContentEditable: true } }))).toBe(false);
  expect(shouldOpenCapture(key({ ctrlKey: true }))).toBe(false);
  expect(shouldOpenCapture(key({ metaKey: true }))).toBe(false);
  expect(shouldOpenCapture(key({ altKey: true }))).toBe(false);
  expect(shouldOpenCapture(key({ key: "N" }))).toBe(false);
});

const respond = (status: number, body: unknown) =>
  mock(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

test("a saved capture returns the note the server now has", async () => {
  const fetchFn = respond(201, { date: "2026-12-02", markdown: "# 2026-12-02\n\n- 09:05 hi\n" });
  const r = await saveCapture("hi", fetchFn as unknown as typeof fetch);
  expect(r).toEqual({ ok: true, date: "2026-12-02", markdown: "# 2026-12-02\n\n- 09:05 hi\n" });
  const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("/api/notes/today/captures");
  expect(init.method).toBe("POST");
  expect(JSON.parse(init.body as string)).toEqual({ text: "hi" });
});

test("a failed save returns the server's error", async () => {
  const r = await saveCapture("hi", respond(500, { error: "Could not save: disk full" }) as unknown as typeof fetch);
  expect(r).toEqual({ ok: false, error: "Could not save: disk full" });
});

test("an unreachable server is an error, not a throw", async () => {
  const fetchFn = mock(async () => {
    throw new TypeError("Failed to fetch");
  });
  const r = await saveCapture("hi", fetchFn as unknown as typeof fetch);
  expect(r.ok).toBe(false);
  expect(await loadToday(fetchFn as unknown as typeof fetch)).toMatchObject({ ok: false });
});

test("each press of the capture key opens the box anew, so it takes focus even when already open", () => {
  const open = pressCapture({ ...initialScreen, text: "half typed" });
  expect(open.opened).toBeGreaterThan(0);
  const again = pressCapture(open);
  expect(again.opened).not.toBe(open.opened);
  expect(again.text).toBe("half typed");
});

test("a saved capture shows the server's note and clears the box", () => {
  const before = { note: { date: "2026-12-02", markdown: "" }, text: "hi", error: "old", opened: 2 };
  const r = { ok: true as const, date: "2026-12-02", markdown: "# 2026-12-02\n\n- 09:05 hi\n" };
  expect(afterSave(before, r)).toEqual({ note: { date: r.date, markdown: r.markdown }, text: "", error: "", opened: 0 });
});

test("a failed save keeps the typed text and the open box, and shows the error", () => {
  const before = { note: null, text: "hi", error: "", opened: 1 };
  expect(afterSave(before, { ok: false, error: "Could not save: disk full" })).toEqual({
    ...before,
    error: "Could not save: disk full",
  });
});
