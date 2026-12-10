"use client";

import { signOut } from "next-auth/react";

export default function LogoutButton({ className = "logout-button" }: { className?: string }) {
  return (
    <button className={className} type="button" onClick={() => signOut({ callbackUrl: "/login" })}>
      <span aria-hidden="true" className="material-icons">logout</span>
      <span>Keluar</span>
    </button>
  );
}
