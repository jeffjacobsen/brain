import { useEffect, useState, type KeyboardEvent } from "react";
import { afterSave, initialScreen, loadToday, pressCapture, saveCapture, shouldOpenCapture } from "./capture";

// The home screen: today's daily note, and the capture box that `n` opens.
export function App() {
  const [screen, setScreen] = useState(initialScreen);
  const [saving, setSaving] = useState(false);
  const { note, text, error, opened } = screen;

  useEffect(() => {
    loadToday().then((r) =>
      setScreen((s) => (r.ok ? { ...s, note: { date: r.date, markdown: r.markdown } } : { ...s, error: r.error })),
    );
  }, []);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!shouldOpenCapture(e)) return;
      e.preventDefault();
      setScreen(pressCapture);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function onCaptureKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") return setScreen((s) => ({ ...s, opened: 0 })); // keeps the text for next time
    if (e.key !== "Enter" || saving || !text.trim()) return;
    setSaving(true);
    const r = await saveCapture(text);
    setSaving(false);
    setScreen((s) => afterSave(s, r));
  }

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "2rem auto", padding: "0 1rem" }}>
      {error && (
        <p role="alert" style={{ color: "#b00020" }}>
          {error}
        </p>
      )}
      {opened > 0 && (
        <input
          key={opened} // a new key on each press of `n` remounts the box, so autoFocus puts the cursor back
          type="text"
          autoFocus
          aria-label="Capture"
          placeholder="A thought, then Enter"
          value={text}
          onChange={(e) => {
            const value = e.target.value;
            setScreen((s) => ({ ...s, text: value }));
          }}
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
