// The home screen's rules, kept free of the DOM so they can be tested: when the capture key may
// open the box, what the screen becomes after each step, and how a capture or today's note is
// fetched. Results are values, never throws, so the screen can always show an error.

export type Note = { date: string; markdown: string };
export type Result = ({ ok: true } & Note) | { ok: false; error: string };

/**
 * The home screen's state. `opened` is 0 while the capture box is closed and changes on every press
 * of the capture key: the box is keyed on it, so each press remounts it with focus, even when it was
 * already open but had lost focus.
 */
export type Screen = { note: Note | null; text: string; error: string; opened: number };

export const initialScreen: Screen = { note: null, text: "", error: "", opened: 0 };

/** The capture key was pressed: open the box, or put the cursor back in it. */
export function pressCapture(s: Screen): Screen {
  return { ...s, opened: s.opened + 1 };
}

/** A save finished: show the note the server now has, or keep the text and the box and show why. */
export function afterSave(s: Screen, r: Result): Screen {
  if (!r.ok) return { ...s, error: r.error };
  return { note: { date: r.date, markdown: r.markdown }, text: "", error: "", opened: 0 };
}

type KeyEvent = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: unknown; // read defensively: tagName and isContentEditable
};

/** True when `n` was pressed alone and no text field has focus. */
export function shouldOpenCapture(e: KeyEvent): boolean {
  if (e.key !== "n" || e.ctrlKey || e.metaKey || e.altKey) return false;
  const target = e.target as { tagName?: string; isContentEditable?: boolean } | null;
  if (target?.isContentEditable) return false;
  return !["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
}

async function request(fetchFn: typeof fetch, url: string, init?: RequestInit): Promise<Result> {
  try {
    const res = await fetchFn(url, init);
    const body = (await res.json().catch(() => ({}))) as Partial<Note> & { error?: string };
    if (!res.ok) return { ok: false, error: body.error ?? `Request failed (${res.status})` };
    return { ok: true, date: body.date ?? "", markdown: body.markdown ?? "" };
  } catch (err) {
    return { ok: false, error: `Could not reach the app: ${err instanceof Error ? err.message : String(err)}` };
  }
}

export function loadToday(fetchFn: typeof fetch = fetch): Promise<Result> {
  return request(fetchFn, "/api/notes/today");
}

/** Saves one thought into today's note; the result carries the note as the server now has it. */
export function saveCapture(text: string, fetchFn: typeof fetch = fetch): Promise<Result> {
  return request(fetchFn, "/api/notes/today/captures", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}
