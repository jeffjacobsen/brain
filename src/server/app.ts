import { Hono } from "hono";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { countEvents, recordEvent } from "./db";
import { appendCapture, captureLine, localDate, readDailyNote } from "./notes";

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

// The API. Every route the UI calls lives under /api. /health answers once the app can serve.
// `now` is the server's clock; it decides which day is "today" (tests pass a fixed one).
export function createApp(db: Database, dataDir: string, now: () => Date = () => new Date()): Hono {
  const notesDir = join(dataDir, "notes");
  const app = new Hono();
  app.get("/health", (c) => c.text("ok"));
  app.get("/api/events/count", (c) => c.json(countEvents(db)));

  app.get("/api/notes/today", (c) => {
    const date = localDate(now());
    try {
      return c.json({ date, markdown: readDailyNote(notesDir, date) });
    } catch (err) {
      console.error("Could not load today's note:", err);
      return c.json({ error: `Could not load: ${message(err)}` }, 500);
    }
  });

  app.post("/api/notes/today/captures", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { text?: unknown } | null;
    const text = typeof body?.text === "string" ? body.text : "";
    if (!captureLine(text)) return c.json({ error: "Nothing to save" }, 400);

    const t = now(); // one moment for both the note line and the event, so they agree on the day
    let markdown: string;
    try {
      markdown = appendCapture(notesDir, text, t);
    } catch (err) {
      console.error("Could not save capture:", err);
      return c.json({ error: `Could not save: ${message(err)}` }, 500);
    }
    // The thought is saved; a failed event write is logged, never reported as a failed save.
    try {
      recordEvent(db, "note_captured", t);
    } catch (err) {
      console.error("Could not record note_captured:", err);
    }
    return c.json({ date: localDate(t), markdown }, 201);
  });

  return app;
}
