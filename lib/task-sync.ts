// Bagian browser dari sinkronisasi tugas, dipakai halaman Tugas dan Dashboard
import { useEffect, useRef } from 'react';
import type { SourceStatus } from '@/lib/task-import';
import type { TaskData } from '@/lib/tasks';

const AUTO_SYNC_MS = 30 * 60 * 1000;
const CHECK_EVERY_MS = 60 * 1000;

export interface SyncResult {
  status: SourceStatus | null;
  tasks: TaskData[];
  added: number;
  updated: number;
  warning?: string;
}

export async function requestSource(path: string, init: RequestInit) {
  const res = await fetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan. Coba lagi.');
  return data;
}

export const syncSource = (path: string): Promise<SyncResult> => requestSource(`${path}/sync`, { method: 'POST' });

export const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Terjadi kesalahan. Coba lagi.');

// null bila tidak ada tugas yang berubah
export function describeChanges({ added, updated }: SyncResult): string | null {
  const changes = [added && `${added} tugas baru ditambahkan`, updated && `${updated} tugas diperbarui`].filter(Boolean);
  return changes.length ? `${changes.join(', ')}.` : null;
}

export const formatLastSynced = (date: string | null) =>
  date
    ? new Date(date).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB'
    : 'belum pernah';

// Kegagalan dari layar izin Google dikirim lewat alamat halaman (?<key>_error=), lihat lib/google-oauth.ts
export function useConsentError(key: string, label: string, show: (message: string) => void) {
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get(`${key}_error`);
    if (!code) return;

    const messages: Record<string, string> = {
      denied: `Izin ${label} dibatalkan.`,
      expired: 'Proses menghubungkan sudah kedaluwarsa. Coba lagi.',
      permission: `Izin belum lengkap. Hubungkan lagi dan centang semua izin ${label}.`,
    };
    show(messages[code] ?? `${label} gagal dihubungkan. Coba lagi.`);
    url.searchParams.delete(`${key}_error`);
    window.history.replaceState(null, '', url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

// Jalankan `sync` saat halaman dibuka, dibiarkan terbuka, atau dilihat lagi, bila data terakhir
// sudah lebih dari 30 menit. Tab yang tidak terlihat tidak ikut membebani server e-learning.
export function useAutoSync(status: SourceStatus | null, sync: () => void) {
  const latest = useRef({ status, sync });
  latest.current = { status, sync };
  const lastAttempt = useRef(0);

  useEffect(() => {
    const check = () => {
      const { status, sync } = latest.current;
      if (!status || document.visibilityState === 'hidden') return;
      // Percobaan yang gagal juga menunggu 30 menit, supaya tidak diulang terus-menerus
      const last = Math.max(lastAttempt.current, status.lastSyncedAt ? Date.parse(status.lastSyncedAt) : 0);
      if (Date.now() - last < AUTO_SYNC_MS) return;
      lastAttempt.current = Date.now();
      sync();
    };

    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
}
