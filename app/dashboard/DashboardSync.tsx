"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SourceStatuses } from "@/lib/source-status";
import type { SourceStatus } from "@/lib/task-import";
import { describeChanges, errorText, syncSource, useAutoSync } from "@/lib/task-sync";

// Menyegarkan tugas dari e-learning dan Classroom tanpa harus membuka halaman Tugas
export default function DashboardSync({ moodleStatus, classroomStatus }: SourceStatuses) {
  const moodle = useSourceRefresh("/api/moodle", "E-Learning", moodleStatus);
  const classroom = useSourceRefresh("/api/classroom", "Google Classroom", classroomStatus);
  const notes = [moodle, classroom].filter((note) => note !== null);
  if (notes.length === 0) return null;

  return (
    <div className="dashboard-sync" role="status">
      {notes.map((note) => (
        <p key={note.source} className={note.error ? "error" : ""}>
          <b>{note.source}:</b> {note.text} {note.error && <a href="/tasks">Buka Tugas Kuliah</a>}
        </p>
      ))}
    </div>
  );
}

interface Note {
  source: string;
  text: string;
  error?: boolean;
}

function useSourceRefresh(path: string, source: string, status: SourceStatus | null): Note | null {
  const router = useRouter();
  const [note, setNote] = useState<Note | null>(null);

  useAutoSync(status, async () => {
    setNote({ source, text: "Memeriksa tugas baru..." });
    try {
      const changes = describeChanges(await syncSource(path));
      setNote(changes ? { source, text: changes } : null);
      if (changes) router.refresh();
    } catch (error) {
      setNote({ source, text: errorText(error), error: true });
    }
  });

  return note;
}
