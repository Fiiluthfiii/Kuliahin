import { prisma } from '@/lib/prisma';
import { decrypt, encrypt } from '@/lib/crypto';
import { parseMoodleCalendar, parseMoodleUrl, type MoodleEvent } from '@/lib/moodle-calendar';
import { fetchCalendar } from '@/lib/moodle-fetch';
import { importTasks, SourceError, type SourceStatus } from '@/lib/task-import';

const KEY_PURPOSE = 'kuliahin-moodle-url';

export async function getMoodleStatus(userId: string): Promise<SourceStatus | null> {
  const connection = await prisma.moodleConnection.findUnique({
    where: { userId },
    select: { host: true, lastSyncedAt: true },
  });
  return connection && { account: connection.host, lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null };
}

// Link disimpan hanya bila kalendernya benar-benar bisa dibaca
export async function connectMoodle(userId: string, rawUrl: unknown) {
  const url = parseMoodleUrl(rawUrl);
  const events = parseMoodleCalendar(await fetchCalendar(url));

  const data = { host: url.hostname, encryptedUrl: encrypt(url.toString(), KEY_PURPOSE), lastSyncedAt: null };
  await prisma.moodleConnection.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return importEvents(userId, events);
}

export async function syncMoodle(userId: string) {
  const connection = await prisma.moodleConnection.findUnique({ where: { userId } });
  if (!connection) throw new SourceError('E-learning belum dihubungkan.');

  const savedUrl = decrypt(connection.encryptedUrl, KEY_PURPOSE);
  if (!savedUrl) throw new SourceError('Link tersimpan tidak bisa dibaca lagi. Tempel ulang link dari e-learning.');
  return importEvents(userId, parseMoodleCalendar(await fetchCalendar(parseMoodleUrl(savedUrl))));
}

async function importEvents(userId: string, events: MoodleEvent[]) {
  const result = await importTasks(
    userId,
    events.map((event) => ({
      ...event,
      // Status pengumpulan tidak ada di kalender, jadi tugas lama tidak diimpor sebagai "terlambat"
      done: false,
      importIfNew: event.deadline.getTime() >= Date.now(),
    }))
  );
  await prisma.moodleConnection.updateMany({ where: { userId }, data: { lastSyncedAt: new Date() } });
  return { ...result, status: await getMoodleStatus(userId) };
}
