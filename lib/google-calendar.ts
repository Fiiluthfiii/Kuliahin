// Klien tipis untuk Google Calendar API
import { googleFetch, reconnectMessage, type GoogleService } from '@/lib/google-oauth';
import { SourceError } from '@/lib/task-import';

const API_URL = 'https://www.googleapis.com/calendar/v3';

export const CALENDAR: GoogleService = {
  key: 'calendar',
  label: 'Google Calendar',
  page: '/schedule',
  // Hanya kalender yang dibuat Kuliahin; kalender pribadi pengguna tidak bisa dibaca
  scopes: [['https://www.googleapis.com/auth/calendar.app.created']],
};

export interface CalendarEvent {
  id: string;
  status: 'confirmed';
  summary: string;
  description?: string;
  location?: string;
  colorId: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  recurrence?: string[];
  transparency: 'opaque' | 'transparent';
  reminders: { useDefault: false; overrides: { method: 'popup'; minutes: number }[] };
}

export interface StoredEvent {
  id: string;
  hash: string | null; // null = bukan buatan Kuliahin
}

// Kalendernya sudah dihapus pengguna di Google
export class CalendarGoneError extends SourceError {}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(accessToken: string, method: string, path: string, body?: unknown) {
  for (let attempt = 1; ; attempt++) {
    const result = await googleFetch(API_URL + path, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const limited = result.status === 429 || (result.status === 403 && /rateLimitExceeded/i.test(JSON.stringify(result.data)));
    if (attempt >= 4 || !(limited || result.status >= 500)) return { ...result, limited };
    await wait(500 * 2 ** attempt);
  }
}

function toError({ status, data, limited }: Awaited<ReturnType<typeof call>>): SourceError {
  const detail = JSON.stringify(data?.error ?? '');
  console.error('Calendar API error:', status, data?.error?.status, data?.error?.message);

  if (limited) return new SourceError('Terlalu banyak permintaan ke Google. Coba lagi beberapa menit lagi.');
  if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project/.test(detail)) {
    return new SourceError('Google Calendar API belum diaktifkan di project Google Cloud.');
  }
  if (status === 401) return new SourceError(reconnectMessage(CALENDAR));
  if (status === 403) return new SourceError('Akun ini tidak diizinkan memakai Google Calendar. Admin kampus mungkin membatasinya.');
  return new SourceError('Google Calendar sedang bermasalah. Coba lagi nanti.');
}

const calendarPath = (calendarId: string) => `/calendars/${encodeURIComponent(calendarId)}`;

export async function createCalendar(accessToken: string, summary: string, timeZone: string): Promise<string> {
  const result = await call(accessToken, 'POST', '/calendars', { summary, timeZone });
  if (!result.ok) throw toError(result);
  return result.data.id;
}

export async function deleteCalendar(accessToken: string, calendarId: string): Promise<void> {
  const result = await call(accessToken, 'DELETE', calendarPath(calendarId));
  if (!result.ok && result.status !== 404 && result.status !== 410) throw toError(result);
}

export async function listEvents(accessToken: string, calendarId: string): Promise<StoredEvent[]> {
  const events: StoredEvent[] = [];
  let pageToken = '';

  do {
    const query = new URLSearchParams({
      maxResults: '2500',
      fields: 'nextPageToken,items(id,recurringEventId,extendedProperties)',
    });
    if (pageToken) query.set('pageToken', pageToken);

    const result = await call(accessToken, 'GET', `${calendarPath(calendarId)}/events?${query}`);
    if (result.status === 404 || result.status === 410) throw new CalendarGoneError('Kalender Kuliahin tidak ditemukan.');
    if (!result.ok) throw toError(result);

    for (const item of result.data.items ?? []) {
      // Satu pertemuan yang digeser pengguna muncul sebagai acara sendiri; biarkan apa adanya
      if (item.recurringEventId) continue;
      events.push({ id: item.id, hash: item.extendedProperties?.private?.kuliahin ?? null });
    }
    pageToken = result.data.nextPageToken ?? '';
  } while (pageToken);

  return events;
}

export async function saveEvent(accessToken: string, calendarId: string, event: CalendarEvent, hash: string, exists: boolean) {
  const body = { ...event, extendedProperties: { private: { kuliahin: hash } } };
  const path = `${calendarPath(calendarId)}/events`;

  let result = exists ? null : await call(accessToken, 'POST', path, body);
  // 409: acara dengan ID ini pernah dihapus. Google menyimpannya, jadi dihidupkan lagi lewat PUT.
  if (!result || result.status === 409) result = await call(accessToken, 'PUT', `${path}/${event.id}`, body);
  if (!result.ok) throw toError(result);
}

export async function deleteEvent(accessToken: string, calendarId: string, eventId: string) {
  const result = await call(accessToken, 'DELETE', `${calendarPath(calendarId)}/events/${eventId}`);
  if (!result.ok && result.status !== 404 && result.status !== 410) throw toError(result);
}
