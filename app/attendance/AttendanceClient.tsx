"use client";

import { ChangeEvent, CSSProperties, FormEvent, useEffect, useRef, useState } from "react";
import {
  ATTENDANCE_LABELS, ATTENDANCE_STATUSES, AttendanceData, AttendanceStatus,
  attachPhoto, checkPhoto, saveAttendance, summarizeAttendance, updateAttendance,
} from "@/lib/attendance";
import { formatDate, formatTime, formatTimeRange, getDayNameWIB, parseDateTimeWIB } from "@/lib/utils";

type IconName = "verified" | "cloud_done" | "cloud_off" | "menu_book" | "event" | "camera_alt" | "photo_camera" | "folder_open" | "notes" | "lock" | "fullscreen" | "edit_note" | "delete" | "person" | "close" | "image_not_supported";

function Icon({ name }: { name: IconName }) {
  return <span aria-hidden="true" className="material-icons">{name}</span>;
}

interface Course {
  id: string;
  name: string;
  totalSessions: number | null;
  maxAbsences: number | null;
  schedules: { id: string; dayOfWeek: string; startTime: string; endTime: string; room: string | null }[];
}

interface AttendanceClientProps {
  initialRecords: AttendanceData[];
  courses: Course[];
  today: string; // "YYYY-MM-DD" WIB
  todayName: string;
  photoStorageReady: boolean;
}

interface SessionOption {
  value: string;
  course: Course;
  scheduleId: string | null;
  dayOfWeek: string | null;
  label: string;
}

// Satu pilihan = satu jadwal, atau mata kuliah itu sendiri bila belum punya jadwal
function getSessionOptions(courses: Course[]): SessionOption[] {
  return courses.flatMap((course): SessionOption[] =>
    course.schedules.length === 0
      ? [{ value: course.id, course, scheduleId: null, dayOfWeek: null, label: `${course.name} • Belum ada jadwal` }]
      : course.schedules.map((schedule) => ({
          value: schedule.id,
          course,
          scheduleId: schedule.id,
          dayOfWeek: schedule.dayOfWeek,
          label: `${course.name} • ${schedule.dayOfWeek}, ${formatTimeRange(new Date(schedule.startTime), new Date(schedule.endTime))}${schedule.room ? ` (${schedule.room})` : ""}`,
        }))
  );
}

const percentOf = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);
const formatPercent = (value: number) => `${value.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

export default function AttendanceClient({ initialRecords, courses, today, todayName, photoStorageReady }: AttendanceClientProps) {
  const options = getSessionOptions(courses);
  const todayOptions = options.filter((option) => option.dayOfWeek === todayName);
  const otherOptions = options.filter((option) => option.dayOfWeek !== todayName);

  const [records, setRecords] = useState(initialRecords);
  const [sessionValue, setSessionValue] = useState((todayOptions[0] ?? otherOptions[0])?.value ?? "");
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<AttendanceStatus>("hadir");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<AttendanceData | null>(null);
  const [galleryError, setGalleryError] = useState("");
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!photo) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const selected = options.find((option) => option.value === sessionValue);
  const sessionDay = parseDateTimeWIB(date);
  const dayMismatch = selected?.dayOfWeek && sessionDay && getDayNameWIB(sessionDay) !== selected.dayOfWeek;

  const countOf = (...statuses: string[]) => records.filter((record) => statuses.includes(record.status)).length;
  const presentCount = countOf("hadir");

  // Nama diambil dari presensi supaya tab hanya berisi mata kuliah yang punya catatan
  const recordedCourses = [...new Map(records.map((record) => [record.courseId, record.course.name]))];
  const activeFilter = recordedCourses.some(([id]) => id === filter) ? filter : "";
  const visibleRecords = records.filter((record) => !activeFilter || record.courseId === activeFilter);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // supaya file yang sama bisa dipilih lagi
    if (!file) return;

    const problem = checkPhoto(file);
    if (problem) {
      setNotice({ text: problem, error: true });
      return;
    }
    setNotice(null);
    setPhoto(file);
  }

  function upsertRecord(record: AttendanceData) {
    setRecords((current) =>
      [record, ...current.filter((item) => item.id !== record.id)].sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;

    setSaving(true);
    setNotice(null);
    try {
      const { attendance, photoError } = await saveAttendance(
        { courseId: selected.course.id, scheduleId: selected.scheduleId, status, note: note.trim(), date },
        photo
      );
      upsertRecord(attendance);
      setNote("");
      setPhoto(null);
      setNotice(
        photoError
          ? { text: `Presensi ${attendance.course.name} tersimpan, tetapi fotonya belum. ${photoError} Foto bisa ditambahkan nanti lewat tombol Edit di galeri.`, error: true }
          : { text: `Presensi ${attendance.course.name} berhasil disimpan.` }
      );
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : "Gagal menyimpan presensi", error: true });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(record: AttendanceData) {
    if (!confirm(`Hapus presensi ${record.course.name} tanggal ${formatDate(new Date(record.sessionDate))}?`)) return;
    setGalleryError("");
    try {
      const res = await fetch(`/api/attendance?id=${encodeURIComponent(record.id)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menghapus presensi");
      setRecords((current) => current.filter((item) => item.id !== record.id));
    } catch (err) {
      setGalleryError(err instanceof Error ? err.message : "Gagal menghapus presensi");
    }
  }

  return (
    <main className="attendance-content">
      <section className="attendance-header">
        <div>
          <div className="attendance-kicker"><Icon name="verified" /> ARSIP PRESENSI DIGITAL</div>
          <h1>Dokumentasi &amp; Presensi Kuliah</h1>
          <p>Catat kehadiran per sesi kuliah dan simpan foto<br className="desktop-only" /> sebagai buktinya.</p>
        </div>
        <div className="attendance-counters">
          <MiniStat label="Sesi Tercatat" value={records.length} suffix="Sesi" tone="blue" />
          <MiniStat label="Hadir" value={presentCount} suffix={`(${formatPercent(percentOf(presentCount, records.length))})`} tone="green" />
          <MiniStat label="Izin/Sakit" value={countOf("izin", "sakit")} suffix="Sesi" tone="yellow" />
          <MiniStat label="Alpa" value={countOf("alpa")} suffix="Sesi" tone="red" />
        </div>
      </section>

      <div className="attendance-main-grid">
        <form className="attendance-form panel" onSubmit={handleSubmit}>
          <div className="attendance-form-heading">
            <h2><i />Catat Presensi Sesi Kuliah</h2>
            <span><Icon name={photoStorageReady ? "cloud_done" : "cloud_off"} /> {photoStorageReady ? "Penyimpanan foto aktif" : "Penyimpanan foto belum diatur"}</span>
          </div>

          {courses.length === 0 ? (
            <p className="empty-note">Belum ada mata kuliah. <a href="/courses">Tambahkan mata kuliah</a> terlebih dahulu untuk mencatat presensi.</p>
          ) : (
            <>
              <div className="attendance-form-row">
                <label>Mata Kuliah &amp; Jadwal Sesi
                  <div className="attendance-select">
                    <Icon name="menu_book" />
                    <select value={sessionValue} onChange={(event) => setSessionValue(event.target.value)}>
                      {todayOptions.length > 0 && (
                        <optgroup label={`Hari ini (${todayName})`}>
                          {todayOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </optgroup>
                      )}
                      {otherOptions.length > 0 && (
                        <optgroup label="Jadwal lain">
                          {otherOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </optgroup>
                      )}
                    </select>
                  </div>
                </label>
                <label>Tanggal Sesi
                  <div className="attendance-select">
                    <input type="date" value={date} max={today} required onChange={(event) => setDate(event.target.value)} />
                  </div>
                  {dayMismatch && <div className="session-hint">Tanggal ini bukan hari {selected.dayOfWeek}; dicatat sebagai sesi pengganti.</div>}
                </label>
              </div>

              <div className="status-field" role="group" aria-label="Status Kehadiran">
                <div className="notes-label">Status Kehadiran</div>
                <div className="status-options">
                  {ATTENDANCE_STATUSES.map((value) => (
                    <button className={status === value ? "selected" : ""} aria-pressed={status === value} onClick={() => setStatus(value)} type="button" key={value}>{ATTENDANCE_LABELS[value]}</button>
                  ))}
                </div>
              </div>

              <div className="upload-label-row"><div className="notes-label">Foto Bukti Kelas / Papan Tulis / Surat Izin (Opsional)</div><span>Maks. 10MB (JPEG, PNG, WebP)</span></div>
              <div className="photo-upload-box">
                {previewUrl ? (
                  <div className="photo-preview">
                    <img src={previewUrl} alt="Pratinjau bukti presensi" />
                    <button type="button" aria-label="Hapus foto" onClick={() => setPhoto(null)}><Icon name="close" /></button>
                  </div>
                ) : (
                  <PhotoPlaceholder icon="photo_camera" text="Belum ada foto" />
                )}
                <div className="photo-upload-copy">
                  <h3><Icon name="camera_alt" /> {photo ? "Foto Siap Diunggah" : "Lampirkan Foto Bukti"}</h3>
                  <p>{photo ? `${photo.name} diunggah saat presensi disimpan.` : "Ambil foto di kelas atau pilih dari galeri. Presensi tetap bisa disimpan tanpa foto."}</p>
                  <div>
                    <button className="camera-action" onClick={() => cameraRef.current?.click()} type="button"><Icon name="camera_alt" />Buka Kamera</button>
                    <button className="gallery-action" onClick={() => galleryRef.current?.click()} type="button"><Icon name="folder_open" />Pilih dari Galeri</button>
                  </div>
                </div>
              </div>
              <input ref={cameraRef} className="hidden-file" type="file" accept="image/*" capture="environment" onChange={handleFile} aria-label="Ambil foto" />
              <input ref={galleryRef} className="hidden-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} aria-label="Pilih foto" />

              <label className="notes-label">Catatan Perkuliahan / Materi Singkat (Opsional)
                <div className="notes-input"><Icon name="notes" /><textarea value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} placeholder="Materi yang dibahas atau alasan izin/sakit" /></div>
              </label>

              {notice && <div className={`page-notice ${notice.error ? "error" : ""}`} role={notice.error ? "alert" : "status"}>{notice.text}</div>}

              <div className="attendance-submit">
                <div><Icon name="lock" /> Catatan presensi hanya tampil<br />di akun Anda</div>
                <button type="submit" disabled={saving || !selected}><Icon name="photo_camera" />{saving ? "Menyimpan..." : photo ? "Upload & Simpan Presensi" : "Simpan Presensi"}</button>
              </div>
            </>
          )}
        </form>

        <aside className="attendance-side">
          {selected && <ThresholdCard course={selected.course} records={records.filter((record) => record.courseId === selected.course.id)} />}
        </aside>
      </div>

      <section className="gallery-section">
        <div className="gallery-heading">
          <div><h2>Galeri &amp; Log Bukti Presensi</h2><p>Seluruh catatan kehadiran kelas Anda, dari yang terbaru.</p></div>
          {recordedCourses.length > 0 && (
            <div className="gallery-tabs">
              {[["", "Semua Mata Kuliah"], ...recordedCourses].map(([id, name]) => (
                <button className={activeFilter === id ? "active" : ""} onClick={() => setFilter(id)} type="button" key={id}>{name}</button>
              ))}
            </div>
          )}
        </div>
        {galleryError && <div className="page-notice error" role="alert">{galleryError}</div>}
        {visibleRecords.length === 0 ? (
          <p className="empty-note">Belum ada presensi yang tercatat.</p>
        ) : (
          <div className="gallery-grid">
            {visibleRecords.map((record) => <GalleryCard key={record.id} record={record} onEdit={() => setEditing(record)} onDelete={() => handleDelete(record)} />)}
          </div>
        )}
      </section>

      {editing && <EditForm record={editing} onClose={() => setEditing(null)} onUpdated={upsertRecord} />}
    </main>
  );
}

function MiniStat({ label, value, suffix, tone }: { label: string; value: number; suffix: string; tone: string }) {
  return <div className={`attendance-stat ${tone}`}><span>{label}</span><strong>{value}<small>{suffix}</small></strong></div>;
}

function PhotoPlaceholder({ icon, text }: { icon: IconName; text: string }) {
  return <div className="photo-empty"><Icon name={icon} />{text}</div>;
}

function ThresholdCard({ course, records }: { course: Course; records: AttendanceData[] }) {
  const summary = summarizeAttendance(course, records);
  const hasLimit = course.totalSessions !== null || course.maxAbsences !== null;
  const percent = percentOf(summary.attended, records.length);

  return (
    <section className="panel threshold-card">
      <div className="side-card-heading">
        <h2>Ambang Batas Kehadiran</h2>
        <span className={!hasLimit || records.length === 0 ? "muted" : summary.tone}>{hasLimit ? summary.status : "Belum diatur"}</span>
      </div>
      <p className="threshold-course">{course.name}</p>
      <div className="threshold-highlight">
        <div className="attendance-ring live" style={{ "--percent": `${percent}%` } as CSSProperties}><span>{records.length > 0 ? formatPercent(percent) : "–"}</span></div>
        <p><strong>{summary.attended} hadir dari {records.length} sesi tercatat</strong><br />Minimal kehadiran 75% per mata kuliah untuk mengikuti UAS.</p>
      </div>
      <dl>
        <div><dt>Sisa Jatah Absen:</dt><dd>{hasLimit ? `${summary.remainingSafeAbsences} Pertemuan` : "Belum diatur"}</dd></div>
        <div><dt>Sisa Pertemuan Semester:</dt><dd>{course.totalSessions ? `${Math.max(0, course.totalSessions - records.length)} dari ${course.totalSessions}` : "Belum diatur"}</dd></div>
      </dl>
      {!hasLimit && <p className="threshold-course">Isi total sesi dan jatah absen di halaman <a href="/courses">Mata Kuliah</a>.</p>}
    </section>
  );
}

const STATUS_TONES: Record<string, string> = { hadir: "present", izin: "permit", sakit: "permit", alpa: "alpha" };

function GalleryCard({ record, onEdit, onDelete }: { record: AttendanceData; onEdit: () => void; onDelete: () => void }) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const photoUrl = record.photoUrl !== brokenUrl ? record.photoUrl : null;
  const { course, schedule } = record;
  const details = [
    course.sks ? `${course.sks} SKS` : null,
    schedule ? formatTimeRange(new Date(schedule.startTime), new Date(schedule.endTime)) : null,
  ].filter(Boolean).join(" • ");

  return (
    <article className="gallery-card">
      <div className="gallery-image">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={`Bukti presensi ${course.name}`}
            // Gambar bisa gagal dimuat sebelum React aktif, jadi onError saja tidak cukup
            ref={(image) => { if (image?.complete && image.naturalWidth === 0) setBrokenUrl(photoUrl); }}
            onError={() => setBrokenUrl(photoUrl)}
          />
        ) : (
          <PhotoPlaceholder icon="image_not_supported" text={record.photoUrl ? "Foto tidak dapat dimuat" : "Tanpa foto"} />
        )}
        <span className={`gallery-status ${STATUS_TONES[record.status] ?? ""}`}>● {ATTENDANCE_LABELS[record.status] ?? record.status}</span>
        <div className="gallery-image-footer"><span>Dicatat {formatTime(new Date(record.createdAt))} WIB</span>{schedule?.room && <strong>{schedule.room}</strong>}</div>
      </div>
      <div className="gallery-card-body">
        <div className="gallery-meta"><span>{formatDate(new Date(record.sessionDate))}</span><span>{details}</span></div>
        <h3>{course.name}</h3>
        <p>{record.note || "Tidak ada catatan"}</p>
        <div className="lecturer"><Icon name="person" />Dosen: {course.lecturer || "Belum ditentukan"}</div>
        <div className="gallery-card-actions">
          {photoUrl && <a href={photoUrl} target="_blank" rel="noreferrer" aria-label="Lihat foto ukuran penuh" title="Lihat foto"><Icon name="fullscreen" /></a>}
          <button type="button" onClick={onDelete} aria-label={`Hapus presensi ${course.name}`} title="Hapus"><Icon name="delete" /></button>
          <button className="edit-button" type="button" onClick={onEdit}><Icon name="edit_note" />Edit</button>
        </div>
      </div>
    </article>
  );
}

function EditForm({ record, onClose, onUpdated }: { record: AttendanceData; onClose: () => void; onUpdated: (record: AttendanceData) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const photo = form.get("photo") as File;
    const problem = photo.size > 0 ? checkPhoto(photo) : null;
    if (problem) {
      setError(problem);
      return;
    }

    setSaving(true);
    setError("");
    let textSaved = false;
    try {
      onUpdated(await updateAttendance(record.id, { status: form.get("status"), note: form.get("note") }));
      textSaved = true;
      if (photo.size > 0) onUpdated(await attachPhoto(record.id, photo));
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal memperbarui presensi";
      setError(textSaved ? `Status dan catatan tersimpan, tetapi fotonya belum. ${message}` : message);
      setSaving(false);
    }
  }

  return (
    <div className="task-modal-backdrop" onClick={() => !saving && onClose()}>
      <form className="task-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-form-title" onClick={(event) => event.stopPropagation()} onSubmit={handleSubmit}>
        <button className="modal-close" onClick={onClose} disabled={saving} type="button" aria-label="Tutup"><Icon name="close" /></button>
        <h2 id="attendance-form-title">Edit Presensi</h2>
        <p>{record.course.name} • {formatDate(new Date(record.sessionDate))}</p>
        <label>Status kehadiran
          <select name="status" defaultValue={record.status}>
            {ATTENDANCE_STATUSES.map((value) => <option key={value} value={value}>{ATTENDANCE_LABELS[value]}</option>)}
          </select>
        </label>
        <label>Catatan
          <textarea name="note" rows={4} maxLength={1000} defaultValue={record.note ?? ""} />
        </label>
        <label>{record.photoUrl ? "Ganti foto (opsional)" : "Tambah foto (opsional)"}
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
        {error && <div className="page-notice error" role="alert">{error}</div>}
        <button className="new-task-button" disabled={saving} type="submit">{saving ? "Menyimpan..." : "Simpan Perubahan"}</button>
      </form>
    </div>
  );
}
