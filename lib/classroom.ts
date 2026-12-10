import { prisma } from '@/lib/prisma';
import { decrypt, encrypt } from '@/lib/crypto';
import {
  CLASSROOM,
  CourseAccessError,
  listCourses,
  listCourseWork,
  listSubmissions,
  type ClassroomCourse,
  type CourseWork,
} from '@/lib/google-classroom';
import { getAccessToken, reconnectMessage, revokeIfUnused, type GoogleGrant } from '@/lib/google-oauth';
import { importTasks, SourceError, type SourceStatus, type SourceTask } from '@/lib/task-import';

const KEY_PURPOSE = 'kuliahin-classroom-token';
const DAY_MS = 24 * 60 * 60 * 1000;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const COURSES_AT_ONCE = 4;

export async function getClassroomStatus(userId: string): Promise<SourceStatus | null> {
  const connection = await prisma.classroomConnection.findUnique({
    where: { userId },
    select: { email: true, lastSyncedAt: true },
  });
  return connection && { account: connection.email, lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null };
}

export async function connectClassroom(userId: string, { refreshToken, email }: GoogleGrant) {
  const data = { email, encryptedToken: encrypt(refreshToken, KEY_PURPOSE), lastSyncedAt: null };
  await prisma.classroomConnection.upsert({ where: { userId }, create: { userId, ...data }, update: data });
}

export async function disconnectClassroom(userId: string) {
  const connection = await prisma.classroomConnection.findUnique({ where: { userId } });
  if (!connection) return;

  await prisma.classroomConnection.deleteMany({ where: { userId } });
  const token = decrypt(connection.encryptedToken, KEY_PURPOSE);
  if (token) await revokeIfUnused(connection.email, token);
}

export async function syncClassroom(userId: string) {
  const connection = await prisma.classroomConnection.findUnique({ where: { userId } });
  if (!connection) throw new SourceError('Google Classroom belum dihubungkan.');

  const refreshToken = decrypt(connection.encryptedToken, KEY_PURPOSE);
  if (!refreshToken) throw new SourceError(reconnectMessage(CLASSROOM));

  const accessToken = await getAccessToken(CLASSROOM, refreshToken);
  const courses = await listCourses(accessToken);
  const items: SourceTask[] = [];
  let unreadable = 0;

  for (let i = 0; i < courses.length; i += COURSES_AT_ONCE) {
    const batch = courses.slice(i, i + COURSES_AT_ONCE).map(async (course) => {
      try {
        return await readCourse(accessToken, course);
      } catch (error) {
        if (!(error instanceof CourseAccessError)) throw error;
        unreadable++;
        return [];
      }
    });
    items.push(...(await Promise.all(batch)).flat());
  }

  const result = await importTasks(userId, items);
  await prisma.classroomConnection.updateMany({ where: { userId }, data: { lastSyncedAt: new Date() } });
  return {
    ...result,
    status: await getClassroomStatus(userId),
    warning: unreadable ? `${unreadable} kelas tidak bisa dibaca dengan akun ini.` : undefined,
  };
}

async function readCourse(accessToken: string, course: ClassroomCourse): Promise<SourceTask[]> {
  const [courseWork, submissions] = await Promise.all([
    listCourseWork(accessToken, course.id),
    listSubmissions(accessToken, course.id),
  ]);
  const stateById = new Map(submissions.map((submission) => [submission.courseWorkId, submission.state]));
  const courseLabel = [course.name, course.section].filter(Boolean).join(' - ').slice(0, 100);

  return courseWork.map((work) => {
    const deadline = getDeadline(work);
    const state = stateById.get(work.id);
    const done = state === 'TURNED_IN' || state === 'RETURNED';
    const description = (work.description ?? '').trim().slice(0, 1500);
    const link = work.alternateLink && `Buka di Classroom: ${work.alternateLink}`;

    return {
      uid: `classroom:${course.id}:${work.id}`,
      title: (work.title ?? '').trim().slice(0, 200) || 'Tugas tanpa judul',
      description: [description, link].filter(Boolean).join('\n\n') || null,
      deadline,
      done,
      courseLabel,
      importIfNew: !done && isRecent(work, deadline),
    };
  });
}

// Tugas yang sudah lama lewat atau lama tidak disentuh hanya akan memenuhi daftar
function isRecent(work: CourseWork, deadline: Date | null): boolean {
  if (deadline) return deadline.getTime() > Date.now() - 30 * DAY_MS;
  return Date.parse(work.updateTime ?? '') > Date.now() - 60 * DAY_MS;
}

// dueDate dan dueTime dari Google memakai UTC; angka nol tidak ikut dikirim
function getDeadline({ dueDate, dueTime }: CourseWork): Date | null {
  if (!dueDate?.year || !dueDate.month || !dueDate.day) return null;
  if (!dueTime) return new Date(Date.UTC(dueDate.year, dueDate.month - 1, dueDate.day, 23, 59) - WIB_OFFSET_MS);
  return new Date(Date.UTC(dueDate.year, dueDate.month - 1, dueDate.day, dueTime.hours ?? 0, dueTime.minutes ?? 0));
}
