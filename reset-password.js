// Reset password akun. Pemakaian: node reset-password.js email@contoh.com
const readline = require('readline');
const { Writable } = require('stream');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error('Pemakaian: node reset-password.js email@contoh.com');

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error(`Akun ${email} tidak ditemukan`);

  // Output readline dibuang supaya password tidak tampil di layar
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = readline.createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY });
  rl.on('SIGINT', () => {
    console.log('\nDibatalkan');
    process.exit(1);
  });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (label) => {
    process.stdout.write(label);
    const { value } = await lines.next();
    process.stdout.write('\n');
    return value ?? '';
  };

  console.log(`Reset password untuk ${email} (ketikan tidak akan terlihat)`);
  const password = await ask('Password baru (minimal 8 karakter): ');
  if (password.length < 8) throw new Error('Password minimal 8 karakter');
  const confirmation = await ask('Ulangi password baru: ');
  rl.close();
  if (password !== confirmation) throw new Error('Password tidak sama, tidak ada yang diubah');

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(password, 12) },
  });
  console.log('✅ Password berhasil diganti. Silakan login di http://localhost:3000/login');
}

main()
  .catch((error) => {
    console.error('❌', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.stdin.destroy();
  });
