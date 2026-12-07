"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/LoginForm";
import { authService } from "@/services/auth.service";
import { getToken } from "@/services/api";

type EntryStatus = "checking" | "login";

export default function AdminEntryPage() {
  const router = useRouter();
  const [status, setStatus] = useState<EntryStatus>("checking");

  useEffect(() => {
    let active = true;

    if (!getToken()) {
      setStatus("login");
      return;
    }

    authService
      .me<{ roleName?: string; role?: string }>()
      .then((me) => {
        if (!active) return;
        const role = (me?.roleName ?? me?.role ?? "").toUpperCase();
        if (role === "ADMIN" || role === "SUPERADMIN") {
          router.replace("/admin/dashboard");
          return;
        }
        authService.logout();
        setStatus("login");
      })
      .catch(() => {
        if (!active) return;
        authService.logout();
        setStatus("login");
      });

    return () => {
      active = false;
    };
  }, [router]);

  if (status === "login") {
    return <AdminLoginForm />;
  }

  return (
    <main className="admin-guard-loading">
      <div className="guard-spinner" aria-label="Verificando sesión">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="spin">
          <circle cx="12" cy="12" r="10" strokeOpacity="0.25"></circle>
          <path d="M12 2a10 10 0 0 1 10 10" strokeOpacity="1"></path>
        </svg>
      </div>
      <p className="muted">Verificando sesión…</p>
    </main>
  );
}
