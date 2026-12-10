const TIME_ZONE = 'Asia/Jakarta';
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000; // WIB = UTC+7, tanpa daylight saving

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

// Geser waktu supaya getter UTC (getUTCHours, dst.) menghasilkan jam WIB,
// tidak peduli zona waktu server atau browser.
function toWIB(date: Date | string): Date {
  return new Date(new Date(date).getTime() + WIB_OFFSET_MS);
}

export function getDayNameWIB(date: Date | string = new Date()): string {
  return DAY_NAMES[toWIB(date).getUTCDay()];
}

export function getHourWIB(date: Date | string = new Date()): number {
  return toWIB(date).getUTCHours();
}

export function getMinutesOfDayWIB(date: Date | string = new Date()): number {
  const wib = toWIB(date);
  return wib.getUTCHours() * 60 + wib.getUTCMinutes();
}

// Nilai untuk <input type="datetime-local"> ("YYYY-MM-DDTHH:MM") dalam WIB; ambil 10 karakter pertama untuk <input type="date">.
export function toDateTimeInputWIB(date: Date | string = new Date()): string {
  return toWIB(date).toISOString().slice(0, 16);
}

// Kebalikannya: membaca "YYYY-MM-DD" atau "YYYY-MM-DDTHH:MM" sebagai WIB, atau null bila tidak valid.
export function parseDateTimeWIB(value: unknown): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?$/.exec(String(value));
  if (!match) return null;

  const input = `${match[1]}T${match[2] ?? '00:00'}`;
  const time = Date.parse(`${input}:00Z`);
  // Tolak tanggal yang tidak ada (mis. 31 Februari) yang digeser diam-diam oleh Date
  if (Number.isNaN(time) || !new Date(time).toISOString().startsWith(input)) return null;
  return new Date(time - WIB_OFFSET_MS);
}

// Tanggal pertama yang jatuh pada hari `dayOfWeek` (mulai dari `from`) pada menit ke-`minutes` WIB.
export function getOccurrenceWIB(dayOfWeek: string, minutes: number, from: Date | string = new Date()): Date | null {
  const targetDay = DAY_NAMES.indexOf(dayOfWeek);
  if (targetDay < 0) return null;

  const base = toWIB(from);
  const daysAhead = (targetDay - base.getUTCDay() + 7) % 7;
  return new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + daysAhead, 0, minutes) - WIB_OFFSET_MS
  );
}

// Menerima jam "HH:MM" (WIB) dan mengembalikan rentang waktu jadwal, atau null bila tidak valid.
export function parseScheduleRange(dayOfWeek: string, startTime: string, endTime: string): { start: Date; end: Date } | null {
  const toMinutes = (value: string) => {
    const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(value));
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };

  const startMinutes = toMinutes(startTime);
  const endMinutes = toMinutes(endTime);
  if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) return null;

  const start = getOccurrenceWIB(dayOfWeek, startMinutes);
  const end = getOccurrenceWIB(dayOfWeek, endMinutes);
  return start && end ? { start, end } : null;
}

export function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TIME_ZONE
  });
}

export function formatTime(date: Date): string {
  return new Date(date).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE
  });
}

export function formatTimeRange(startDate: Date, endDate: Date): string {
  return `${formatTime(startDate)} - ${formatTime(endDate)} WIB`;
}

// Jadwal berulang tiap minggu, jadi yang dibandingkan adalah jamnya, bukan tanggal yang tersimpan.
// Fungsi-fungsi di bawah dipakai untuk jadwal yang harinya memang hari ini.
export function getTimeUntil(startTime: Date): string {
  const diffMinutes = getMinutesOfDayWIB(startTime) - getMinutesOfDayWIB();

  if (diffMinutes <= 0) return 'Sudah berlangsung';

  const diffHours = Math.floor(diffMinutes / 60);
  return diffHours > 0 ? `${diffHours} jam ${diffMinutes % 60} mnt` : `${diffMinutes} menit lagi`;
}

export function isScheduleNow(startTime: Date | string, endTime: Date | string): boolean {
  const now = getMinutesOfDayWIB();
  return now >= getMinutesOfDayWIB(startTime) && now <= getMinutesOfDayWIB(endTime);
}

export function isScheduleUpcoming(startTime: Date): boolean {
  const diffMinutes = getMinutesOfDayWIB(startTime) - getMinutesOfDayWIB();
  return diffMinutes > 0 && diffMinutes <= 6 * 60; // Upcoming dalam 6 jam ke depan
}

// Moodle mengirim sebagian teksnya dengan entitas HTML, mis. "&amp;"
export function decodeEntities(text: string): string {
  const entities: Record<string, string> = { lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", nbsp: ' ', amp: '&' };
  return text.replace(/&(lt|gt|quot|#0?39|nbsp|amp);/g, (_, name: string) => entities[name]);
}

export function formatDeadline(deadline: Date): string {
  const now = new Date();
  const target = new Date(deadline);
  const diffMs = target.getTime() - now.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffDays = diffHours / 24;
  
  if (diffHours <= 0) {
    return 'Sudah lewat deadline';
  } else if (diffHours <= 24) {
    const label = getDayNameWIB(target) === getDayNameWIB(now) ? 'Hari Ini' : 'Besok';
    return `${label}, ${formatTime(target)} WIB`;
  } else if (diffDays <= 7) {
    return new Date(target).toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: TIME_ZONE
    }) + ' WIB';
  } else {
    return new Date(target).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: TIME_ZONE
    }) + ' WIB';
  }
}

export function getPriorityLabel(deadline: Date | null): { label: string; tone: 'urgent' | 'medium' | 'normal' } {
  if (!deadline) return { label: 'Normal', tone: 'normal' };
  
  const now = new Date();
  const target = new Date(deadline);
  const diffHours = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
  
  if (diffHours <= 24) return { label: 'Urgent', tone: 'urgent' };
  if (diffHours <= 72) return { label: 'Medium', tone: 'medium' };
  return { label: 'Normal', tone: 'normal' };
}

export function extractInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map(word => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function getCurrentSemester(): string {
  const now = toWIB(new Date());
  const month = now.getUTCMonth() + 1; // 0-indexed
  const year = now.getUTCFullYear();
  
  // Semester Ganjil: Agustus - Januari
  // Semester Genap: Februari - Juli
  if (month >= 8 || month <= 1) {
    const academicYear = month >= 8 ? year : year - 1;
    return `Semester Ganjil ${academicYear}/${academicYear + 1}`;
  } else {
    return `Semester Genap ${year - 1}/${year}`;
  }
}

export function getSKSStatus(currentSKS: number): { max: number; status: string } {
  const max = 24;
  if (currentSKS >= 21) return { max, status: 'Optimal' };
  if (currentSKS >= 18) return { max, status: 'Baik' };
  if (currentSKS >= 15) return { max, status: 'Cukup' };
  return { max, status: 'Kurang' };
}
