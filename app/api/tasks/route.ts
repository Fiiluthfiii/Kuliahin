import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { queueCalendarSync } from '@/lib/calendar';
import { prisma } from '@/lib/prisma';
import { TASK_PRIORITIES, TASK_STATUSES, taskSelect } from '@/lib/tasks';
import { parseDateTimeWIB } from '@/lib/utils';

const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

async function getUserId() {
  const session = await getServerSession(authOptions);
  return session?.user?.id;
}

// Memeriksa field yang dikirim saja; field yang tidak dikirim tidak ikut berubah.
async function readTaskFields(body: any, userId: string) {
  const data: {
    title?: string;
    description?: string | null;
    deadline?: Date | null;
    priority?: string;
    status?: string;
    courseId?: string | null;
  } = {};

  if (body.title !== undefined) {
    const title = String(body.title ?? '').trim();
    if (!title) return { error: 'Judul tugas wajib diisi' };
    if (title.length > 200) return { error: 'Judul tugas maksimal 200 karakter' };
    data.title = title;
  }

  if (body.description !== undefined) {
    const description = String(body.description ?? '').trim();
    if (description.length > 2000) return { error: 'Deskripsi maksimal 2000 karakter' };
    data.description = description || null;
  }

  if (body.deadline !== undefined) {
    data.deadline = body.deadline ? parseDateTimeWIB(body.deadline) : null;
    if (body.deadline && !data.deadline) return { error: 'Tanggal deadline tidak valid' };
  }

  if (body.priority !== undefined) {
    if (!TASK_PRIORITIES.includes(body.priority)) return { error: 'Prioritas tidak valid' };
    data.priority = body.priority;
  }

  if (body.status !== undefined) {
    if (!TASK_STATUSES.includes(body.status)) return { error: 'Status tugas tidak valid' };
    data.status = body.status;
  }

  if (body.courseId !== undefined) {
    data.courseId = body.courseId ? String(body.courseId) : null;
    if (data.courseId) {
      const course = await prisma.course.findFirst({ where: { id: data.courseId, userId }, select: { id: true } });
      if (!course) return { error: 'Mata kuliah tidak ditemukan' };
    }
  }

  return { data };
}

// GET - Semua tugas milik pengguna
export async function GET() {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const tasks = await prisma.task.findMany({
      where: { userId },
      select: taskSelect,
      orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
    });

    return NextResponse.json({ tasks });
  } catch (error) {
    console.error('Error fetching tasks:', error);
    return NextResponse.json({ error: 'Gagal memuat tugas' }, { status: 500 });
  }
}

// POST - Buat tugas baru
export async function POST(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Data tidak valid');

    const { data, error } = await readTaskFields({ ...body, title: body.title ?? '' }, userId);
    if (!data) return badRequest(error);

    const task = await prisma.task.create({
      data: { ...data, title: data.title!, userId },
      select: taskSelect,
    });

    queueCalendarSync(userId);
    return NextResponse.json({ success: true, task }, { status: 201 });
  } catch (error) {
    console.error('Error creating task:', error);
    return NextResponse.json({ error: 'Gagal menyimpan tugas' }, { status: 500 });
  }
}

// PATCH - Ubah sebagian data tugas, termasuk menandai selesai
export async function PATCH(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    if (!body?.id) return badRequest('ID tugas wajib diisi');

    const existing = await prisma.task.findFirst({ where: { id: String(body.id), userId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: 'Tugas tidak ditemukan' }, { status: 404 });

    const { data, error } = await readTaskFields(body, userId);
    if (!data) return badRequest(error);

    const task = await prisma.task.update({ where: { id: existing.id }, data, select: taskSelect });

    queueCalendarSync(userId);
    return NextResponse.json({ success: true, task });
  } catch (error) {
    console.error('Error updating task:', error);
    return NextResponse.json({ error: 'Gagal memperbarui tugas' }, { status: 500 });
  }
}

// DELETE - Hapus tugas
export async function DELETE(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const id = new URL(request.url).searchParams.get('id');
    if (!id) return badRequest('ID tugas wajib diisi');

    const { count } = await prisma.task.deleteMany({ where: { id, userId } });
    if (count === 0) return NextResponse.json({ error: 'Tugas tidak ditemukan' }, { status: 404 });

    queueCalendarSync(userId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting task:', error);
    return NextResponse.json({ error: 'Gagal menghapus tugas' }, { status: 500 });
  }
}
