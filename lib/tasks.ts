export const TASK_PRIORITIES = ['high', 'medium', 'low'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUSES = ['todo', 'completed'] as const;

export const PRIORITY_LABELS: Record<string, string> = {
  high: 'Prioritas Tinggi',
  medium: 'Prioritas Sedang',
  low: 'Prioritas Rendah',
};

// Bentuk tugas yang diterima browser, dari halaman maupun dari /api/tasks
export interface TaskData {
  id: string;
  title: string;
  description: string | null;
  deadline: string | null;
  priority: string;
  status: string;
  createdAt: string;
  course: { id: string; name: string; className: string | null } | null;
}

export const taskSelect = {
  id: true,
  title: true,
  description: true,
  deadline: true,
  priority: true,
  status: true,
  createdAt: true,
  course: { select: { id: true, name: true, className: true } },
} as const;

// Hasil PATCH /api/tasks; melempar Error dengan pesan yang bisa ditampilkan bila gagal
export async function updateTask(id: string, changes: Record<string, unknown>): Promise<TaskData> {
  const res = await fetch('/api/tasks', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...changes }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Gagal memperbarui tugas');
  return data.task;
}
