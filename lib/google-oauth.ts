// OAuth Google untuk layanan yang dihubungkan terpisah dari login (Classroom dan Calendar)
import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { SourceError } from '@/lib/task-import';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

export interface GoogleService {
  key: 'classroom' | 'calendar'; // dipakai di alamat API, cookie, dan ?<key>_error=
  label: string;
  page: string; // halaman tujuan setelah menghubungkan
  // Semua izin wajib diberikan. Nama setelah yang pertama adalah nama lain dari izin yang sama,
  // karena Google bisa mengembalikan nama yang berbeda dari yang diminta.
  scopes: string[][];
}

export const reconnectMessage = (service: GoogleService) =>
  `Izin ${service.label} sudah berakhir. Klik "Hubungkan ulang" untuk memberi izin lagi.`;

const appUrl = (path: string) => new URL(path, process.env.NEXTAUTH_URL || 'http://localhost:3000').toString();
const redirectUri = (service: GoogleService) => appUrl(`/api/${service.key}/callback`);

export async function googleFetch(url: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: any }> {
  try {
    const res = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
  } catch {
    throw new SourceError('Google tidak dapat dihubungi. Coba lagi nanti.');
  }
}

const requestToken = (params: Record<string, string>) =>
  googleFetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      ...params,
    }),
  });

export interface GoogleGrant {
  refreshToken: string;
  email: string;
}

async function exchangeCode(service: GoogleService, code: string): Promise<GoogleGrant> {
  const { ok, data } = await requestToken({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(service) });
  if (!ok || !data.refresh_token) {
    console.error('Google token exchange failed:', data.error);
    throw new Error('Google token exchange failed');
  }

  // Di layar izin, pengguna bisa menghapus centang sebagian izin
  const granted = String(data.scope ?? '').split(' ');
  if (!service.scopes.every((names) => names.some((name) => granted.includes(name)))) {
    throw new SourceError(`Izin ${service.label} belum lengkap`);
  }

  // id_token diterima langsung dari Google lewat HTTPS, jadi cukup dibaca isinya
  const payload = JSON.parse(Buffer.from(String(data.id_token).split('.')[1] ?? '', 'base64url').toString('utf8') || '{}');
  return { refreshToken: data.refresh_token, email: payload.email || 'Akun Google' };
}

export async function getAccessToken(service: GoogleService, refreshToken: string): Promise<string> {
  const { ok, data } = await requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });
  if (ok && data.access_token) return data.access_token;

  console.error('Google token refresh failed:', data.error);
  throw new SourceError(
    data.error === 'invalid_grant' ? reconnectMessage(service) : 'Google menolak permintaan. Coba lagi nanti.'
  );
}

// Panggil setelah koneksinya dihapus dari database. Mencabut satu token ikut mematikan semua izin
// Kuliahin di akun Google itu, jadi jangan dicabut bila layanan lain masih memakainya.
export async function revokeIfUnused(email: string, refreshToken: string): Promise<void> {
  try {
    const [classroom, calendar] = await Promise.all([
      prisma.classroomConnection.count({ where: { email } }),
      prisma.calendarConnection.count({ where: { email } }),
    ]);
    if (classroom + calendar > 0) return;
    await googleFetch(REVOKE_URL, { method: 'POST', body: new URLSearchParams({ token: refreshToken }) });
  } catch (error) {
    // Token sudah terhapus di Kuliahin, jadi pemutusan tetap berhasil
    console.error('Error revoking Google token:', error);
  }
}

const cookieOptions = (service: GoogleService, maxAge: number) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: appUrl('/').startsWith('https:'),
  path: `/api/${service.key}`,
  maxAge,
});

// Kirim pengguna ke layar izin Google
export async function startConsent(service: GoogleService) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.redirect(appUrl('/login'));

  // Dicocokkan lagi di callback, supaya orang lain tidak bisa menyisipkan akun Google-nya
  const state = randomBytes(32).toString('base64url');
  const response = NextResponse.redirect(
    `${AUTH_URL}?${new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      redirect_uri: redirectUri(service),
      response_type: 'code',
      scope: ['openid', 'email', ...service.scopes.map(([name]) => name)].join(' '),
      state,
      // Keduanya diperlukan supaya Google selalu memberi refresh token
      access_type: 'offline',
      prompt: 'consent select_account',
    })}`
  );
  response.cookies.set(`${service.key}_state`, `${session.user.id}.${state}`, cookieOptions(service, 600));
  return response;
}

// Google mengembalikan pengguna ke sini. Sinkronisasi pertama berjalan setelah halamannya terbuka.
export async function finishConsent(
  request: NextRequest,
  service: GoogleService,
  save: (userId: string, grant: GoogleGrant) => Promise<void>
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.redirect(appUrl('/login'));

  const back = (error?: string) => {
    const url = new URL(appUrl(service.page));
    if (error) url.searchParams.set(`${service.key}_error`, error);
    const response = NextResponse.redirect(url);
    response.cookies.set(`${service.key}_state`, '', cookieOptions(service, 0));
    return response;
  };

  const params = request.nextUrl.searchParams;
  const state = params.get('state');
  if (!state || request.cookies.get(`${service.key}_state`)?.value !== `${session.user.id}.${state}`) {
    return back('expired');
  }

  const code = params.get('code');
  if (!code) return back('denied');

  try {
    await save(session.user.id, await exchangeCode(service, code));
    return back();
  } catch (error) {
    console.error(`Error connecting ${service.label}:`, error);
    return back(error instanceof SourceError ? 'permission' : 'failed');
  }
}
