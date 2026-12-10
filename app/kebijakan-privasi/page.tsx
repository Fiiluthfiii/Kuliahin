import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Kebijakan Privasi - Kuliahin",
  description: "Data yang disimpan Kuliahin, cara data itu dipakai, dan cara menghapusnya",
};

const UPDATED_AT = "11 Desember 2026";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-[#0F172A]">{title}</h2>
      <div className="mt-2 space-y-3">{children}</div>
    </section>
  );
}

const List = ({ items }: { items: ReactNode[] }) => (
  <ul className="list-disc pl-5 space-y-1.5">
    {items.map((item, index) => <li key={index}>{item}</li>)}
  </ul>
);

export default function PrivacyPage() {
  const email = process.env.CONTACT_EMAIL;
  const contact = email ? (
    <a href={`mailto:${email}`} className="font-semibold text-[#4338CA] hover:underline">{email}</a>
  ) : (
    <b>(email pengelola belum diatur)</b>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <main className="max-w-3xl mx-auto px-4 py-10 text-sm leading-relaxed text-[#475569]">
        <a href="/" className="font-semibold text-[#4338CA] hover:underline">← Kuliahin</a>
        <h1 className="mt-6 text-3xl font-extrabold text-[#0F172A]">Kebijakan Privasi</h1>
        <p className="mt-2">Terakhir diperbarui: {UPDATED_AT}</p>
        <p className="mt-4">
          Kuliahin membantu mahasiswa mencatat jadwal kuliah, tugas, dan kehadiran. Halaman ini menjelaskan data
          yang disimpan, untuk apa data itu dipakai, dan cara menghapusnya.
        </p>

        <Section title="1. Data yang disimpan">
          <List items={[
            <><b>Akun:</b> nama, email, dan kata sandi dalam bentuk acak (hash). Bila masuk dengan Google, Kuliahin menerima nama, email, dan foto profil Google.</>,
            <><b>Profil yang Anda isi sendiri:</b> misalnya NIM, kampus, program studi, IPK, nomor WhatsApp, dan bio.</>,
            <><b>Data kuliah:</b> mata kuliah, jadwal, tugas, dan catatan kehadiran.</>,
            <><b>Foto profil dan foto bukti kehadiran</b> yang Anda unggah. Foto disimpan secara privat dan hanya bisa dibuka lewat akun Anda.</>,
            <><b>Link kalender e-learning (Moodle)</b>, bila dihubungkan. Link ini disimpan terenkripsi dan hanya dipakai untuk mengambil tugas Anda.</>,
            <><b>Token izin Google</b>, bila Classroom atau Calendar dihubungkan. Token disimpan terenkripsi.</>,
          ]} />
        </Section>

        <Section title="2. Data dari Google">
          <p>Google Classroom dan Google Calendar bersifat pilihan, dan hanya diakses setelah Anda memberi izin.</p>
          <List items={[
            <><b>Google Classroom (hanya membaca):</b> daftar kelas, judul, deskripsi, dan deadline tugas, serta status pengumpulan Anda. Data ini dipakai untuk menampilkan tugas di Kuliahin. Kuliahin tidak bisa mengubah atau mengumpulkan tugas.</>,
            <><b>Google Calendar:</b> Kuliahin membuat satu kalender bernama &quot;Kuliahin&quot; dan mengisinya dengan jadwal serta deadline tugas Anda. Izin yang diminta hanya berlaku untuk kalender buatan Kuliahin, sehingga kalender pribadi Anda tidak bisa dibaca.</>,
            <><b>Alamat email akun Google</b> yang dihubungkan, untuk menunjukkan akun mana yang dipakai.</>,
          ]} />
          <p>
            Penggunaan dan pemindahan informasi yang diterima Kuliahin dari Google API mematuhi{" "}
            <a href="https://developers.google.com/terms/api-services-user-data-policy" className="font-semibold text-[#4338CA] hover:underline">
              Google API Services User Data Policy
            </a>
            , termasuk ketentuan Limited Use.
          </p>
          <p>
            Data dari Google tidak dijual, tidak dipakai untuk iklan, tidak dipakai untuk melatih model kecerdasan
            buatan, dan tidak dibaca oleh manusia kecuali atas permintaan Anda, untuk keamanan, atau bila diwajibkan hukum.
          </p>
        </Section>

        <Section title="3. Pihak yang membantu menjalankan Kuliahin">
          <p>Data hanya diproses oleh penyedia layanan berikut, sebatas untuk menjalankan aplikasi:</p>
          <List items={[
            <><b>Vercel</b> untuk menjalankan aplikasi</>,
            <><b>Neon</b> untuk database</>,
            <><b>Cloudflare R2</b> untuk menyimpan foto</>,
            <><b>Google</b> untuk login, Classroom, Calendar, dan jenis huruf yang dipakai di halaman</>,
          ]} />
          <p>Kuliahin tidak menjual data Anda dan tidak memasang iklan.</p>
        </Section>

        <Section title="4. Cookie">
          <p>Kuliahin hanya memakai cookie yang diperlukan untuk menjaga Anda tetap masuk dan mengamankan proses login.</p>
        </Section>

        <Section title="5. Penyimpanan dan penghapusan data">
          <List items={[
            <>Data disimpan selama akun Anda masih ada. Tugas, jadwal, dan mata kuliah bisa dihapus kapan saja di aplikasi.</>,
            <>Tombol <b>Putuskan</b> pada Moodle, Classroom, atau Calendar menghapus link atau token yang tersimpan. Tugas yang sudah diambil tetap ada sampai Anda menghapusnya, sedangkan kalender &quot;Kuliahin&quot; di Google ikut dihapus.</>,
            <>Izin Google juga bisa dicabut di{" "}
              <a href="https://myaccount.google.com/connections" className="font-semibold text-[#4338CA] hover:underline">halaman akun Google</a>.</>,
            <>Untuk menghapus akun beserta seluruh datanya, kirim email ke {contact} dari alamat yang terdaftar. Permintaan diproses paling lama 30 hari.</>,
          ]} />
        </Section>

        <Section title="6. Keamanan">
          <p>
            Koneksi memakai HTTPS, kata sandi disimpan sebagai hash, dan link Moodle serta token Google dienkripsi.
            Tidak ada sistem yang sepenuhnya bebas risiko, jadi gunakan kata sandi yang kuat dan berbeda dari layanan lain.
          </p>
        </Section>

        <Section title="7. Perubahan dan kontak">
          <p>Bila kebijakan ini berubah, tanggal di bagian atas halaman ikut diperbarui. Pertanyaan bisa dikirim ke {contact}.</p>
        </Section>
      </main>
    </div>
  );
}
