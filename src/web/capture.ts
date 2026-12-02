// The home screen's rules that do not need a DOM: when the capture key may open the box, and how
// a capture or today's note is fetched. Results are values, never throws, so the screen can always
// show an error and keep what was typed.

export type Note = { date: string; markdown: string };
export type Result = ({ ok: true } & Note) | { ok: false; error: string };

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
export async function saveCapture(text: string, fetchFn: typeof fetch = fetch): Promise<Result> {
  if (!text.trim()) return { ok: false, error: "Nothing to save" };
  return request(fetchFn, "/api/notes/today/captures", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}
