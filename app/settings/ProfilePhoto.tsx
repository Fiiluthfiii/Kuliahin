"use client";

import { useRef, useState } from "react";
import { changeProfilePhoto, removeProfilePhoto } from "@/lib/photo";

interface ProfilePhotoProps {
  image: string | null;
  name: string;
  initials: string;
  onChange: (image: string | null) => void;
}

export default function ProfilePhoto({ image, name, initials, onChange }: ProfilePhotoProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    try {
      onChange(await action());
    } catch (error) {
      setError(error instanceof Error ? error.message : "Terjadi kesalahan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // supaya file yang sama bisa dipilih lagi
    if (file) run(() => changeProfilePhoto(file));
  }

  return (
    <>
      <div className="profile-photo-wrap" aria-busy={busy}>
        {image ? <img src={image} alt={name} /> : <span className="profile-initials">{initials}</span>}
        <button type="button" aria-label="Ganti foto profil" title="Ganti foto profil" disabled={busy} onClick={() => inputRef.current?.click()}>
          <span aria-hidden="true" className={`material-icons ${busy ? "spinning" : ""}`}>{busy ? "sync" : "camera_alt"}</span>
        </button>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleFile} aria-label="Pilih foto profil" />
      </div>
      <p className="photo-help">
        {busy ? "Menyimpan foto..." : "JPG, PNG, atau WebP. Foto dipotong persegi."}
        {image && !busy && (
          <button type="button" onClick={() => confirm("Hapus foto profil?") && run(removeProfilePhoto)}>Hapus foto</button>
        )}
      </p>
      {error && <p className="photo-error" role="alert">{error}</p>}
    </>
  );
}
