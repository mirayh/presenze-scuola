// Admin-only corrections: reopening a closed day, or setting a child's
// real entry/exit time regardless of the operator's constraints. See
// riapriGiornata and correggiPresenza in lib/data/presenze.ts, and the
// matching isAdmin() bypass in firestore.rules.
//
// Unlike every other write in the app, a correction here takes real
// clock times instead of stamping "now" — the whole point of a
// correction is usually that the real time and "now" are different
// (a child left 20 minutes ago and nobody logged it yet).

"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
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
import type { Bambino, Classe, Chiusura, Presenza } from "@/lib/types";
import type { Timestamp } from "firebase/firestore";

function oraPerInput(ts: Timestamp | null | undefined): string {
  if (!ts) return "";
  const d = ts.toDate();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function RigaPresenza({
  bambino,
  presenza,
  bloccato,
  onSalva,
}: {
  bambino: Bambino;
  presenza: Presenza | undefined;
  bloccato: boolean;
  onSalva: (ingresso: string, uscita: string) => void;
}) {
  const [ingresso, setIngresso] = useState(() => oraPerInput(presenza?.oraIngresso));
  const [uscita, setUscita] = useState(() => oraPerInput(presenza?.oraUscita));
  const usciteNonValida = !!uscita && uscita <= ingresso;

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div>
        <span className="font-medium">
          {bambino.nome} {bambino.cognome}
        </span>
        <span className="ml-3 text-sm text-gray-600">
          {!presenza && "Non registrato"}
          {presenza?.stato === "presente" &&
            (presenza.uscitaNonRegistrata
              ? `Entrato alle ${formattaOra(presenza.oraIngresso)} — uscita non registrata`
              : `Entrato alle ${formattaOra(presenza.oraIngresso)}`)}
          {presenza?.stato === "uscito" &&
            `${formattaOra(presenza.oraIngresso)} → ${formattaOra(presenza.oraUscita)}`}
          {presenza?.stato === "assente" && "Assente"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-sm text-gray-600">
          Ingresso
          <input
            type="time"
            value={ingresso}
            disabled={bloccato}
            onChange={(e) => {
              setIngresso(e.target.value);
              if (!e.target.value) setUscita("");
            }}
            className="rounded border px-2 py-1"
          />
        </label>
        <label className="flex items-center gap-1 text-sm text-gray-600">
          Uscita
          <input
            type="time"
            value={uscita}
            disabled={bloccato || !ingresso}
            onChange={(e) => setUscita(e.target.value)}
            className="rounded border px-2 py-1 disabled:opacity-50"
          />
        </label>
        <button
          onClick={() => onSalva(ingresso, uscita)}
          disabled={bloccato || usciteNonValida}
          className="rounded bg-black px-3 py-1 text-sm text-white disabled:opacity-50"
        >
          Salva
        </button>
        <button
          onClick={() => {
            setIngresso("");
            setUscita("");
            onSalva("", "");
          }}
          disabled={bloccato}
          className="rounded border px-3 py-1 text-sm disabled:opacity-50"
        >
          Assente
        </button>
        {usciteNonValida && (
          <span className="w-full text-sm text-red-600">
            L&apos;uscita non può precedere l&apos;ingresso.
          </span>
        )}
      </div>
    </li>
  );
}

export default function PresenzeAdminPage() {
  const { profilo } = useAuth();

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

  const handleSalva = async (
    bambino: Bambino,
    ingresso: string,
    uscita: string
  ) => {
    if (!profilo) return;
    setInCorso(bambino.id);
    setErrore(null);
    try {
      await correggiPresenza(bambino, data, ingresso, uscita, profilo.uid);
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
          {bambini.map((b) => (
            <RigaPresenza
              key={b.id}
              bambino={b}
              presenza={presenze.get(b.id)}
              bloccato={inCorso === b.id}
              onSalva={(ingresso, uscita) => handleSalva(b, ingresso, uscita)}
            />
          ))}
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
