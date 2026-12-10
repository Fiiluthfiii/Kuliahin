import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { taskSelect } from '@/lib/tasks';

// Error yang pesannya aman ditampilkan ke pengguna
export class SourceError extends Error {}

export interface SourceStatus {
  account: string; // situs e-learning atau email Google yang terhubung
  lastSyncedAt: string | null;
}

export interface SourceTask {
  uid: string; // unik per pengguna, di semua sumber
  title: string;
  description: string | null;
  deadline: Date | null;
  done: boolean;
  courseLabel: string;
  importIfNew: boolean; // false = hanya perbarui bila sudah pernah diimpor
}

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

// Singkatan dari potongan awal tiap kata, mis. "Metopen26" dan "PraktikumJarkom2026"
// untuk "Metodologi Penelitian" dan "Jaringan Komputer"
function isAbbreviation(label: string, name: string): boolean {
  const words = name.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length < 2) return false;
  const prefixes = words.map((word) => word.slice(0, 2) + [...word.slice(2)].reduceRight((rest, char) => `(?:${char}${rest})?`, ''));
  return new RegExp(`^${prefixes.join('')}$`).test(label.toLowerCase().replace(/praktikum|[^a-z]/g, ''));
}

// Cocokkan nama kelas di sumber dengan mata kuliah pengguna lewat kode, nama, lalu singkatan
export function findCourseId(label: string, courses: { id: string; name: string; code: string | null }[]): string | null {
  const target = normalize(label);
  const contains = (value: string | null, minLength: number) => {
    const text = normalize(value ?? '');
    return text.length >= minLength && target.includes(text);
  };
  const match =
    courses.find((course) => contains(course.code, 4)) ??
    courses.find((course) => contains(course.name, 5)) ??
    courses.find((course) => isAbbreviation(label, course.name));
  return match?.id ?? null;
}

export async function importTasks(userId: string, items: SourceTask[]) {
  const [courses, known] = await Promise.all([
    prisma.course.findMany({ where: { userId }, select: { id: true, name: true, code: true } }),
    prisma.importedTask.findMany({
      where: { userId, uid: { in: items.map((item) => item.uid) } },
      include: { task: { select: { courseId: true } } },
    }),
  ]);
  const knownByUid = new Map(known.map((item) => [item.uid, item]));
  let added = 0;
  let updated = 0;

  for (const item of items) {
    const source = { sourceTitle: item.title, sourceDeadline: item.deadline, sourceDone: item.done };
    const status = item.done ? 'completed' : 'todo';
    const existing = knownByUid.get(item.uid);

    if (existing) {
      // Hanya perubahan dari sumber yang diterapkan, supaya editan pengguna tidak tertimpa.
      // taskId kosong berarti tugasnya sudah dihapus pengguna dan tidak dibuat lagi.
      const changes: { title?: string; deadline?: Date | null; status?: string; courseId?: string } = {};
      if (existing.sourceTitle !== item.title) changes.title = item.title;
      if (existing.sourceDeadline?.getTime() !== item.deadline?.getTime()) changes.deadline = item.deadline;
      if (existing.sourceDone !== item.done) changes.status = status;
      // Mata kuliahnya mungkin baru ditambahkan setelah tugas ini diimpor
      const courseId = existing.task && !existing.task.courseId ? findCourseId(item.courseLabel, courses) : null;
      if (courseId) changes.courseId = courseId;
      if (Object.keys(changes).length === 0) continue;

      await prisma.importedTask.update({ where: { id: existing.id }, data: source });
      if (existing.taskId) {
        const { count } = await prisma.task.updateMany({ where: { id: existing.taskId, userId }, data: changes });
        updated += count;
      }
      continue;
    }

    if (!item.importIfNew) continue;

    const courseId = findCourseId(item.courseLabel, courses);
    const description = [courseId ? null : `Kelas asal: ${item.courseLabel}`, item.description].filter(Boolean).join('\n\n');

    try {
      await prisma.task.create({
        data: {
          userId,
          courseId,
          title: item.title,
          description: description || null,
          deadline: item.deadline,
          status,
          importedTask: { create: { userId, uid: item.uid, ...source } },
        },
      });
      added++;
    } catch (error) {
      // Sinkronisasi lain yang berjalan bersamaan sudah membuat tugas ini
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') continue;
      throw error;
    }
  }

  const tasks = await prisma.task.findMany({ where: { userId }, select: taskSelect });
  return { tasks, added, updated };
}
