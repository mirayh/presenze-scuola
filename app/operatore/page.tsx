// The daily register. Children are recorded one at a time, as they
// arrive — arrivals are spread across the morning, so there is no single
// moment when a whole class could be submitted at once.

"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { classiPerIds } from "@/lib/data/classi";
import { bambiniPerClasse } from "@/lib/data/bambini";
import {
  presenzePerClasseEData,
  registraStato,
  registraUscita,
  chiudiGiornata,
  chiusuraEsistente,
} from "@/lib/data/presenze";
import { oggi } from "@/lib/data/date";
import { formattaOra, formattaData } from "@/lib/ui";
import type { Bambino, Classe, Presenza } from "@/lib/types";

export default function OperatorePage() {
  const { profilo } = useAuth();
  const data = oggi();

  const [classi, setClassi] = useState<Classe[]>([]);
  const [classeId, setClasseId] = useState<string | null>(null);
  const [bambini, setBambini] = useState<Bambino[]>([]);
  const [presenze, setPresenze] = useState<Map<string, Presenza>>(new Map());
  const [giornataChiusa, setGiornataChiusa] = useState(false);
  const [caricamento, setCaricamento] = useState(true);
  const [inCorso, setInCorso] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  // The profile stores class IDs; this resolves them into full objects
  // so we can show names instead of raw IDs.
  useEffect(() => {
    if (!profilo?.classiAssegnate?.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-time fetch, no reactCompiler optimization in play
      setCaricamento(false);
      return;
    }
    classiPerIds(profilo.classiAssegnate).then((elenco) => {
      setClassi(elenco);
      setClasseId((corrente) => corrente ?? elenco[0]?.id ?? null);
    });
  }, [profilo]);

  // Children and today's records are fetched in parallel, then the
  // records are indexed by child so the render can look each one up
  // directly instead of scanning the list for every row.
  const ricarica = useCallback(async () => {
    if (!classeId) return;
    setCaricamento(true);
    setErrore(null);
    try {
      const [listaBambini, listaPresenze, chiusura] = await Promise.all([
        bambiniPerClasse(classeId),
        presenzePerClasseEData(classeId, data),
        chiusuraEsistente(classeId, data),
      ]);
      setBambini(listaBambini);
      setPresenze(new Map(listaPresenze.map((p) => [p.bambinoId, p])));
      setGiornataChiusa(chiusura !== null);
    } catch {
      setErrore("Impossibile caricare i dati. Ricarica la pagina.");
    } finally {
      setCaricamento(false);
    }
  }, [classeId, data]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-time fetch, no reactCompiler optimization in play
    ricarica();
  }, [ricarica]);

  // Every action reloads afterwards, because the entry and exit times
  // are written with serverTimestamp() and only come back real on a
  // fresh read. The row is locked while its own action is running.
  const azione = async (bambinoId: string, operazione: () => Promise<void>) => {
    setInCorso(bambinoId);
    setErrore(null);
    try {
      await operazione();
      await ricarica();
    } catch {
      setErrore("Operazione non riuscita. Riprova.");
    } finally {
      setInCorso(null);
    }
  };

  const handleChiusura = async () => {
    if (!classeId || !profilo || giornataChiusa) return;

    const conferma = confirm(
      "Chiudere la giornata? I bambini senza registrazione risulteranno assenti."
    );
    if (!conferma) return;

    setInCorso("chiusura");
    setErrore(null);
    try {
      const esito = await chiudiGiornata(classeId, data, profilo.uid);
      await ricarica();
      alert(
        `Giornata chiusa. Assenze registrate: ${esito.creati}. ` +
          `Uscite non registrate: ${esito.usciteNonRegistrate}.`
      );
    } catch {
      setErrore("Chiusura non riuscita.");
    } finally {
      setInCorso(null);
    }
  };

  if (!profilo) return null;

  if (!caricamento && classi.length === 0) {
    return (
      <p className="text-gray-600">
        Nessuna classe assegnata. Contatta l&apos;amministratore.
      </p>
    );
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-semibold">Appello del giorno</h1>
      <p className="mb-6 text-sm text-gray-600">{formattaData(data)}</p>

      {/* Only worth showing when the operator covers more than one class */}
      {classi.length > 1 && (
        <select
          value={classeId ?? ""}
          onChange={(e) => setClasseId(e.target.value)}
          className="mb-6 rounded border px-3 py-2"
        >
          {classi.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      )}

      {errore && <p className="mb-4 text-sm text-red-600">{errore}</p>}

      {caricamento ? (
        <p className="text-sm text-gray-500">Caricamento...</p>
      ) : (
        <ul className="divide-y rounded border">
          {bambini.map((b) => {
            const p = presenze.get(b.id);
            const bloccato = inCorso === b.id;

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

                {/* The available action follows the state: there is no
                    exit button before an entry has been recorded. */}
                <div className="flex shrink-0 gap-2">
                  {!p && (
                    <>
                      <button
                        disabled={bloccato}
                        onClick={() =>
                          azione(b.id, () =>
                            registraStato(b, data, "presente", profilo.uid)
                          )
                        }
                        className="rounded bg-green-700 px-3 py-1 text-sm text-white disabled:opacity-50"
                      >
                        Entrata
                      </button>
                      <button
                        disabled={bloccato}
                        onClick={() =>
                          azione(b.id, () =>
                            registraStato(b, data, "assente", profilo.uid)
                          )
                        }
                        className="rounded border px-3 py-1 text-sm disabled:opacity-50"
                      >
                        Assente
                      </button>
                    </>
                  )}

                  {p?.stato === "presente" && !giornataChiusa && (
                    <button
                      disabled={bloccato}
                      onClick={() =>
                        azione(b.id, () =>
                          registraUscita(b.id, data, profilo.uid)
                        )
                      }
                      className="rounded bg-black px-3 py-1 text-sm text-white disabled:opacity-50"
                    >
                      Uscita
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {giornataChiusa ? (
        <p className="mt-6 text-sm text-gray-500">Giornata già chiusa.</p>
      ) : (
        <button
          onClick={handleChiusura}
          disabled={inCorso === "chiusura" || !classeId || caricamento}
          className="mt-6 rounded border border-black px-4 py-2 text-sm disabled:opacity-50"
        >
          {inCorso === "chiusura" ? "Chiusura in corso..." : "Chiudi la giornata"}
        </button>
      )}
    </div>
  );
}