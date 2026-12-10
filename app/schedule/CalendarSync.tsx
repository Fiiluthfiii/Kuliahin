"use client";

import { useEffect, useState } from "react";
import type { CalendarStatus } from "@/lib/calendar";
import { errorText, formatLastSynced, requestSource, useAutoSync, useConsentError } from "@/lib/task-sync";

// Mengirim jadwal dan tugas ke Google Calendar. Perubahan berikutnya dikirim otomatis oleh server.
export default function CalendarSync({ initialStatus }: { initialStatus: CalendarStatus | null }) {
  const [status, setStatus] = useState(initialStatus);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => setStatus(initialStatus), [initialStatus]);
  useConsentError("calendar", "Google Calendar", (text) => setNotice({ text, error: true }));

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setNotice(null);
    try {
      setNotice({ text: await action() });
    } catch (error) {
      setNotice({ text: errorText(error), error: true });
    } finally {
      setBusy(false);
    }
  }

  const sync = () => run(async () => {
    const { status, synced } = await requestSource("/api/calendar/sync", { method: "POST" });
    setStatus(status);
    return synced ? "Jadwal dan tugas sudah ada di Google Calendar." : "Sinkronisasi lain sedang berjalan. Tunggu sebentar.";
  });

  const disconnect = () => run(async () => {
    await requestSource("/api/calendar", { method: "DELETE" });
    setStatus(null);
    return "Google Calendar sudah diputuskan.";
  });

  useAutoSync(status, () => {
    if (!busy) sync();
  });

  const connect = () => window.location.assign("/api/calendar/connect");
  const message = notice ?? (status?.error ? { text: status.error, error: true } : null);

  return (
    <section className="sync-card calendar-sync">
      <h3><span aria-hidden="true" className="material-icons">sync</span> Google Calendar</h3>
      {status ? (
        <p>
          <b>{status.account}</b><br />
          Terakhir dikirim: {formatLastSynced(status.lastSyncedAt)}<br />
          Perubahan jadwal dan tugas dikirim otomatis ke kalender &quot;Kuliahin&quot;.
        </p>
      ) : (
        <p>
          Kirim jadwal kuliah dan deadline tugas ke Google Calendar. Pengingat berbunyi 15 menit sebelum kelas,
          serta 1 hari dan 2 jam sebelum deadline.
        </p>
      )}
      {message && <p className={message.error ? "sync-error" : "sync-ok"} role={message.error ? "alert" : "status"}>{message.text}</p>}
      <div>
        {status ? (
          <>
            <button type="button" onClick={sync} disabled={busy}>{busy ? "Memproses..." : "Sinkronkan"}</button>
            <button type="button" className="sync-link" onClick={connect} disabled={busy}>Hubungkan ulang</button>
            <button
              type="button"
              className="sync-link"
              onClick={() => confirm('Putuskan Google Calendar? Kalender "Kuliahin" beserta isinya akan dihapus dari Google Calendar. Data di Kuliahin tetap ada.') && disconnect()}
              disabled={busy}
            >
              Putuskan
            </button>
          </>
        ) : (
          <button type="button" onClick={connect} disabled={busy}>Hubungkan Google Calendar</button>
        )}
      </div>
    </section>
  );
}
