import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isR2Configured, r2Client } from '@/lib/r2';
import { PutObjectCommand } from '@aws-sdk/client-s3';

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isR2Configured()) {
      return NextResponse.json(
        { error: 'Penyimpanan foto (Cloudflare R2) belum dikonfigurasi. Isi variabel R2_* di file .env terlebih dahulu.' },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('photo') as File;
    const type = formData.get('type') as string; // 'attendance' or 'profile'

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ error: 'File harus berupa gambar' }, { status: 400 });
    }

    // Validate file size (foto profil 5MB, bukti presensi 10MB)
    const maxSizeMB = type === 'profile' ? 5 : 10;
    if (file.size > maxSizeMB * 1024 * 1024) {
      return NextResponse.json({ error: `Ukuran file maksimal ${maxSizeMB}MB` }, { status: 400 });
    }

    // Generate unique key
    const timestamp = Date.now();
    const userId = session.user.id;
    const fileExt = /\.([a-z0-9]{1,5})$/i.exec(file.name)?.[1].toLowerCase() || 'jpg';
    const key = type === 'profile' 
      ? `profiles/${userId}/${timestamp}.${fileExt}`
      : `attendance/${userId}/${timestamp}.${fileExt}`;

    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Upload to R2
    const command = new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: file.type,
    });

    try {
      await r2Client.send(command);
    } catch (error) {
      console.error('❌ R2 upload failed:', error);
      return NextResponse.json(
        { error: 'Foto gagal dikirim ke penyimpanan. Periksa pengaturan R2 atau coba lagi nanti.' },
        { status: 502 }
      );
    }


    return NextResponse.json({
      success: true,
      key
    });
  } catch (error) {
    console.error('❌ Error uploading photo:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan saat mengunggah foto' }, { status: 500 });
  }
}
