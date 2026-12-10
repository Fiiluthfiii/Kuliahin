import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getSignedPhotoUrl, isR2Configured } from '@/lib/r2';

// GET - Arahkan ke foto presensi milik pengguna lewat link R2 yang cepat kedaluwarsa.
// Bucket tetap privat, jadi foto tidak bisa dibuka orang lain.
export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const id = new URL(request.url).searchParams.get('id');
    const attendance = id
      ? await prisma.attendance.findFirst({ where: { id, userId: session.user.id }, select: { photoKey: true } })
      : null;
    if (!attendance?.photoKey || !isR2Configured()) {
      return NextResponse.json({ error: 'Foto tidak ditemukan' }, { status: 404 });
    }

    const response = NextResponse.redirect(await getSignedPhotoUrl(attendance.photoKey));
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) {
    console.error('Error loading attendance photo:', error);
    return NextResponse.json({ error: 'Gagal memuat foto' }, { status: 500 });
  }
}
