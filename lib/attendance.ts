import { shrinkPhoto, uploadPhoto } from '@/lib/photo';

export const ATTENDANCE_STATUSES = ['hadir', 'izin', 'sakit', 'alpa'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_LABELS: Record<string, string> = {
  hadir: 'Hadir',
  izin: 'Izin',
  sakit: 'Sakit',
  alpa: 'Alpa',
};

// Bentuk presensi yang diterima browser, dari halaman maupun dari /api/attendance
export interface AttendanceData {
  id: string;
  courseId: string;
  scheduleId: string | null;
  sessionDate: string;
  createdAt: string;
  status: string;
  note: string | null;
  photoUrl: string | null;
  course: { name: string; lecturer: string | null; sks: number | null };
  schedule: { startTime: string; endTime: string; room: string | null } | null;
}

// Status "hadir" dihitung hadir, semua status lain dihitung absen.
export function summarizeAttendance(
  course: { totalSessions: number | null; maxAbsences: number | null },
  records: { status: string }[]
) {
  const totalSessions = course.totalSessions || 0;
  // Bila jatah absen belum diisi, pakai aturan umum: maksimal 25% dari total sesi
  const maxAbsences = course.maxAbsences ?? Math.floor(totalSessions * 0.25);

  const attended = records.filter((record) => record.status === 'hadir').length;
  // Hanya sesi yang tercatat tidak hadir; sesi yang belum berlangsung bukan absen
  const absences = records.length - attended;

  let status = 'Aman';
  let tone = 'blue';
  if (records.length === 0) {
    status = 'Belum ada data';
  } else if (absences > maxAbsences) {
    status = 'Bahaya';
    tone = 'red';
  } else if (absences === 0) {
    status = 'Sempurna';
    tone = 'green';
  } else if (absences === maxAbsences) {
    status = 'Waspada';
    tone = 'orange';
  }

  return { totalSessions, attended, remainingSafeAbsences: Math.max(0, maxAbsences - absences), status, tone };
}

async function requestAttendance(method: 'POST' | 'PATCH', body: object) {
  const res = await fetch('/api/attendance', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { res, data: await res.json().catch(() => ({})) };
}

export async function updateAttendance(id: string, changes: object): Promise<AttendanceData> {
  const { res, data } = await requestAttendance('PATCH', { id, ...changes });
  if (!res.ok) throw new Error(data.error || 'Gagal memperbarui presensi');
  return data.attendance;
}

export async function attachPhoto(id: string, photo: File): Promise<AttendanceData> {
  return updateAttendance(id, { photoKey: await uploadPhoto(await shrinkPhoto(photo), 'attendance') });
}

interface NewAttendance {
  courseId: string;
  scheduleId: string | null;
  status: AttendanceStatus;
  note?: string;
  date?: string; // "YYYY-MM-DD" WIB, default hari ini
}

// Presensi disimpan lebih dulu supaya kegagalan unggah foto tidak menghilangkan catatannya;
// penyebab kegagalan foto dikembalikan di photoError.
export async function saveAttendance(
  input: NewAttendance,
  photo: File | null
): Promise<{ attendance: AttendanceData; photoError?: string }> {
  const { res, data } = await requestAttendance('POST', input);
  const existing: AttendanceData | undefined = res.status === 409 ? data.attendance : undefined;

  // Sesi sudah tercatat tanpa foto (mis. unggahan sebelumnya gagal): lanjutkan dengan melengkapi fotonya
  const canAddPhoto =
    existing && photo && !existing.photoUrl && existing.status === input.status &&
    (!input.note || input.note === existing.note);
  if (!res.ok && !canAddPhoto) throw new Error(data.error || 'Gagal menyimpan presensi');

  const attendance: AttendanceData = data.attendance;
  if (!photo) return { attendance };

  try {
    return { attendance: await attachPhoto(attendance.id, photo) };
  } catch (error) {
    return { attendance, photoError: error instanceof Error ? error.message : 'Gagal mengunggah foto' };
  }
}

// Mengembalikan pesan kesalahan, atau null bila foto boleh dipakai
export function checkPhoto(file: File): string | null {
  if (!file.type.startsWith('image/')) return 'File harus berupa gambar';
  if (file.size > 10 * 1024 * 1024) return 'Ukuran file maksimal 10MB';
  return null;
}
