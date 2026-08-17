// app/admin/scuole/page.tsx

"use client";

import { useEffect, useState } from "react";
import { elencoScuole, creaScuola } from "@/lib/data/scuole";
import type { Scuola } from "@/lib/types";

export default function ScuolePage() {
  const [scuole, setScuole] = useState<Scuola[]>([]);
  const [nome, setNome] = useState("");
  const [indirizzo, setIndirizzo] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  const ricarica = () => elencoScuole().then(setScuole);

  useEffect(() => {
    ricarica();
  }, []);

  const handleCrea = async () => {
    if (!nome.trim()) return;
    setInCorso(true);
    setErrore(null);
    try {
      await creaScuola(nome.trim(), indirizzo.trim());
      setNome("");
      setIndirizzo("");
      await ricarica();
    } catch {
      setErrore("Creazione non riuscita.");
    } finally {
      setInCorso(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold">Scuole</h1>

      <ul className="mb-8 divide-y rounded border">
        {scuole.map((s) => (
          <li key={s.id} className="px-4 py-3">
            <span className="block font-medium">{s.nome}</span>
            <span className="block text-sm text-gray-600">{s.indirizzo}</span>
          </li>
        ))}
        {scuole.length === 0 && (
          <li className="px-4 py-3 text-sm text-gray-500">
            Nessuna scuola registrata.
          </li>
        )}
      </ul>

      <h2 className="mb-3 font-medium">Nuova scuola</h2>

      <input
        placeholder="Nome"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />
      <input
        placeholder="Indirizzo"
        value={indirizzo}
        onChange={(e) => setIndirizzo(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />

      {errore && <p className="mb-3 text-sm text-red-600">{errore}</p>}

      <button
        onClick={handleCrea}
        disabled={inCorso || !nome.trim()}
        className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        Crea scuola
      </button>
    </div>
  );
}