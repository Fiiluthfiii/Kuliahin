// Satu mata kuliah di e-learning sering memuat tugas semua kelas, dengan nama kelas di judulnya,
// mis. "Worksheet 9 (RB)" atau "Kuis 2 Kelas A". Penamaan kelas berbeda di tiap kampus, jadi
// polanya diturunkan dari kelas yang diisi pengguna, bukan dari daftar tetap.

const KEYWORD = '(?:KELAS|KLS|CLASS|SECTION)';

// null = kosong, undefined = tidak valid
export function normalizeClassName(value: unknown): string | null | undefined {
  const text = String(value ?? '').trim().toUpperCase().replace(new RegExp(`^${KEYWORD}\\b[\\s:]*`), '');
  if (!text) return null;
  return text.length <= 12 && /^[A-Z0-9]+(?:[-.][A-Z0-9]+)*$/.test(text) ? text : undefined;
}

// Kelas paralel hanya berbeda di huruf atau angka terakhirnya: RB -> RA, 3A -> 3C, IF-45-01 -> IF-45-12
function parallelClassPattern(className: string): string {
  const [ending] = /\d+$|[A-Z]$/.exec(className)!;
  const prefix = className.slice(0, -ending.length).replace(/\./g, '\\.');
  return prefix + (/\d/.test(ending) ? `\\d{1,${Math.max(2, ending.length)}}` : '[A-Z]');
}

// Judul yang tidak jelas menyebut kelas lain selalu dianggap milik pengguna,
// karena tugas yang salah tersembunyi lebih merugikan daripada tugas berlebih
export function isOtherClass(title: string, className: string | null | undefined): boolean {
  if (!className) return false;
  const pattern = new RegExp(`^${parallelClassPattern(className)}$`);
  const text = title.toUpperCase();
  const groups = [...text.matchAll(new RegExp(`\\b${KEYWORD}\\b[\\s:]*([A-Z0-9.-]+(?:\\s*(?:,|/|&|\\+|\\bDAN\\b|\\bAND\\b)\\s*[A-Z0-9.-]+)*)`, 'g'))];
  // Angka saja di dalam kurung, mis. "Laporan (2)", lebih mungkin nomor tugas daripada kelas
  if (!/^\d+$/.test(className)) groups.push(...text.matchAll(/[([]([^)\]]+)[)\]]/g));

  const mentioned: string[] = [];
  for (const [, group] of groups) {
    const codes = group.replace(new RegExp(`\\b(?:${KEYWORD}|DAN|AND)\\b`, 'g'), ' ').split(/[\s,/&+:]+/).filter(Boolean);
    if (codes.every((code) => pattern.test(code))) mentioned.push(...codes);
  }

  const sameClass = (code: string) => code.replace(/(^|\D)0+(?=\d)/g, '$1') === className.replace(/(^|\D)0+(?=\d)/g, '$1');
  return mentioned.length > 0 && !mentioned.some(sameClass);
}
