import { useEffect, useState, type KeyboardEvent } from "react";
import { loadToday, saveCapture, shouldOpenCapture, type Note } from "./capture";

// The home screen: today's daily note, and the capture box that `n` opens.
export function App() {
  const [note, setNote] = useState<Note | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadToday().then((r) => (r.ok ? setNote({ date: r.date, markdown: r.markdown }) : setError(r.error)));
  }, []);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!shouldOpenCapture(e)) return;
      e.preventDefault();
      setCaptureOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function onCaptureKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") return setCaptureOpen(false); // keeps the text for next time
    if (e.key !== "Enter" || saving || !text.trim()) return;
    setSaving(true);
    const r = await saveCapture(text);
    setSaving(false);
    if (!r.ok) return setError(r.error); // the text and the box stay, so nothing typed is lost
    setNote({ date: r.date, markdown: r.markdown });
    setText("");
    setCaptureOpen(false);
    setError("");
  }

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "2rem auto", padding: "0 1rem" }}>
      {error && (
        <p role="alert" style={{ color: "#b00020" }}>
          {error}
        </p>
      )}
      {captureOpen && (
        <input
          type="text"
          autoFocus
          aria-label="Capture"
          placeholder="A thought, then Enter"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onCaptureKey}
          style={{ width: "100%", boxSizing: "border-box", fontSize: "1rem", padding: "0.5rem" }}
        />
      )}
      <h1>{note?.date ?? "Today"}</h1>
      {note?.markdown ? (
        <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontFamily: "inherit" }}>{note.markdown}</pre>
      ) : (
        <p>Press n to capture.</p>
      )}
    </main>
  );
}
