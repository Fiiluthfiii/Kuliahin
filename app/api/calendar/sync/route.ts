import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getCalendarStatus, syncCalendar } from '@/lib/calendar';
import { SourceError } from '@/lib/task-import';

// POST - Kirim jadwal dan tugas terbaru ke Google Calendar
export async function POST() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const userId = session.user.id;
    if (!(await getCalendarStatus(userId))) throw new SourceError('Google Calendar belum dihubungkan.');

    const synced = await syncCalendar(userId);
    return NextResponse.json({ synced, status: await getCalendarStatus(userId) });
  } catch (error) {
    if (error instanceof SourceError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Error syncing calendar:', error);
    return NextResponse.json({ error: 'Gagal menyinkronkan kalender' }, { status: 500 });
  }
}
