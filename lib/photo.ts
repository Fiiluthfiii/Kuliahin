// Penyiapan dan pengunggahan foto dari browser
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel menolak kiriman di atas 4,5 MB
const MAX_PHOTO_SIDE = 2000;
const PROFILE_SIDE = 512;

async function drawJpeg(image: ImageBitmap, sx: number, sy: number, sw: number, sh: number, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff'; // latar untuk PNG transparan
  context.fillRect(0, 0, width, height);
  context.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  image.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return blob && new File([blob], 'foto.jpg', { type: 'image/jpeg' });
}

// Perkecil foto besar. Foto yang tidak bisa dibaca browser dikirim apa adanya.
export async function shrinkPhoto(photo: File): Promise<File> {
  if (photo.size <= 1.5 * 1024 * 1024) return photo;
  try {
    const image = await createImageBitmap(photo);
    const { width, height } = image;
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(width, height));
    const small = await drawJpeg(image, 0, 0, width, height, Math.round(width * scale), Math.round(height * scale));
    return small && small.size < photo.size ? small : photo;
  } catch {
    return photo;
  }
}

// Potong bagian tengah menjadi persegi
async function cropProfilePhoto(photo: File): Promise<File> {
  const image = await createImageBitmap(photo).catch(() => null);
  if (!image) throw new Error('Foto tidak bisa dibaca. Pakai format JPG, PNG, atau WebP.');

  const { width, height } = image;
  const side = Math.min(width, height);
  const target = Math.min(side, PROFILE_SIDE);
  const square = await drawJpeg(image, (width - side) / 2, (height - side) / 2, side, side, target, target);
  if (!square) throw new Error('Foto gagal diproses. Coba foto lain.');
  return square;
}

// Mengembalikan key foto di penyimpanan
export async function uploadPhoto(photo: File, type: 'attendance' | 'profile'): Promise<string> {
  if (photo.size > MAX_UPLOAD_BYTES) throw new Error('Foto terlalu besar. Pakai format JPG atau PNG, atau perkecil dulu fotonya.');

  const formData = new FormData();
  formData.append('photo', photo);
  formData.append('type', type);
  const res = await fetch('/api/upload-photo', { method: 'POST', body: formData });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Gagal mengunggah foto');
  return data.key;
}

async function requestProfilePhoto(init: RequestInit): Promise<string | null> {
  const res = await fetch('/api/profile/photo', init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Gagal memperbarui foto profil');
  return data.image;
}

export async function changeProfilePhoto(photo: File) {
  const key = await uploadPhoto(await cropProfilePhoto(photo), 'profile');
  return requestProfilePhoto({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key }),
  });
}

export const removeProfilePhoto = () => requestProfilePhoto({ method: 'DELETE' });
