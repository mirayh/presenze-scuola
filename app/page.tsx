// Login screen and role-based entry point. Once a user is authenticated
// we send them to the section that matches their role.

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function LoginPage() {
  const { profilo, loading, login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  // Redirect as soon as we know the role. Runs after login and also
  // when an existing session is restored on page load.
  useEffect(() => {
    if (loading || !profilo) return;

    const destinazioni = {
      admin: "/admin",
      operatore: "/operatore",
      genitore: "/genitore",
    } as const;

    router.replace(destinazioni[profilo.ruolo]);
  }, [profilo, loading, router]);

  const handleLogin = async () => {
    setErrore(null);
    setInvio(true);
    try {
      await login(email, password);
    } catch {
      // Firebase error codes are not useful to the person reading them.
      setErrore("Email o password non corretti.");
    } finally {
      setInvio(false);
    }
  };

  if (loading) return <p className="p-8">Caricamento...</p>;

  return (
    <main className="mx-auto mt-24 max-w-sm p-6">
      <h1 className="mb-6 text-2xl font-semibold">Gestione Presenze</h1>

      <label className="mb-1 block text-sm">Email</label>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="mb-4 w-full rounded border px-3 py-2"
      />

      <label className="mb-1 block text-sm">Password</label>
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleLogin()}
        className="mb-4 w-full rounded border px-3 py-2"
      />

      {errore && <p className="mb-4 text-sm text-red-600">{errore}</p>}

      <button
        onClick={handleLogin}
        disabled={invio}
        className="w-full rounded bg-black py-2 text-white disabled:opacity-50"
      >
        {invio ? "Accesso in corso..." : "Accedi"}
      </button>
    </main>
  );
}