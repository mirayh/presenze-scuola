// Changing the guardians goes through aggiornaGenitori, never a plain
// updateDoc on the child. genitoriIds is duplicated onto every presence
// record as an access index, so leaving those records untouched would
// mean a new guardian cannot see the history and a former one still can.

"use client";

import { useEffect, useState } from "react";
import {
  elencoBambini,
  creaBambino,
  aggiornaGenitori,
} from "@/lib/data/bambini";
import { elencoClassi } from "@/lib/data/classi";
import { utentiPerRuolo } from "@/lib/data/utenti";
import type { Bambino, Classe, Utente } from "@/lib/types";

export default function BambiniPage() {
  const [bambini, setBambini] = useState<Bambino[]>([]);
  const [classi, setClassi] = useState<Classe[]>([]);
  const [genitori, setGenitori] = useState<Utente[]>([]);

  const [nome, setNome] = useState("");
  const [cognome, setCognome] = useState("");
  const [dataNascita, setDataNascita] = useState("");
  const [classeId, setClasseId] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  const ricarica = async () => {
    const [b, c, g] = await Promise.all([
      elencoBambini(),
      elencoClassi(),
      utentiPerRuolo("genitore"),
    ]);
    setBambini(b);
    setClassi(c);
    setGenitori(g);
    setClasseId((corrente) => corrente || c[0]?.id || "");
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-time fetch, no reactCompiler optimization in play
    ricarica();
  }, []);

  const handleCrea = async () => {
    const classe = classi.find((c) => c.id === classeId);
    if (!nome.trim() || !cognome.trim() || !classe) return;

    setInCorso(true);
    setErrore(null);
    try {
      await creaBambino({
        nome: nome.trim(),
        cognome: cognome.trim(),
        dataNascita,
        classeId: classe.id,
        scuolaId: classe.scuolaId,
        genitoriIds: [],
      });
      setNome("");
      setCognome("");
      setDataNascita("");
      await ricarica();
    } catch {
      setErrore("Creazione non riuscita.");
    } finally {
      setInCorso(false);
    }
  };

  const handleAggiungiGenitore = async (b: Bambino, uid: string) => {
    if (!uid) return;
    setInCorso(true);
    setErrore(null);
    try {
      await aggiornaGenitori(b.id, [...b.genitoriIds, uid]);
      await ricarica();
    } catch {
      setErrore("Aggiornamento non riuscito.");
    } finally {
      setInCorso(false);
    }
  };

  const handleRimuoviGenitore = async (b: Bambino, uid: string) => {
    setInCorso(true);
    setErrore(null);
    try {
      await aggiornaGenitori(
        b.id,
        b.genitoriIds.filter((x) => x !== uid)
      );
      await ricarica();
    } catch {
      setErrore("Aggiornamento non riuscito.");
    } finally {
      setInCorso(false);
    }
  };

  const nomeClasse = (id: string) =>
    classi.find((c) => c.id === id)?.nome ?? id;

  const nomeGenitore = (uid: string) => {
    const g = genitori.find((x) => x.uid === uid);
    return g ? `${g.nome} ${g.cognome}` : uid;
  };

  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold">Bambini</h1>

      <ul className="mb-8 divide-y rounded border">
        {bambini.map((b) => (
          <li key={b.id} className="px-4 py-3">
            <span className="block font-medium">
              {b.nome} {b.cognome}
            </span>
            <span className="block text-sm text-gray-600">
              {nomeClasse(b.classeId)} · {b.dataNascita}
            </span>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {b.genitoriIds.map((uid) => (
                <span
                  key={uid}
                  className="flex items-center gap-2 rounded bg-gray-100 px-2 py-1 text-sm"
                >
                  {nomeGenitore(uid)}
                  <button
                    onClick={() => handleRimuoviGenitore(b, uid)}
                    disabled={inCorso}
                    className="text-gray-500 hover:text-red-600 disabled:opacity-50"
                    aria-label="Rimuovi genitore"
                  >
                    ×
                  </button>
                </span>
              ))}

              <select
                value=""
                disabled={inCorso}
                onChange={(e) => handleAggiungiGenitore(b, e.target.value)}
                className="rounded border px-2 py-1 text-sm"
              >
                <option value="">Aggiungi genitore...</option>
                {genitori
                  .filter((g) => !b.genitoriIds.includes(g.uid))
                  .map((g) => (
                    <option key={g.uid} value={g.uid}>
                      {g.nome} {g.cognome}
                    </option>
                  ))}
              </select>
            </div>
          </li>
        ))}
        {bambini.length === 0 && (
          <li className="px-4 py-3 text-sm text-gray-500">
            Nessun bambino registrato.
          </li>
        )}
      </ul>

      <h2 className="mb-3 font-medium">Nuovo bambino</h2>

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
      <label className="mb-1 block text-sm">Data di nascita</label>
      <input
        type="date"
        value={dataNascita}
        onChange={(e) => setDataNascita(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />
      <select
        value={classeId}
        onChange={(e) => setClasseId(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      >
        {classi.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>

      {errore && <p className="mb-3 text-sm text-red-600">{errore}</p>}

      <button
        onClick={handleCrea}
        disabled={inCorso || !nome.trim() || !cognome.trim() || !classeId}
        className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        Crea bambino
      </button>
    </div>
  );
}