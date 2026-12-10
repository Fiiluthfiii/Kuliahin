import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { queueCalendarSync } from '@/lib/calendar';
import { syncClassroom } from '@/lib/classroom';
import { SourceError } from '@/lib/task-import';

// POST - Ambil tugas terbaru dari Google Classroom
export async function POST() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const result = await syncClassroom(session.user.id);
    queueCalendarSync(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof SourceError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Error syncing Classroom:', error);
    return NextResponse.json({ error: 'Gagal menyinkronkan tugas' }, { status: 500 });
  }
}
