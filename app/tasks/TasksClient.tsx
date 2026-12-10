"use client";

import { FormEvent, useState } from "react";
import { PRIORITY_LABELS, TASK_PRIORITIES, TaskData, updateTask } from "@/lib/tasks";
import { toDateTimeInputWIB } from "@/lib/utils";
import { isOtherClass } from "@/lib/course-class";
import type { SourceStatus } from "@/lib/task-import";
import TaskSources from "./TaskSources";
import { courseLabel, groupByDeadline, isDone, isLate, originLabel, TaskDetail, TaskGroupSection, type TaskGroup } from "./TaskItems";

type IconName = "search" | "assignment" | "check_circle" | "view_module" | "format_list_bulleted" | "add" | "calendar_month" | "done_all" | "close" | "edit" | "delete" | "alarm";

function Icon({ name }: { name: IconName }) {
  return <span aria-hidden="true" className="material-icons">{name}</span>;
}

type SortKey = "deadline" | "newest" | "priority";

interface Course {
  id: string;
  name: string;
}

interface TasksClientProps {
  initialTasks: TaskData[];
  courses: Course[];
  semester: string;
  faculty: string | null;
  moodleStatus: SourceStatus | null;
  classroomStatus: SourceStatus | null;
}

const deadlineValue = (task: TaskData) => (task.deadline ? new Date(task.deadline).getTime() : Infinity);
const priorityRank = (task: TaskData) => (TASK_PRIORITIES as readonly string[]).indexOf(task.priority);

function compareTasks(a: TaskData, b: TaskData, sort: SortKey): number {
  if (sort === "priority" && priorityRank(a) !== priorityRank(b)) return priorityRank(a) - priorityRank(b);
  // Tugas tanpa deadline di urutan terakhir
  if (sort !== "newest" && deadlineValue(a) !== deadlineValue(b)) return deadlineValue(a) - deadlineValue(b);
  return b.createdAt.localeCompare(a.createdAt);
}

export default function TasksClient({ initialTasks, courses, semester, faculty, moodleStatus, classroomStatus }: TasksClientProps) {
  const [allTasks, setTasks] = useState(initialTasks);
  const [showOtherClasses, setShowOtherClasses] = useState(false);
  const [view, setView] = useState<"board" | "list">("board");
  const [query, setQuery] = useState("");
  const [courseId, setCourseId] = useState("");
  const [priority, setPriority] = useState("");
  const [sort, setSort] = useState<SortKey>("deadline");
  const [editing, setEditing] = useState<TaskData | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const ownTasks = allTasks.filter((task) => !isOtherClass(task.title, task.course?.className));
  const otherClassCount = allTasks.length - ownTasks.length;
  const tasks = showOtherClasses ? allTasks : ownTasks;

  const keyword = query.trim().toLowerCase();
  const filtering = !!(keyword || courseId || priority);
  const visible = tasks
    .filter((task) => !courseId || (task.course?.id ?? originLabel(task)) === courseId)
    .filter((task) => !priority || task.priority === priority)
    .filter((task) => !keyword || `${task.title} ${task.description ?? ""} ${courseLabel(task)}`.toLowerCase().includes(keyword))
    .sort((a, b) => compareTasks(a, b, sort));

  const doneCount = tasks.filter(isDone).length;
  const activeCount = tasks.length - doneCount;

  // Dua sumber bisa selesai bersamaan, jadi hasilnya digabung dan tidak saling menimpa
  function mergeTasks(incoming: TaskData[]) {
    setTasks((current) => [...new Map([...current, ...incoming].map((task) => [task.id, task])).values()]);
  }

  async function toggleTask(task: TaskData) {
    setBusyId(task.id);
    setError("");
    try {
      const updated = await updateTask(task.id, { status: isDone(task) ? "todo" : "completed" });
      setTasks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memperbarui tugas");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteTask(task: TaskData) {
    if (!confirm(`Hapus tugas "${task.title}"?`)) return;
    setBusyId(task.id);
    setError("");
    try {
      const res = await fetch(`/api/tasks?id=${encodeURIComponent(task.id)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menghapus tugas");
      setTasks((current) => current.filter((item) => item.id !== task.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus tugas");
    } finally {
      setBusyId(null);
    }
  }

  function handleSaved(saved: TaskData) {
    setTasks((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    setEditing(null);
  }

  function editTask(task: TaskData) {
    setOpenId(null);
    setEditing(task);
  }

  const actions = { busyId, onToggle: toggleTask, onEdit: editTask, onDelete: deleteTask };
  const openTask = tasks.find((task) => task.id === openId);
  const origins = [...new Set(tasks.map(originLabel))].filter((label) => label !== null).sort();

  // Pengelompokan per tanggal hanya masuk akal bila urutannya juga per deadline
  const pending = visible.filter((task) => !isDone(task));
  const finished = visible.filter(isDone);
  const groups: TaskGroup[] = sort === "deadline" ? groupByDeadline(pending) : [{ key: "all", title: "Belum Dikerjakan", tasks: pending }];

  return (
    <main className="tasks-content">
      <section className="tasks-hero">
        <div className="tasks-hero-copy">
          <div className="tasks-kicker"><i /> {semester.toUpperCase()} {faculty && <><b>•</b> <strong>{faculty}</strong></>}</div>
          <h1>Daftar Tugas &amp; Proyek<br />Kuliah</h1>
          <p><strong>{activeCount} Tugas Aktif</strong> <b>•</b> {doneCount} Tugas Berhasil Diselesaikan</p>
        </div>
        <div className="task-counters">
          <Counter label="Belum Selesai" value={activeCount} icon="assignment" tone="pending" />
          <Counter label="Selesai" value={doneCount} icon="check_circle" tone="done" />
          <Counter label="Terlambat" value={tasks.filter(isLate).length} icon="alarm" tone="late" />
        </div>
      </section>

      <TaskSources moodleStatus={moodleStatus} classroomStatus={classroomStatus} onTasks={mergeTasks} />

      <section className="task-toolbar">
        <div className="task-toolbar-left">
          <label className="task-search">
            <Icon name="search" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari judul tugas, modul..." aria-label="Cari tugas" />
          </label>
          <select className="task-select" value={courseId} onChange={(event) => setCourseId(event.target.value)} aria-label="Filter mata kuliah">
            <option value="">Semua Mata Kuliah ({courses.length})</option>
            {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
            {origins.map((label) => <option key={label} value={label}>{label}</option>)}
          </select>
          <select className={`task-select priority-select ${priority ? "active" : ""}`} value={priority} onChange={(event) => setPriority(event.target.value)} aria-label="Filter prioritas">
            <option value="">Semua Prioritas</option>
            {TASK_PRIORITIES.map((value) => <option key={value} value={value}>{PRIORITY_LABELS[value]}</option>)}
          </select>
          <select className="task-sort" value={sort} onChange={(event) => setSort(event.target.value as SortKey)} aria-label="Urutkan tugas">
            <option value="deadline">Urutkan: Deadline Terdekat</option>
            <option value="newest">Urutkan: Terbaru Dibuat</option>
            <option value="priority">Urutkan: Prioritas Tertinggi</option>
          </select>
        </div>
        <div className="task-toolbar-right">
          <div className="view-toggle">
            <button className={view === "board" ? "selected" : ""} onClick={() => setView("board")} aria-pressed={view === "board"} type="button"><Icon name="view_module" />Papan</button>
            <button className={view === "list" ? "selected" : ""} onClick={() => setView("list")} aria-pressed={view === "list"} type="button"><Icon name="format_list_bulleted" />Daftar</button>
          </div>
          <button className="new-task-button" onClick={() => setEditing("new")} type="button"><Icon name="add" />Buat Tugas Baru</button>
        </div>
      </section>

      {error && <div className="page-notice error" role="alert">{error}</div>}

      {otherClassCount > 0 && (
        <div className="tugas-other-classes">
          {otherClassCount} tugas kelas lain {showOtherClasses ? "sedang ditampilkan" : "disembunyikan"}.
          <button type="button" onClick={() => setShowOtherClasses(!showOtherClasses)}>{showOtherClasses ? "Sembunyikan" : "Tampilkan"}</button>
        </div>
      )}

      <div className="tugas-groups">
        {pending.length === 0 && <p className="empty-note">{filtering ? "Tidak ada tugas yang cocok" : "Tidak ada tugas yang menunggu"}</p>}
        {pending.length > 0 && groups.map((group) => (
          <TaskGroupSection key={group.key} group={group} view={view} onOpen={(task) => setOpenId(task.id)} {...actions} />
        ))}
        {finished.length > 0 && (
          <TaskGroupSection group={{ key: "done", title: "Selesai", tasks: finished }} view={view} defaultOpen={false} onOpen={(task) => setOpenId(task.id)} {...actions} />
        )}
      </div>

      {openTask && <TaskDetail task={openTask} onClose={() => setOpenId(null)} {...actions} />}

      {editing && (
        <TaskForm task={editing === "new" ? null : editing} courses={courses} onClose={() => setEditing(null)} onSaved={handleSaved} />
      )}
    </main>
  );
}

function Counter({ label, value, icon, tone }: { label: string; value: number; icon: IconName; tone: string }) {
  return <div className={`task-counter ${tone}`}><div>{label}</div><strong>{value}</strong><Icon name={icon} /></div>;
}

function TaskForm({ task, courses, onClose, onSaved }: { task: TaskData | null; courses: Course[]; onClose: () => void; onSaved: (task: TaskData) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      if (task) {
        onSaved(await updateTask(task.id, fields));
        return;
      }
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan tugas");
      onSaved(data.task);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan tugas");
      setSaving(false);
    }
  }

  return (
    <div className="task-modal-backdrop" onClick={() => !saving && onClose()}>
      <form className="task-modal" role="dialog" aria-modal="true" aria-labelledby="task-form-title" onClick={(event) => event.stopPropagation()} onSubmit={handleSubmit}>
        <button className="modal-close" onClick={onClose} disabled={saving} type="button" aria-label="Tutup"><Icon name="close" /></button>
        <h2 id="task-form-title">{task ? "Edit Tugas" : "Buat Tugas Baru"}</h2>
        <p>{task ? "Perbarui rincian tugas kuliah ini." : "Tambahkan tugas kuliah baru ke daftar Anda."}</p>
        <label>Judul tugas
          <input name="title" defaultValue={task?.title} required maxLength={200} autoFocus />
        </label>
        <label>Mata kuliah
          <select name="courseId" defaultValue={task?.course?.id ?? ""}>
            <option value="">Tanpa mata kuliah</option>
            {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
          </select>
        </label>
        <label>Deadline (WIB)
          <input name="deadline" type="datetime-local" defaultValue={task?.deadline ? toDateTimeInputWIB(task.deadline) : ""} />
        </label>
        <label>Prioritas
          <select name="priority" defaultValue={task?.priority ?? "medium"}>
            {TASK_PRIORITIES.map((value) => <option key={value} value={value}>{PRIORITY_LABELS[value]}</option>)}
          </select>
        </label>
        <label>Deskripsi (opsional)
          <textarea name="description" rows={3} maxLength={2000} defaultValue={task?.description ?? ""} />
        </label>
        {error && <div className="page-notice error" role="alert">{error}</div>}
        <button className="new-task-button" disabled={saving} type="submit">{saving ? "Menyimpan..." : "Simpan Tugas"}</button>
      </form>
    </div>
  );
}
