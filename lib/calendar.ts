import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { CALENDAR_TIME_ZONE, toClassEvent, toTaskEvent } from '@/lib/calendar-events';
import { isOtherClass } from '@/lib/course-class';
import { decrypt, encrypt } from '@/lib/crypto';
import {
  CALENDAR,
  CalendarGoneError,
  createCalendar,
  deleteCalendar,
  deleteEvent,
  listEvents,
  saveEvent,
  type CalendarEvent,
  type StoredEvent,
} from '@/lib/google-calendar';
import { getAccessToken, reconnectMessage, revokeIfUnused, type GoogleGrant } from '@/lib/google-oauth';
import { SourceError, type SourceStatus } from '@/lib/task-import';

const KEY_PURPOSE = 'kuliahin-calendar-token';
const LOCK_MS = 5 * 60 * 1000;
const WRITES_AT_ONCE = 3;

export interface CalendarStatus extends SourceStatus {
  error: string | null; // kegagalan terakhir, termasuk dari pengiriman di latar belakang
}

export async function getCalendarStatus(userId: string): Promise<CalendarStatus | null> {
  const connection = await prisma.calendarConnection.findUnique({
    where: { userId },
    select: { email: true, lastSyncedAt: true, lastError: true },
  });
  return (
    connection && {
      account: connection.email,
      lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
      error: connection.lastError,
    }
  );
}

export async function connectCalendar(userId: string, { refreshToken, email }: GoogleGrant) {
  const existing = await prisma.calendarConnection.findUnique({ where: { userId }, select: { email: true, calendarId: true } });
  const data = {
    email,
    encryptedToken: encrypt(refreshToken, KEY_PURPOSE),
    // Menghubungkan ulang akun yang sama tetap memakai kalender yang sudah ada
    calendarId: existing?.email === email ? existing.calendarId : null,
    lastSyncedAt: null,
    lastError: null,
    lockedUntil: null,
  };
  await prisma.calendarConnection.upsert({ where: { userId }, create: { userId, ...data }, update: data });
}

// Kalender "Kuliahin" di Google ikut dihapus, supaya tidak tertinggal jadwal yang tidak pernah diperbarui lagi
export async function disconnectCalendar(userId: string) {
  const connection = await prisma.calendarConnection.findUnique({ where: { userId } });
  if (!connection) return;

  await prisma.calendarConnection.deleteMany({ where: { userId } });
  const refreshToken = decrypt(connection.encryptedToken, KEY_PURPOSE);
  if (!refreshToken) return;

  if (connection.calendarId) {
    try {
      await deleteCalendar(await getAccessToken(CALENDAR, refreshToken), connection.calendarId);
    } catch (error) {
      console.error('Error deleting Google calendar:', error);
    }
  }
  await revokeIfUnused(connection.email, refreshToken);
}

// Panggil setelah jadwal, mata kuliah, atau tugas berubah. Berjalan sesudah respons dikirim,
// jadi Google yang lambat atau gagal tidak mengganggu penyimpanan data.
export function queueCalendarSync(userId: string) {
  after(() =>
    syncCalendar(userId).catch((error) => {
      if (!(error instanceof SourceError)) console.error('Error syncing calendar in background:', error);
    })
  );
}

// Menyamakan kalender dengan data di Kuliahin. false = belum terhubung, atau proses lain sedang
// berjalan dan akan mengulang sekali lagi dengan data terbaru.
export async function syncCalendar(userId: string): Promise<boolean> {
  await prisma.calendarConnection.updateMany({ where: { userId }, data: { needsSync: true } });
  let synced = false;

  // Perubahan yang masuk selagi sinkronisasi berjalan menyalakan needsSync lagi
  while (await takeLock(userId)) {
    try {
      await pushEvents(userId);
      await prisma.calendarConnection.updateMany({
        where: { userId },
        data: { lastSyncedAt: new Date(), lastError: null, lockedUntil: null },
      });
      synced = true;
    } catch (error) {
      const lastError = error instanceof SourceError ? error.message : 'Gagal menyinkronkan kalender.';
      await prisma.calendarConnection.updateMany({ where: { userId }, data: { lastError, lockedUntil: null } });
      throw error;
    }
  }
  return synced;
}

async function takeLock(userId: string): Promise<boolean> {
  const now = new Date();
  const { count } = await prisma.calendarConnection.updateMany({
    where: { userId, needsSync: true, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
    data: { needsSync: false, lockedUntil: new Date(now.getTime() + LOCK_MS) },
  });
  return count > 0;
}

async function pushEvents(userId: string) {
  const connection = await prisma.calendarConnection.findUnique({ where: { userId } });
  if (!connection) return;

  const refreshToken = decrypt(connection.encryptedToken, KEY_PURPOSE);
  if (!refreshToken) throw new SourceError(reconnectMessage(CALENDAR));
  const accessToken = await getAccessToken(CALENDAR, refreshToken);

  const [events, { calendarId, stored }] = await Promise.all([
    getEvents(userId),
    openCalendar(userId, accessToken, connection.calendarId),
  ]);
  const hashById = new Map(stored.map((event) => [event.id, event.hash]));
  const wanted = new Set(events.map((event) => event.id));
  const writes: (() => Promise<void>)[] = [];

  for (const event of events) {
    const hash = createHash('sha256').update(JSON.stringify(event)).digest('hex').slice(0, 32);
    if (hashById.get(event.id) === hash) continue;
    writes.push(() => saveEvent(accessToken, calendarId, event, hash, hashById.has(event.id)));
  }
  for (const { id, hash } of stored) {
    // Acara yang ditambahkan pengguna sendiri di kalender ini tidak disentuh
    if (hash && !wanted.has(id)) writes.push(() => deleteEvent(accessToken, calendarId, id));
  }

  for (let i = 0; i < writes.length; i += WRITES_AT_ONCE) {
    await Promise.all(writes.slice(i, i + WRITES_AT_ONCE).map((write) => write()));
  }
}

async function openCalendar(
  userId: string,
  accessToken: string,
  existingId: string | null
): Promise<{ calendarId: string; stored: StoredEvent[] }> {
  if (existingId) {
    try {
      return { calendarId: existingId, stored: await listEvents(accessToken, existingId) };
    } catch (error) {
      if (!(error instanceof CalendarGoneError)) throw error;
    }
  }

  const calendarId = await createCalendar(accessToken, 'Kuliahin', CALENDAR_TIME_ZONE);
  await prisma.calendarConnection.updateMany({ where: { userId }, data: { calendarId } });
  return { calendarId, stored: [] };
}

async function getEvents(userId: string): Promise<CalendarEvent[]> {
  const [courses, tasks] = await Promise.all([
    prisma.course.findMany({ where: { userId }, include: { schedules: true } }),
    prisma.task.findMany({
      where: { userId, deadline: { not: null } },
      select: {
        id: true,
        title: true,
        description: true,
        deadline: true,
        status: true,
        course: { select: { name: true, className: true } },
      },
    }),
  ]);

  const classes = courses.flatMap((course) => course.schedules.map((schedule) => toClassEvent(schedule, course)));
  const deadlines = tasks
    .filter((task) => !isOtherClass(task.title, task.course?.className))
    .map((task) => toTaskEvent({ ...task, deadline: task.deadline! }));
  return [...classes.filter((event) => event !== null), ...deadlines];
}
