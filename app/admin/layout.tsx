// Route guard. This is a convenience layer only — the real enforcement
// is in the Security Rules.

"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profilo, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!profilo) router.replace("/");
    else if (profilo.ruolo !== "admin") router.replace("/");
  }, [profilo, loading, router]);

  if (loading || profilo?.ruolo !== "admin") {
    return <p className="p-8">Caricamento...</p>;
  }

  return (
    <div>
      <header className="flex items-center justify-between border-b px-6 py-3">
        <div className="flex items-center gap-4">
          {pathname !== "/admin" && (
            <Link href="/admin" className="text-sm underline">
              ← Amministrazione
            </Link>
          )}
          <span className="font-medium">
            {profilo.nome} {profilo.cognome} — Amministratore
          </span>
        </div>
        <button onClick={logout} className="text-sm underline">
          Esci
        </button>
      </header>
      <main className="p-6">{children}</main>
    </div>
  );
}