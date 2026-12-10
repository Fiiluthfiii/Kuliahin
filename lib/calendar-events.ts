import type { Course, Schedule } from '@prisma/client';
import type { CalendarEvent } from '@/lib/google-calendar';
import { getMinutesOfDayWIB, getOccurrenceWIB } from '@/lib/utils';

export const CALENDAR_TIME_ZONE = 'Asia/Jakarta';
const TASK_EVENT_MS = 30 * 60 * 1000;

const DAY_CODES: Record<string, string> = {
  Minggu: 'SU',
  Senin: 'MO',
  Selasa: 'TU',
  Rabu: 'WE',
  Kamis: 'TH',
  Jumat: 'FR',
  Sabtu: 'SA',
};

// Warna mata kuliah di Kuliahin -> nomor warna acara Google Calendar
const COLOR_IDS: Record<string, string> = {
  lavender: '1',
  green: '2',
  purple: '3',
  violet: '3',
  pink: '4',
  yellow: '5',
  orange: '6',
  cyan: '7',
  slate: '8',
  blue: '9',
  indigo: '9',
  teal: '10',
  red: '11',
};

type CourseInfo = Pick<Course, 'name' | 'code' | 'lecturer' | 'sks' | 'color' | 'totalSessions'>;
type ScheduleInfo = Pick<Schedule, 'id' | 'dayOfWeek' | 'startTime' | 'endTime' | 'room'>;

// Pertemuan mingguan sebuah jadwal, dipakai unduhan .ics dan Google Calendar. null bila harinya tidak valid.
export function getWeeklyClass(schedule: ScheduleInfo, course: CourseInfo) {
  // Tanggal tersimpan belum tentu jatuh di hari kuliahnya, jadi cari tanggal pertama yang cocok
  const start = getOccurrenceWIB(schedule.dayOfWeek, getMinutesOfDayWIB(schedule.startTime), schedule.startTime);
  const end = getOccurrenceWIB(schedule.dayOfWeek, getMinutesOfDayWIB(schedule.endTime), schedule.startTime);
  if (!start || !end) return null;

  return {
    start,
    end,
    rrule: `FREQ=WEEKLY;BYDAY=${DAY_CODES[schedule.dayOfWeek]};COUNT=${course.totalSessions || 16}`,
    description: `Kode: ${course.code || '-'}\nDosen: ${course.lecturer || '-'}\nSKS: ${course.sks || '-'}`,
  };
}

// ID acara Google hanya boleh berisi a-v dan 0-9; UUID tanpa tanda hubung memenuhi syarat itu
const eventId = (prefix: string, id: string) => prefix + id.replace(/-/g, '').toLowerCase();
const at = (date: Date) => ({ dateTime: date.toISOString(), timeZone: CALENDAR_TIME_ZONE });
const remind = (...minutes: number[]): CalendarEvent['reminders'] => ({
  useDefault: false,
  overrides: minutes.map((value) => ({ method: 'popup', minutes: value })),
});

export function toClassEvent(schedule: ScheduleInfo, course: CourseInfo): CalendarEvent | null {
  const weekly = getWeeklyClass(schedule, course);
  if (!weekly) return null;

  return {
    id: eventId('j', schedule.id),
    status: 'confirmed',
    summary: course.name,
    description: weekly.description,
    location: schedule.room || undefined,
    colorId: COLOR_IDS[course.color ?? ''] ?? '9',
    start: at(weekly.start),
    end: at(weekly.end),
    recurrence: [`RRULE:${weekly.rrule}`],
    transparency: 'opaque',
    reminders: remind(15),
  };
}

export interface TaskInfo {
  id: string;
  title: string;
  description: string | null;
  deadline: Date;
  status: string;
  course: { name: string } | null;
}

// Acara 30 menit yang berakhir tepat di deadline, supaya deadline 00.00 tetap tampil di hari sebelumnya
export function toTaskEvent(task: TaskInfo): CalendarEvent {
  const done = task.status === 'completed';
  return {
    id: eventId('t', task.id),
    status: 'confirmed',
    summary: done ? `✓ ${task.title}` : `Tugas: ${task.title}`,
    description: [task.course && `Mata kuliah: ${task.course.name}`, task.description].filter(Boolean).join('\n\n') || undefined,
    colorId: done ? '8' : '11',
    start: at(new Date(task.deadline.getTime() - TASK_EVENT_MS)),
    end: at(task.deadline),
    transparency: 'transparent',
    reminders: done ? remind() : remind(24 * 60, 2 * 60),
  };
}
