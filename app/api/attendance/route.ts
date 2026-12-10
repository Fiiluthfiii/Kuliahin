import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ATTENDANCE_STATUSES } from '@/lib/attendance';
import { attendanceInclude, toAttendanceData } from '@/lib/attendance-server';
import { deleteObject, isR2Configured } from '@/lib/r2';
import { getMinutesOfDayWIB, parseDateTimeWIB, toDateTimeInputWIB } from '@/lib/utils';

const MAX_NOTE_LENGTH = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

async function getUserId() {
  const session = await getServerSession(authOptions);
  return session?.user?.id;
}

// Foto hanya boleh menunjuk ke folder milik pengguna sendiri, sesuai key dari /api/upload-photo
const isOwnPhoto = (key: string, userId: string) => key.startsWith(`attendance/${userId}/`);

async function deletePhoto(key: string, userId: string) {
  if (!isOwnPhoto(key, userId) || !isR2Configured()) return;
  try {
    await deleteObject(key);
  } catch (error) {
    console.error('Error deleting attendance photo:', error);
  }
}

// GET - Semua presensi milik pengguna
export async function GET() {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rows = await prisma.attendance.findMany({
      where: { userId },
      include: attendanceInclude,
      orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
    });

    return NextResponse.json({ attendances: rows.map(toAttendanceData) });
  } catch (error) {
    console.error('Error fetching attendance:', error);
    return NextResponse.json({ error: 'Gagal memuat presensi' }, { status: 500 });
  }
}

// POST - Catat presensi satu sesi. Foto menyusul lewat PATCH setelah berhasil diunggah.
export async function POST(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    if (!body?.courseId) return badRequest('Pilih mata kuliah terlebih dahulu');
    if (!ATTENDANCE_STATUSES.includes(body.status)) return badRequest('Status kehadiran tidak valid');

    const note = String(body.note ?? '').trim();
    if (note.length > MAX_NOTE_LENGTH) return badRequest(`Catatan maksimal ${MAX_NOTE_LENGTH} karakter`);

    const course = await prisma.course.findFirst({
      where: { id: String(body.courseId), userId },
      include: { schedules: true },
    });
    if (!course) return NextResponse.json({ error: 'Mata kuliah tidak ditemukan' }, { status: 404 });

    const schedule = body.scheduleId ? course.schedules.find((item) => item.id === body.scheduleId) : null;
    if (schedule === undefined) return NextResponse.json({ error: 'Jadwal tidak ditemukan' }, { status: 404 });

    const today = toDateTimeInputWIB().slice(0, 10);
    const date = String(body.date || today).slice(0, 10);
    const dayStart = parseDateTimeWIB(date);
    if (!dayStart) return badRequest('Tanggal sesi tidak valid');
    if (date > today) return badRequest('Tanggal sesi tidak boleh di masa depan');

    const existing = await prisma.attendance.findFirst({
      where: {
        userId,
        courseId: course.id,
        scheduleId: schedule?.id ?? null,
        sessionDate: { gte: dayStart, lt: new Date(dayStart.getTime() + DAY_MS) },
      },
      include: attendanceInclude,
    });
    if (existing) {
      return NextResponse.json(
        {
          error: 'Presensi untuk sesi ini sudah tercatat. Ubah lewat tombol Edit di galeri presensi.',
          attendance: toAttendanceData(existing),
        },
        { status: 409 }
      );
    }

    const startMinutes = schedule ? getMinutesOfDayWIB(schedule.startTime) : 0;
    const attendance = await prisma.attendance.create({
      data: {
        userId,
        courseId: course.id,
        scheduleId: schedule?.id ?? null,
        sessionDate: new Date(dayStart.getTime() + startMinutes * 60 * 1000),
        status: body.status,
        note: note || null,
        photoKey: '',
      },
      include: attendanceInclude,
    });

    return NextResponse.json({ success: true, attendance: toAttendanceData(attendance) }, { status: 201 });
  } catch (error) {
    console.error('Error creating attendance:', error);
    return NextResponse.json({ error: 'Gagal menyimpan presensi' }, { status: 500 });
  }
}

// PATCH - Ubah status, catatan, atau foto
export async function PATCH(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    if (!body?.id) return badRequest('ID presensi wajib diisi');

    const existing = await prisma.attendance.findFirst({ where: { id: String(body.id), userId } });
    if (!existing) return NextResponse.json({ error: 'Presensi tidak ditemukan' }, { status: 404 });

    const data: { status?: string; note?: string | null; photoKey?: string } = {};

    if (body.status !== undefined) {
      if (!ATTENDANCE_STATUSES.includes(body.status)) return badRequest('Status kehadiran tidak valid');
      data.status = body.status;
    }
    if (body.note !== undefined) {
      const note = String(body.note ?? '').trim();
      if (note.length > MAX_NOTE_LENGTH) return badRequest(`Catatan maksimal ${MAX_NOTE_LENGTH} karakter`);
      data.note = note || null;
    }
    if (body.photoKey !== undefined) {
      if (!isOwnPhoto(String(body.photoKey), userId)) return badRequest('Foto tidak valid');
      data.photoKey = String(body.photoKey);
    }

    const attendance = await prisma.attendance.update({
      where: { id: existing.id },
      data,
      include: attendanceInclude,
    });

    if (data.photoKey && data.photoKey !== existing.photoKey) await deletePhoto(existing.photoKey, userId);

    return NextResponse.json({ success: true, attendance: toAttendanceData(attendance) });
  } catch (error) {
    console.error('Error updating attendance:', error);
    return NextResponse.json({ error: 'Gagal memperbarui presensi' }, { status: 500 });
  }
}

// DELETE - Hapus presensi beserta fotonya
export async function DELETE(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const id = new URL(request.url).searchParams.get('id');
    if (!id) return badRequest('ID presensi wajib diisi');

    const existing = await prisma.attendance.findFirst({ where: { id, userId } });
    if (!existing) return NextResponse.json({ error: 'Presensi tidak ditemukan' }, { status: 404 });

    await prisma.attendance.delete({ where: { id: existing.id } });
    await deletePhoto(existing.photoKey, userId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting attendance:', error);
    return NextResponse.json({ error: 'Gagal menghapus presensi' }, { status: 500 });
  }
}
