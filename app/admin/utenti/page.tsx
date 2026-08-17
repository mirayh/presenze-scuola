// Creating a user here uses a second Firebase app instance, otherwise
// the new account would replace the admin's own session — see creaUtente
// in lib/data/utenti.ts.

"use client";

import { useEffect, useState } from "react";
import { elencoUtenti, creaUtente } from "@/lib/data/utenti";
import type { Ruolo, Utente } from "@/lib/types";

export default function UtentiPage() {
  const [utenti, setUtenti] = useState<Utente[]>([]);

  const [nome, setNome] = useState("");
  const [cognome, setCognome] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ruolo, setRuolo] = useState<Ruolo>("operatore");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  const ricarica = () => elencoUtenti().then(setUtenti);

  useEffect(() => {
    ricarica();
  }, []);

  const handleCrea = async () => {
    if (!email.trim() || password.length < 6) {
      setErrore("Email obbligatoria e password di almeno 6 caratteri.");
      return;
    }

    setInCorso(true);
    setErrore(null);
    try {
      await creaUtente(email.trim(), password, {
        nome: nome.trim(),
        cognome: cognome.trim(),
        ruolo,
        // Class assignment starts empty: it's linked from the class
        // page. A genitore needs no equivalent field — bambini.genitoriIds
        // is the one place that relationship is stored.
        ...(ruolo === "operatore" ? { classiAssegnate: [] } : {}),
      });
      setNome("");
      setCognome("");
      setEmail("");
      setPassword("");
      await ricarica();
    } catch (err) {
      const codice = (err as { code?: string }).code;
      setErrore(
        codice === "auth/email-already-in-use"
          ? "Questa email è già registrata."
          : "Creazione non riuscita."
      );
    } finally {
      setInCorso(false);
    }
  };

  const etichettaRuolo: Record<Ruolo, string> = {
    admin: "Amministratore",
    operatore: "Operatore",
    genitore: "Genitore",
  };

  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold">Utenti</h1>

      <ul className="mb-8 divide-y rounded border">
        {utenti.map((u) => (
          <li
            key={u.uid}
            className="flex items-center justify-between px-4 py-3"
          >
            <div>
              <span className="block font-medium">
                {u.nome} {u.cognome}
              </span>
              <span className="block text-sm text-gray-600">{u.email}</span>
            </div>
            <span className="text-sm text-gray-700">
              {etichettaRuolo[u.ruolo]}
            </span>
          </li>
        ))}
      </ul>

      <h2 className="mb-3 font-medium">Nuovo utente</h2>

      <input
        placeholder="Nome"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />
      <input
        placeholder="Cognome"
        value={cognome}
        onChange={(e) => setCognome(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />
      <input
        type="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />
      <input
        type="password"
        placeholder="Password (min. 6 caratteri)"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />
      <select
        value={ruolo}
        onChange={(e) => setRuolo(e.target.value as Ruolo)}
        className="mb-3 w-full rounded border px-3 py-2"
      >
        <option value="operatore">Operatore</option>
        <option value="genitore">Genitore</option>
        <option value="admin">Amministratore</option>
      </select>

      {errore && <p className="mb-3 text-sm text-red-600">{errore}</p>}

      <button
        onClick={handleCrea}
        disabled={inCorso}
        className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {inCorso ? "Creazione in corso..." : "Crea utente"}
      </button>
    </div>
  );
}