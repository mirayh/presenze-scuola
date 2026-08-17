import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Bambino, Chiusura, Presenza, StatoPresenza } from "@/lib/types";

// Document IDs are deterministic: date + child. Registering the same
// child twice on the same day overwrites rather than duplicating.
function idPresenza(data: string, bambinoId: string) {
  return `${data}_${bambinoId}`;
}

// "13:45" + "2026-08-17" -> that local moment. Used only by
// correggiPresenza: everywhere else a time is written it's
// serverTimestamp(), because only a manual admin correction has any
// business asserting a specific past moment.
function orarioLocale(data: string, ora: string): Timestamp {
  const [ore, minuti] = ora.split(":").map(Number);
  const d = new Date(`${data}T00:00:00`);
  d.setHours(ore, minuti, 0, 0);
  return Timestamp.fromDate(d);
}

// Firestore rules only allow the operator to *create* a chiusura, not
// update one — closing the same class/day a second time gets rejected
// with a permission error. Checking first lets the UI stop that before
// it happens instead of surfacing a confusing failure.
//
// A query, not getDoc(id) — on most days no chiusura exists yet, and a
// get() on a document that isn't there makes `resource` null in the
// rule, so resource.data.classeId throws and the read is denied. A
// where()-filtered query doesn't have that problem: the rule matches
// the filter itself, the same way it does for presenze/bambini reads.
export async function chiusuraEsistente(
  classeId: string,
  data: string
): Promise<Chiusura | null> {
  const snap = await getDocs(
    query(
      collection(db, "chiusure"),
      where("classeId", "==", classeId),
      where("data", "==", data)
    )
  );
  const d = snap.docs[0];
  return d ? ({ id: d.id, ...d.data() } as Chiusura) : null;
}

// Every presence record for one class on one day.
export async function presenzePerClasseEData(classeId: string, data: string) {
  const snap = await getDocs(
    query(
      collection(db, "presenze"),
      where("classeId", "==", classeId),
      where("data", "==", data)
    )
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Presenza);
}

// The parent query. The array-contains filter mirrors the rule exactly,
// which is the only reason Firestore lets this run.
export async function presenzePerGenitore(uid: string) {
  const snap = await getDocs(
    query(
      collection(db, "presenze"),
      where("genitoriIds", "array-contains", uid),
      orderBy("data", "desc")
    )
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Presenza);
}

// Called when a child arrives, or when the operator marks an absence
// reported by the parent. One document, written the moment it happens —
// arrivals are spread across the morning, not concentrated in one batch.
export async function registraStato(
  bambino: Bambino,
  data: string,
  stato: Extract<StatoPresenza, "presente" | "assente">,
  operatoreUid: string
) {
  await setDoc(doc(db, "presenze", idPresenza(data, bambino.id)), {
    bambinoId: bambino.id,
    classeId: bambino.classeId,
    scuolaId: bambino.scuolaId,
    data,
    stato,
    oraIngresso: stato === "presente" ? serverTimestamp() : null,
    oraUscita: null,
    registratoDaUid: operatoreUid,
    uscitaRegistrataDaUid: null,
    chiusuraAutomatica: false,
    uscitaNonRegistrata: false,
    genitoriIds: bambino.genitoriIds,
  });
}

// updateDoc, not setDoc: setDoc would replace the whole document and
// wipe oraIngresso and genitoriIds. updateDoc also fails if the document
// does not exist, which is correct — there is no exit without an entry.
export async function registraUscita(
  bambinoId: string,
  data: string,
  operatoreUid: string
) {
  await updateDoc(doc(db, "presenze", idPresenza(data, bambinoId)), {
    stato: "uscito",
    oraUscita: serverTimestamp(),
    uscitaRegistrataDaUid: operatoreUid,
  });
}

// End of day. Fills in the children with no record as absent, and flags
// the ones still marked present as missing an exit time.
//
// We do not invent an exit time. A record declared incomplete is better
// than a record that looks complete and is wrong.
export async function chiudiGiornata(
  classeId: string,
  data: string,
  operatoreUid: string
) {
  const [bambiniSnap, presenzeSnap] = await Promise.all([
    getDocs(query(collection(db, "bambini"), where("classeId", "==", classeId))),
    getDocs(
      query(
        collection(db, "presenze"),
        where("classeId", "==", classeId),
        where("data", "==", data)
      )
    ),
  ]);

  // Map, not Set: we need the stored state, not just whether a record exists.
  const registrati = new Map(
    presenzeSnap.docs.map((d) => [d.data().bambinoId as string, d])
  );

  const batch = writeBatch(db);
  let creati = 0;
  let usciteNonRegistrate = 0;
  let scuolaId: string | null = null;

  bambiniSnap.docs.forEach((d) => {
    const b = d.data();
    scuolaId = b.scuolaId;
    const esistente = registrati.get(d.id);

    if (!esistente) {
      batch.set(doc(db, "presenze", idPresenza(data, d.id)), {
        bambinoId: d.id,
        classeId: b.classeId,
        scuolaId: b.scuolaId,
        data,
        stato: "assente",
        oraIngresso: null,
        oraUscita: null,
        registratoDaUid: operatoreUid,
        uscitaRegistrataDaUid: null,
        chiusuraAutomatica: true,
        uscitaNonRegistrata: false,
        genitoriIds: b.genitoriIds ?? [],
      });
      creati++;
    } else if (esistente.data().stato === "presente") {
      batch.update(esistente.ref, { uscitaNonRegistrata: true });
      usciteNonRegistrate++;
    }
  });

  // Written in the same batch, so a closed day and its records are
  // never out of step with each other.
  batch.set(doc(db, "chiusure", `${classeId}_${data}`), {
    classeId,
    scuolaId,
    data,
    chiusaIl: serverTimestamp(),
    chiusaDaUid: operatoreUid,
    bambiniAggiunti: creati,
    usciteNonRegistrate,
  });

  await batch.commit();
  return { creati, usciteNonRegistrate };
}

// Admin-only, per firestore.rules: deleting the chiusura document is what
// "reopens" the day — its mere absence is what the update rule checks
// for. Reopening does not touch the records chiudiGiornata already
// wrote; correggiPresenza is how those get fixed afterwards.
export async function riapriGiornata(classeId: string, data: string) {
  await deleteDoc(doc(db, "chiusure", `${classeId}_${data}`));
}

// Admin-only correction, for when an operator's record is wrong, missing
// entirely, or the day is already closed. Unlike every other write in
// this file, this one takes real clock times instead of
// serverTimestamp() — an admin correction exists specifically to state
// what time something actually happened, which is knowledge only a
// human has. setDoc (not updateDoc) so it also works when no record
// exists yet for that child that day. Correcting supersedes
// chiudiGiornata's own guesses, so both of its flags are cleared.
//
// ingresso/uscita are "HH:MM" or "" (not entered). No ingresso means
// assente; ingresso without uscita means presente; both means uscito —
// the state follows from the times, not the other way around.
export async function correggiPresenza(
  bambino: Bambino,
  data: string,
  ingresso: string,
  uscita: string,
  adminUid: string
) {
  if (ingresso && uscita && uscita <= ingresso) {
    throw new Error("L'uscita non può precedere l'ingresso.");
  }

  const oraIngresso = ingresso ? orarioLocale(data, ingresso) : null;
  const oraUscita = oraIngresso && uscita ? orarioLocale(data, uscita) : null;
  const stato: StatoPresenza = !oraIngresso
    ? "assente"
    : oraUscita
      ? "uscito"
      : "presente";

  await setDoc(doc(db, "presenze", idPresenza(data, bambino.id)), {
    bambinoId: bambino.id,
    classeId: bambino.classeId,
    scuolaId: bambino.scuolaId,
    data,
    stato,
    oraIngresso,
    oraUscita,
    registratoDaUid: adminUid,
    uscitaRegistrataDaUid: oraUscita ? adminUid : null,
    chiusuraAutomatica: false,
    uscitaNonRegistrata: false,
    genitoriIds: bambino.genitoriIds,
  });
}