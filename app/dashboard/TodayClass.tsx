import { formatTime, getMinutesOfDayWIB, getTimeUntil, isScheduleNow } from "@/lib/utils";

interface TodayClassProps {
  schedule: {
    startTime: Date;
    endTime: Date;
    room: string | null;
    course: { name: string; lecturer: string | null; sks: number | null };
  };
  onAttend: () => void;
}

// Satu kelas di panel "Jadwal Kuliah Hari Ini"
export default function TodayClass({ schedule, onAttend }: TodayClassProps) {
  const { course, room } = schedule;
  const state = isScheduleNow(schedule.startTime, schedule.endTime)
    ? "now"
    : getMinutesOfDayWIB() < getMinutesOfDayWIB(schedule.startTime)
      ? "next"
      : "done";

  return (
    <li className={`today-class ${state}`}>
      <div className="today-time">
        <strong>{formatTime(schedule.startTime)}</strong>
        <span>{formatTime(schedule.endTime)}</span>
      </div>
      <div className="today-card">
        <div className="today-info">
          <h3>{course.name}</h3>
          <p>
            <span><i aria-hidden="true" className="material-icons">location_on</i>{room || "Ruang belum diisi"}</span>
            <span><i aria-hidden="true" className="material-icons">person</i>{course.lecturer || "Dosen belum diisi"}</span>
            {course.sks && <span><i aria-hidden="true" className="material-icons">menu_book</i>{course.sks} SKS</span>}
          </p>
        </div>
        <div className="today-state" suppressHydrationWarning>
          {state === "now" && (
            <button className="primary-button" type="button" onClick={onAttend}>
              <span aria-hidden="true" className="material-icons">camera_alt</span>Ambil Foto Absensi
            </button>
          )}
          {state === "next" && <span className="today-badge" suppressHydrationWarning>Mulai dalam {getTimeUntil(schedule.startTime).replace(" lagi", "")}</span>}
          {state === "done" && <span className="today-badge">Selesai</span>}
        </div>
      </div>
    </li>
  );
}
