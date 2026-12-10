import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { queueCalendarSync } from '@/lib/calendar';
import { prisma } from '@/lib/prisma';
import { connectMoodle } from '@/lib/moodle';
import { SourceError } from '@/lib/task-import';

// POST - Simpan link kalender Moodle lalu ambil tugasnya
export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    const result = await connectMoodle(session.user.id, body?.url);
    queueCalendarSync(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof SourceError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Error connecting Moodle:', error);
    return NextResponse.json({ error: 'Gagal menghubungkan e-learning' }, { status: 500 });
  }
}

// DELETE - Putuskan e-learning; tugas yang sudah diambil tetap ada
export async function DELETE() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await prisma.moodleConnection.deleteMany({ where: { userId: session.user.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error disconnecting Moodle:', error);
    return NextResponse.json({ error: 'Gagal memutuskan e-learning' }, { status: 500 });
  }
}
