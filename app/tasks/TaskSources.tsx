"use client";

import { useState } from "react";
import type { SourceStatus } from "@/lib/task-import";
import type { TaskData } from "@/lib/tasks";
import { describeChanges, errorText, formatLastSynced, requestSource, syncSource, useAutoSync, useConsentError, type SyncResult } from "@/lib/task-sync";
import MoodleForm from "./MoodleForm";

function useTaskSource(path: string, initialStatus: SourceStatus | null, onTasks: (tasks: TaskData[]) => void) {
  const [status, setStatus] = useState(initialStatus);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  // Sinkronisasi otomatis berjalan diam-diam kecuali ada perubahan atau kegagalan
  async function run(action: () => Promise<void>, automatic = false) {
    setBusy(true);
    if (!automatic) setNotice(null);
    try {
      await action();
    } catch (error) {
      setNotice({ text: errorText(error), error: true });
    } finally {
      setBusy(false);
    }
  }

  function applyResult(result: SyncResult, automatic = false) {
    setStatus(result.status);
    onTasks(result.tasks);
    const changes = describeChanges(result);
    // Pengambilan pertama setelah menghubungkan selalu diberi hasil
    if (automatic && !changes && status?.lastSyncedAt) {
      setNotice((current) => (current?.error ? null : current));
      return;
    }
    setNotice({ text: [changes ?? "Tidak ada tugas baru.", result.warning].filter(Boolean).join(" ") });
  }

  const sync = (automatic = false) => run(async () => applyResult(await syncSource(path), automatic), automatic);

  const disconnect = () => run(async () => {
    await requestSource(path, { method: "DELETE" });
    setStatus(null);
    setNotice({ text: "Sudah diputuskan. Tugas yang sudah diambil tetap ada." });
  });

  useAutoSync(status, () => {
    if (!busy) sync(true);
  });

  return { status, busy, notice, setNotice, applyResult, sync, disconnect };
}

interface TaskSourcesProps {
  moodleStatus: SourceStatus | null;
  classroomStatus: SourceStatus | null;
  onTasks: (tasks: TaskData[]) => void;
}

export default function TaskSources({ moodleStatus, classroomStatus, onTasks }: TaskSourcesProps) {
  const moodle = useTaskSource("/api/moodle", moodleStatus, onTasks);
  const classroom = useTaskSource("/api/classroom", classroomStatus, onTasks);
  const [showMoodleForm, setShowMoodleForm] = useState(false);

  useConsentError("classroom", "Google Classroom", (text) => classroom.setNotice({ text, error: true }));

  return (
    <section className="source-panel" aria-label="Sumber tugas">
      <SourceRow
        source={moodle}
        icon="school"
        title="E-Learning Kampus (Moodle)"
        description="Tempel link kalender dari e-learning kampus agar tugas berdeadline masuk ke sini."
        connectLabel="Hubungkan E-Learning"
        reconnectLabel="Ganti link"
        onConnect={() => setShowMoodleForm(true)}
      />
      <SourceRow
        source={classroom}
        icon="co_present"
        title="Google Classroom"
        description="Beri izin sekali lewat akun Google yang dipakai di Classroom. Status pengumpulan ikut terbaca."
        connectLabel="Hubungkan Classroom"
        reconnectLabel="Hubungkan ulang"
        onConnect={() => window.location.assign("/api/classroom/connect")}
      />

      {showMoodleForm && (
        <MoodleForm
          onClose={() => setShowMoodleForm(false)}
          onConnected={(result) => {
            moodle.applyResult(result);
            setShowMoodleForm(false);
          }}
        />
      )}
    </section>
  );
}

interface SourceRowProps {
  source: ReturnType<typeof useTaskSource>;
  icon: string;
  title: string;
  description: string;
  connectLabel: string;
  reconnectLabel: string;
  onConnect: () => void;
}

function SourceRow({ source, icon, title, description, connectLabel, reconnectLabel, onConnect }: SourceRowProps) {
  const { status, busy, notice, sync, disconnect } = source;

  return (
    <div className="source-item">
      <div className="source-row">
        <span aria-hidden="true" className="material-icons source-icon">{icon}</span>
        <div className="source-copy">
          <h2>{title}</h2>
          {status ? <p><b>{status.account}</b> • Terakhir disinkronkan: {formatLastSynced(status.lastSyncedAt)}</p> : <p>{description}</p>}
        </div>
        <div className="source-actions">
          {status ? (
            <>
              <button type="button" className="source-link-button" onClick={onConnect} disabled={busy}>{reconnectLabel}</button>
              <button
                type="button"
                className="source-link-button"
                onClick={() => confirm(`Putuskan ${title}? Tugas yang sudah diambil tetap ada di Kuliahin.`) && disconnect()}
                disabled={busy}
              >
                Putuskan
              </button>
              <button type="button" className="new-task-button" onClick={() => sync()} disabled={busy} aria-label={`Sinkronkan ${title}`}>
                <span aria-hidden="true" className="material-icons">sync</span>{busy ? "Memproses..." : "Sinkronkan"}
              </button>
            </>
          ) : (
            <button type="button" className="new-task-button" onClick={onConnect} disabled={busy}>
              <span aria-hidden="true" className="material-icons">link</span>{connectLabel}
            </button>
          )}
        </div>
      </div>
      {notice && <div className={`page-notice ${notice.error ? "error" : ""}`} role={notice.error ? "alert" : "status"}>{notice.text}</div>}
    </div>
  );
}
