// Membaca link dan isi ekspor kalender Moodle. Tidak menyentuh jaringan maupun database.
import { SourceError } from '@/lib/task-import';
import { decodeEntities } from '@/lib/utils';

export interface MoodleEvent {
  uid: string;
  title: string;
  description: string | null;
  deadline: Date;
  courseLabel: string; // nama singkat mata kuliah di Moodle, mis. "IF3207-RA"
}

export function parseMoodleUrl(value: unknown): URL {
  let url: URL;
  try {
    url = new URL(String(value ?? '').trim());
  } catch {
    throw new SourceError('Link tidak valid. Salin seluruh link dari halaman ekspor kalender Moodle.');
  }

  if (url.protocol !== 'https:' || url.port || url.username || url.password) {
    throw new SourceError('Link harus diawali https:// dan berasal dari situs e-learning kampus.');
  }
  if (
    !url.pathname.endsWith('/calendar/export_execute.php') ||
    !url.searchParams.get('userid') ||
    !url.searchParams.get('authtoken')
  ) {
    throw new SourceError('Ini bukan link ekspor kalender Moodle. Link yang benar memuat "calendar/export_execute.php".');
  }

  url.hash = '';
  return url;
}

const unescapeText = (text: string) =>
  text.replace(/\\([nN,;\\])/g, (_, char: string) => (char.toLowerCase() === 'n' ? '\n' : char)).trim();

function parseDate(value: string): Date | null {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(value);
  if (!match) return null; // acara seharian tidak punya jam deadline
  const [, year, month, day, hour, minute, second, utc] = match;
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}${utc ? 'Z' : '+07:00'}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Moodle menambahkan keterangan ini di belakang nama aktivitas
const OPENING_SUFFIX = / (opens( for (assessment|submissions))?|dibuka|mulai dibuka)$/i;
const DUE_SUFFIX = / (is due( to be graded)?|closes|deadline for (assessment|submissions)|ditutup|jatuh tempo|harus diselesaikan)$/i;

export function parseMoodleCalendar(text: string): MoodleEvent[] {
  if (!text.trimStart().startsWith('BEGIN:VCALENDAR')) {
    throw new SourceError('Link ditolak oleh e-learning. Buat link baru dari halaman ekspor kalender, lalu tempel lagi.');
  }

  const events: MoodleEvent[] = [];
  let fields: Record<string, string> | null = null;

  // Baris panjang di iCalendar dilipat: lanjutannya diawali spasi atau tab
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (line === 'BEGIN:VEVENT') {
      fields = {};
    } else if (line === 'END:VEVENT') {
      const event = fields && toEvent(fields);
      if (event) events.push(event);
      fields = null;
    } else if (fields) {
      const match = /^([A-Z-]+)(?:;[^:]*)?:(.*)$/.exec(line);
      if (match) fields[match[1]] = match[2];
    }
  }

  return events;
}

function toEvent(fields: Record<string, string>): MoodleEvent | null {
  const start = parseDate(fields.DTSTART ?? '');
  const end = fields.DTEND ? parseDate(fields.DTEND) : start;
  const summary = decodeEntities(unescapeText(fields.SUMMARY ?? ''));
  const courseLabel = unescapeText(fields.CATEGORIES ?? '');

  // Acara pribadi/kampus tidak punya mata kuliah; jadwal tatap muka punya durasi.
  // Deadline tugas dan kuis adalah satu titik waktu.
  if (!fields.UID || !summary || !courseLabel || !start || !end) return null;
  if (end.getTime() !== start.getTime() || OPENING_SUFFIX.test(summary)) return null;

  return {
    uid: fields.UID.slice(0, 255),
    title: summary.replace(DUE_SUFFIX, '').slice(0, 200),
    description: decodeEntities(unescapeText(fields.DESCRIPTION ?? '')).slice(0, 1800) || null,
    deadline: start,
    courseLabel: courseLabel.slice(0, 100),
  };
}
