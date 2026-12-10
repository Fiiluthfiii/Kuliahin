import { extractInitials, formatDate } from '@/lib/utils';

interface TopbarProps {
  user: { name: string | null; image: string | null; major: string | null };
}

export default function Topbar({ user }: TopbarProps) {
  const name = user.name || 'User';

  return (
    <header className="topbar">
      <div className="search-box">
        <span aria-hidden="true" className="material-icons">search</span>
        <input type="search" placeholder="Cari mata kuliah, tugas, atau jadwal..." aria-label="Cari" />
      </div>
      <div className="topbar-actions">
        <div className="date-label">{formatDate(new Date())}</div>
        <button className="notification-button" aria-label="Notifikasi" type="button">
          <span aria-hidden="true" className="material-icons">notifications</span>
          <span className="notification-dot" />
        </button>
        <div className="profile-chip">
          {user.image ? (
            <img src={user.image} alt={name} className="avatar-img" />
          ) : (
            <div className="avatar">{extractInitials(name)}</div>
          )}
          <div>
            <div className="profile-name">{name}</div>
            <div className="profile-course">{user.major || 'Jurusan belum diisi'}</div>
          </div>
        </div>
      </div>
    </header>
  );
}
