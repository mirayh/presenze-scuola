// Admin-only corrections: reopening a closed day, or overriding a
// child's status without the operator's constraints. See riapriGiornata
// and correggiPresenza in lib/data/presenze.ts, and the matching
// isAdmin() bypass in firestore.rules.
//
// Like the operator's own actions, a correction never backdates a time
// — it stamps the moment of the correction, not a claim about when the
// child actually arrived or left.

"use client";

import { useCallback, useEffect, useState } from "react";
import { elencoClassi } from "@/lib/data/classi";
import { bambiniPerClasse } from "@/lib/data/bambini";
import {
  presenzePerClasseEData,
  chiusuraEsistente,
  riapriGiornata,
  correggiPresenza,
} from "@/lib/data/presenze";
import { oggi } from "@/lib/data/date";
import { formattaOra, formattaData } from "@/lib/ui";
import type {
  Bambino,
  Classe,
  Chiusura,
  Presenza,
  StatoPresenza,
} from "@/lib/types";

export default function PresenzeAdminPage() {
  const [classi, setClassi] = useState<Classe[]>([]);
  const [classeId, setClasseId] = useState("");
  const [data, setData] = useState(oggi());

  const [bambini, setBambini] = useState<Bambino[]>([]);
  const [presenze, setPresenze] = useState<Map<string, Presenza>>(new Map());
  const [chiusura, setChiusura] = useState<Chiusura | null>(null);

  const [caricamento, setCaricamento] = useState(true);
  const [inCorso, setInCorso] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  useEffect(() => {
    elencoClassi().then((elenco) => {
      setClassi(elenco);
      setClasseId((corrente) => corrente || elenco[0]?.id || "");
    });
  }, []);

  const ricarica = useCallback(async () => {
    if (!classeId) return;
    setCaricamento(true);
    setErrore(null);
    try {
      const [listaBambini, listaPresenze, chiusuraCorrente] =
        await Promise.all([
          bambiniPerClasse(classeId),
          presenzePerClasseEData(classeId, data),
          chiusuraEsistente(classeId, data),
        ]);
      setBambini(listaBambini);
      setPresenze(new Map(listaPresenze.map((p) => [p.bambinoId, p])));
      setChiusura(chiusuraCorrente);
    } catch {
      setErrore("Impossibile caricare i dati.");
    } finally {
      setCaricamento(false);
    }
  }, [classeId, data]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-time fetch, no reactCompiler optimization in play
    ricarica();
  }, [ricarica]);

  const handleRiapri = async () => {
    if (!classeId) return;
    setInCorso("riapri");
    setErrore(null);
    try {
      await riapriGiornata(classeId, data);
      await ricarica();
    } catch {
      setErrore("Riapertura non riuscita.");
    } finally {
      setInCorso(null);
    }
  };

  const handleCorreggi = async (
    p: Presenza | undefined,
    bambinoId: string,
    stato: StatoPresenza
  ) => {
    if (!p || !stato) return;
    setInCorso(bambinoId);
    setErrore(null);
    try {
      await correggiPresenza(p.id, stato);
      await ricarica();
    } catch {
      setErrore("Correzione non riuscita.");
    } finally {
      setInCorso(null);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold">Presenze — correzioni</h1>

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-sm">Classe</label>
          <select
            value={classeId}
            onChange={(e) => setClasseId(e.target.value)}
            className="rounded border px-3 py-2"
          >
            {classi.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm">Data</label>
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="rounded border px-3 py-2"
          />
        </div>
      </div>

      {errore && <p className="mb-4 text-sm text-red-600">{errore}</p>}

      {chiusura && (
        <div className="mb-4 flex items-center justify-between rounded border border-amber-300 bg-amber-50 px-4 py-3">
          <span className="text-sm text-amber-800">
            Giornata chiusa — {formattaData(data)}.
          </span>
          <button
            onClick={handleRiapri}
            disabled={inCorso === "riapri"}
            className="rounded border border-amber-800 px-3 py-1 text-sm text-amber-800 disabled:opacity-50"
          >
            {inCorso === "riapri" ? "Riapertura..." : "Riapri giornata"}
          </button>
        </div>
      )}

      {caricamento ? (
        <p className="text-sm text-gray-500">Caricamento...</p>
      ) : (
        <ul className="divide-y rounded border">
          {bambini.map((b) => {
            const p = presenze.get(b.id);
            const bloccato = inCorso === b.id;
            const puoUscire = !!p?.oraIngresso;

            return (
              <li
                key={b.id}
                className="flex items-center justify-between gap-4 px-4 py-3"
              >
                <div>
                  <span className="font-medium">
                    {b.nome} {b.cognome}
                  </span>
                  <span className="ml-3 text-sm text-gray-600">
                    {!p && "Non registrato"}
                    {p?.stato === "presente" &&
                      (p.uscitaNonRegistrata
                        ? `Entrato alle ${formattaOra(p.oraIngresso)} — uscita non registrata`
                        : `Entrato alle ${formattaOra(p.oraIngresso)}`)}
                    {p?.stato === "uscito" &&
                      `${formattaOra(p.oraIngresso)} → ${formattaOra(p.oraUscita)}`}
                    {p?.stato === "assente" && "Assente"}
                  </span>
                </div>

                <select
                  value=""
                  disabled={!p || bloccato}
                  onChange={(e) =>
                    handleCorreggi(p, b.id, e.target.value as StatoPresenza)
                  }
                  className="rounded border px-2 py-1 text-sm disabled:opacity-50"
                >
                  <option value="">Correggi...</option>
                  <option value="presente">Presente</option>
                  <option value="assente">Assente</option>
                  {puoUscire && <option value="uscito">Uscito</option>}
                </select>
              </li>
            );
          })}
          {bambini.length === 0 && (
            <li className="px-4 py-3 text-sm text-gray-500">
              Nessun bambino in questa classe.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
