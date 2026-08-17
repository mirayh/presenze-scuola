// Assigning an operator writes to two documents at once — see
// assegnaOperatore in lib/data/classi.ts. The rules read the class list
// from the operator's profile, so updating only the class would leave
// the operator locked out of it.

"use client";

import { useEffect, useState } from "react";
import { elencoScuole } from "@/lib/data/scuole";
import {
  elencoClassi,
  creaClasse,
  assegnaOperatore,
  rimuoviOperatore,
} from "@/lib/data/classi";
import { utentiPerRuolo } from "@/lib/data/utenti";
import type { Classe, Scuola, Utente } from "@/lib/types";

export default function ClassiPage() {
  const [classi, setClassi] = useState<Classe[]>([]);
  const [scuole, setScuole] = useState<Scuola[]>([]);
  const [operatori, setOperatori] = useState<Utente[]>([]);

  const [nome, setNome] = useState("");
  const [scuolaId, setScuolaId] = useState("");
  const [anno, setAnno] = useState("2026/2027");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  const ricarica = async () => {
    const [c, s, o] = await Promise.all([
      elencoClassi(),
      elencoScuole(),
      utentiPerRuolo("operatore"),
    ]);
    setClassi(c);
    setScuole(s);
    setOperatori(o);
    setScuolaId((corrente) => corrente || s[0]?.id || "");
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-time fetch, no reactCompiler optimization in play
    ricarica();
  }, []);

  const handleCrea = async () => {
    if (!nome.trim() || !scuolaId) return;
    setInCorso(true);
    setErrore(null);
    try {
      await creaClasse({
        nome: nome.trim(),
        scuolaId,
        annoScolastico: anno,
        operatoriIds: [],
        orarioPreScuola: { inizio: "07:30", fine: "08:30" },
      });
      setNome("");
      await ricarica();
    } catch {
      setErrore("Creazione non riuscita.");
    } finally {
      setInCorso(false);
    }
  };

  const handleAssegna = async (classeId: string, operatoreUid: string) => {
    if (!operatoreUid) return;
    setInCorso(true);
    try {
      await assegnaOperatore(classeId, operatoreUid);
      await ricarica();
    } catch {
      setErrore("Assegnazione non riuscita.");
    } finally {
      setInCorso(false);
    }
  };

  const handleRimuovi = async (classeId: string, operatoreUid: string) => {
    setInCorso(true);
    try {
      await rimuoviOperatore(classeId, operatoreUid);
      await ricarica();
    } catch {
      setErrore("Rimozione non riuscita.");
    } finally {
      setInCorso(false);
    }
  };

  const nomeOperatore = (uid: string) => {
    const o = operatori.find((x) => x.uid === uid);
    return o ? `${o.nome} ${o.cognome}` : uid;
  };

  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold">Classi</h1>

      <ul className="mb-8 divide-y rounded border">
        {classi.map((c) => (
          <li key={c.id} className="px-4 py-3">
            <span className="block font-medium">{c.nome}</span>
            <span className="block text-sm text-gray-600">
              {c.annoScolastico}
            </span>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {c.operatoriIds.map((uid) => (
                <span
                  key={uid}
                  className="flex items-center gap-2 rounded bg-gray-100 px-2 py-1 text-sm"
                >
                  {nomeOperatore(uid)}
                  <button
                    onClick={() => handleRimuovi(c.id, uid)}
                    disabled={inCorso}
                    className="text-gray-500 hover:text-red-600 disabled:opacity-50"
                    aria-label="Rimuovi operatore"
                  >
                    ×
                  </button>
                </span>
              ))}

              {/* Resetting value to "" after each pick keeps the select
                  usable for assigning a second operator. */}
              <select
                value=""
                disabled={inCorso}
                onChange={(e) => handleAssegna(c.id, e.target.value)}
                className="rounded border px-2 py-1 text-sm"
              >
                <option value="">Assegna operatore...</option>
                {operatori
                  .filter((o) => !c.operatoriIds.includes(o.uid))
                  .map((o) => (
                    <option key={o.uid} value={o.uid}>
                      {o.nome} {o.cognome}
                    </option>
                  ))}
              </select>
            </div>
          </li>
        ))}
        {classi.length === 0 && (
          <li className="px-4 py-3 text-sm text-gray-500">
            Nessuna classe registrata.
          </li>
        )}
      </ul>

      <h2 className="mb-3 font-medium">Nuova classe</h2>

      <input
        placeholder="Nome (es. Prima A)"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />
      <select
        value={scuolaId}
        onChange={(e) => setScuolaId(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      >
        {scuole.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome}
          </option>
        ))}
      </select>
      <input
        placeholder="Anno scolastico"
        value={anno}
        onChange={(e) => setAnno(e.target.value)}
        className="mb-3 w-full rounded border px-3 py-2"
      />

      {errore && <p className="mb-3 text-sm text-red-600">{errore}</p>}

      <button
        onClick={handleCrea}
        disabled={inCorso || !nome.trim() || !scuolaId}
        className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        Crea classe
      </button>
    </div>
  );
}