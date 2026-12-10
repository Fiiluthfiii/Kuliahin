import https from 'node:https';
import { lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { SourceError } from '@/lib/task-import';

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 2 * 1024 * 1024;

// Link berasal dari pengguna, jadi server tidak boleh bisa diarahkan ke jaringan internal
const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4');
}

// Untuk IPv6 hanya alamat global (2000::/3) yang diterima, kecuali 6to4 dan Teredo yang membungkus IPv4
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const tunnelV6 = new BlockList();
tunnelV6.addSubnet('2002::', 16, 'ipv6');
tunnelV6.addSubnet('2001::', 32, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return !blocked.check(address, 'ipv4');
  return version === 6 && globalV6.check(address, 'ipv6') && !tunnelV6.check(address, 'ipv6');
}

export function fetchCalendar(url: URL): Promise<string> {
  return new Promise((resolve, reject) => {
    const fail = (message: string) => reject(new SourceError(message));

    if (isIP(url.hostname.replace(/^\[|\]$/g, ''))) {
      return fail('Gunakan alamat situs e-learning, bukan alamat IP.');
    }

    const request = https.get(
      url,
      {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: 'text/calendar', 'User-Agent': 'Mozilla/5.0 (compatible; calendar-sync)' },
        // Alamat diperiksa saat koneksi dibuat, sehingga DNS tidak bisa berganti di antaranya
        lookup: (hostname, options, callback) => {
          lookup(hostname, { ...options, all: true }, (error, addresses) => {
            if (error) return callback(error, '', 0);
            if (addresses.length === 0 || !addresses.every(({ address }) => isPublicAddress(address))) {
              return callback(new SourceError('Alamat e-learning tidak dapat diakses dari internet.'), '', 0);
            }
            if (options.all) return (callback as any)(null, addresses);
            callback(null, addresses[0].address, addresses[0].family);
          });
        },
      },
      (response) => {
        // Pengalihan tidak diikuti; Moodle mengirim kalender langsung
        if (response.statusCode !== 200) {
          response.resume();
          return fail(`E-learning menolak permintaan (kode ${response.statusCode}). Coba buat link baru.`);
        }

        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            fail('Data kalender terlalu besar.');
            request.destroy();
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        response.on('error', () => fail('Koneksi ke e-learning terputus. Coba lagi.'));
      }
    );

    request.on('error', (error) => {
      if (error instanceof SourceError) return reject(error);
      fail('E-learning tidak dapat dihubungi. Periksa link atau coba lagi nanti.');
    });
  });
}
