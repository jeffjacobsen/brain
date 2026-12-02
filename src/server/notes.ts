import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The only code that touches the notes folder. Notes are markdown files and the source of truth;
// this module only ever creates a file or appends to one, never rewrites or deletes.

const pad = (n: number) => String(n).padStart(2, "0");

/** The local date as YYYY-MM-DD: the name of that day's daily note. */
export function localDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The local time as HH:MM. */
export function localTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const dailyNotePath = (notesDir: string, date: string) => join(notesDir, `${date}.md`);

/** The text of a day's note, or "" when it has not been written yet. */
export function readDailyNote(notesDir: string, date: string): string {
  try {
    return readFileSync(dailyNotePath(notesDir, date), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw err;
  }
}

/** A capture flattened to the one line it is saved as; "" when there is nothing to save. */
export function captureLine(text: string): string {
  return text.replace(/\r?\n|\r/g, " ").trim();
}

/**
 * Appends `- HH:MM <text>` to the daily note for `now`, creating the note with its heading first.
 * Returns the note's full text after the write. `text` must be non-empty after captureLine.
 */
export function appendCapture(notesDir: string, text: string, now: Date): string {
  const line = captureLine(text);
  if (!line) throw new Error("Nothing to save");
  mkdirSync(notesDir, { recursive: true });
  const date = localDate(now);
  const path = dailyNotePath(notesDir, date);
  try {
    writeFileSync(path, `# ${date}\n\n`, { flag: "wx" }); // create only; never overwrites
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    // An existing note edited elsewhere may not end in a newline: start ours on its own line.
    const existing = readFileSync(path, "utf8");
    if (existing && !existing.endsWith("\n")) appendFileSync(path, "\n");
  }
  appendFileSync(path, `- ${localTime(now)} ${line}\n`);
  return readFileSync(path, "utf8");
}
