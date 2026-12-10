import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { disconnectClassroom } from '@/lib/classroom';

// DELETE - Putuskan Classroom dan cabut izinnya; tugas yang sudah diambil tetap ada
export async function DELETE() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await disconnectClassroom(session.user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error disconnecting Classroom:', error);
    return NextResponse.json({ error: 'Gagal memutuskan Google Classroom' }, { status: 500 });
  }
}
