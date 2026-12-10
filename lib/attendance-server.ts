import type { Prisma } from '@prisma/client';
import type { AttendanceData } from '@/lib/attendance';

export const attendanceInclude = {
  course: { select: { name: true, lecturer: true, sks: true } },
  schedule: { select: { startTime: true, endTime: true, room: true } },
} satisfies Prisma.AttendanceInclude;

type AttendanceRow = Prisma.AttendanceGetPayload<{ include: typeof attendanceInclude }>;

// photoKey kosong berarti presensi tanpa foto (kolomnya wajib diisi di database)
export function toAttendanceData(row: AttendanceRow): AttendanceData {
  return {
    id: row.id,
    courseId: row.courseId,
    scheduleId: row.scheduleId,
    sessionDate: row.sessionDate.toISOString(),
    createdAt: row.createdAt.toISOString(),
    status: row.status,
    note: row.note,
    photoUrl: row.photoKey ? `/api/attendance/photo?id=${row.id}&v=${encodeURIComponent(row.photoKey.split('/').pop()!)}` : null,
    course: row.course,
    schedule: row.schedule && {
      startTime: row.schedule.startTime.toISOString(),
      endTime: row.schedule.endTime.toISOString(),
      room: row.schedule.room,
    },
  };
}
