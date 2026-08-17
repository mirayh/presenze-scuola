// Route guard. This is a convenience layer only — the real enforcement
// is in the Security Rules.

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function OperatoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profilo, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!profilo) router.replace("/");
    else if (profilo.ruolo !== "operatore") router.replace("/");
  }, [profilo, loading, router]);

  if (loading || profilo?.ruolo !== "operatore") {
    return <p className="p-8">Caricamento...</p>;
  }

  return (
    <div>
      <header className="flex items-center justify-between border-b px-6 py-3">
        <span className="font-medium">
          {profilo.nome} {profilo.cognome} — Operatore
        </span>
        <button onClick={logout} className="text-sm underline">
          Esci
        </button>
      </header>
      <main className="p-6">{children}</main>
    </div>
  );
}