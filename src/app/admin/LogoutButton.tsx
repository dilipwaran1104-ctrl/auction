"use client";

export default function LogoutButton({ children }: { children: React.ReactNode }) {
  return (
    <button
      className="btn btn-ghost"
      onClick={async () => {
        await fetch("/api/admin/login", { method: "DELETE" });
        window.location.href = "/admin/login";
      }}
    >
      {children}
    </button>
  );
}
