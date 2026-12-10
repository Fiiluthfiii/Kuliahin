import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { disconnectCalendar } from '@/lib/calendar';

// DELETE - Putuskan Google Calendar dan hapus kalender "Kuliahin" di sana
export async function DELETE() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await disconnectCalendar(session.user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error disconnecting calendar:', error);
    return NextResponse.json({ error: 'Gagal memutuskan Google Calendar' }, { status: 500 });
  }
}
