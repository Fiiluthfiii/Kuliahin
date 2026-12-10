"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import LogoutButton from "@/app/components/LogoutButton";
import { useRouter } from "next/navigation";

type IconName = "dashboard" | "calendar_today" | "check_box" | "photo_camera" | "menu_book" | "settings" | "logout" | "search" | "search_off" | "notifications" | "download" | "add" | "expand_more" | "grid_view" | "more_vert" | "access_time" | "location_on" | "school" | "assignment" | "check_circle" | "qr_code_scanner" | "folder_open" | "calendar_month" | "event_available" | "person" | "filter_alt" | "tune" | "close" | "save" | "delete";

function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return <span aria-hidden="true" className={`material-icons ${className}`}>{name}</span>;
}

interface UserData {
  name: string;
  nickname: string | null;
  email: string;
  image: string | null;
  major: string;
}

interface CourseData {
  id: string;
  code: string;
  className: string | null;
  credits: string;
  title: string;
  lecturer: string;
  day: string;
  time: string;
  duration: string;
  room: string;
  attendance: string;
  percent: number;
  task: string;
  taskTone: string;
  taskExtra: string;
  color: string;
  schedules: Array<{
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    room: string;
  }>;
}

interface WeeklyDayData {
  day: string;
  count: string;
  cards: Array<{
    name: string;
    time: string;
    tone: string;
  }>;
}

interface Stats {
  totalSKS: number;
  totalCourses: number;
  totalHoursPerWeek: string;
  targetIPS: string;
}

interface CoursesClientProps {
  userData: UserData;
  courses: CourseData[];
  weeklyData: WeeklyDayData[];
  stats: Stats;
  formattedDate: string;
  semester: string;
  userInitials: string;
  displayName: string;
}

const navItems: { label: string; icon: IconName; href: string }[] = [
  { label: "Dashboard", icon: "dashboard", href: "/dashboard" },
  { label: "Jadwal Kuliah", icon: "calendar_today", href: "/schedule" },
  { label: "Tugas Kuliah", icon: "check_box", href: "/tasks" },
  { label: "Absensi & Bukti Foto", icon: "photo_camera", href: "/attendance" },
  { label: "Mata Kuliah", icon: "menu_book", href: "/courses" },
  { label: "Profil & Pengaturan", icon: "settings", href: "/settings" },
];

export default function CoursesClient({
  userData,
  courses,
  weeklyData,
  stats,
  formattedDate,
  semester,
  userInitials,
  displayName
}: CoursesClientProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [day, setDay] = useState("Semua");
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Form state
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [courseClass, setCourseClass] = useState("");
  const [courseSks, setCourseSks] = useState("3");
  const [courseLecturer, setCourseLecturer] = useState("");
  const [courseColor, setCourseColor] = useState("blue");
  const [totalSessions, setTotalSessions] = useState("14"); // Default 14 pertemuan
  const [maxAbsences, setMaxAbsences] = useState("3"); // Default 3 kali absen
  const [scheduleDay, setScheduleDay] = useState("Senin");
  const [scheduleRoom, setScheduleRoom] = useState("");
  const [scheduleStartTime, setScheduleStartTime] = useState("08:00");
  const [scheduleEndTime, setScheduleEndTime] = useState("10:30");
  const [courseNotes, setCourseNotes] = useState("");
  const [deletingCourseId, setDeletingCourseId] = useState<string | null>(null);

  const handleDeleteCourse = async (courseId: string, courseName: string) => {
    const confirmed = confirm(`Apakah Anda yakin ingin menghapus mata kuliah "${courseName}"?\n\nSemua jadwal dan data terkait akan dihapus.`);
    
    if (!confirmed) return;

    setDeletingCourseId(courseId);

    try {
      const response = await fetch(`/api/courses?id=${courseId}`, {
        method: 'DELETE',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to delete course');
      }

      // Success!
      alert('Mata kuliah berhasil dihapus!');
      router.refresh();
    } catch (error: any) {
      console.error('Error deleting course:', error);
      alert('Gagal menghapus mata kuliah: ' + (error.message || 'Silakan coba lagi.'));
    } finally {
      setDeletingCourseId(null);
    }
  };

  const handleSetClass = async (courseId: string, courseName: string, current: string | null) => {
    const className = prompt(
      `Kelas Anda di "${courseName}" (misalnya A, 3B, atau IF-45-01).\n\nTugas yang judulnya menyebut kelas lain akan disembunyikan. Kosongkan untuk menampilkan semuanya.`,
      current ?? ""
    );
    if (className === null) return;

    try {
      const response = await fetch('/api/courses', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: courseId, className }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      router.refresh();
    } catch (error: any) {
      alert('Gagal menyimpan kelas: ' + (error.message || 'Silakan coba lagi.'));
    }
  };

  const handleAddCourse = async () => {
    if (!courseName.trim()) {
      alert("Nama mata kuliah harus diisi!");
      return;
    }

    // Validasi input numbers
    if (!totalSessions || parseInt(totalSessions) < 1) {
      alert("Total sesi pertemuan harus diisi (minimal 1)!");
      return;
    }

    if (maxAbsences === '' || parseInt(maxAbsences) < 0) {
      alert("Jatah absen maksimal harus diisi (minimal 0)!");
      return;
    }

    if (!scheduleStartTime || !scheduleEndTime || scheduleEndTime <= scheduleStartTime) {
      alert("Jam selesai harus setelah jam mulai!");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        name: courseName,
        code: courseCode || null,
        className: courseClass,
        sks: parseInt(courseSks),
        lecturer: courseLecturer || null,
        color: courseColor,
        semester: semester,
        totalSessions: parseInt(totalSessions),
        maxAbsences: parseInt(maxAbsences),
        schedules: [{
          dayOfWeek: scheduleDay,
          startTime: scheduleStartTime,
          endTime: scheduleEndTime,
          room: scheduleRoom || null
        }]
      };


      const response = await fetch('/api/courses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to add course');
      }

      // Success! Reset form
      setCourseName("");
      setCourseCode("");
      setCourseClass("");
      setCourseSks("3");
      setCourseLecturer("");
      setCourseColor("blue");
      setTotalSessions("14");
      setMaxAbsences("3");
      setScheduleDay("Senin");
      setScheduleRoom("");
      setScheduleStartTime("08:00");
      setScheduleEndTime("10:30");
      setCourseNotes("");
      setShowModal(false);

      // Show success message
      alert('Mata kuliah berhasil ditambahkan!');

      // Refresh page to show new course
      router.refresh();
    } catch (error: any) {
      console.error('Error adding course:', error);
      alert('Gagal menambahkan mata kuliah: ' + (error.message || 'Silakan coba lagi.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleCourses = useMemo(() => 
    courses.filter((course) =>
      `${course.title} ${course.code} ${course.lecturer}`.toLowerCase().includes(query.toLowerCase()) &&
      (day === "Semua" || course.schedules.some((schedule) => schedule.dayOfWeek === day))
    ),
    [courses, query, day]
  );

  return (
    <div className="dashboard-shell courses-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Image
              src="/images/logos/LOGO-KULIAHIN.png"
              alt="Kuliahin Logo"
              width={28}
              height={28}
              style={{ objectFit: 'contain' }}
            />
          </div>
          <div>
            <div className="brand-name">Kuliahin</div>
            <div className="brand-subtitle">Student Companion</div>
          </div>
        </div>
        <nav className="sidebar-nav" aria-label="Navigasi utama">
          {navItems.map((item) => (
            <a
              className={`nav-item ${item.label === "Mata Kuliah" ? "active" : ""}`}
              href={item.href}
              key={item.label}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="semester-box">
            <div>{semester}</div>
            <strong>{stats.totalSKS} SKS Aktif</strong>
          </div>
          <LogoutButton />
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="topbar">
          <div className="search-box">
            <Icon name="search" />
            <input
              type="search"
              placeholder="Cari mata kuliah, tugas, atau jadwal..."
              aria-label="Cari"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="topbar-actions">
            <div className="date-label">{formattedDate}</div>
            <button className="notification-button" aria-label="Notifikasi" type="button">
              <Icon name="notifications" />
              <span className="notification-dot" />
            </button>
            <div className="profile-chip">
              {userData.image ? (
                <img src={userData.image} alt={userData.name} className="avatar-img" />
              ) : (
                <div className="avatar">{userInitials}</div>
              )}
              <div>
                <div className="profile-name">{displayName}</div>
                <div className="profile-course">{userData.major}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="courses-content">
          <section className="courses-header">
            <div>
              <div className="course-breadcrumb">
                AKADEMIK <b>/</b> <strong>MATA KULIAH</strong>
              </div>
              <h1>
                Mata Kuliah <span>{semester}</span>
              </h1>
              <div className="course-summary">
                <b>{stats.totalCourses} Mata Kuliah</b>
                <i />
                <strong>{stats.totalSKS} SKS Aktif</strong>
                <i />
                <em>↗ Target IPK: {stats.targetIPS}</em>
              </div>
            </div>
            <div className="course-header-actions">
              <button type="button">
                <Icon name="download" />
                Ekspor KRS
              </button>
              <button className="add-course-button" onClick={() => setShowModal(true)} type="button">
                <Icon name="add" />
                Tambah Mata Kuliah
              </button>
            </div>
          </section>

          <section className="course-filters">
            <label>
              <Icon name="search" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari mata kuliah, kode MK, atau nama dosen..."
              />
            </label>
            <div className="day-tabs">
              {["Semua", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((item) => {
                const dayMap: Record<string, string> = {
                  Sen: "Senin",
                  Sel: "Selasa",
                  Rab: "Rabu",
                  Kam: "Kamis",
                  Jum: "Jumat",
                  Sab: "Sabtu",
                  Min: "Minggu"
                };
                const isActive = (day === "Semua" && item === "Semua") || day === dayMap[item];
                
                return (
                  <button
                    className={isActive ? "active" : ""}
                    onClick={() => setDay(item === "Semua" ? "Semua" : dayMap[item])}
                    type="button"
                    key={item}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
            <button className="course-select" type="button">
              Semua SKS <Icon name="expand_more" />
            </button>
            <button className="grid-button" type="button">
              <Icon name="grid_view" />
            </button>
          </section>

          {visibleCourses.length > 0 ? (
            <section className="courses-grid">
              {visibleCourses.map((course) => (
                <CourseCard 
                  key={course.id} 
                  {...course} 
                  onDelete={handleDeleteCourse}
                  onSetClass={handleSetClass}
                  isDeleting={deletingCourseId === course.id}
                />
              ))}
            </section>
          ) : (
            <EmptyCourses
              onReset={() => {
                setQuery("");
                setDay("Semua");
              }}
            />
          )}

          <WeeklySpread weeklyData={weeklyData} totalHours={stats.totalHoursPerWeek} />
        </main>
      </div>

      {showModal && (
        <div className="course-modal-backdrop" onClick={() => !isSubmitting && setShowModal(false)}>
          <div className="course-modal course-modal-form" onClick={(event) => event.stopPropagation()}>
            <div className="course-modal-header">
              <div className="course-modal-icon">
                <Icon name="menu_book" />
              </div>
              <div>
                <h2>Tambah Mata Kuliah Baru</h2>
                <p>Lengkapi data mata kuliah semester ini</p>
              </div>
              <button 
                className="course-modal-close" 
                onClick={() => !isSubmitting && setShowModal(false)} 
                type="button"
                disabled={isSubmitting}
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="course-modal-body">
              <label className="modal-label required">
                Nama Mata Kuliah
                <input 
                  placeholder="Contoh: Pemrograman Mobile Lanjut" 
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  disabled={isSubmitting}
                />
              </label>
              <div className="modal-two-fields">
                <label className="modal-label">
                  Kode MK
                  <input 
                    placeholder="IF3207" 
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    disabled={isSubmitting}
                  />
                </label>
                <label className="modal-label">
                  Jumlah SKS
                  <select 
                    className="modal-select"
                    value={courseSks}
                    onChange={(e) => setCourseSks(e.target.value)}
                    disabled={isSubmitting}
                  >
                    <option value="1">1 SKS</option>
                    <option value="2">2 SKS</option>
                    <option value="3">3 SKS</option>
                    <option value="4">4 SKS</option>
                    <option value="6">6 SKS</option>
                  </select>
                </label>
              </div>
              <label className="modal-label">
                Kelas (opsional, untuk menyaring tugas kelas lain)
                <input
                  placeholder="Contoh: A, 3B, atau IF-45-01"
                  maxLength={20}
                  value={courseClass}
                  onChange={(e) => setCourseClass(e.target.value)}
                  disabled={isSubmitting}
                />
              </label>
              <label className="modal-label">
                Dosen Pengampu Utama
                <div className="modal-input-icon">
                  <Icon name="person" />
                  <input 
                    placeholder="Nama & gelar lengkap dosen" 
                    value={courseLecturer}
                    onChange={(e) => setCourseLecturer(e.target.value)}
                    disabled={isSubmitting}
                  />
                </div>
              </label>
              <div className="modal-two-fields">
                <label className="modal-label required">
                  Total Sesi Pertemuan
                  <input 
                    type="number"
                    placeholder="14"
                    min="1"
                    max="20"
                    value={totalSessions}
                    onChange={(e) => setTotalSessions(e.target.value)}
                    disabled={isSubmitting}
                  />
                  <small style={{ fontSize: '12px', color: '#666', marginTop: '4px', display: 'block' }}>
                    Jumlah pertemuan dalam 1 semester
                  </small>
                </label>
                <label className="modal-label required">
                  Jatah Absen Maksimal
                  <input 
                    type="number"
                    placeholder="3"
                    min="0"
                    max="10"
                    value={maxAbsences}
                    onChange={(e) => setMaxAbsences(e.target.value)}
                    disabled={isSubmitting}
                  />
                  <small style={{ fontSize: '12px', color: '#666', marginTop: '4px', display: 'block' }}>
                    Jika melebihi, tidak bisa ikut ujian
                  </small>
                </label>
              </div>
              <label className="modal-label">
                Pilih Warna Label Aksen
                <div className="modal-color-options">
                  <i 
                    className={courseColor === 'blue' ? 'selected' : ''} 
                    onClick={() => !isSubmitting && setCourseColor('blue')}
                  />
                  <i 
                    className={courseColor === 'purple' ? 'violet selected' : 'violet'} 
                    onClick={() => !isSubmitting && setCourseColor('purple')}
                  />
                  <i 
                    className={courseColor === 'orange' ? 'orange selected' : 'orange'} 
                    onClick={() => !isSubmitting && setCourseColor('orange')}
                  />
                  <i 
                    className={courseColor === 'green' ? 'green selected' : 'green'} 
                    onClick={() => !isSubmitting && setCourseColor('green')}
                  />
                  <i 
                    className={courseColor === 'pink' ? 'pink selected' : 'pink'} 
                    onClick={() => !isSubmitting && setCourseColor('pink')}
                  />
                  <i 
                    className={courseColor === 'teal' ? 'teal selected' : 'teal'} 
                    onClick={() => !isSubmitting && setCourseColor('teal')}
                  />
                </div>
              </label>
              <div className="routine-slot">
                <div className="routine-heading">
                  <span>
                    <Icon name="calendar_month" />
                    Slot Jadwal Rutin Kuliah
                  </span>
                  <b>Slot 1</b>
                </div>
                <div className="modal-two-fields">
                  <label className="modal-label">
                    Hari Kuliah
                    <select 
                      className="modal-select"
                      value={scheduleDay}
                      onChange={(e) => setScheduleDay(e.target.value)}
                      disabled={isSubmitting}
                    >
                      <option value="Senin">Senin</option>
                      <option value="Selasa">Selasa</option>
                      <option value="Rabu">Rabu</option>
                      <option value="Kamis">Kamis</option>
                      <option value="Jumat">Jumat</option>
                      <option value="Sabtu">Sabtu</option>
                      <option value="Minggu">Minggu</option>
                    </select>
                  </label>
                  <label className="modal-label">
                    Ruang / Lab
                    <input 
                      placeholder="Lab Komputer 3" 
                      value={scheduleRoom}
                      onChange={(e) => setScheduleRoom(e.target.value)}
                      disabled={isSubmitting}
                    />
                  </label>
                </div>
                <div className="modal-two-fields">
                  <label className="modal-label">
                    Jam Mulai
                    <input 
                      type="time"
                      value={scheduleStartTime}
                      onChange={(e) => setScheduleStartTime(e.target.value)}
                      disabled={isSubmitting}
                    />
                  </label>
                  <label className="modal-label">
                    Jam Selesai
                    <input 
                      type="time"
                      value={scheduleEndTime}
                      onChange={(e) => setScheduleEndTime(e.target.value)}
                      disabled={isSubmitting}
                    />
                  </label>
                </div>
              </div>
              <label className="modal-label">
                Target Nilai &amp; Catatan Khusus
                <textarea 
                  placeholder="Target A. Butuh portofolio GitHub untuk tugas akhir..." 
                  value={courseNotes}
                  onChange={(e) => setCourseNotes(e.target.value)}
                  disabled={isSubmitting}
                />
              </label>
            </div>
            <div className="course-modal-footer">
              <button 
                type="button" 
                onClick={() => !isSubmitting && setShowModal(false)}
                disabled={isSubmitting}
              >
                Batal
              </button>
              <button 
                className="add-course-button" 
                onClick={handleAddCourse} 
                type="button"
                disabled={isSubmitting}
              >
                <Icon name="save" />
                {isSubmitting ? 'Menyimpan...' : 'Simpan Mata Kuliah'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CourseCard({
  id,
  code,
  className,
  credits,
  title,
  lecturer,
  day,
  time,
  duration,
  room,
  attendance,
  percent,
  task,
  taskTone,
  taskExtra,
  color,
  onDelete,
  onSetClass,
  isDeleting
}: CourseData & { 
  onSetClass: (id: string, name: string, current: string | null) => void;
  onDelete: (id: string, name: string) => void; 
  isDeleting: boolean;
}) {
  const [showMenu, setShowMenu] = useState(false);

  return (
    <article className={`course-card ${color}`} style={{ opacity: isDeleting ? 0.5 : 1 }}>
      <div className="course-card-top">
        <div>
          <b>{code}</b>
          <span>{credits}</span>
          <button
            type="button"
            className="course-class-button"
            onClick={() => onSetClass(id, title, className)}
            disabled={isDeleting}
            title="Tugas yang judulnya menyebut kelas lain disembunyikan"
          >
            {className ? `Kelas ${className}` : "+ Isi Kelas"}
          </button>
          <i />
        </div>
        <div style={{ position: 'relative' }}>
          <button 
            aria-label={`Menu ${title}`} 
            type="button"
            onClick={() => setShowMenu(!showMenu)}
            disabled={isDeleting}
          >
            <Icon name="more_vert" />
          </button>
          {showMenu && (
            <>
              <div 
                style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  zIndex: 999
                }}
                onClick={() => setShowMenu(false)}
              />
              <div 
                style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: '4px',
                  background: 'white',
                  borderRadius: '6px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  minWidth: '140px',
                  zIndex: 1000,
                  overflow: 'hidden'
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onDelete(id, title);
                  }}
                  disabled={isDeleting}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: 'none',
                    background: 'white',
                    color: '#ef4444',
                    fontSize: '12px',
                    fontWeight: 500,
                    textAlign: 'left',
                    cursor: isDeleting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'background 0.2s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#fef2f2'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'white'}
                >
                  <span className="material-icons" style={{ fontSize: '16px', color: '#ef4444' }}>delete</span>
                  <span style={{ fontSize: '12px', color: '#ef4444', whiteSpace: 'nowrap' }}>
                    {isDeleting ? 'Menghapus...' : 'Hapus'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <h2>{title}</h2>
      <p className="course-lecturer">
        <Icon name="school" />
        {lecturer}
      </p>
      <div className="course-time">
        <div>
          <span>
            <Icon name="access_time" />
            {day}, {time}
          </span>
          <span>
            <Icon name="location_on" />
            {room}
          </span>
        </div>
        <small>{duration}</small>
      </div>
      <div className="attendance-label">
        <span>Kehadiran Mahasiswa</span>
        <strong>{attendance}</strong>
      </div>
      <div className="attendance-progress">
        <i style={{ width: `${percent}%` }} />
      </div>
      <div className="course-task-row">
        <span className={`course-task ${taskTone}`}>
          <Icon name={task.includes("Tugas") ? "assignment" : "check_circle"} />
          {task}
        </span>
        <span>{taskExtra}</span>
      </div>
      <div className="course-card-actions">
        <button type="button">
          <Icon name="folder_open" />
          Detail &amp; Materi
        </button>
        <button type="button">
          <Icon name="qr_code_scanner" />
          Absen
        </button>
      </div>
    </article>
  );
}

function EmptyCourses({ onReset }: { onReset: () => void }) {
  return (
    <section className="empty-courses panel">
      <div className="empty-courses-icon">
        <Icon name="search_off" />
      </div>
      <h2>Mata Kuliah Tidak Ditemukan</h2>
      <p>
        Coba periksa kembali kata kunci pencarian atau reset
        <br className="desktop-only" /> filter hari &amp; SKS Anda.
      </p>
      <button onClick={onReset} type="button">
        Reset Filter
      </button>
    </section>
  );
}

function WeeklySpread({ weeklyData, totalHours }: { weeklyData: WeeklyDayData[]; totalHours: string }) {
  return (
    <section className="weekly-spread panel">
      <div className="weekly-spread-heading">
        <div>
          <h2>Sebaran Jadwal Mingguan Kuliah</h2>
          <p>Alokasi jam kuliah aktif di kampus per hari</p>
        </div>
        <span>{totalHours} Jam Tatap Muka</span>
      </div>
      <div className="weekly-days">
        {weeklyData.map((item) => (
          <div className="weekly-day" key={item.day}>
            <div>
              <strong>{item.day}</strong>
              <span>{item.count}</span>
            </div>
            {item.cards.length ? (
              item.cards.map((card, idx) => (
                <div className={`weekly-class ${card.tone}`} key={`${card.name}-${idx}`}>
                  <b>{card.name}</b>
                  <span>{card.time}</span>
                </div>
              ))
            ) : (
              <div className="empty-day">
                <Icon name="event_available" />
                Fokus Belajar Mandiri
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
