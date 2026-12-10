"use client";

import { useEffect, useRef } from "react";
import { PRIORITY_LABELS, TaskData } from "@/lib/tasks";
import { decodeEntities, formatDeadline, toDateTimeInputWIB } from "@/lib/utils";

const DAY_MS = 24 * 60 * 60 * 1000;
const ORIGIN_PATTERN = /^Kelas asal: (.+)(?:\n+|$)/;

export const isDone = (task: TaskData) => task.status === "completed";
export const isLate = (task: TaskData) => !isDone(task) && !!task.deadline && new Date(task.deadline).getTime() < Date.now();

// Tugas impor yang mata kuliahnya belum dikenali tetap ditandai dengan nama kelas di sumbernya
export const originLabel = (task: TaskData) => (task.course ? null : ORIGIN_PATTERN.exec(task.description ?? "")?.[1] ?? null);
export const courseLabel = (task: TaskData) => task.course?.name ?? originLabel(task) ?? "Tanpa Mata Kuliah";

const descriptionText = (task: TaskData) =>
  decodeEntities(task.description ?? "").replace(ORIGIN_PATTERN, "").replace(/\n\s*\n\s*\n+/g, "\n\n").trim();

export interface TaskGroup {
  key: string;
  title: string;
  tasks: TaskData[];
}

// Kelompok kosong tidak ditampilkan; urutan di dalam kelompok mengikuti urutan masukan
export function groupByDeadline(tasks: TaskData[]): TaskGroup[] {
  const now = Date.now();
  const dateWIB = (time: number) => toDateTimeInputWIB(new Date(time)).slice(0, 10);
  const [today, tomorrow, nextWeek] = [0, 1, 7].map((days) => dateWIB(now + days * DAY_MS));

  const groups: TaskGroup[] = [
    { key: "late", title: "Terlambat", tasks: [] },
    { key: "today", title: "Hari Ini", tasks: [] },
    { key: "tomorrow", title: "Besok", tasks: [] },
    { key: "week", title: "7 Hari ke Depan", tasks: [] },
    { key: "later", title: "Nanti", tasks: [] },
    { key: "none", title: "Tanpa Deadline", tasks: [] },
  ];
  const keyOf = (task: TaskData) => {
    if (!task.deadline) return "none";
    if (isLate(task)) return "late";
    const date = dateWIB(Date.parse(task.deadline));
    if (date === today) return "today";
    if (date === tomorrow) return "tomorrow";
    return date <= nextWeek ? "week" : "later";
  };
  for (const task of tasks) groups.find((group) => group.key === keyOf(task))!.tasks.push(task);
  return groups.filter((group) => group.tasks.length > 0);
}

function deadlineText(task: TaskData): string {
  if (!task.deadline) return "Tanpa deadline";
  if (!isLate(task) && !isDone(task)) return formatDeadline(new Date(task.deadline));
  const date = new Date(task.deadline).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
  return isDone(task) ? `Deadline ${date}` : `Terlambat • ${date}`;
}

const Icon = ({ name }: { name: string }) => <span aria-hidden="true" className="material-icons">{name}</span>;

export interface TaskActions {
  busyId: string | null;
  onOpen: (task: TaskData) => void;
  onToggle: (task: TaskData) => void;
  onEdit: (task: TaskData) => void;
  onDelete: (task: TaskData) => void;
}

export function TaskGroupSection({ group, view, defaultOpen = true, ...actions }: { group: TaskGroup; view: "board" | "list"; defaultOpen?: boolean } & TaskActions) {
  const Item = view === "board" ? TaskCard : TaskRow;
  return (
    <details className={`tugas-group ${group.key}`} open={defaultOpen}>
      <summary>
        <i aria-hidden="true" />
        <h2>{group.title}</h2>
        <span>{group.tasks.length}</span>
        <Icon name="expand_more" />
      </summary>
      <div className={view === "board" ? "tugas-grid" : "tugas-rows"}>
        {group.tasks.map((task) => <Item key={task.id} task={task} {...actions} />)}
      </div>
    </details>
  );
}

function TaskCard({ task, ...actions }: { task: TaskData } & TaskActions) {
  const preview = descriptionText(task).replace(/\s+/g, " ");
  return (
    <article className={`tugas-card ${isDone(task) ? "done" : ""}`}>
      <TaskTags task={task} />
      <h3><button type="button" onClick={() => actions.onOpen(task)}>{task.title}</button></h3>
      {preview && <p>{preview}</p>}
      <TaskDeadline task={task} />
      <footer>
        <TaskCheckbox task={task} {...actions} />
        <TaskButtons task={task} {...actions} />
      </footer>
    </article>
  );
}

function TaskRow({ task, ...actions }: { task: TaskData } & TaskActions) {
  return (
    <div className={`tugas-row ${isDone(task) ? "done" : ""}`}>
      <TaskCheckbox task={task} compact {...actions} />
      <h3><button type="button" onClick={() => actions.onOpen(task)}>{task.title}</button></h3>
      <TaskTags task={task} />
      <TaskDeadline task={task} />
      <TaskButtons task={task} {...actions} />
    </div>
  );
}

function TaskTags({ task }: { task: TaskData }) {
  return (
    <div className="tugas-tags">
      <span className="tugas-course" title={courseLabel(task)}>{courseLabel(task)}</span>
      {/* Prioritas sedang adalah bawaan, jadi hanya yang berbeda yang ditandai */}
      {!isDone(task) && task.priority !== "medium" && (
        <span className={`tugas-priority ${task.priority}`}>{PRIORITY_LABELS[task.priority] ?? task.priority}</span>
      )}
    </div>
  );
}

function TaskDeadline({ task }: { task: TaskData }) {
  return <div className={`tugas-deadline ${isLate(task) ? "late" : ""}`}><Icon name="calendar_month" />{deadlineText(task)}</div>;
}

function TaskCheckbox({ task, busyId, onToggle, compact }: { task: TaskData; compact?: boolean } & Pick<TaskActions, "busyId" | "onToggle">) {
  return (
    <label className="task-check">
      <input type="checkbox" checked={isDone(task)} disabled={busyId === task.id} onChange={() => onToggle(task)} aria-label={`Tandai ${task.title} selesai`} />
      {!compact && (isDone(task) ? "Selesai" : "Tandai selesai")}
    </label>
  );
}

function TaskButtons({ task, busyId, onEdit, onDelete }: { task: TaskData } & Pick<TaskActions, "busyId" | "onEdit" | "onDelete">) {
  return (
    <div className="task-buttons">
      <button type="button" onClick={() => onEdit(task)} aria-label={`Edit ${task.title}`} title="Edit"><Icon name="edit" /></button>
      <button type="button" onClick={() => onDelete(task)} disabled={busyId === task.id} aria-label={`Hapus ${task.title}`} title="Hapus"><Icon name="delete" /></button>
    </div>
  );
}

export function TaskDetail({ task, onClose, ...actions }: { task: TaskData; onClose: () => void } & Omit<TaskActions, "onOpen">) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const description = descriptionText(task);

  useEffect(() => {
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="task-modal-backdrop" onClick={onClose}>
      <div className="task-modal tugas-detail" role="dialog" aria-modal="true" aria-labelledby="task-detail-title" onClick={(event) => event.stopPropagation()}>
        <button ref={closeButton} className="modal-close" onClick={onClose} type="button" aria-label="Tutup"><Icon name="close" /></button>
        <TaskTags task={task} />
        <h2 id="task-detail-title">{task.title}</h2>
        <TaskDeadline task={task} />
        <div className="tugas-description">{description ? <LinkedText text={description} /> : "Tidak ada deskripsi."}</div>
        <footer>
          <TaskCheckbox task={task} {...actions} />
          <TaskButtons task={task} {...actions} />
        </footer>
      </div>
    </div>
  );
}

function LinkedText({ text }: { text: string }) {
  // split dengan grup tangkap: indeks ganjil selalu berisi link
  return text.split(/(https?:\/\/[^\s<>"]+)/).map((part, index) =>
    index % 2 ? <a key={index} href={part} target="_blank" rel="noreferrer">{part}</a> : part
  );
}
