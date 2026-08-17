// Display helpers shared by the screens. Keeping the status wording in
// one place means the parent view and the operator view can never drift
// into describing the same record differently.

import type { Timestamp } from "firebase/firestore";
import type { Presenza } from "./types";

// serverTimestamp() is resolved on the server, so a record read back
// immediately after writing can still carry null here. Reloading after
// a write is what produces the real value.
export function formattaOra(ts: Timestamp | null | undefined): string {
  if (!ts) return "—";
  return ts.toDate().toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// "2026-08-17" -> "17/08/2026"
export function formattaData(iso: string): string {
  const [anno, mese, giorno] = iso.split("-");
  return `${giorno}/${mese}/${anno}`;
}

export type Etichetta = { testo: string; classe: string };

// Turns a record into what the parent actually reads.
//
// Two distinctions matter here. An absence reported by the family is not
// the same as one inferred by the end-of-day closing, and a missing exit
// time is not the same as a completed day. Collapsing either pair would
// tell the parent something the system does not actually know.
export function etichettaPerGenitore(p: Presenza | undefined): Etichetta {
  if (!p) {
    return { testo: "In attesa di registrazione", classe: "text-gray-500" };
  }

  if (p.stato === "presente") {
    return p.uscitaNonRegistrata
      ? {
          testo: `Ingresso ${formattaOra(p.oraIngresso)} — uscita non registrata`,
          classe: "text-amber-700",
        }
      : {
          testo: `In struttura — ingresso ${formattaOra(p.oraIngresso)}`,
          classe: "text-green-700",
        };
  }

  if (p.stato === "uscito") {
    return {
      testo: `Uscito — ${formattaOra(p.oraIngresso)} → ${formattaOra(p.oraUscita)}`,
      classe: "text-gray-700",
    };
  }

  return p.chiusuraAutomatica
    ? { testo: "Assente — nessuna registrazione", classe: "text-gray-500" }
    : { testo: "Assente — segnalato dalla scuola", classe: "text-red-700" };
}