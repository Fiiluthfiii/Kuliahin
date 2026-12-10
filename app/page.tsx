import Image from "next/image";
import LandingNav from "./LandingNav";
import styles from "./landing.module.css";

// Seluruh isi kartu hari, tugas, dan absen di halaman ini adalah contoh tampilan
const WEEK: { day: string; classes: { time: string; name: string; room: string; state?: string }[]; deadline?: string; today?: boolean }[] = [
  {
    day: "Senin",
    classes: [
      { time: "07.30", name: "Basis Data", room: "GK1 204" },
      { time: "13.00", name: "Statistika", room: "GK2 310" },
    ],
  },
  { day: "Selasa", classes: [{ time: "09.15", name: "Jaringan Komputer", room: "Lab 3" }], deadline: "Laporan 3, 23.59" },
  {
    day: "Rabu",
    today: true,
    classes: [
      { time: "07.30", name: "Metodologi Penelitian", room: "GK1 118", state: "Hadir" },
      { time: "10.00", name: "Rekayasa Perangkat Lunak", room: "GK2 302", state: "Berlangsung" },
    ],
    deadline: "Esai Metodologi, 17.00",
  },
  { day: "Kamis", classes: [{ time: "13.00", name: "Praktikum Basis Data", room: "Lab 1" }] },
  {
    day: "Jumat",
    classes: [
      { time: "09.15", name: "Sistem Informasi", room: "Online" },
      { time: "13.00", name: "Etika Profesi", room: "GK2 222" },
    ],
    deadline: "Kuis, 10.00",
  },
];

const IMPORTED = [
  { title: "Laporan Praktikum 3", source: "Moodle", due: "Besok, 23.59" },
  { title: "Esai Metodologi", source: "Classroom", due: "Rabu, 17.00" },
  { title: "Tugas Kelas RB", source: "Moodle", due: "Kelas lain, disembunyikan", hidden: true },
  { title: "Kuis Sistem Informasi", source: "Classroom", due: "Jumat, 10.00" },
];

// h = hadir, a = tidak hadir, selain itu belum berlangsung
const ATTENDANCE = [
  { name: "Basis Data", sessions: "hhhhhhahhh", quota: 3 },
  { name: "Jaringan Komputer", sessions: "hhhahhahha", quota: 3 },
  { name: "Statistika", sessions: "hhhhhhhhh", quota: 3 },
];
const TOTAL_SESSIONS = 14;

const STEPS = [
  { title: "Isi mata kuliah", text: "Masukkan nama, kelas, hari, dan jam. Cukup sekali di awal semester." },
  { title: "Hubungkan sumber tugas", text: "Tempel link kalender Moodle, atau beri izin Google Classroom." },
  { title: "Kirim ke kalender HP", text: "Hubungkan Google Calendar supaya pengingat muncul di ponsel." },
];

const QUESTIONS = [
  { q: "Apakah bisa dipakai di kampus saya?", a: "Bisa, selama Anda mengisi mata kuliah sendiri. Pengambilan tugas otomatis tersedia untuk kampus yang memakai Moodle dengan fitur ekspor kalender, dan untuk kelas di Google Classroom." },
  { q: "Apakah Kuliahin bisa mengumpulkan atau mengubah tugas saya?", a: "Tidak. Dari Moodle dan Classroom, Kuliahin hanya membaca judul, deskripsi, deadline, dan status pengumpulan." },
  { q: "Apakah kalender pribadi saya ikut terbaca?", a: "Tidak. Izin yang diminta hanya untuk kalender bernama “Kuliahin” yang dibuat aplikasi ini. Acara pribadi Anda tidak bisa diakses." },
  { q: "Siapa yang bisa melihat foto bukti kehadiran?", a: "Hanya Anda. Foto disimpan di penyimpanan privat dan dibuka lewat akun Anda." },
  { q: "Apakah perlu akun Google?", a: "Tidak wajib. Anda bisa mendaftar dengan email dan kata sandi. Akun Google hanya diperlukan untuk Classroom dan Google Calendar." },
];

const FOOTER_LINKS = [
  {
    title: "Fitur",
    links: [
      { href: "#tugas", label: "Tugas otomatis" },
      { href: "#absen", label: "Jatah absen" },
      { href: "#kalender", label: "Google Calendar" },
    ],
  },
  {
    title: "Akun",
    links: [
      { href: "/login", label: "Masuk" },
      { href: "/register", label: "Daftar gratis" },
    ],
  },
  {
    title: "Bantuan",
    links: [
      { href: "#tanya", label: "Tanya jawab" },
      { href: "/kebijakan-privasi", label: "Kebijakan Privasi" },
      ...(process.env.CONTACT_EMAIL ? [{ href: `mailto:${process.env.CONTACT_EMAIL}`, label: "Hubungi kami" }] : []),
    ],
  },
];

export default function Home() {
  return (
    <div className={styles.page}>
      <LandingNav />

      <main>
        <section className={styles.hero}>
          <h1>Semua urusan kuliah, <span>di satu tempat</span></h1>
          <p>
            Jadwal, tugas dari Moodle dan Google Classroom, serta sisa jatah absen.
            Pengingatnya langsung masuk ke ponsel.
          </p>
          <div className={styles.actions}>
            <a href="/register" className={styles.buttonLarge}>Mulai gratis</a>
            <a href="#tugas" className={styles.buttonPlain}>Lihat cara kerjanya</a>
          </div>
          <WeekFan />
        </section>

        <section id="tugas" className={styles.split}>
          <div className={styles.copy}>
            <h2>Tugas masuk sendiri, lengkap dengan deadlinenya</h2>
            <p>
              Hubungkan e-learning kampus dan Google Classroom satu kali. Tugas baru diperiksa otomatis
              setiap 30 menit selama Kuliahin terbuka.
            </p>
            <ul className={styles.facts}>
              <li>Tugas kelas lain disembunyikan, sesuai kelas yang Anda isi.</li>
              <li>Tugas yang sudah dikumpulkan di Classroom ditandai selesai.</li>
              <li>Tugas di luar e-learning bisa ditambahkan sendiri.</li>
            </ul>
          </div>
          <div className={styles.inbox}>
            <div className={styles.sources}>
              <span>Moodle</span>
              <span>Google Classroom</span>
            </div>
            <ul>
              {IMPORTED.map((task) => (
                <li key={task.title} className={task.hidden ? styles.hiddenTask : undefined}>
                  <i aria-hidden="true" />
                  <strong>{task.title}</strong>
                  <span>{task.due}</span>
                  <em>{task.source}</em>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="absen" className={styles.attendance}>
          <div className={styles.attendanceHead}>
            <h2>Tahu persis sisa jatah absen di setiap mata kuliah</h2>
            <p>Catat hadir, izin, sakit, atau alpa di tiap pertemuan. Foto papan tulis atau surat izin bisa disimpan sebagai bukti.</p>
          </div>
          <div className={styles.rows}>
            {ATTENDANCE.map(({ name, sessions, quota }) => {
              const left = quota - [...sessions].filter((session) => session === "a").length;
              return (
                <div key={name} className={styles.row}>
                  <strong>{name}</strong>
                  <div className={styles.sessions} role="img" aria-label={`${sessions.length} dari ${TOTAL_SESSIONS} pertemuan sudah dicatat`}>
                    {Array.from({ length: TOTAL_SESSIONS }, (_, index) => (
                      <i key={index} className={sessions[index] === "h" ? styles.present : sessions[index] === "a" ? styles.absent : undefined} />
                    ))}
                  </div>
                  <span className={left === 0 ? styles.empty : undefined}>{left === 0 ? "Jatah habis" : `Sisa ${left} kali`}</span>
                </div>
              );
            })}
          </div>
          <p className={styles.legend}>
            <span><i className={styles.present} />Hadir</span>
            <span><i className={styles.absent} />Tidak hadir</span>
            <span><i />Belum berlangsung</span>
          </p>
        </section>

        <section id="kalender" className={`${styles.split} ${styles.calendar}`}>
          <div className={styles.phone} role="img" aria-label="Contoh pengingat di ponsel: kelas Basis Data 15 menit lagi dan deadline Laporan Praktikum besok">
            <div className={styles.lock}>
              <b>07.15</b>
              <span>Senin, 14 September</span>
            </div>
            <div className={styles.alert}><strong>Basis Data</strong><span>15 menit lagi, GK1 204</span></div>
            <div className={styles.alert}><strong>Tugas: Laporan Praktikum 3</strong><span>Besok, 23.59</span></div>
          </div>
          <div className={styles.copy}>
            <h2>Pengingat muncul di ponsel lewat Google Calendar</h2>
            <p>
              Kuliahin membuat kalender terpisah berisi jadwal kuliah dan deadline tugas. Saat jadwal atau tugas
              berubah, kalendernya ikut diperbarui.
            </p>
            <dl className={styles.times}>
              <div><dt>15 menit</dt><dd>sebelum kelas dimulai</dd></div>
              <div><dt>1 hari</dt><dd>sebelum deadline tugas</dd></div>
              <div><dt>2 jam</dt><dd>sebelum deadline tugas</dd></div>
            </dl>
          </div>
        </section>

        <section className={styles.start}>
          <h2>Siap dipakai dalam tiga langkah</h2>
          <ol>
            {STEPS.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="tanya" className={styles.questions}>
          <h2>Tanya jawab</h2>
          <div>
            {QUESTIONS.map(({ q, a }) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.closing}>
          <h2>Mulai dari jadwal minggu ini</h2>
          <a href="/register" className={styles.buttonSun}>Buat akun gratis</a>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerTop}>
          <div className={styles.footerAbout}>
            <a href="/" className={styles.brand}>
              <span><Image src="/images/logos/LOGO-KULIAHIN.png" alt="" width={25} height={28} /></span>
              Kuliahin
            </a>
            <p>Jadwal, tugas, dan absen kuliah untuk mahasiswa Indonesia.</p>
          </div>
          {FOOTER_LINKS.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2>{title}</h2>
              {links.map(({ href, label }) => <a key={label} href={href}>{label}</a>)}
            </nav>
          ))}
        </div>
        <div className={styles.footerBottom}>
          <span>© {new Date().getFullYear()} Kuliahin</span>
          <a href="#">Kembali ke atas ↑</a>
        </div>
        <div aria-hidden="true" className={styles.wordmark}>Kuliahin</div>
      </footer>
    </div>
  );
}

function WeekFan() {
  return (
    <ul className={styles.fan} aria-label="Contoh jadwal satu minggu">
      {WEEK.map(({ day, classes, deadline, today }) => (
        <li key={day} className={today ? styles.todayCard : undefined}>
          <article>
            <h2>{day}{today && <span>Hari ini</span>}</h2>
            {classes.map(({ time, name, room, state }) => (
              <div key={name} className={styles.class}>
                <time>{time}</time>
                <strong>{name}</strong>
                <small>{room}{state && <b>{state}</b>}</small>
              </div>
            ))}
            <p>{deadline ? <><span>Deadline</span>{deadline}</> : "Tidak ada deadline"}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}
