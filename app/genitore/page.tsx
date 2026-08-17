// Read-only view of the parent's own children.
//
// Both queries filter on genitoriIds with array-contains. That filter is
// not a convenience: it is what makes the query provable against the
// rules. Without it Firestore rejects the read outright — including the
// records this parent is entitled to see.

"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { bambiniPerGenitore } from "@/lib/data/bambini";
import { presenzePerGenitore } from "@/lib/data/presenze";
import { oggi } from "@/lib/data/date";
import { formattaData, etichettaPerGenitore } from "@/lib/ui";
import type { Bambino, Presenza } from "@/lib/types";

export default function GenitorePage() {
  const { profilo } = useAuth();
  const data = oggi();

  const [bambini, setBambini] = useState<Bambino[]>([]);
  const [presenze, setPresenze] = useState<Presenza[]>([]);
  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState<string | null>(null);

  useEffect(() => {
    if (!profilo) return;
    Promise.all([
      bambiniPerGenitore(profilo.uid),
      presenzePerGenitore(profilo.uid),
    ])
      .then(([listaBambini, listaPresenze]) => {
        setBambini(listaBambini);
        setPresenze(listaPresenze);
      })
      .catch(() => setErrore("Impossibile caricare i dati."))
      .finally(() => setCaricamento(false));
  }, [profilo]);

  if (caricamento) return <p className="text-sm text-gray-500">Caricamento...</p>;
  if (errore) return <p className="text-sm text-red-600">{errore}</p>;

  const nomeBambino = (id: string) => {
    const b = bambini.find((x) => x.id === id);
    return b ? `${b.nome} ${b.cognome}` : id;
  };

  const oggiPerBambino = new Map(
    presenze.filter((p) => p.data === data).map((p) => [p.bambinoId, p])
  );

  // Group the past days. The query already sorts by date descending, so
  // the insertion order of the Map is the order we want to display.
  const storico = new Map<string, Presenza[]>();
  presenze
    .filter((p) => p.data !== data)
    .forEach((p) => {
      const gruppo = storico.get(p.data) ?? [];
      gruppo.push(p);
      storico.set(p.data, gruppo);
    });

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-semibold">Oggi</h1>
      <p className="mb-4 text-sm text-gray-600">{formattaData(data)}</p>

      {bambini.length === 0 && (
        <p className="text-gray-600">
          Nessun bambino associato al tuo profilo.
        </p>
      )}

      <ul className="mb-10 space-y-3">
        {bambini.map((b) => {
          const etichetta = etichettaPerGenitore(oggiPerBambino.get(b.id));
          return (
            <li key={b.id} className="rounded border p-4">
              <span className="block font-medium">
                {b.nome} {b.cognome}
              </span>
              <span className={`text-sm ${etichetta.classe}`}>
                {etichetta.testo}
              </span>
            </li>
          );
        })}
      </ul>

      {storico.size > 0 && (
        <>
          <h2 className="mb-3 text-lg font-semibold">Giorni precedenti</h2>
          <ul className="divide-y rounded border">
            {[...storico.entries()].map(([giorno, records]) => (
              <li key={giorno} className="px-4 py-3">
                <span className="block text-sm font-medium">
                  {formattaData(giorno)}
                </span>
                {records.map((p) => {
                  const etichetta = etichettaPerGenitore(p);
                  return (
                    <span key={p.id} className="mt-1 block text-sm">
                      <span className="text-gray-700">
                        {nomeBambino(p.bambinoId)}
                      </span>
                      <span className={`ml-2 ${etichetta.classe}`}>
                        {etichetta.testo}
                      </span>
                    </span>
                  );
                })}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}