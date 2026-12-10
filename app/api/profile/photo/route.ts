import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { deleteObject, getSignedPhotoUrl, isR2Configured } from '@/lib/r2';

const PHOTO_PATH = '/api/profile/photo?key=';

async function getUserId() {
  const session = await getServerSession(authOptions);
  return session?.user?.id;
}

// Key dibuat oleh /api/upload-photo; hanya folder milik pengguna sendiri yang diterima
const isOwnPhoto = (key: unknown, userId: string): key is string =>
  typeof key === 'string' && key.startsWith(`profiles/${userId}/`) && /^[\w/.-]+$/.test(key) && !key.includes('..');

// Simpan foto baru (atau null) lalu hapus foto unggahan sebelumnya. Foto dari Google tidak ada di R2.
async function replacePhoto(userId: string, key: string | null) {
  const image = key && PHOTO_PATH + encodeURIComponent(key);
  const previous = await prisma.user.findUnique({ where: { id: userId }, select: { image: true } });
  await prisma.user.update({ where: { id: userId }, data: { image } });

  const oldKey = previous?.image?.startsWith(PHOTO_PATH) ? decodeURIComponent(previous.image.slice(PHOTO_PATH.length)) : null;
  if (oldKey !== key && isOwnPhoto(oldKey, userId) && isR2Configured()) {
    await deleteObject(oldKey).catch((error) => console.error('Error deleting old profile photo:', error));
  }
  return NextResponse.json({ image });
}

// GET - Arahkan ke foto profil lewat link R2 sementara, karena bucket-nya privat
export async function GET(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const key = new URL(request.url).searchParams.get('key');
    if (!isOwnPhoto(key, userId) || !isR2Configured()) {
      return NextResponse.json({ error: 'Foto tidak ditemukan' }, { status: 404 });
    }

    const response = NextResponse.redirect(await getSignedPhotoUrl(key));
    // Lebih pendek dari masa berlaku link (5 menit)
    response.headers.set('Cache-Control', 'private, max-age=240');
    return response;
  } catch (error) {
    console.error('Error loading profile photo:', error);
    return NextResponse.json({ error: 'Gagal memuat foto' }, { status: 500 });
  }
}

// PUT - Pakai foto yang sudah diunggah sebagai foto profil
export async function PUT(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    if (!isOwnPhoto(body?.key, userId)) return NextResponse.json({ error: 'Foto tidak valid' }, { status: 400 });

    return await replacePhoto(userId, body.key);
  } catch (error) {
    console.error('Error saving profile photo:', error);
    return NextResponse.json({ error: 'Gagal menyimpan foto profil' }, { status: 500 });
  }
}

// DELETE - Kembali ke inisial nama
export async function DELETE() {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    return await replacePhoto(userId, null);
  } catch (error) {
    console.error('Error deleting profile photo:', error);
    return NextResponse.json({ error: 'Gagal menghapus foto profil' }, { status: 500 });
  }
}
