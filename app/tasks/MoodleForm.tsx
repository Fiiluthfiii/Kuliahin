"use client";

import { FormEvent, useState } from "react";
import { errorText, requestSource, type SyncResult } from "@/lib/task-sync";

export default function MoodleForm({ onClose, onConnected }: { onClose: () => void; onConnected: (result: SyncResult) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = new FormData(event.currentTarget).get("url");
    setSaving(true);
    setError("");
    try {
      onConnected(await requestSource("/api/moodle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      }));
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return (
    <div className="task-modal-backdrop" onClick={() => !saving && onClose()}>
      <form className="task-modal" role="dialog" aria-modal="true" aria-labelledby="moodle-form-title" onClick={(event) => event.stopPropagation()} onSubmit={handleSubmit}>
        <button className="modal-close" onClick={onClose} disabled={saving} type="button" aria-label="Tutup">
          <span aria-hidden="true" className="material-icons">close</span>
        </button>
        <h2 id="moodle-form-title">Hubungkan E-Learning</h2>
        <p>Untuk e-learning kampus yang memakai Moodle.</p>
        <ol className="source-steps">
          <li>Login ke e-learning, buka <b>Calendar</b> (Kalender), lalu pilih <b>Import or export calendars</b> dan <b>Export calendar</b> (Ekspor kalender).</li>
          <li>Pilih <b>All events</b> (Semua acara) dan rentang waktu yang paling panjang ke depan.</li>
          <li>Klik <b>Get calendar URL</b> (Dapatkan URL kalender), lalu salin link-nya.</li>
        </ol>
        <label>Link kalender
          <input name="url" type="url" required autoFocus autoComplete="off" spellCheck={false} placeholder="https://.../calendar/export_execute.php?userid=..." />
        </label>
        <p className="source-privacy">Link ini bersifat rahasia dan disimpan terenkripsi. Jangan bagikan ke orang lain.</p>
        {error && <div className="page-notice error" role="alert">{error}</div>}
        <button className="new-task-button" disabled={saving} type="submit">{saving ? "Mengambil tugas..." : "Hubungkan & Ambil Tugas"}</button>
      </form>
    </div>
  );
}
